'use client';

import React from 'react';

export interface StoryProgressProps {
  count: number;
  currentIndex: number;
  progress: number;
  inkTone?: 'dark' | 'light';
  className?: string;
}

export function StoryProgress({
  count,
  currentIndex,
  progress,
  inkTone = 'dark',
  className = '',
}: StoryProgressProps) {
  if (count <= 0) return null;

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const isLightInk = inkTone === 'light';
  const trackClassName = isLightInk ? 'bg-[#FAF8F4]/25' : 'bg-[#141413]/20';
  const fillClassName = isLightInk ? 'bg-[#FAF8F4]' : 'bg-[#141413]';

  return (
    <div
      className={`flex w-full items-center gap-1.5 ${className}`}
      aria-hidden="true"
      data-testid="story-progress"
      data-ink-tone={inkTone}
    >
      {Array.from({ length: count }, (_, segmentIndex) => {
        const isPast = segmentIndex < currentIndex;
        const isCurrent = segmentIndex === currentIndex;
        const scaleX = isPast ? 1 : isCurrent ? clampedProgress : 0;
        const state = isPast ? 'complete' : isCurrent ? 'active' : 'upcoming';

        return (
          <div
            key={segmentIndex}
            data-testid="story-progress-segment"
            data-segment-state={state}
            className={`relative h-[3px] flex-1 overflow-hidden rounded-full transition-colors duration-200 ${trackClassName}`}
          >
            <div
              data-testid="story-progress-fill"
              className={`h-full w-full rounded-full origin-left transition-colors duration-200 ${fillClassName} ${
                isCurrent ? 'will-change-transform' : ''
              }`}
              style={{
                transform: `scaleX(${scaleX})`,
                transformOrigin: 'left',
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
