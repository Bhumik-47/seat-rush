import React from 'react';
import { Ticket, Compass, Armchair, LogOut, User } from 'lucide-react';

export default function Navbar({
  activeTab,
  onTabChange,
  user,
  ticketCount,
  onOpenAuth,
  onLogout,
}) {
  return (
    <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onTabChange('events')}
          className="flex items-center gap-3 text-left group"
        >
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
            <Ticket className="w-5 h-5 text-slate-950" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">SeatRush</h1>
            <p className="text-xs text-slate-400">Live Events, Concerts &amp; IMAX</p>
          </div>
        </button>

        <nav className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => onTabChange('events')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'events'
                ? 'bg-sky-500 text-slate-950 font-semibold shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Explore Events
          </button>

          <button
            type="button"
            onClick={() => onTabChange('book')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'book'
                ? 'bg-sky-500 text-slate-950 font-semibold shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Armchair className="w-3.5 h-3.5" />
            Seat Map
          </button>

          <button
            type="button"
            onClick={() => onTabChange('tickets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              activeTab === 'tickets'
                ? 'bg-sky-500 text-slate-950 font-semibold shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            My Tickets
            {user && ticketCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeTab === 'tickets'
                    ? 'bg-slate-950 text-sky-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {ticketCount}
              </span>
            )}
          </button>
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900/90 text-xs">
                <div className="h-6 w-6 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-[11px] font-bold text-slate-950">
                  {user.name?.charAt(0).toUpperCase() || <User className="w-3.5 h-3.5" />}
                </div>
                <div className="leading-tight">
                  <div className="font-medium text-white">{user.name}</div>
                  <div className="text-[10px] text-slate-400">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-800 bg-slate-900 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 transition"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 text-xs font-semibold text-slate-950 hover:from-sky-400 hover:to-emerald-400 transition shadow-lg shadow-sky-500/20"
              >
                Sign Up
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
