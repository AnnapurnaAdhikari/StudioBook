import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { allowedOrigins, env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { HttpError } from './utils/httpError.js';

// A production build can be served by this same process, which keeps deployment
// to one free web service (API and browser app share an origin, so no CORS
// configuration is needed for the SPA). When the client is deployed separately
// the directory is simply absent and this block does nothing.
const clientDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../client/dist',
);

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

  if (env.NODE_ENV === 'production') {
    const hasClientBuild = existsSync(path.join(clientDist, 'index.html'));

    if (hasClientBuild) {
      app.use(
        express.static(clientDist, {
          index: false,
          maxAge: '1h',
          setHeaders(res, filePath) {
            // The HTML shell references hashed asset names, so it must be
            // revalidated while the assets themselves can stay cached.
            if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );

      // Client-side routes (React Router) and refreshes must return the shell.
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        return res.sendFile(path.join(clientDist, 'index.html'));
      });
    } else {
      console.warn(
        `No client build at ${clientDist}; the API will run without the browser app.`,
      );
    }
  }

  app.use((req, res, next) => {
    next(new HttpError(404, `No route for ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
