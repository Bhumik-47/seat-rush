import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { ArrowLeft, MapPin, Calendar } from 'lucide-react';
import {
  fetchEvents,
  fetchEventSeats,
  lockSeat,
  unlockSeat,
  confirmSeat,
  fetchMe,
  fetchMyTickets,
  getStoredToken,
  setStoredToken,
} from './api/client.js';
import Navbar from './components/Navbar.jsx';
import AuthModal from './components/AuthModal.jsx';
import EventCatalog from './components/EventCatalog.jsx';
import SeatGrid from './components/SeatGrid.jsx';
import CheckoutPanel from './components/CheckoutPanel.jsx';
import MyTicketsView from './components/MyTicketsView.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('events');
  const [user, setUser] = useState(null);
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login' });

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [activeEvent, setActiveEvent] = useState(null);
  const [seats, setSeats] = useState([]);
  const [myTickets, setMyTickets] = useState([]);

  const [selectedSeatCode, setSelectedSeatCode] = useState('E5');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState(null);
  const [lastConfirmedTicket, setLastConfirmedTicket] = useState(null);

  const loadEventsCatalog = useCallback(async () => {
    const { events: list } = await fetchEvents();
    setEvents(list || []);
    return list || [];
  }, []);

  const loadSeats = useCallback(async (eventId) => {
    if (!eventId) return;
    const seatData = await fetchEventSeats(eventId);
    setActiveEvent(seatData.event);
    setSeats(seatData.seats || []);
  }, []);

  const loadTickets = useCallback(async () => {
    if (!getStoredToken()) {
      setMyTickets([]);
      return;
    }
    try {
      const { tickets } = await fetchMyTickets();
      setMyTickets(tickets || []);
    } catch {
      setMyTickets([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        if (getStoredToken()) {
          try {
            const { user: me } = await fetchMe();
            if (active) setUser(me);
          } catch {
            setStoredToken('');
          }
        }
        const list = await loadEventsCatalog();
        if (active && list.length > 0) {
          const firstId = list[0]._id;
          setSelectedEventId(firstId);
          await loadSeats(firstId);
        }
        await loadTickets();
      } catch (err) {
        if (active) setActionMessage({ type: 'error', text: err.message });
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [loadEventsCatalog, loadSeats, loadTickets]);

  useEffect(() => {
    if (!selectedEventId) return;
    const pollId = setInterval(() => {
      loadSeats(selectedEventId).catch(() => {});
      if (activeTab === 'events') {
        loadEventsCatalog().catch(() => {});
      }
    }, 2000);
    return () => clearInterval(pollId);
  }, [selectedEventId, activeTab, loadSeats, loadEventsCatalog]);

  useEffect(() => {
    const tickId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tickId);
  }, []);

  const selectedSeat = useMemo(
    () => seats.find((s) => s.seatCode === selectedSeatCode) || null,
    [seats, selectedSeatCode]
  );

  function handleAuthSuccess({ token, user: authedUser }) {
    setStoredToken(token);
    setUser(authedUser);
    setAuthModal({ open: false, mode: 'login' });
    setActionMessage(null);
    loadTickets();
  }

  function handleLogout() {
    setStoredToken('');
    setUser(null);
    setMyTickets([]);
    setLastConfirmedTicket(null);
    setActionMessage(null);
  }

  async function handleSelectEvent(eventId) {
    setSelectedEventId(eventId);
    setActionMessage(null);
    setLastConfirmedTicket(null);
    await loadSeats(eventId);
    setActiveTab('book');
  }

  async function handleLock() {
    if (!user) {
      setAuthModal({ open: true, mode: 'signup' });
      return;
    }
    if (!selectedEventId || !selectedSeatCode) return;
    setBusy(true);
    setActionMessage(null);
    setLastConfirmedTicket(null);
    try {
      const res = await lockSeat(selectedEventId, selectedSeatCode);
      setActionMessage({ type: 'success', text: res.message });
      await loadSeats(selectedEventId);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock() {
    if (!user || !selectedEventId || !selectedSeatCode) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await unlockSeat(selectedEventId, selectedSeatCode);
      setActionMessage({ type: 'success', text: res.message });
      await loadSeats(selectedEventId);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm() {
    if (!user) {
      setAuthModal({ open: true, mode: 'login' });
      return;
    }
    if (!selectedEventId || !selectedSeatCode) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await confirmSeat(selectedEventId, selectedSeatCode);
      setActionMessage({ type: 'success', text: res.message });
      setLastConfirmedTicket({
        bookingRef: res.bookingRef,
        seatCode: selectedSeatCode,
        eventTitle: activeEvent?.title || 'Live Event',
      });
      await loadSeats(selectedEventId);
      setTimeout(() => {
        loadTickets();
        loadEventsCatalog().catch(() => {});
      }, 900);
    } catch (err) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        user={user}
        ticketCount={myTickets.length}
        onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
        onLogout={handleLogout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7">
        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-12 text-center text-sm text-slate-400">
            Loading upcoming events...
          </div>
        ) : activeTab === 'events' ? (
          <EventCatalog events={events} onSelectEvent={handleSelectEvent} />
        ) : activeTab === 'tickets' ? (
          <MyTicketsView
            user={user}
            tickets={myTickets}
            onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            onExploreEvents={() => setActiveTab('events')}
          />
        ) : (
          <div className="space-y-6">
            {activeEvent && (
              <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-r from-slate-900 via-slate-900/95 to-sky-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('events')}
                    className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to all events
                  </button>
                  <h2 className="text-xl font-bold text-white">{activeEvent.title}</h2>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500" />
                      {activeEvent.venue}
                      {activeEvent.city ? ` • ${activeEvent.city}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {new Date(activeEvent.startTime).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8">
                <SeatGrid
                  seats={seats}
                  pricing={activeEvent?.pricing}
                  selectedSeatCode={selectedSeatCode}
                  currentUserId={user?.id}
                  nowMs={nowMs}
                  onSelectSeat={(seat) => {
                    setSelectedSeatCode(seat.seatCode);
                    setActionMessage(null);
                  }}
                />
              </div>

              <div className="lg:col-span-4">
                <CheckoutPanel
                  event={activeEvent}
                  selectedSeat={selectedSeat}
                  user={user}
                  nowMs={nowMs}
                  busy={busy}
                  actionMessage={actionMessage}
                  lastConfirmedTicket={lastConfirmedTicket}
                  onRequireAuth={() => setAuthModal({ open: true, mode: 'signup' })}
                  onLock={handleLock}
                  onUnlock={handleUnlock}
                  onConfirm={handleConfirm}
                  onViewTickets={() => {
                    loadTickets();
                    setActiveTab('tickets');
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      <AuthModal
        isOpen={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
