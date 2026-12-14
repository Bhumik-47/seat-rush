const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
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

export function fetchEvents() {
  return request('/events');
}

export function fetchEventSeats(eventId) {
  return request(`/events/${eventId}/seats`);
}

export function lockSeat(eventId, seatCode, userId) {
  return request(`/events/${eventId}/lock`, {
    method: 'POST',
    body: JSON.stringify({ seatCode, userId }),
  });
}

export function confirmSeat(eventId, seatCode, userId) {
  return request(`/events/${eventId}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ seatCode, userId }),
  });
}

export function fetchEventBookings(eventId) {
  return request(`/events/${eventId}/bookings`);
}

export function resetEvent(eventId) {
  return request(`/events/${eventId}/reset`, {
    method: 'POST',
  });
}
