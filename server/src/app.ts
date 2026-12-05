import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import compression from 'compression';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { ApiError } from '@chargeradar/shared';
import type { Config } from './config.ts';
import { apiNotFound, errorHandler } from './middleware/errorHandler.ts';
import { requestLogger } from './middleware/requestLogger.ts';
import { createApiRouter } from './routes/api.ts';
import type { GeocodingService } from './services/geocodingService.ts';
import type { StationService } from './services/stationService.ts';

interface Services {
  stations: StationService;
  geocoding: GeocodingService;
}

/** CSP source for the tile host; a `{s}` subdomain placeholder becomes a wildcard. */
function tileOrigin(tileUrl: string): string {
  const { protocol, host } = new URL(tileUrl.replace('{s}', 'a').replace(/[{}]/g, ''));
  return `${protocol}//${tileUrl.includes('{s}.') ? host.replace(/^a./, '*.') : host}`;
}

export function createApp(config: Config, services: Services) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', tileOrigin(config.TILE_URL)],
          // TLS is terminated by the reverse proxy; upgrading would break plain-HTTP setups.
          'upgrade-insecure-requests': null,
        },
      },
      // OpenStreetMap tile servers reject requests without a Referer.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(compression());
  app.use(requestLogger);

  const rateLimited: ApiError = {
    error: { code: 'RATE_LIMITED', message: 'Zu viele Anfragen, bitte kurz warten.' },
  };
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: config.RATE_LIMIT_PER_MINUTE,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: rateLimited,
    }),
    createApiRouter({ config, ...services }),
    apiNotFound,
  );

  serveClient(app, config.STATIC_DIR);
  app.use(errorHandler);
  return app;
}

/** In production Express also serves the built React app, so one container is enough. */
function serveClient(app: express.Express, staticDir: string) {
  const root = resolve(staticDir);
  if (!existsSync(root)) return;

  // Vite puts a content hash into asset names, so they can be cached for a long time.
  app.use('/assets', express.static(resolve(root, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(root, { index: false }));
  // Client-side routing: every other GET falls back to index.html.
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(resolve(root, 'index.html'));
  });
}
