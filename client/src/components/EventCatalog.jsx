import React, { useState, useMemo } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  ArrowRight,
  Music,
  Film,
  Trophy,
  Sparkles,
} from 'lucide-react';

const CATEGORIES = ['All', 'Concert', 'Cinema', 'Sports', 'Comedy'];

function CategoryIcon({ category }) {
  if (category === 'Concert') return <Music className="w-3.5 h-3.5" />;
  if (category === 'Cinema') return <Film className="w-3.5 h-3.5" />;
  if (category === 'Sports') return <Trophy className="w-3.5 h-3.5" />;
  return <Sparkles className="w-3.5 h-3.5" />;
}

const ACCENT_MAP = {
  sky: 'from-sky-500/20 via-slate-900 to-slate-900 border-sky-500/30',
  amber: 'from-amber-500/20 via-slate-900 to-slate-900 border-amber-500/30',
  emerald: 'from-emerald-500/20 via-slate-900 to-slate-900 border-emerald-500/30',
  violet: 'from-violet-500/20 via-slate-900 to-slate-900 border-violet-500/30',
};

export default function EventCatalog({ events, onSelectEvent }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (category !== 'All' && ev.category !== category) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        (ev.city || '').toLowerCase().includes(q)
      );
    });
  }, [events, query, category]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-3xl border border-slate-800/90 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/40 p-6 sm:p-8 shadow-2xl">
        <div className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            Instant Seat Selection • Verified E-Tickets
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Discover live concerts, IMAX premieres &amp; championship nights
          </h2>
          <p className="text-sm text-slate-400">
            Pick your exact seats on the interactive arena map, lock them for 5 minutes while you check out, and receive your digital pass immediately.
          </p>
        </div>

        {/* Search + Filters */}
        <div className="mt-6 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events, venues, or cities..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                  category === cat
                    ? 'bg-white text-slate-950 font-semibold'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Event Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
          No upcoming events match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((ev) => {
            const accent = ACCENT_MAP[ev.accentColor] || ACCENT_MAP.sky;
            const startingPrice = ev.pricing?.standard ?? 49;
            const avail = ev.availableSeats ?? ev.totalSeats ?? 100;

            return (
              <div
                key={ev._id}
                className={`group rounded-2xl border bg-gradient-to-br ${accent} p-6 shadow-xl flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-2xl`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/70 border border-slate-800 text-xs font-medium text-sky-300">
                      <CategoryIcon category={ev.category} />
                      {ev.category || 'Event'}
                    </span>
                    <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      {avail} / {ev.totalSeats || 100} seats open
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-white group-hover:text-sky-300 transition">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">
                      {ev.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      {ev.venue}
                      {ev.city ? ` • ${ev.city}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {new Date(ev.startTime).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-400">Tickets from</div>
                    <div className="text-lg font-bold text-white">
                      ${startingPrice}
                      <span className="text-xs font-normal text-slate-400"> / seat</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev._id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition shadow-lg shadow-sky-500/20"
                  >
                    Select Seats
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
