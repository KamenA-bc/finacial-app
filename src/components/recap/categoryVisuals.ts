import type { IconSvgElement } from '@hugeicons/react';
import {
    ShoppingBasket01Icon,
    Restaurant01Icon,
    Fuel01Icon,
    Bus01Icon,
    Medicine02Icon,
    SparklesIcon,
    Home01Icon,
    ShoppingBag01Icon,
    Film01Icon,
    Airplane01Icon,
    Invoice01Icon,
    Briefcase01Icon,
    GiftIcon,
    MoreHorizontalIcon,
} from '@hugeicons/core-free-icons';
import { CHART_COLORS, EXPENSE_CATEGORIES } from '@/lib/constants';
import type { ExpenseCategory } from '@/types';

export interface CategoryVisual {
    readonly icon: IconSvgElement;
    readonly squircleClass: string;
    readonly barClass: string;
    readonly hex: string;
}

const colorForCategory = (category: ExpenseCategory): string => {
    const idx = EXPENSE_CATEGORIES.indexOf(category);
    return CHART_COLORS[idx >= 0 ? idx : CHART_COLORS.length - 1];
};

/**
 * Single visual mapping shared across recap slides for all 14 expense categories.
 * Icons and Tailwind classes match SpendingHabits.tsx; hex values track CHART_COLORS
 * in EXPENSE_CATEGORIES order.
 */
export const CATEGORY_VISUALS: Record<ExpenseCategory, CategoryVisual> = {
    'Магазини (Храна/Вода)': {
        icon: ShoppingBasket01Icon,
        squircleClass: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
        barClass: 'bg-emerald-500',
        hex: colorForCategory('Магазини (Храна/Вода)'),
    },
    'Eating out': {
        icon: Restaurant01Icon,
        squircleClass: 'bg-rose-50 text-rose-500 border-rose-200/70',
        barClass: 'bg-rose-500',
        hex: colorForCategory('Eating out'),
    },
    'Гориво': {
        icon: Fuel01Icon,
        squircleClass: 'bg-orange-50 text-orange-500 border-orange-200/70',
        barClass: 'bg-orange-500',
        hex: colorForCategory('Гориво'),
    },
    'Градски транспорт': {
        icon: Bus01Icon,
        squircleClass: 'bg-blue-50 text-blue-500 border-blue-200/70',
        barClass: 'bg-blue-500',
        hex: colorForCategory('Градски транспорт'),
    },
    'Health/Аптека': {
        icon: Medicine02Icon,
        squircleClass: 'bg-pink-50 text-pink-500 border-pink-200/70',
        barClass: 'bg-pink-500',
        hex: colorForCategory('Health/Аптека'),
    },
    'Beauty': {
        icon: SparklesIcon,
        squircleClass: 'bg-purple-50 text-purple-500 border-purple-200/70',
        barClass: 'bg-purple-500',
        hex: colorForCategory('Beauty'),
    },
    'Home': {
        icon: Home01Icon,
        squircleClass: 'bg-indigo-50 text-indigo-500 border-indigo-200/70',
        barClass: 'bg-indigo-500',
        hex: colorForCategory('Home'),
    },
    'Shopping': {
        icon: ShoppingBag01Icon,
        squircleClass: 'bg-violet-50 text-violet-500 border-violet-200/70',
        barClass: 'bg-violet-500',
        hex: colorForCategory('Shopping'),
    },
    'Entertainment': {
        icon: Film01Icon,
        squircleClass: 'bg-amber-50 text-amber-500 border-amber-200/70',
        barClass: 'bg-amber-500',
        hex: colorForCategory('Entertainment'),
    },
    'Пътуване': {
        icon: Airplane01Icon,
        squircleClass: 'bg-cyan-50 text-cyan-500 border-cyan-200/70',
        barClass: 'bg-cyan-500',
        hex: colorForCategory('Пътуване'),
    },
    'Сметки/Разходи': {
        icon: Invoice01Icon,
        squircleClass: 'bg-red-50 text-red-500 border-red-200/70',
        barClass: 'bg-red-500',
        hex: colorForCategory('Сметки/Разходи'),
    },
    'Фирмени разходи': {
        icon: Briefcase01Icon,
        squircleClass: 'bg-indigo-50 text-indigo-500 border-indigo-200/70',
        barClass: 'bg-indigo-500',
        hex: colorForCategory('Фирмени разходи'),
    },
    'Подаръци': {
        icon: GiftIcon,
        squircleClass: 'bg-teal-50 text-teal-500 border-teal-200/70',
        barClass: 'bg-teal-500',
        hex: colorForCategory('Подаръци'),
    },
    'Други': {
        icon: MoreHorizontalIcon,
        squircleClass: 'bg-stone-100 text-stone-600 border-stone-200/70',
        barClass: 'bg-stone-400',
        hex: colorForCategory('Други'),
    },
};

/**
 * Safely resolves visual tokens for any category string (including legacy or
 * unexpected DB values), falling back to 'Други' instead of throwing.
 */
export function getCategoryVisual(category: string): CategoryVisual {
    const exact = CATEGORY_VISUALS[category as ExpenseCategory];
    if (exact) return exact;
    const trimmed = CATEGORY_VISUALS[category.trim() as ExpenseCategory];
    return trimmed ?? CATEGORY_VISUALS['Други'];
}
