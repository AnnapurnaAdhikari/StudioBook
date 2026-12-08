export class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(message = 'Resource not found') {
  return new HttpError(404, message, 'NOT_FOUND');
}

export function forbidden(message = 'You do not have permission to do that') {
  return new HttpError(403, message, 'FORBIDDEN');
}
