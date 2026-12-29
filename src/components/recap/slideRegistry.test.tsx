import { describe, expect, it } from 'vitest';
import type { SlideKind } from '@/lib/recap';
import { EDITORIAL_THEMES, type EditorialThemeName } from '@/components/recap/themes';
import { SLIDE_REGISTRY } from './slideRegistry';

const ALL_SLIDE_KINDS: readonly SlideKind[] = [
  'intro',
  'bigPicture',
  'topCategory',
  'podium',
  'yearInBars',
  'biggestDay',
  'habits',
  'together',
  'comparison',
  'euroYear',
  'summary',
  'empty',
];

const EXPECTED_THEMES: Record<SlideKind, EditorialThemeName> = {
  intro: 'paper',
  bigPicture: 'lime',
  topCategory: 'cobalt',
  podium: 'paper',
  yearInBars: 'butter',
  biggestDay: 'coral',
  habits: 'lavender',
  together: 'sage',
  comparison: 'terracotta',
  euroYear: 'parchment',
  summary: 'paper',
  empty: 'paper',
};

describe('SLIDE_REGISTRY', () => {
  it('registers a component and valid EDITORIAL_THEMES entry for every SlideKind', () => {
    expect(Object.keys(SLIDE_REGISTRY).sort()).toEqual(
      [...ALL_SLIDE_KINDS].sort(),
    );

    for (const kind of ALL_SLIDE_KINDS) {
      const entry = SLIDE_REGISTRY[kind];
      expect(entry).toBeDefined();
      expect(typeof entry.component).toBe('function');
      expect(entry.theme in EDITORIAL_THEMES).toBe(true);
      expect(entry.theme).toBe(EXPECTED_THEMES[kind]);
    }
  });
});
