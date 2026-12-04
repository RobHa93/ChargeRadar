import type { RequestHandler } from 'express';
import { logger } from '../utils/logger.ts';

/** Logs method, path, status and duration. The query string is left out: it holds user locations. */
export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();
  res.on('finish', () => {
    logger.info('request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: Math.round(performance.now() - startedAt),
    });
  });
  next();
};
