import { vi } from 'vitest';

interface FakeResponse {
  body: unknown;
  status?: number;
  headers?: Record<string, string>;
}

/**
 * Replaces global fetch: the first route whose key is contained in the URL answers.
 * Returns the mock, so tests can inspect the requested URLs.
 */
export function fakeFetch(routes: Record<string, FakeResponse | (() => FakeResponse)>) {
  const mock = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const match = Object.entries(routes).find(([fragment]) => url.includes(fragment));
    if (!match) throw new Error(`fakeFetch: no route for ${url}`);
    const route = typeof match[1] === 'function' ? match[1]() : match[1];
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...route.headers },
    });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
