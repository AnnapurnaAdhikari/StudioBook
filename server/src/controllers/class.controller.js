import { z } from 'zod';
import {
  archiveClass,
  createClass,
  getClass,
  listClasses,
  restoreClass,
  updateClass,
} from '../services/class.service.js';
import { classFilterSchema } from '../validation/class.js';
import { HttpError } from '../utils/httpError.js';

function parseFilter(query) {
  const result = classFilterSchema.safeParse(query.status ?? 'active');
  if (!result.success) {
    throw new HttpError(
      422,
      'Validation failed',
      'VALIDATION_ERROR',
      [{ path: 'status', message: 'Status must be active, archived or all' }],
    );
  }
  return result.data;
}

export async function index(req, res) {
  const classes = await listClasses(parseFilter(req.query));
  res.json({ classes });
}

export async function show(req, res) {
  const classRow = await getClass(req.params.id);
  res.json({ class: classRow });
}

export async function create(req, res) {
  const classRow = await createClass(req.body);
  res.status(201).json({ class: classRow });
}

export async function update(req, res) {
  const classRow = await updateClass(req.params.id, req.body);
  res.json({ class: classRow });
}

export async function archive(req, res) {
  const classRow = await archiveClass(req.params.id);
  res.json({ class: classRow });
}

export async function restore(req, res) {
  const classRow = await restoreClass(req.params.id);
  res.json({ class: classRow });
}
