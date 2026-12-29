/**
 * Generates lossless PWA PNG icon assets from the vector SVGs in docs/pwa-installable/icons/
 * using already-installed @playwright/test Chromium (zero new npm dependencies, zero sharp).
 *
 * Usage (run from repo root on branch feat/pwa-installable):
 *   node docs/pwa-installable/icons/generate-pwa-icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const SRC_DIR = path.resolve(import.meta.dirname);
const REPO_ROOT = path.resolve(SRC_DIR, '../../..');

const TARGETS = [
  { svg: 'icon-master.svg', out: 'public/icons/icon-192.png', size: 192, bg: '#064E3B', omitBg: false, maxKB: 15 },
  { svg: 'icon-master.svg', out: 'public/icons/icon-512.png', size: 512, bg: '#064E3B', omitBg: false, maxKB: 60 },
  { svg: 'icon-maskable.svg', out: 'public/icons/icon-512-maskable.png', size: 512, bg: '#064E3B', omitBg: false, maxKB: 60 },
  { svg: 'icon-monochrome.svg', out: 'public/icons/icon-512-monochrome.png', size: 512, bg: 'transparent', omitBg: true, maxKB: 40 },
  { svg: 'shortcut-add.svg', out: 'public/icons/shortcut-add-96.png', size: 96, bg: 'transparent', omitBg: true, maxKB: 6 },
  { svg: 'shortcut-scan.svg', out: 'public/icons/shortcut-scan-96.png', size: 96, bg: 'transparent', omitBg: true, maxKB: 6 },
  { svg: 'icon-master.svg', out: 'src/app/apple-icon.png', size: 180, bg: '#064E3B', omitBg: false, maxKB: 15 },
  { svg: 'icon-master.svg', out: 'src/app/icon.png', size: 192, bg: '#064E3B', omitBg: false, maxKB: 15 },
];

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const target of TARGETS) {
      const svgContent = fs.readFileSync(path.join(SRC_DIR, target.svg), 'utf8');
      const outPath = path.join(REPO_ROOT, target.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });

      await page.setViewportSize({ width: target.size, height: target.size });
      await page.setContent(
        `<!doctype html><html><body style="margin:0;padding:0;overflow:hidden;background:${target.bg}">` +
          `<div style="width:${target.size}px;height:${target.size}px;display:flex">` +
          svgContent.replace(
            /<svg([^>]*)>/,
            `<svg$1 style="width:${target.size}px;height:${target.size}px;display:block">`
          ) +
          `</div></body></html>`
      );
      await page.screenshot({
        path: outPath,
        type: 'png',
        omitBackground: target.omitBg,
      });

      const bytes = fs.statSync(outPath).size;
      const kb = (bytes / 1024).toFixed(1);
      const status = bytes <= target.maxKB * 1024 ? 'OK' : `WARN (> ${target.maxKB} KB)`;
      console.log(`${status.padEnd(16)} ${target.out} (${target.size}x${target.size}, ${kb} KB)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
