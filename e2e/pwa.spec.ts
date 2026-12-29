import { test, expect } from '@playwright/test';

const BASE_URL = (process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

test.describe('PWA public assets & proxy security (unauthenticated)', () => {
  test('serves valid /manifest.webmanifest and all declared icons without auth redirect', async ({
    request,
  }) => {
    const manifestRes = await request.get(`${BASE_URL}/manifest.webmanifest`, {
      maxRedirects: 0,
    });
    expect(manifestRes.status()).toBe(200);
    expect(manifestRes.headers()['content-type'] ?? '').toContain('application/manifest+json');

    const manifest = (await manifestRes.json()) as {
      id: string;
      display: string;
      name: string;
      short_name: string;
      icons: Array<{ src: string; sizes: string; purpose?: string }>;
      shortcuts: Array<{ name: string; url: string; icons?: Array<{ src: string }> }>;
    };

    expect(manifest.id).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.short_name).toBe('Финанси');
    expect(manifest.name).toContain('Finance Tracker');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    expect(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    expect(manifest.icons.some((i) => i.purpose === 'monochrome')).toBe(true);
    expect(manifest.shortcuts).toHaveLength(2);

    const iconUrls = new Set<string>([
      ...manifest.icons.map((i) => i.src),
      ...manifest.shortcuts.flatMap((s) => (s.icons ?? []).map((i) => i.src)),
      '/apple-icon.png',
      '/icon.png',
      '/recap/media/intro-briefcase.webp',
    ]);

    const loginRes = await request.get(`${BASE_URL}/login`);
    expect(loginRes.status()).toBe(200);
    const loginHtml = await loginRes.text();
    const appleIconMatch =
      loginHtml.match(/<link[^>]*rel="apple-touch-icon"[^>]*href="([^"]+)"/i) ??
      loginHtml.match(/<link[^>]*href="([^"]+)"[^>]*rel="apple-touch-icon"/i);
    expect(appleIconMatch?.[1], 'Expected <link rel="apple-touch-icon"> in /login HTML').toBeTruthy();
    if (appleIconMatch?.[1]) {
      iconUrls.add(appleIconMatch[1]);
    }

    for (const iconUrl of iconUrls) {
      const target = iconUrl.startsWith('http') ? iconUrl : `${BASE_URL}${iconUrl}`;
      const res = await request.get(target, { maxRedirects: 0 });
      expect(res.status(), `Expected 200 for ${iconUrl}`).toBe(200);
      expect(res.headers()['content-type'] ?? '', `Expected image/* for ${iconUrl}`).toMatch(
        /^image\//
      );
    }
  });

  test('redirects protected and suspicious paths to /login under tightened proxy matcher', async ({
    request,
  }) => {
    const blockedPaths = [
      '/',
      '/manifest.webmanifest/foo',
      '/faviconXico',
      '/favicon.ico/foo',
      '/icon-settings',
      '/icons/evil.svg',
      '/icons/a/b.png',
      '/recap/media/evil.svg',
      '/recap/media/a/b.webp',
      '/recap/2026',
      '/history/test.png',
    ];

    for (const p of blockedPaths) {
      const res = await request.get(`${BASE_URL}${p}`, { maxRedirects: 0 });
      expect([302, 307, 308], `Expected redirect for ${p}, got ${res.status()}`).toContain(
        res.status()
      );
      expect(res.headers()['location'] ?? '', `Expected /login redirect for ${p}`).toContain(
        '/login'
      );
    }
  });
});

test.describe('PWA authenticated metadata, headers & shortcuts', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      {
        name: 'e2e-test-auth',
        value: 'true',
        url: BASE_URL,
      },
    ]);
  });

  test('emits safe cache headers, viewport-fit=cover without zoom lock, and Apple meta tags', async ({
    page,
  }) => {
    const response = await page.goto(`${BASE_URL}/`);
    expect(response?.status()).toBe(200);

    const cacheControl = (response?.headers()['cache-control'] ?? '').toLowerCase();
    expect(cacheControl).not.toContain('public');
    expect(cacheControl).not.toContain('s-maxage');

    const viewportContent = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewportContent).toContain('viewport-fit=cover');
    expect(viewportContent).not.toContain('user-scalable=no');
    expect(viewportContent).not.toContain('maximum-scale=1');

    const capableCount = await page
      .locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]')
      .count();
    expect(capableCount).toBeGreaterThanOrEqual(1);

    const statusBarStyle = await page
      .locator('meta[name="apple-mobile-web-app-status-bar-style"]')
      .getAttribute('content');
    expect(statusBarStyle).toBe('default');
  });

  test('/?tab=expense&keep=1 opens Expense tab, strips tab, and keeps keep=1', async ({ page }) => {
    await page.goto(`${BASE_URL}/?tab=expense&keep=1`);

    await expect(page.getByRole('button', { name: 'Добави разход' })).toBeVisible();
    await expect(page).toHaveURL(/\/\?keep=1$/);
  });

  test('/?scan=1 opens QR scanner modal in gesture-gated ready state without errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${BASE_URL}/?scan=1`);

    await expect(page.getByText('Готово за сканиране')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Стартирай камерата' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Избери от галерия' })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(errors).toHaveLength(0);
  });
});
