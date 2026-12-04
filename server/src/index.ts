import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { GeocodingService } from './services/geocodingService.ts';
import { StationService } from './services/stationService.ts';
import { logger } from './utils/logger.ts';

const config = loadConfig();
const stations = new StationService(config);
const app = createApp(config, { stations, geocoding: new GeocodingService(config) });

const server = app.listen(config.PORT, () => {
  logger.info('server started', { port: config.PORT });
  void stations.warmUp();
});

// Docker sends SIGTERM on stop; finish open requests before exiting.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    logger.info('shutting down', { signal });
    server.close(() => process.exit(0));
  });
}
