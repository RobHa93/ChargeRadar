import type { ApiError } from '@chargeradar/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';
import { DataUnavailableError } from '../services/stationService.ts';
import { UpstreamError } from '../utils/http.ts';
import { errorMessage, logger } from '../utils/logger.ts';

export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

export const apiNotFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`No API endpoint ${req.method} ${req.path}`));
};

/** One JSON error format for the whole API; internal details stay in the log. */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  const { status, code, message } = classify(error);
  if (status >= 500)
    logger.error('request failed', { path: req.path, status, error: errorMessage(error) });
  const body: ApiError = { error: { code, message } };
  res.status(status).json(body);
};

function classify(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof z.ZodError) {
    return { status: 400, code: 'INVALID_REQUEST', message: z.prettifyError(error) };
  }
  if (error instanceof NotFoundError)
    return { status: 404, code: 'NOT_FOUND', message: error.message };
  if (error instanceof DataUnavailableError) {
    return {
      status: 503,
      code: 'DATA_UNAVAILABLE',
      message: 'Die Ladestationen-Daten sind momentan nicht verfügbar.',
    };
  }
  if (error instanceof UpstreamError) {
    return {
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Ein externer Datendienst antwortet nicht.',
    };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Unerwarteter Fehler.' };
}
