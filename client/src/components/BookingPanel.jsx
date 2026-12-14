import React from 'react';
import { Lock, CheckCircle2, RotateCcw, User, Clock } from 'lucide-react';
import { formatRemaining } from './SeatCell.jsx';

export default function BookingPanel({
  selectedSeat,
  currentUserId,
  onUserIdChange,
  nowMs,
  busy,
  actionMessage,
  onLock,
  onConfirm,
  onReset,
}) {
  const isExpired =
    selectedSeat?.status === 'LOCKED' &&
    selectedSeat?.lockExpiresAt &&
    new Date(selectedSeat.lockExpiresAt).getTime() <= nowMs;

  const effectiveStatus = isExpired ? 'AVAILABLE' : selectedSeat?.status;
  const isLockedByMe =
    effectiveStatus === 'LOCKED' && selectedSeat?.lockedBy === currentUserId;
  const remaining =
    effectiveStatus === 'LOCKED'
      ? formatRemaining(selectedSeat?.lockExpiresAt, nowMs)
      : null;

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Checkout &amp; Seat Control</h3>
        <button
          type="button"
          onClick={onReset}
          disabled={busy}
          className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white transition disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Arena
        </button>
      </div>

      {/* User ID Input */}
      <div>
        <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
          Active Buyer Session ID
        </label>
        <div className="relative">
          <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={currentUserId}
            onChange={(e) => onUserIdChange(e.target.value)}
            placeholder="e.g. user-1042"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 pl-9 pr-3 py-2 text-sm font-mono text-slate-100 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Selected Seat Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">
        {selectedSeat ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">Selected Seat</div>
                <div className="text-2xl font-mono font-bold text-white">
                  {selectedSeat.seatCode}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold ${
                  effectiveStatus === 'AVAILABLE'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : effectiveStatus === 'LOCKED'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {effectiveStatus}
              </span>
            </div>

            {effectiveStatus === 'LOCKED' && (
              <div className="flex items-center justify-between text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                <span className="font-mono truncate max-w-[160px]">
                  Holder: {selectedSeat.lockedBy}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  {remaining}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={onLock}
                disabled={busy || effectiveStatus !== 'AVAILABLE'}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock (5m)
              </button>

              <button
                type="button"
                onClick={onConfirm}
                disabled={busy || !isLockedByMe}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirm Seat
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400 text-center py-4">
            Click any seat on the 10×10 map to lock or confirm checkout.
          </p>
        )}
      </div>

      {actionMessage && (
        <div
          className={`rounded-xl px-3 py-2.5 text-xs border ${
            actionMessage.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {actionMessage.text}
        </div>
      )}
    </div>
  );
}
