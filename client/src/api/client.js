const BASE = '/api';
const TOKEN_KEY = 'seat_rush_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

export function signup(payload) {
  return request('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function login(payload) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMe() {
  return request('/auth/me');
}

export function fetchEvents() {
  return request('/events');
}

export function fetchEventSeats(eventId) {
  return request(`/events/${eventId}/seats`);
}

export function lockSeat(eventId, seatCode) {
  return request(`/events/${eventId}/lock`, {
    method: 'POST',
    body: JSON.stringify({ seatCode }),
  });
}

export function unlockSeat(eventId, seatCode) {
  return request(`/events/${eventId}/unlock`, {
    method: 'POST',
    body: JSON.stringify({ seatCode }),
  });
}

export function confirmSeat(eventId, seatCode) {
  return request(`/events/${eventId}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ seatCode }),
  });
}

export function fetchMyTickets() {
  return request('/bookings/mine');
}
