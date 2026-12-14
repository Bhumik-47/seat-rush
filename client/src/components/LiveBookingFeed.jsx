import React from 'react';
import { Ticket, ShieldAlert } from 'lucide-react';

export default function LiveBookingFeed({ bookings, doubleLockedSeats, excessLockGrants }) {
  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Ticket className="w-4 h-4 text-emerald-400" />
          Live Booking Feed
        </h3>
        <span className="text-[11px] font-mono text-slate-400">
          {bookings.length} confirmed
        </span>
      </div>

      {excessLockGrants > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              DB Audit: {doubleLockedSeats.length} seat(s) double-locked ({excessLockGrants} excess grants)
            </div>
            <div className="text-[11px] text-rose-300/80 font-mono mt-0.5">
              {doubleLockedSeats.map((s) => `${s.seatCode} (${s.grantCount}x)`).join(', ')}
            </div>
          </div>
        </div>
      )}

      <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
        {bookings.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No confirmed bookings yet. Lock a seat and confirm checkout.
          </p>
        ) : (
          bookings.map((b) => (
            <div
              key={b._id}
              className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-950/70 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 font-mono font-bold text-emerald-300">
                  {b.seatCode}
                </span>
                <div>
                  <div className="font-mono text-slate-200">{b.userId}</div>
                  <div className="text-[10px] text-slate-500">
                    {new Date(b.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                {b.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
