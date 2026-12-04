import type { z } from 'zod';
import { errorMessage } from './logger.ts';

const USER_AGENT = 'ChargeRadar/0.1 (open-data EV charging finder)';

export class UpstreamError extends Error {
  override name = 'UpstreamError';
}

export interface JsonResponse<T> {
  body: T;
  headers: Headers;
}

/** GET a JSON resource with a timeout and validate it against `schema`. */
export async function fetchJson<S extends z.ZodType>(
  url: string,
  schema: S,
  timeoutMs: number,
): Promise<JsonResponse<z.infer<S>>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new UpstreamError(`GET ${url} failed: ${errorMessage(error)}`, { cause: error });
  }
  if (!response.ok) {
    throw new UpstreamError(`GET ${url} returned HTTP ${response.status}`);
  }

  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    throw new UpstreamError(`GET ${url} returned unexpected data: ${parsed.error.message}`);
  }
  return { body: parsed.data, headers: response.headers };
}
