import { api } from './client.js';

export async function fetchBookings(sessionId) {
  const { data } = await api.get('/bookings', { params: { sessionId } });
  return data.bookings;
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
