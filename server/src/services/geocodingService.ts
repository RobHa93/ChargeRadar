import type { LocationSuggestion } from '@chargeradar/shared';
import { z } from 'zod';
import { KeyedCache } from '../cache/keyedCache.ts';
import type { Config } from '../config.ts';
import { fetchJson } from '../utils/http.ts';

// GeoAdmin SearchServer (docs/API-RESEARCH.md, 3.5). origins=zipcode only matches digits and
// origins=gg25 (municipalities) only matches names, so a mixed input like "5070 Frick" is split
// and both parts are searched separately.

const MAX_RESULTS = 8;
const MAX_CACHE_ENTRIES = 2000;

const searchResponseSchema = z.object({
  results: z.array(
    z.object({
      attrs: z.object({
        origin: z.string(),
        label: z.string(),
        detail: z.string().nullish(),
        lat: z.number(),
        lon: z.number(),
      }),
    }),
  ),
});

type SearchResult = z.infer<typeof searchResponseSchema>['results'][number];

export interface ParsedQuery {
  postalCode: string | null;
  place: string | null;
}

/** Splits "5070 Frick" into the postcode digits and the place name. */
export function parseQuery(query: string): ParsedQuery {
  const postalCode = query.match(/\b\d{1,4}\b/)?.[0] ?? null;
  const place = query.replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
  return { postalCode, place: place.length >= 2 ? place : null };
}

export class GeocodingService {
  private readonly cache: KeyedCache<LocationSuggestion[]>;
  private readonly config: Config;

  constructor(config: Config) {
    this.config = config;
    this.cache = new KeyedCache(config.GEOCODING_TTL_SECONDS * 1000, MAX_CACHE_ENTRIES);
  }

  async search(query: string): Promise<LocationSuggestion[]> {
    const key = query.toLowerCase();
    const cached = this.cache.get(key);
    if (cached) return cached;

    const { postalCode, place } = parseQuery(query);
    const [byPostalCode, byPlace] = await Promise.all([
      postalCode ? this.request(postalCode, 'zipcode') : [],
      place ? this.request(place, 'gg25') : [],
    ]);
    const suggestions = mergeSuggestions(byPostalCode.map(toSuggestion), byPlace.map(toSuggestion));
    this.cache.set(key, suggestions);
    return suggestions;
  }

  private async request(searchText: string, origins: 'zipcode' | 'gg25'): Promise<SearchResult[]> {
    const url = new URL(this.config.GEOCODING_URL);
    url.search = new URLSearchParams({
      searchText,
      type: 'locations',
      origins,
      limit: String(MAX_RESULTS),
    }).toString();
    const { body } = await fetchJson(
      url.toString(),
      searchResponseSchema,
      this.config.UPSTREAM_TIMEOUT_MS,
    );
    return body.results;
  }
}

/** Postcode hits first, then municipalities; duplicates by label removed. */
export function mergeSuggestions(...lists: LocationSuggestion[][]): LocationSuggestion[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .filter((s) => !seen.has(s.label) && seen.add(s.label))
    .slice(0, MAX_RESULTS);
}

/**
 * zipcode labels look like "<b>5070 - Frick</b>", gg25 labels like "<b>Frick (AG)</b>".
 * The HTML is stripped here; the client never renders labels as HTML.
 */
export function toSuggestion({ attrs }: SearchResult): LocationSuggestion {
  const text = stripTags(attrs.label);
  const coordinates = { lat: attrs.lat, lng: attrs.lon };

  if (attrs.origin === 'zipcode') {
    const [postalCode = '', name = text] = text.split(' - ');
    return { label: `${postalCode} ${name}`, name, postalCode, coordinates };
  }
  return { label: text, name: text.replace(/\s*\([A-Z]{2}\)$/, ''), postalCode: null, coordinates };
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
