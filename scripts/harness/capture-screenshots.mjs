#!/usr/bin/env node
/**
 * Lightweight Playwright visual verification helper (U-15).
 * Captures mobile (390x844) and desktop (1280x800) full-page screenshots
 * plus console/page errors and horizontal overflow checks into:
 *   <controlRoot>/harness/runtime/screenshots/<featureId>/
 * (strictly OUTSIDE harness/runtime/runs/).
 */
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from './utils.mjs';

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
];

function routeToSlug(route) {
  const cleaned = String(route || '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return cleaned || 'home';
}

export async function captureScreenshots({
  wtPath,
  controlRoot,
  featureId,
  baseUrl,
  port = 3100,
  routes = ['/'],
}) {
  const targetControlRoot = controlRoot || wtPath;
  const screenshotDir = path.join(targetControlRoot, 'harness', 'runtime', 'screenshots', featureId);
  const resolvedBaseUrl = (baseUrl || `http://localhost:${port}`).replace(/\/+$/, '');
  const normalizedRoutes = Array.isArray(routes) && routes.length > 0 ? routes : ['/'];

  let chromium;
  try {
    const pw = await import('@playwright/test');
    chromium = pw.chromium;
    if (!chromium) {
      throw new Error('Playwright chromium export unavailable');
    }
  } catch (err) {
    return {
      ok: false,
      screenshotDir,
      files: [],
      consoleErrors: [],
      overflowDetected: false,
      warning: `Playwright unavailable for screenshot capture: ${err.message}`,
    };
  }

  fs.mkdirSync(screenshotDir, { recursive: true });

  const files = [];
  const consoleErrors = [];
  let overflowDetected = false;
  let browser = null;

  try {
    try {
      browser = await chromium.launch({ headless: true });
    } catch (err) {
      return {
        ok: false,
        screenshotDir,
        files: [],
        consoleErrors: [],
        overflowDetected: false,
        warning: `Playwright browser launch failed (browsers may not be installed): ${err.message}`,
      };
    }

    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      for (const route of normalizedRoutes) {
        const normalizedRoute = route.startsWith('/') ? route : `/${route}`;
        const url = `${resolvedBaseUrl}${normalizedRoute}`;
        const slug = routeToSlug(normalizedRoute);

        const onConsole = (msg) => {
          if (msg.type() === 'error') {
            consoleErrors.push({
              viewport: vp.name,
              route: normalizedRoute,
              type: 'console',
              text: msg.text(),
            });
          }
        };
        const onPageError = (err) => {
          consoleErrors.push({
            viewport: vp.name,
            route: normalizedRoute,
            type: 'pageerror',
            text: err?.message ?? String(err),
          });
        };

        page.on('console', onConsole);
        page.on('pageerror', onPageError);

        try {
          await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
          const hasOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          );
          if (hasOverflow) {
            overflowDetected = true;
            consoleErrors.push({
              viewport: vp.name,
              route: normalizedRoute,
              type: 'layout-overflow',
              text: `Horizontal overflow detected at ${vp.width}x${vp.height}`,
            });
          }

          const filename = `${slug}-${vp.name}.png`;
          const outPath = path.join(screenshotDir, filename);
          await page.screenshot({ path: outPath, fullPage: true });
          files.push(outPath);
        } catch (err) {
          consoleErrors.push({
            viewport: vp.name,
            route: normalizedRoute,
            type: 'navigation',
            text: err?.message ?? String(err),
          });
        } finally {
          page.off('console', onConsole);
          page.off('pageerror', onPageError);
        }
      }

      await context.close();
    }

    const errorsPath = path.join(screenshotDir, 'console-errors.json');
    writeJsonAtomic(errorsPath, {
      featureId,
      baseUrl: resolvedBaseUrl,
      capturedAt: new Date().toISOString(),
      overflowDetected,
      errors: consoleErrors,
    });

    return {
      ok: true,
      screenshotDir,
      files,
      consoleErrors,
      overflowDetected,
      warning: null,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
