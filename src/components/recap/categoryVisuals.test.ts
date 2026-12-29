import { describe, it, expect } from 'vitest';
import { CHART_COLORS, EXPENSE_CATEGORIES } from '@/lib/constants';
import { CATEGORY_VISUALS, getCategoryVisual } from './categoryVisuals';

describe('CATEGORY_VISUALS', () => {
    it('covers all 14 EXPENSE_CATEGORIES with icons, light Tailwind classes, and CHART_COLORS hex values', () => {
        expect(Object.keys(CATEGORY_VISUALS)).toHaveLength(
            EXPENSE_CATEGORIES.length
        );

        EXPENSE_CATEGORIES.forEach((category, idx) => {
            const visual = CATEGORY_VISUALS[category];
            expect(visual).toBeDefined();
            expect(visual.icon).toBeDefined();
            expect(visual.squircleClass.trim().length).toBeGreaterThan(0);
            expect(visual.barClass.trim().length).toBeGreaterThan(0);
            expect(visual.squircleClass).not.toContain('dark:');
            expect(visual.barClass).not.toContain('dark:');
            expect(visual.hex).toBe(CHART_COLORS[idx]);
        });
    });

    it('getCategoryVisual falls back safely to Други for unknown or legacy DB categories', () => {
        expect(getCategoryVisual('Legacy Unknown Category')).toEqual(
            CATEGORY_VISUALS['Други']
        );
        expect(getCategoryVisual(' Eating out ')).toEqual(
            CATEGORY_VISUALS['Eating out']
        );
    });
});
