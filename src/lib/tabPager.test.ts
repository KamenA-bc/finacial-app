import { describe, it, expect } from 'vitest';
import { getTabIndex, isBlockedPagerTarget } from './tabPager';

describe('tabPager helpers', () => {
    it('maps main routes to ordered tab indexes and rejects others', () => {
        expect(getTabIndex('/')).toBe(0);
        expect(getTabIndex('/history')).toBe(1);
        expect(getTabIndex('/statistics')).toBe(2);
        expect(getTabIndex('/recap/2026')).toBe(-1);
        expect(getTabIndex('/login')).toBe(-1);
    });

    it('blocks inputs, dialogs, and data-no-tab-swipe containers while allowing normal cards', () => {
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
