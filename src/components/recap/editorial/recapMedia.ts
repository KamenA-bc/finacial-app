import type { ExpenseCategory } from '@/types';

export interface RecapMediaAsset {
    readonly src: string;
    readonly alt: string;
}

export type RecapMediaKey =
    | 'intro'
    | 'win'
    | 'broke'
    | 'food'
    | 'shopping'
    | 'vip'
    | 'shocked'
    | 'habits'
    | 'together'
    | 'thisIsFine'
    | 'micDrop'
    | 'euro2026';

export const RECAP_MEDIA: Record<RecapMediaKey, RecapMediaAsset> = {
    intro: {
        src: '/recap/media/intro-briefcase.webp',
        alt: 'Реакция с отваряне на куфарче за началото на годишния отчет',
    },
    win: {
        src: '/recap/media/win-krabs.webp',
        alt: 'Доволен персонаж, броящ банкноти след добър финансов резултат',
    },
    broke: {
        src: '/recap/media/broke-travolta.webp',
        alt: 'Озадачен персонаж, оглеждащ се за изчезналия бюджет',
    },
    food: {
        src: '/recap/media/food-chefs-kiss.webp',
        alt: 'Жест за одобрение на вкусното кулинарно перо в бюджета',
    },
    shopping: {
        src: '/recap/media/shop-card-slam.webp',
        alt: 'Енергично плащане с банкова карта при пазаруване',
    },
    vip: {
        src: '/recap/media/vip-strut.webp',
        alt: 'Уверена походка за водещата категория разходи',
    },
    shocked: {
        src: '/recap/media/shocked-receipt.webp',
        alt: 'Изненадан поглед при вида на най-голямата касова бележка',
    },
    habits: {
        src: '/recap/media/habits-coffee.webp',
        alt: 'Спокоен момент с кафе за повтарящите се ежедневни навици',
    },
    together: {
        src: '/recap/media/together-highfive.webp',
        alt: 'Радостно поздравление за споделените разходи и доходи',
    },
    thisIsFine: {
        src: '/recap/media/yoy-this-is-fine.webp',
        alt: 'Спокоен герой сред пламъци като ирония за по-високите разходи',
    },
    micDrop: {
        src: '/recap/media/yoy-mic-drop.webp',
        alt: 'Триумфално спускане на микрофона след силен финансов завършек',
    },
    euro2026: {
        src: '/recap/media/euro-2026.png',
        alt: 'Редакционна илюстрация за преминаването към еврото през 2026',
    },
};

export function getCategoryReactionMedia(category: ExpenseCategory): RecapMediaAsset {
    switch (category) {
        case 'Eating out':
        case 'Магазини (Храна/Вода)':
            return RECAP_MEDIA.food;
        case 'Shopping':
        case 'Beauty':
        case 'Home':
        case 'Подаръци':
        case 'Entertainment':
            return RECAP_MEDIA.shopping;
        default:
            return RECAP_MEDIA.vip;
    }
}
