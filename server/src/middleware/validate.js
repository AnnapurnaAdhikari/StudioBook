import { HttpError } from '../utils/httpError.js';

export function validate(schema, source = 'body') {
  return function validationMiddleware(req, res, next) {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(
        new HttpError(
          422,
          'Validation failed',
          'VALIDATION_ERROR',
          result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        ),
      );
    }
    req[source] = result.data;
    next();
  };
}
