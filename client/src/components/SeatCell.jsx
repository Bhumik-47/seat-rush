import React from 'react';

export function formatRemaining(lockExpiresAt, nowMs) {
  if (!lockExpiresAt) return null;
  const diffSec = Math.max(0, Math.floor((new Date(lockExpiresAt).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getSeatTierInfo(seatCode, pricing = {}) {
  const row = String(seatCode || '')[0]?.toUpperCase();
  if (row === 'A' || row === 'B') {
    return { tier: 'VIP Front', price: pricing.vip ?? 149, badge: 'VIP' };
  }
  if (row === 'C' || row === 'D' || row === 'E') {
    return { tier: 'Prime Center', price: pricing.prime ?? 89, badge: 'PRIME' };
  }
  return { tier: 'Standard', price: pricing.standard ?? 49, badge: 'STD' };
}

export default function SeatCell({
  seat,
  pricing,
  isSelected,
  currentUserId,
  nowMs,
  onSelect,
}) {
  const isExpiredLock =
    seat.status === 'LOCKED' &&
    seat.lockExpiresAt &&
    new Date(seat.lockExpiresAt).getTime() <= nowMs;

  const effectiveStatus = isExpiredLock ? 'AVAILABLE' : seat.status;
  const isOwnedByMe =
    effectiveStatus === 'LOCKED' && currentUserId && seat.lockedBy === currentUserId;
  const remaining = effectiveStatus === 'LOCKED' ? formatRemaining(seat.lockExpiresAt, nowMs) : null;
  const { tier, price, badge } = getSeatTierInfo(seat.seatCode, pricing);

  let colorClasses =
    'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 hover:border-emerald-400 cursor-pointer';

  if (effectiveStatus === 'LOCKED') {
    colorClasses = isOwnedByMe
      ? 'bg-amber-500/25 border-amber-400 text-amber-200 hover:bg-amber-500/35 cursor-pointer'
      : 'bg-amber-500/15 border-amber-500/40 text-amber-300 cursor-not-allowed opacity-90';
  } else if (effectiveStatus === 'BOOKED') {
    colorClasses = 'bg-rose-500/20 border-rose-500/45 text-rose-300 cursor-not-allowed opacity-80';
  }

  const selectedRing = isSelected
    ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-slate-950 scale-[1.04]'
    : '';

  return (
    <button
      type="button"
      onClick={() => onSelect(seat)}
      title={`${seat.seatCode} • ${tier} ($${price}) • ${
        effectiveStatus === 'LOCKED' ? `Held (${remaining})` : effectiveStatus
      }`}
      className={`relative flex flex-col items-center justify-center h-12 rounded-lg border text-xs font-mono transition-all duration-150 ${colorClasses} ${selectedRing}`}
    >
      <span className="font-semibold tracking-tight leading-none">{seat.seatCode}</span>
      {remaining ? (
        <span className="mt-1 text-[10px] leading-none font-mono text-amber-200">
          {remaining}
        </span>
      ) : (
        <span className="mt-1 text-[9px] leading-none uppercase opacity-75">
          {effectiveStatus === 'BOOKED' ? 'SOLD' : badge}
        </span>
      )}
      {isOwnedByMe && (
        <span className="absolute -top-1.5 -right-1.5 px-1 py-0.2 rounded bg-sky-500 text-[8px] font-bold text-slate-950">
          YOU
        </span>
      )}
    </button>
  );
}
