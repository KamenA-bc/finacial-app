import { describe, it, expect } from 'vitest';
import {
    EDITORIAL_THEMES,
    EDITORIAL_THEME_NAMES,
    type EditorialThemeName,
} from './themes';

describe('EDITORIAL_THEMES', () => {
    it('defines all nine full-bleed editorial palettes', () => {
        const expected: EditorialThemeName[] = [
            'paper',
            'lime',
            'cobalt',
            'butter',
            'coral',
            'lavender',
            'sage',
            'terracotta',
            'parchment',
        ];
        expect(Object.keys(EDITORIAL_THEMES).sort()).toEqual([...expected].sort());
        expect(EDITORIAL_THEME_NAMES).toEqual(expected);
    });

    it('provides complete light-only tokens, valid hex values, and cobalt as the sole light-ink palette', () => {
        const hexPattern = /^#[0-9A-Fa-f]{6}$/;

        for (const name of EDITORIAL_THEME_NAMES) {
            const theme = EDITORIAL_THEMES[name];
            const classTokens = [
                theme.bg,
                theme.ink,
                theme.muted,
                theme.accentBg,
                theme.accentText,
                theme.rule,
            ];

            for (const token of classTokens) {
                expect(token.trim().length).toBeGreaterThan(0);
                expect(token).not.toContain('dark:');
            }

            expect(theme.hex.bg).toMatch(hexPattern);
            expect(theme.hex.ink).toMatch(hexPattern);
            expect(theme.hex.accent).toMatch(hexPattern);
            expect(theme.inkTone).toBe(name === 'cobalt' ? 'light' : 'dark');
        }
    });
});
