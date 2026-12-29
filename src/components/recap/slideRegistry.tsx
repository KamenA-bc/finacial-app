'use client';

import type React from 'react';
import type { RecapSlideProps, SlideKind } from '@/lib/recap';
import type { EditorialThemeName } from '@/components/recap/themes';
import { BigPictureSlide } from '@/components/recap/slides/BigPictureSlide';
import { BiggestDaySlide } from '@/components/recap/slides/BiggestDaySlide';
import { ComparisonSlide } from '@/components/recap/slides/ComparisonSlide';
import { EmptySlide } from '@/components/recap/slides/EmptySlide';
import { EuroYearSlide } from '@/components/recap/slides/EuroYearSlide';
import { HabitsSlide } from '@/components/recap/slides/HabitsSlide';
import { IntroSlide } from '@/components/recap/slides/IntroSlide';
import { PodiumSlide } from '@/components/recap/slides/PodiumSlide';
import { SummarySlide } from '@/components/recap/slides/SummarySlide';
import { TogetherSlide } from '@/components/recap/slides/TogetherSlide';
import { TopCategorySlide } from '@/components/recap/slides/TopCategorySlide';
import { YearInBarsSlide } from '@/components/recap/slides/YearInBarsSlide';

export interface SlideRegistryEntry {
  readonly component: React.ComponentType<RecapSlideProps>;
  readonly theme: EditorialThemeName;
}

export const SLIDE_REGISTRY = {
  intro: { component: IntroSlide, theme: 'paper' },
  bigPicture: { component: BigPictureSlide, theme: 'lime' },
  topCategory: { component: TopCategorySlide, theme: 'cobalt' },
  podium: { component: PodiumSlide, theme: 'paper' },
  yearInBars: { component: YearInBarsSlide, theme: 'butter' },
  biggestDay: { component: BiggestDaySlide, theme: 'coral' },
  habits: { component: HabitsSlide, theme: 'lavender' },
  together: { component: TogetherSlide, theme: 'sage' },
  comparison: { component: ComparisonSlide, theme: 'terracotta' },
  euroYear: { component: EuroYearSlide, theme: 'parchment' },
  summary: { component: SummarySlide, theme: 'paper' },
  empty: { component: EmptySlide, theme: 'paper' },
} satisfies Record<SlideKind, SlideRegistryEntry>;
