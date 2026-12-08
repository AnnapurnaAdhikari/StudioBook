// Wraps async route handlers so rejected promises reach the Express error
// handler instead of hanging the request.
export function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
