import React, { useState } from 'react';
import {
  Lock,
  CheckCircle2,
  Clock,
  CreditCard,
  Unlock,
  Ticket,
  LogIn,
  ArrowRight,
} from 'lucide-react';
import { formatRemaining, getSeatTierInfo } from './SeatCell.jsx';

export default function CheckoutPanel({
  event,
  selectedSeat,
  user,
  nowMs,
  busy,
  actionMessage,
  lastConfirmedTicket,
  onRequireAuth,
  onLock,
  onUnlock,
  onConfirm,
  onViewTickets,
}) {
  const [paymentMethod, setPaymentMethod] = useState('card');

  const isExpired =
    selectedSeat?.status === 'LOCKED' &&
    selectedSeat?.lockExpiresAt &&
    new Date(selectedSeat.lockExpiresAt).getTime() <= nowMs;

  const effectiveStatus = isExpired ? 'AVAILABLE' : selectedSeat?.status;
  const isLockedByMe =
    effectiveStatus === 'LOCKED' && user?.id && selectedSeat?.lockedBy === user.id;
  const remaining =
    effectiveStatus === 'LOCKED'
      ? formatRemaining(selectedSeat?.lockExpiresAt, nowMs)
      : null;

  const tierInfo = selectedSeat
    ? getSeatTierInfo(selectedSeat.seatCode, event?.pricing)
    : null;
  const serviceFee = tierInfo ? Math.max(2, Math.round(tierInfo.price * 0.06)) : 0;
  const total = tierInfo ? tierInfo.price + serviceFee : 0;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Order Summary</h3>
          {selectedSeat && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                effectiveStatus === 'AVAILABLE'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : effectiveStatus === 'LOCKED'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
              }`}
            >
              {effectiveStatus === 'AVAILABLE'
                ? 'AVAILABLE'
                : effectiveStatus === 'LOCKED'
                ? isLockedByMe
                  ? 'HELD BY YOU'
                  : 'ON HOLD'
                : 'SOLD'}
            </span>
          )}
        </div>

        {selectedSeat ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">{tierInfo.tier} Section</div>
                <div className="text-2xl font-mono font-bold text-white mt-0.5">
                  Seat {selectedSeat.seatCode}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Face Value</div>
                <div className="text-lg font-bold text-emerald-300">${tierInfo.price}</div>
              </div>
            </div>

            {effectiveStatus === 'LOCKED' && (
              <div className="flex items-center justify-between text-xs text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5">
                <span>
                  {isLockedByMe
                    ? 'Your seat hold expires in'
                    : 'Held by another guest • releases in'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  {remaining}
                </span>
              </div>
            )}

            <div className="space-y-2 text-xs border-t border-slate-800/80 pt-3">
              <div className="flex justify-between text-slate-400">
                <span>Ticket ({tierInfo.tier})</span>
                <span className="font-mono text-slate-200">${tierInfo.price}.00</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Booking &amp; Venue Fee</span>
                <span className="font-mono text-slate-200">${serviceFee}.00</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-white pt-2 border-t border-slate-800/80">
                <span>Total Due</span>
                <span className="font-mono text-emerald-300">${total}.00</span>
              </div>
            </div>

            {!user ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 px-4 py-3 text-xs font-semibold text-slate-950 hover:from-sky-400 hover:to-emerald-400 transition shadow-lg shadow-sky-500/20"
              >
                <LogIn className="w-4 h-4" />
                Sign In or Sign Up to Reserve Seat
              </button>
            ) : isLockedByMe ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'card', label: 'Card' },
                      { id: 'apple', label: 'Apple Pay' },
                      { id: 'gpay', label: 'G Pay' },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`py-2 rounded-lg text-xs font-medium border transition ${
                          paymentMethod === pm.id
                            ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onConfirm}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                >
                  <CreditCard className="w-4 h-4" />
                  Complete Purchase (${total}.00)
                </button>

                <button
                  type="button"
                  onClick={onUnlock}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Release Seat Hold
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onLock}
                disabled={busy || effectiveStatus !== 'AVAILABLE'}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Lock className="w-4 h-4" />
                {effectiveStatus === 'AVAILABLE'
                  ? `Reserve Seat ${selectedSeat.seatCode} (5 min hold)`
                  : effectiveStatus === 'BOOKED'
                  ? 'Seat Already Sold'
                  : 'Seat Currently Held'}
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 text-center py-6">
            Select an available green seat on the map to review pricing and reserve.
          </p>
        )}

        {actionMessage && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs border ${
              actionMessage.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            {actionMessage.text}
          </div>
        )}
      </div>

      {/* Instant E-Ticket Confirmation Card */}
      {lastConfirmedTicket && (
        <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950 p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-4 h-4" />
              E-Ticket Issued!
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-500/30">
              {lastConfirmedTicket.bookingRef}
            </span>
          </div>

          <div className="text-xs text-slate-300 space-y-1">
            <div className="font-semibold text-white">{lastConfirmedTicket.eventTitle}</div>
            <div>
              Seat <span className="font-mono font-bold text-emerald-300">{lastConfirmedTicket.seatCode}</span> • Holder:{' '}
              <span className="text-white">{user?.name}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onViewTickets}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-medium text-white transition"
          >
            <Ticket className="w-3.5 h-3.5 text-emerald-400" />
            View in My Tickets
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
