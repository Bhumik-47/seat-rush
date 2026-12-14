import React, { useState } from 'react';
import { Flame, AlertTriangle, CheckCircle2, Loader2, ShieldBan } from 'lucide-react';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

export default function StressTestPanel({ eventId, mode, onCompleted }) {
  const [running, setRunning] = useState(false);
  const [botRunning, setBotRunning] = useState(false);
  const [report, setReport] = useState(null);
  const [botReport, setBotReport] = useState(null);

  async function run500Simulation() {
    if (!eventId || running) return;
    setRunning(true);
    setReport(null);

    const totalUsers = 500;
    const targetSeat = 'E5';
    const latencies = [];
    let succeeded = 0;
    let conflicts = 0;
    let rateLimited = 0;
    let errors = 0;

    const startedAt = performance.now();

    const requests = Array.from({ length: totalUsers }, (_, idx) => {
      const userId = `rush-user-${idx + 1}`;
      const reqStart = performance.now();
      return fetch(`/api/events/${eventId}/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Architecture-Mode': mode,
        },
        body: JSON.stringify({ seatCode: targetSeat, userId }),
      })
        .then(async (res) => {
          latencies.push(performance.now() - reqStart);
          if (res.ok) succeeded += 1;
          else if (res.status === 429) rateLimited += 1;
          else if (res.status === 409) conflicts += 1;
          else errors += 1;
        })
        .catch(() => {
          latencies.push(performance.now() - reqStart);
          errors += 1;
        });
    });

    await Promise.all(requests);
    const totalMs = performance.now() - startedAt;
    latencies.sort((a, b) => a - b);

    setReport({
      mode,
      seatCode: targetSeat,
      totalUsers,
      succeeded,
      conflicts: conflicts + rateLimited,
      rateLimited,
      errors,
      totalMs: Math.round(totalMs),
      p50: Math.round(percentile(latencies, 50)),
      p95: Math.round(percentile(latencies, 95)),
      p99: Math.round(percentile(latencies, 99)),
      doubleLocksDetected: Math.max(0, succeeded - 1),
    });

    setRunning(false);
    if (onCompleted) onCompleted();
  }

  async function runScalperBotTest() {
    if (!eventId || botRunning) return;
    setBotRunning(true);
    setBotReport(null);

    const totalReqs = 140;
    const botId = `scalper-bot-${Date.now().toString(36)}`;
    let allowed = 0;
    let blocked429 = 0;

    const reqs = Array.from({ length: totalReqs }, (_, i) =>
      fetch(`/api/events/${eventId}/lock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Architecture-Mode': mode,
        },
        body: JSON.stringify({ seatCode: `A${(i % 10) + 1}`, userId: botId }),
      })
        .then((res) => {
          if (res.status === 429) blocked429 += 1;
          else allowed += 1;
        })
        .catch(() => {})
    );

    await Promise.all(reqs);
    setBotReport({ totalReqs, allowed, blocked429, mode });
    setBotRunning(false);
    if (onCompleted) onCompleted();
  }

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Flame className="w-4 h-4 text-orange-400" />
          Concurrency Rush Simulator
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Fires 500 simultaneous lock requests for prime center seat <code className="text-sky-300">E5</code> under <span className="font-mono text-slate-200">{mode}</span> mode.
        </p>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={run500Simulation}
          disabled={running || !eventId}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 hover:from-orange-400 hover:to-rose-400 transition disabled:opacity-50"
        >
          {running ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Simulating 500 Concurrent Users...
            </>
          ) : (
            <>
              <Flame className="w-4 h-4" />
              Simulate 500 Users Booking Seat E5
            </>
          )}
        </button>

        <button
          type="button"
          onClick={runScalperBotTest}
          disabled={botRunning || !eventId}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition disabled:opacity-50"
        >
          {botRunning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Testing Scalper Bot (140 bursts)...
            </>
          ) : (
            <>
              <ShieldBan className="w-3.5 h-3.5 text-sky-400" />
              Simulate Scalper Bot Burst (140 reqs)
            </>
          )}
        </button>
      </div>

      {report && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-3.5 space-y-2.5 text-xs">
          <div
            className={`flex items-center gap-2 font-semibold ${
              report.doubleLocksDetected > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {report.doubleLocksDetected > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Race Condition! {report.succeeded} users simultaneously locked {report.seatCode} ({report.doubleLocksDetected} double-locks)
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Atomic Mutual Exclusion ({report.mode}): Exactly {report.succeeded} user locked {report.seatCode}
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
            <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
              <div className="text-slate-500">200 OK</div>
              <div className="text-sm font-bold text-white">{report.succeeded}</div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
              <div className="text-slate-500">409/429</div>
              <div className="text-sm font-bold text-amber-300">{report.conflicts}</div>
            </div>
            <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
              <div className="text-slate-500">Errors</div>
              <div className="text-sm font-bold text-rose-300">{report.errors}</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
            <span>p50: {report.p50}ms</span>
            <span>p95: {report.p95}ms</span>
            <span>p99: {report.p99}ms</span>
            <span>Total: {report.totalMs}ms</span>
          </div>
        </div>
      )}

      {botReport && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 text-xs font-mono flex items-center justify-between">
          <span className="text-slate-300">
            Bot Burst ({botReport.mode}): {botReport.allowed} passed
          </span>
          <span
            className={
              botReport.blocked429 > 0 ? 'text-emerald-400 font-semibold' : 'text-amber-400'
            }
          >
            {botReport.blocked429} blocked (429)
          </span>
        </div>
      )}
    </div>
  );
}
