import {
  addBookingNote,
  cancelBooking,
  createBooking,
  getBookingHistory,
  listBookingOptions,
  listBookings,
  settleBooking,
} from '../services/booking.service.js';
import { bookingFilterSchema } from '../validation/booking.js';
import { HttpError } from '../utils/httpError.js';

function parseFilter(query) {
  const result = bookingFilterSchema.safeParse(query);
  if (!result.success) {
    throw new HttpError(
      422,
      'Validation failed',
      'VALIDATION_ERROR',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}

export async function index(req, res) {
  const result = await listBookings(parseFilter(req.query), req.user);
  res.json(result);
}

export async function options(req, res) {
  const result = await listBookingOptions(req.user);
  res.json(result);
}

export async function create(req, res) {
  const booking = await createBooking(req.body, req.user);
  res.status(201).json({ booking });
}

export async function cancel(req, res) {
  const result = await cancelBooking(req.params.id, req.user);
  res.json(result);
}

export async function settle(req, res) {
  const booking = await settleBooking(req.params.id, req.body, req.user);
  res.json({ booking });
}

export async function history(req, res) {
  const result = await getBookingHistory(req.params.id, req.user);
  res.json(result);
}

export async function addNote(req, res) {
  const event = await addBookingNote(req.params.id, req.body, req.user);
  res.status(201).json({ event });
}
