import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { config, proxy } from './proxy';

const anchoredMatcher = new RegExp(`^${config.matcher[0]}$`);

describe('src/proxy.ts matcher security', () => {
  const exemptedPaths = [
    '/manifest.webmanifest',
    '/apple-icon.png',
    '/icon.png',
    '/favicon.ico',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-512-maskable.png',
    '/icons/icon-512-monochrome.png',
    '/icons/shortcut-add-96.png',
    '/icons/shortcut-scan-96.png',
    '/recap/media/intro-briefcase.webp',
    '/recap/media/euro-2026.png',
    '/api/log-error',
    '/api/cron/keepalive',
    '/_next/static/chunk.js',
    '/_next/image',
  ];

  const protectedPaths = [
    '/',
    '/login',
    '/history',
    '/statistics',
    '/manifest.webmanifest/foo',
    '/foo/manifest.webmanifest',
    '/faviconXico',
    '/favicon.ico/foo',
    '/icon-settings',
    '/icons/evil.svg',
    '/icons/a/b.png',
    '/icons/../icon-192.png',
    '/sw.js',
    '/recap/2026',
    '/recap/media',
    '/recap/media/evil.svg',
    '/recap/media/a/b.webp',
    '/history/test.png',
    '/apiv2',
    '/_next/static2/x',
  ];

  for (const p of exemptedPaths) {
    it(`exempts public static/API path: ${p}`, () => {
      expect(anchoredMatcher.test(p)).toBe(false);
    });
  }

  for (const p of protectedPaths) {
    it(`matches protected/suspicious path through proxy: ${p}`, () => {
      expect(anchoredMatcher.test(p)).toBe(true);
    });
  }
});

describe('src/proxy.ts auth gate behavior', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('redirects unauthenticated / request to /login', async () => {
    const req = new NextRequest('http://localhost:3000/');
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login');
  });

  it('rejects e2e-test-auth cookie when NODE_ENV is production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const req = new NextRequest('http://localhost:3000/', {
      headers: { cookie: 'e2e-test-auth=true' },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login');
  });
});
