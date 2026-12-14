const BASE = '/api';

async function request(path, options = {}, mode = 'optimized') {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-Architecture-Mode': mode,
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function fetchEvents(mode = 'optimized') {
  return request('/events', {}, mode);
}

export function fetchEventSeats(eventId, mode = 'optimized') {
  return request(`/events/${eventId}/seats`, {}, mode);
}

export function lockSeat(eventId, seatCode, userId, mode = 'optimized') {
  return request(
    `/events/${eventId}/lock`,
    {
      method: 'POST',
      body: JSON.stringify({ seatCode, userId }),
    },
    mode
  );
}

export function confirmSeat(eventId, seatCode, userId, mode = 'optimized') {
  return request(
    `/events/${eventId}/confirm`,
    {
      method: 'POST',
      body: JSON.stringify({ seatCode, userId }),
    },
    mode
  );
}

export function fetchEventBookings(eventId, mode = 'optimized') {
  return request(`/events/${eventId}/bookings`, {}, mode);
}

export function fetchEventTelemetry(eventId, mode = 'optimized') {
  return request(`/events/${eventId}/telemetry`, {}, mode);
}

export function resetEvent(eventId, mode = 'optimized') {
  return request(`/events/${eventId}/reset`, { method: 'POST' }, mode);
}
