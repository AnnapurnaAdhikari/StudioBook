import { api } from './client.js';

// The booking modal still asks for one session; the studio-wide search page
// sends the full filter object. Both hits are served by the same endpoint.
export async function fetchBookings(sessionId) {
  const { data } = await api.get('/bookings', { params: { sessionId } });
  return data.bookings;
}

export async function searchBookings(params = {}) {
  const { data } = await api.get('/bookings', { params });
  return data;
}

export async function fetchBookingOptions() {
  const { data } = await api.get('/bookings/options');
  return data;
}

export async function createBooking(payload) {
  const { data } = await api.post('/bookings', payload);
  return data.booking;
}

export async function cancelBooking(id) {
  const { data } = await api.post(`/bookings/${id}/cancel`);
  return data;
}

export async function settleBooking(id, status) {
  const { data } = await api.post(`/bookings/${id}/settle`, { status });
  return data.booking;
}

// Goal 9: one booking's append-only timeline, plus a staff-only note append.
export async function fetchBookingHistory(id) {
  const { data } = await api.get(`/bookings/${id}/history`);
  return data;
}

export async function addBookingNote(id, note) {
  const { data } = await api.post(`/bookings/${id}/notes`, { note });
  return data.event;
}
