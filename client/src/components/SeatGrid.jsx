import React from 'react';
import SeatCell from './SeatCell.jsx';

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function SeatGrid({
  seats,
  pricing,
  selectedSeatCode,
  currentUserId,
  nowMs,
  onSelectSeat,
}) {
  const seatMap = new Map(seats.map((s) => [s.seatCode, s]));

  let availableCount = 0;
  let lockedCount = 0;
  let bookedCount = 0;

  for (const s of seats) {
    const expired =
      s.status === 'LOCKED' &&
      s.lockExpiresAt &&
      new Date(s.lockExpiresAt).getTime() <= nowMs;
    if (s.status === 'BOOKED') bookedCount += 1;
    else if (s.status === 'LOCKED' && !expired) lockedCount += 1;
    else availableCount += 1;
  }

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">Choose Your Seat</h2>
          <p className="text-xs text-slate-400">
            Click any green seat to reserve it for 5 minutes during checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Available ({availableCount})</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span>On Hold ({lockedCount})</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            <span>Sold ({bookedCount})</span>
          </div>
        </div>
      </div>

      {/* Pricing Tier Bar */}
      <div className="grid grid-cols-3 gap-2 mb-5 text-center text-[11px]">
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 py-1.5 px-2">
          <span className="text-slate-400">Rows A–B VIP:</span>{' '}
          <span className="font-semibold text-white">${pricing?.vip ?? 149}</span>
        </div>
        <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 py-1.5 px-2">
          <span className="text-sky-300">Rows C–E Prime:</span>{' '}
          <span className="font-semibold text-white">${pricing?.prime ?? 89}</span>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/70 py-1.5 px-2">
          <span className="text-slate-400">Rows F–J Standard:</span>{' '}
          <span className="font-semibold text-white">${pricing?.standard ?? 49}</span>
        </div>
      </div>

      {/* Cinema / Concert Stage Arc */}
      <div className="mx-auto max-w-2xl mb-6">
        <div className="stage-arc h-9 rounded-t-[100%] flex items-center justify-center">
          <span className="text-[11px] font-mono tracking-[0.35em] uppercase text-sky-300/90">
            STAGE &amp; SCREEN THIS WAY
          </span>
        </div>
      </div>

      {/* Column Numbers */}
      <div className="grid grid-cols-[24px_repeat(10,minmax(0,1fr))] gap-1.5 mb-1.5 text-center">
        <div />
        {COLS.map((col) => (
          <div key={col} className="text-[11px] font-mono text-slate-500">
            {col}
          </div>
        ))}
      </div>

      {/* 10x10 Seat Rows */}
      <div className="space-y-1.5">
        {ROWS.map((row) => (
          <div
            key={row}
            className={`grid grid-cols-[24px_repeat(10,minmax(0,1fr))] gap-1.5 items-center rounded-lg ${
              row === 'E' ? 'bg-sky-500/5 py-1 px-0.5 ring-1 ring-sky-500/20' : ''
            }`}
          >
            <div className="text-xs font-mono font-semibold text-slate-400 text-center">
              {row}
            </div>
            {COLS.map((col) => {
              const code = `${row}${col}`;
              const seat = seatMap.get(code) || {
                seatCode: code,
                status: 'AVAILABLE',
                lockedBy: null,
                lockExpiresAt: null,
              };
              return (
                <SeatCell
                  key={code}
                  seat={seat}
                  pricing={pricing}
                  isSelected={selectedSeatCode === code}
                  currentUserId={currentUserId}
                  nowMs={nowMs}
                  onSelect={onSelectSeat}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
