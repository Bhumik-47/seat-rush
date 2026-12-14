import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Ticket, MapPin, Calendar, Database, Zap } from 'lucide-react';
import {
  fetchEvents,
  fetchEventSeats,
  lockSeat,
  confirmSeat,
  fetchEventBookings,
  fetchEventTelemetry,
  resetEvent,
} from './api/client.js';
import SeatGrid from './components/SeatGrid.jsx';
import BookingPanel from './components/BookingPanel.jsx';
import StressTestPanel from './components/StressTestPanel.jsx';
import LiveBookingFeed from './components/LiveBookingFeed.jsx';
import TelemetryPanel from './components/TelemetryPanel.jsx';

export default function App() {
  const [mode, setMode] = useState('optimized');
  const [event, setEvent] = useState(null);
  const [seats, setSeats] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [doubleLockedSeats, setDoubleLockedSeats] = useState([]);
  const [excessLockGrants, setExcessLockGrants] = useState(0);
  const [telemetry, setTelemetry] = useState(null);
  const [selectedSeatCode, setSelectedSeatCode] = useState('E5');
  const [currentUserId, setCurrentUserId] = useState(
    () => `user-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState(null);

  const loadArena = useCallback(
    async (eventId, activeMode = mode) => {
      if (!eventId) return;
      const [seatData, bookingData, telemetryData] = await Promise.all([
        fetchEventSeats(eventId, activeMode),
        fetchEventBookings(eventId, activeMode),
        fetchEventTelemetry(eventId, activeMode),
      ]);
      setEvent(seatData.event);
      setSeats(seatData.seats);
      setBookings(bookingData.bookings || []);
      setDoubleLockedSeats(bookingData.doubleLockedSeats || []);
      setExcessLockGrants(bookingData.excessLockGrants || 0);
      setTelemetry(telemetryData);
    },
    [mode]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const { events } = await fetchEvents(mode);
        if (!active || !events?.length) return;
        await loadArena(events[0]._id, mode);
      } catch (err) {
        setActionMessage({ type: 'error', text: err.message });
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadArena, mode]);

  useEffect(() => {
    if (!event?._id) return;
    const pollId = setInterval(() => {
      loadArena(event._id, mode).catch(() => {});
    }, 2000);
    return () => clearInterval(pollId);
  }, [event?._id, mode, loadArena]);

  useEffect(() => {
    const tickId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tickId);
  }, []);

  const selectedSeat = useMemo(
    () => seats.find((s) => s.seatCode === selectedSeatCode) || null,
    [seats, selectedSeatCode]
  );

  async function handleLock() {
    if (!event?._id || !selectedSeatCode) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await lockSeat(event._id, selectedSeatCode, currentUserId, mode);
      setActionMessage({ type: 'success', text: res.message });
      await loadArena(event._id, mode);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!event?._id || !selectedSeatCode) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await confirmSeat(event._id, selectedSeatCode, currentUserId, mode);
      setActionMessage({ type: 'success', text: res.message });
      await loadArena(event._id, mode);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!event?._id) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await resetEvent(event._id, mode);
      setActionMessage({ type: 'success', text: res.message });
      await loadArena(event._id, mode);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Ticket className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">SeatRush</h1>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase border ${
                    mode === 'optimized'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {mode === 'optimized' ? 'Redis + Kafka KRaft' : 'Pure MERN Baseline'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                High-Concurrency Movie &amp; Event Ticket Booking Engine
              </p>
            </div>
          </div>

          {/* Baseline vs. Optimized Mode Toggle */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            <button
              type="button"
              onClick={() => setMode('baseline')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                mode === 'baseline'
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Baseline (MERN)
            </button>
            <button
              type="button"
              onClick={() => setMode('optimized')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                mode === 'optimized'
                  ? 'bg-emerald-500 text-slate-950 font-semibold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Optimized (Redis + Kafka)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {event && (
          <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-r from-slate-900 via-slate-900/95 to-sky-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-sky-400">
                Featured Live Premiere
              </div>
              <h2 className="text-xl font-bold text-white mt-0.5">{event.title}</h2>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  {event.venue}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  {new Date(event.startTime).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="text-right font-mono">
              <div className="text-xs text-slate-400">Active Pipeline</div>
              <div className="text-xs text-slate-200">
                {mode === 'optimized'
                  ? 'SET NX EX 300 • HGETALL • Kafka 202'
                  : 'MongoDB findOne + save • Sync Write'}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
            Connecting to SeatRush Engine...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-6">
              <SeatGrid
                seats={seats}
                selectedSeatCode={selectedSeatCode}
                currentUserId={currentUserId}
                nowMs={nowMs}
                onSelectSeat={(seat) => setSelectedSeatCode(seat.seatCode)}
              />

              <TelemetryPanel telemetry={telemetry} mode={mode} />
            </div>

            <div className="lg:col-span-4 space-y-6">
              <BookingPanel
                selectedSeat={selectedSeat}
                currentUserId={currentUserId}
                onUserIdChange={setCurrentUserId}
                nowMs={nowMs}
                busy={busy}
                actionMessage={actionMessage}
                onLock={handleLock}
                onConfirm={handleConfirm}
                onReset={handleReset}
              />

              <StressTestPanel
                eventId={event?._id}
                mode={mode}
                onCompleted={() => event?._id && loadArena(event._id, mode)}
              />

              <LiveBookingFeed
                bookings={bookings}
                doubleLockedSeats={doubleLockedSeats}
                excessLockGrants={excessLockGrants}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
