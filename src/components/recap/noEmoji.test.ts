import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u;

const GUARDED_DIRS = [
    path.resolve(process.cwd(), 'src/components/recap'),
    path.resolve(process.cwd(), 'src/components/story'),
    path.resolve(process.cwd(), 'src/lib/recap'),
];

function collectFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) {
        return [];
    }

    const results: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectFiles(fullPath));
        } else if (entry.isFile()) {
            results.push(fullPath);
        }
    }
    return results;
}

describe('Recap emoji ban guard', () => {
    it('contains zero Extended_Pictographic emoji characters across recap and story directories', () => {
        const files = GUARDED_DIRS.flatMap((dir) => collectFiles(dir));
        expect(files.length).toBeGreaterThan(0);

        const violations: string[] = [];
        for (const filePath of files) {
            const content = fs.readFileSync(filePath, 'utf8');
            const lines = content.split(/\r?\n/);
            lines.forEach((line, index) => {
                const match = line.match(EMOJI_PATTERN);
                if (match) {
                    const rel = path.relative(process.cwd(), filePath);
                    violations.push(`${rel}:${index + 1} (${match[0]})`);
                }
            });
        }

        expect(violations).toEqual([]);
    });
});
