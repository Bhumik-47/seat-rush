import React from 'react';
import { Ticket, MapPin, Calendar, QrCode, LogIn } from 'lucide-react';

export default function MyTicketsView({ user, tickets, onOpenAuth, onExploreEvents }) {
  if (!user) {
    return (
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-10 text-center max-w-lg mx-auto space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center mx-auto text-sky-400">
          <Ticket className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-white">Sign in to view your tickets</h2>
        <p className="text-sm text-slate-400">
          Your confirmed seats and digital passes are saved to your SeatRush account.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:from-sky-400 hover:to-emerald-400 transition"
        >
          <LogIn className="w-4 h-4" />
          Sign In / Create Account
        </button>
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-10 text-center max-w-lg mx-auto space-y-4">
        <div className="h-12 w-12 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
          <Ticket className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-white">No tickets booked yet</h2>
        <p className="text-sm text-slate-400">
          Browse upcoming concerts, IMAX screenings, and live events to book your first seat.
        </p>
        <button
          type="button"
          onClick={onExploreEvents}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition"
        >
          Explore Events
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">My Digital Tickets</h2>
          <p className="text-xs text-slate-400">
            Present your pass reference at the venue entrance for instant scan-in.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-mono bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
          {tickets.length} Active Pass{tickets.length === 1 ? '' : 'es'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {tickets.map((t) => (
          <div
            key={t._id}
            className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/20 p-5 shadow-xl flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-sky-400">
                  {t.event?.category || 'Event'} • {t.tier}
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {t.event?.title}
                </h3>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-center">
                <div className="text-[10px] uppercase text-emerald-300">Seat</div>
                <div className="text-lg font-mono font-bold text-white leading-none mt-0.5">
                  {t.seatCode}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {t.event?.venue}
                  {t.event?.city ? ` • ${t.event.city}` : ''}
                </span>
              </div>
              {t.event?.startTime && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>{new Date(t.event.startTime).toLocaleString()}</span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-dashed border-slate-700/80 flex items-center justify-between">
              <div className="text-xs">
                <div className="text-slate-400">
                  Attendee: <span className="text-white font-medium">{t.holderName}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                  Ref: <span className="text-emerald-300">{t.bookingRef}</span> • Paid ${t.amount}
                </div>
              </div>
              <div className="h-11 w-11 rounded-xl bg-white text-slate-950 flex items-center justify-center shadow">
                <QrCode className="w-7 h-7" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
