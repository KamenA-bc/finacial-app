import { describe, expect, it } from 'vitest';
import manifest from './manifest';

const SOLID_HEX_RE = /^#[0-9a-fA-F]{6}$/;

describe('Web App Manifest', () => {
  it('returns a valid Level 1 standalone Bulgarian manifest with solid light colors', () => {
    const data = manifest();

    expect(data.id).toBe('/');
    expect(data.name).toBe('Finance Tracker – Лични финанси');
    expect(data.short_name).toBe('Финанси');
    expect(data.lang).toBe('bg');
    expect(data.start_url).toBe('/');
    expect(data.scope).toBe('/');
    expect(data.display).toBe('standalone');
    expect(data.orientation).toBe('portrait');
    expect(data.prefer_related_applications).toBe(false);
    expect(data.background_color).toMatch(SOLID_HEX_RE);
    expect(data.theme_color).toMatch(SOLID_HEX_RE);
    expect(data.background_color).toBe('#faf9f7');
    expect(data.theme_color).toBe('#faf9f7');
    expect(data.categories).toEqual(['finance', 'productivity']);
  });

  it('declares 192, 512 any, maskable, and monochrome PNG icons', () => {
    const data = manifest();
    expect(data.icons).toEqual([
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-512-monochrome.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
    ]);
  });

  it('declares safe same-origin Bulgarian Android shortcuts', () => {
    const data = manifest();
    expect(data.shortcuts).toHaveLength(2);
    expect(data.shortcuts?.[0]).toMatchObject({
      name: 'Добави разход',
      short_name: 'Разход',
      url: '/?tab=expense',
    });
    expect(data.shortcuts?.[1]).toMatchObject({
      name: 'Сканирай касова бележка',
      short_name: 'Сканирай',
      url: '/?scan=1',
    });
    for (const shortcut of data.shortcuts ?? []) {
      expect(shortcut.url.startsWith('/')).toBe(true);
      expect(shortcut.icons?.[0]?.sizes).toBe('96x96');
      expect(shortcut.icons?.[0]?.type).toBe('image/png');
    }
  });

  it('contains no email addresses, URLs, or PII', () => {
    const serialized = JSON.stringify(manifest());
    expect(serialized).not.toMatch(/https?:\/\//i);
    expect(serialized).not.toContain('@');
  });
});
