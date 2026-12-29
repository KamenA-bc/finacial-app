import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const REPO_ROOT = process.cwd();

interface IconSpec {
  relPath: string;
  width: number;
  height: number;
  maxKB: number;
  mustBeOpaque: boolean;
  expectedColorType?: number;
}

const ICON_SPECS: IconSpec[] = [
  { relPath: 'public/icons/icon-192.png', width: 192, height: 192, maxKB: 30, mustBeOpaque: true, expectedColorType: 2 },
  { relPath: 'public/icons/icon-512.png', width: 512, height: 512, maxKB: 150, mustBeOpaque: true, expectedColorType: 2 },
  { relPath: 'public/icons/icon-512-maskable.png', width: 512, height: 512, maxKB: 150, mustBeOpaque: true, expectedColorType: 2 },
  { relPath: 'public/icons/icon-512-monochrome.png', width: 512, height: 512, maxKB: 40, mustBeOpaque: false, expectedColorType: 6 },
  { relPath: 'public/icons/shortcut-add-96.png', width: 96, height: 96, maxKB: 6, mustBeOpaque: false },
  { relPath: 'public/icons/shortcut-scan-96.png', width: 96, height: 96, maxKB: 6, mustBeOpaque: false },
  { relPath: 'src/app/apple-icon.png', width: 180, height: 180, maxKB: 25, mustBeOpaque: true, expectedColorType: 2 },
  { relPath: 'src/app/icon.png', width: 192, height: 192, maxKB: 30, mustBeOpaque: true, expectedColorType: 2 },
];

function parsePngChunks(buf: Buffer): string[] {
  const chunks: string[] = [];
  let offset = 8; // skip 8-byte PNG signature
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    chunks.push(type);
    offset += 12 + length; // length (4) + type (4) + data (length) + crc (4)
    if (type === 'IEND') break;
  }
  return chunks;
}

describe('PWA PNG icon integrity', () => {
  for (const spec of ICON_SPECS) {
    it(`${spec.relPath} meets PNG magic bytes, dimensions, opacity, and size budget`, () => {
      const fullPath = path.join(REPO_ROOT, spec.relPath);
      expect(fs.existsSync(fullPath), `Missing icon file: ${spec.relPath}`).toBe(true);

      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(24);
      expect(buf.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);

      const chunks = parsePngChunks(buf);
      expect(chunks[0]).toBe('IHDR');
      expect(chunks).toContain('IDAT');
      expect(chunks[chunks.length - 1]).toBe('IEND');

      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      const colorType = buf[25];

      expect(width).toBe(spec.width);
      expect(height).toBe(spec.height);

      if (spec.expectedColorType !== undefined) {
        expect(colorType).toBe(spec.expectedColorType);
      }

      if (spec.mustBeOpaque) {
        expect(colorType).toBe(2);
        expect(chunks).not.toContain('tRNS');
      }

      expect(buf.length).toBeLessThanOrEqual(spec.maxKB * 1024);
    });
  }

  it('keeps legacy favicon.ico intact and keeps source SVGs outside public/', () => {
    expect(fs.existsSync(path.join(REPO_ROOT, 'src/app/favicon.ico'))).toBe(true);
    const publicIconsDir = path.join(REPO_ROOT, 'public/icons');
    const files = fs.readdirSync(publicIconsDir);
    expect(files.some((f) => f.endsWith('.svg'))).toBe(false);
  });
});
