import { describe, it, expect } from 'vitest';
import {
    PAGER_CONFIG,
    clampPagerProgress,
    computeClampedTrackOffset,
    computeRollingVelocity,
    computeRubberBand,
    getTabIndex,
    isBlockedPagerTarget,
    resolveSwipeTargetTab,
} from './tabPager';

describe('tabPager physics & helpers', () => {
    describe('getTabIndex', () => {
        it('maps main routes to ordered indexes and rejects others', () => {
            expect(getTabIndex('/')).toBe(0);
            expect(getTabIndex('/history')).toBe(1);
            expect(getTabIndex('/statistics')).toBe(2);
            expect(getTabIndex('/recap/2026')).toBe(-1);
            expect(getTabIndex('/login')).toBe(-1);
        });
    });

    describe('computeRubberBand', () => {
        it('returns 0 at rest and progressive damped resistance past edges', () => {
            expect(computeRubberBand(0, 390)).toBe(0);
            const small = computeRubberBand(50, 390, 0.4);
            const large = computeRubberBand(300, 390, 0.4);
            expect(small).toBeGreaterThan(0);
            expect(small).toBeLessThan(50);
            expect(large).toBeGreaterThan(small);
            expect(large).toBeLessThan(150);
            expect(computeRubberBand(-100, 390, 0.4)).toBeCloseTo(
                -computeRubberBand(100, 390, 0.4),
                5
            );
        });
    });

    describe('computeClampedTrackOffset & clampPagerProgress', () => {
        it('tracks 1:1 inside bounds and rubber-bands outside bounds', () => {
            expect(computeClampedTrackOffset(-390, 390, 3)).toBe(-390);
            expect(computeClampedTrackOffset(100, 390, 3)).toBeGreaterThan(0);
            expect(computeClampedTrackOffset(100, 390, 3)).toBeLessThan(100);
            expect(computeClampedTrackOffset(-880, 390, 3)).toBeLessThan(-780);
            expect(computeClampedTrackOffset(-880, 390, 3)).toBeGreaterThan(-880);
        });

        it('clamps continuous bottom-tab indicator progress to [0, 2]', () => {
            expect(clampPagerProgress(50, 390, 3)).toBe(0);
            expect(clampPagerProgress(0, 390, 3)).toBe(0);
            expect(clampPagerProgress(-195, 390, 3)).toBeCloseTo(0.5, 5);
            expect(clampPagerProgress(-390, 390, 3)).toBeCloseTo(1, 5);
            expect(clampPagerProgress(-780, 390, 3)).toBeCloseTo(2, 5);
            expect(clampPagerProgress(-900, 390, 3)).toBe(2);
        });
    });

    describe('computeRollingVelocity', () => {
        it('uses only the trailing 80ms window and returns 0 when latest sample is stale (pause-and-release)', () => {
            const briskFlick = [
                { x: 200, t: 100 },
                { x: 160, t: 140 },
                { x: 120, t: 170 },
            ];
            expect(computeRollingVelocity(briskFlick, 170, 80)).toBeLessThan(-0.8);

            // Real touch drivers emit NO touchmove while a finger pauses before lift
            const pausedDragNoLiftEvent = [
                { x: 250, t: 100 },
                { x: 100, t: 200 },
            ];
            expect(computeRollingVelocity(pausedDragNoLiftEvent, 380, 80)).toBe(0);
        });
    });

    describe('resolveSwipeTargetTab', () => {
        const vw = 390;

        it('commits on slow drag past 25% viewport width', () => {
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 0,
                    tabCount: 3,
                    deltaX: -100, // 25.6%
                    velocityPxPerMs: -0.1,
                    viewportWidth: vw,
                })
            ).toBe(1);

            expect(
                resolveSwipeTargetTab({
                    currentIndex: 0,
                    tabCount: 3,
                    deltaX: -80, // 20.5%
                    velocityPxPerMs: -0.1,
                    viewportWidth: vw,
                })
            ).toBe(0);
        });

        it('commits on quick short flick (>= 24px and >= 0.4 px/ms) and clamps ±1', () => {
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 0,
                    tabCount: 3,
                    deltaX: -36,
                    velocityPxPerMs: -0.6,
                    viewportWidth: vw,
                })
            ).toBe(1);

            // Huge hard flick still advances only 1 tab (scroll-snap-stop: always)
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 0,
                    tabCount: 3,
                    deltaX: -320,
                    velocityPxPerMs: -2.0,
                    viewportWidth: vw,
                })
            ).toBe(1);

            // Micro-jitter under 24px does not switch even with high velocity
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 1,
                    tabCount: 3,
                    deltaX: -12,
                    velocityPxPerMs: -0.9,
                    viewportWidth: vw,
                })
            ).toBe(1);
        });

        it('cancels switch when user drags past threshold then flicks back (anti-reversal)', () => {
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 1,
                    tabCount: 3,
                    deltaX: -120,
                    velocityPxPerMs: PAGER_CONFIG.flickVelocityPxPerMs + 0.2,
                    viewportWidth: vw,
                })
            ).toBe(1);
        });

        it('respects first and last tab boundaries', () => {
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 0,
                    tabCount: 3,
                    deltaX: 160,
                    velocityPxPerMs: 0.8,
                    viewportWidth: vw,
                })
            ).toBe(0);
            expect(
                resolveSwipeTargetTab({
                    currentIndex: 2,
                    tabCount: 3,
                    deltaX: -160,
                    velocityPxPerMs: -0.8,
                    viewportWidth: vw,
                })
            ).toBe(2);
        });
    });

    describe('isBlockedPagerTarget', () => {
        it('blocks inputs, dialogs, and data-no-tab-swipe containers while allowing plain cards', () => {
            const input = document.createElement('input');
            const card = document.createElement('div');
            const chartWrap = document.createElement('div');
            chartWrap.setAttribute('data-no-tab-swipe', 'true');
            const childInChart = document.createElement('span');
            chartWrap.appendChild(childInChart);
            document.body.append(input, card, chartWrap);

            expect(isBlockedPagerTarget(input)).toBe(true);
            expect(isBlockedPagerTarget(childInChart)).toBe(true);
            expect(isBlockedPagerTarget(card)).toBe(false);

            input.remove();
            card.remove();
            chartWrap.remove();
        });
    });
});
