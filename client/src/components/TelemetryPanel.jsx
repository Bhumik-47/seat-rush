import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Activity, Cpu, Layers, ShieldCheck, ShieldAlert } from 'lucide-react';

export default function TelemetryPanel({ telemetry, mode }) {
  const data = telemetry?.latencySeries || [];
  const p95 = telemetry?.currentP95Ms ?? 0;
  const p99 = telemetry?.currentP99Ms ?? 0;
  const cacheHitRate = telemetry?.cacheHitRatePct ?? 0;
  const kafkaLag = telemetry?.kafkaLag ?? 0;
  const doubleCount =
    mode === 'optimized'
      ? telemetry?.doubleBookingCount ?? 0
      : Math.max(telemetry?.doubleLockCount ?? 0, telemetry?.doubleBookingCount ?? 0);

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-400" />
            Real-Time Engine Telemetry
          </h3>
          <p className="text-xs text-slate-400">
            Live p95/p99 lock latency, Redis cache hit ratio, Kafka consumer lag, and integrity audit.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-mono border ${
            mode === 'optimized'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
          }`}
        >
          Mode: {mode.toUpperCase()}
        </span>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Lock Latency (p95 / p99)</span>
            <Activity className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <div className="mt-1.5 text-lg font-mono font-bold text-white">
            {p95}ms <span className="text-xs text-slate-500">/</span>{' '}
            <span className="text-amber-300">{p99}ms</span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            {mode === 'optimized' ? 'Redis SET NX EX 300' : 'MongoDB findOne + save'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Redis Cache Hit Rate</span>
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 text-lg font-mono font-bold text-emerald-300">
            {cacheHitRate}%
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Hits: {telemetry?.cacheHits ?? 0} • Misses: {telemetry?.cacheMisses ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Kafka Consumer Lag</span>
            <Layers className="w-3.5 h-3.5 text-violet-400" />
          </div>
          <div className="mt-1.5 text-lg font-mono font-bold text-violet-300">
            {kafkaLag} <span className="text-xs font-normal text-slate-400">msgs</span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Issued: {telemetry?.ticketsIssued ?? 0} • DLQ: {telemetry?.dlqCount ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Double-Lock / Booking</span>
            {doubleCount > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            )}
          </div>
          <div
            className={`mt-1.5 text-lg font-mono font-bold ${
              doubleCount > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {doubleCount}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Bots Blocked (429): {telemetry?.rateLimitBlocks ?? 0}
          </div>
        </div>
      </div>

      {/* Latency Chart */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-4">
        <div className="text-xs font-medium text-slate-300 mb-3">
          Rolling Lock Latency Distribution (ms)
        </div>
        {data.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs text-slate-500 font-mono">
            Trigger a lock or run the 500-user rush simulation to populate telemetry buckets.
          </div>
        ) : (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradP95" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradP99" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} unit="ms" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="p95"
                  name="p95 Latency"
                  stroke="#38bdf8"
                  fill="url(#gradP95)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="p99"
                  name="p99 Latency"
                  stroke="#f59e0b"
                  fill="url(#gradP99)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
