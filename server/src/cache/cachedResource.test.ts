import { describe, expect, it, vi } from 'vitest';
import { CachedResource } from './cachedResource.ts';

function setup(load: () => Promise<string>) {
  let now = 0;
  const onError = vi.fn();
  const resource = new CachedResource(load, 60_000, onError, () => now);
  return { resource, onError, advance: (ms: number) => (now += ms) };
}

describe('CachedResource', () => {
  it('loads once and serves the value until the TTL expires', async () => {
    const load = vi.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');
    const { resource, advance } = setup(load);

    expect((await resource.get()).value).toBe('v1');
    advance(59_999);
    expect((await resource.get()).value).toBe('v1');
    advance(1);
    expect((await resource.get()).value).toBe('v2');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one load between concurrent callers', async () => {
    const load = vi.fn().mockResolvedValue('v1');
    const { resource } = setup(load);
    await Promise.all([resource.get(), resource.get(), resource.get()]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('serves the previous value as stale when a refresh fails', async () => {
    const load = vi.fn().mockResolvedValueOnce('v1').mockRejectedValueOnce(new Error('down'));
    const { resource, onError, advance } = setup(load);
    await resource.get();
    advance(60_000);

    const snapshot = await resource.get();
    expect(snapshot).toMatchObject({ value: 'v1', stale: true });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('waits before retrying a failed source instead of hitting it on every request', async () => {
    const load = vi.fn().mockResolvedValueOnce('v1').mockRejectedValue(new Error('down'));
    const { resource, advance } = setup(load);
    await resource.get();
    advance(60_000);
    await resource.get();
    await resource.get();
    expect(load).toHaveBeenCalledTimes(2);

    advance(30_000);
    await resource.get();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('recovers from stale once the source answers again', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce('v1')
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('v2');
    const { resource, advance } = setup(load);
    await resource.get();
    advance(60_000);
    await resource.get();
    advance(30_000);
    expect(await resource.get()).toMatchObject({ value: 'v2', stale: false });
  });

  it('fails when the very first load fails', async () => {
    const { resource } = setup(() => Promise.reject(new Error('down')));
    await expect(resource.get()).rejects.toThrow('down');
  });
});
