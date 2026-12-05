import type {
  ClientConfig,
  LocationsResponse,
  StationResponse,
  StationsResponse,
} from '@chargeradar/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { Config } from '../config.ts';
import { NotFoundError } from '../middleware/errorHandler.ts';
import type { GeocodingService } from '../services/geocodingService.ts';
import type { StationService } from '../services/stationService.ts';

export const MAX_RADIUS_KM = 50;

const locationQuery = z.object({
  q: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(
      /^[\p{L}\p{N}\s.'’()-]+$/u,
      "Nur Buchstaben, Ziffern, Leerzeichen und . ' - ( ) erlaubt",
    ),
});

const stationsQuery = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().positive().max(MAX_RADIUS_KM).default(10),
});

const stationParams = z.object({ id: z.string().regex(/^[0-9a-f]{16}$/) });

interface Dependencies {
  config: Config;
  stations: StationService;
  geocoding: GeocodingService;
}

export function createApiRouter({ config, stations, geocoding }: Dependencies): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok', data: stations.freshness() });
  });

  router.get('/config', (_req, res) => {
    const body: ClientConfig = {
      tiles: {
        url: config.TILE_URL,
        attribution: config.TILE_ATTRIBUTION,
        maxZoom: config.TILE_MAX_ZOOM,
      },
    };
    // Revalidated via ETag, so a changed TILE_URL reaches browsers immediately.
    res.set('Cache-Control', 'no-cache').json(body);
  });

  router.get('/locations', async (req, res) => {
    const { q } = locationQuery.parse(req.query);
    const body: LocationsResponse = { locations: await geocoding.search(q) };
    res.set('Cache-Control', 'public, max-age=3600').json(body);
  });

  router.get('/stations', async (req, res) => {
    const { lat, lng, radius } = stationsQuery.parse(req.query);
    const body: StationsResponse = await stations.findNear({ lat, lng }, radius);
    res.set('Cache-Control', 'no-cache').json(body);
  });

  router.get('/stations/:id', async (req, res) => {
    const { id } = stationParams.parse(req.params);
    const body: StationResponse | null = await stations.findById(id);
    if (!body) throw new NotFoundError(`Station ${id} not found`);
    res.set('Cache-Control', 'no-cache').json(body);
  });

  return router;
}
