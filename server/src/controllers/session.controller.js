import {
  createSession,
  deleteSession,
  getSession,
  listSessions,
  updateSession,
} from '../services/session.service.js';
import { sessionFilterSchema } from '../validation/session.js';
import { HttpError } from '../utils/httpError.js';

function parseFilters(query) {
  const result = sessionFilterSchema.safeParse(query);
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
  const sessions = await listSessions(parseFilters(req.query));
  res.json({ sessions });
}

export async function show(req, res) {
  const session = await getSession(req.params.id);
  res.json({ session });
}

export async function create(req, res) {
  const session = await createSession(req.body);
  res.status(201).json({ session });
}

export async function update(req, res) {
  const session = await updateSession(req.params.id, req.body);
  res.json({ session });
}

export async function destroy(req, res) {
  await deleteSession(req.params.id);
  res.json({ message: 'Session deleted' });
}
