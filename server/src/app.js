import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { allowedOrigins, env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { HttpError } from './utils/httpError.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  // Render/most managed hosts terminate TLS at a proxy. Trusting one hop lets
  // rate limiting see the real client IP instead of the proxy's.
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(
    cors({
      origin(origin, callback) {
        // Requests without an Origin header (curl, server-to-server, tests)
        // are allowed. Browser origins must be explicitly configured.
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(
          new HttpError(403, 'Origin not allowed', 'CORS_ORIGIN_NOT_ALLOWED'),
        );
      },
    }),
  );

  app.use(express.json({ limit: '100kb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  app.use('/api', apiRouter);

  app.use((req, res, next) => {
    next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
