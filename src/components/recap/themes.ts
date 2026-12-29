export type EditorialThemeName =
    | 'paper'
    | 'lime'
    | 'cobalt'
    | 'butter'
    | 'coral'
    | 'lavender'
    | 'sage'
    | 'terracotta'
    | 'parchment';

export interface EditorialThemeTokens {
    readonly bg: string;
    readonly ink: string;
    readonly muted: string;
    readonly accentBg: string;
    readonly accentText: string;
    readonly rule: string;
    readonly inkTone: 'dark' | 'light';
    readonly hex: {
        readonly bg: string;
        readonly ink: string;
        readonly accent: string;
    };
}

export const EDITORIAL_THEME_NAMES: readonly EditorialThemeName[] = [
    'paper',
    'lime',
    'cobalt',
    'butter',
    'coral',
    'lavender',
    'sage',
    'terracotta',
    'parchment',
] as const;

/**
 * Full-bleed v2 editorial palettes for the recap story.
 * Explicit hex-backed Tailwind tokens only (no dark variants).
 */
export const EDITORIAL_THEMES: Record<EditorialThemeName, EditorialThemeTokens> = {
    paper: {
        bg: 'bg-[#F6F2EA]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/65',
        accentBg: 'bg-[#FF5A36]',
        accentText: 'text-[#FF5A36]',
        rule: 'border-[#141413]/15',
        inkTone: 'dark',
        hex: { bg: '#F6F2EA', ink: '#141413', accent: '#FF5A36' },
    },
    lime: {
        bg: 'bg-[#D7F970]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/70',
        accentBg: 'bg-[#153B2B]',
        accentText: 'text-[#153B2B]',
        rule: 'border-[#141413]/18',
        inkTone: 'dark',
        hex: { bg: '#D7F970', ink: '#141413', accent: '#153B2B' },
    },
    cobalt: {
        bg: 'bg-[#2B4EFF]',
        ink: 'text-[#FAF8F4]',
        muted: 'text-[#FAF8F4]/78',
        accentBg: 'bg-[#FFE066]',
        accentText: 'text-[#FFE066]',
        rule: 'border-[#FAF8F4]/22',
        inkTone: 'light',
        hex: { bg: '#2B4EFF', ink: '#FAF8F4', accent: '#FFE066' },
    },
    butter: {
        bg: 'bg-[#FFE066]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/70',
        accentBg: 'bg-[#2B4EFF]',
        accentText: 'text-[#2B4EFF]',
        rule: 'border-[#141413]/18',
        inkTone: 'dark',
        hex: { bg: '#FFE066', ink: '#141413', accent: '#2B4EFF' },
    },
    coral: {
        bg: 'bg-[#FF5A36]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/75',
        accentBg: 'bg-[#FAF7F0]',
        accentText: 'text-[#FAF7F0]',
        rule: 'border-[#141413]/20',
        inkTone: 'dark',
        hex: { bg: '#FF5A36', ink: '#141413', accent: '#FAF7F0' },
    },
    lavender: {
        bg: 'bg-[#C9B2FF]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/70',
        accentBg: 'bg-[#D7F970]',
        accentText: 'text-[#141413]',
        rule: 'border-[#141413]/18',
        inkTone: 'dark',
        hex: { bg: '#C9B2FF', ink: '#141413', accent: '#D7F970' },
    },
    sage: {
        bg: 'bg-[#B9E5C9]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/70',
        accentBg: 'bg-[#153B2B]',
        accentText: 'text-[#153B2B]',
        rule: 'border-[#141413]/18',
        inkTone: 'dark',
        hex: { bg: '#B9E5C9', ink: '#141413', accent: '#153B2B' },
    },
    terracotta: {
        bg: 'bg-[#F4B69C]',
        ink: 'text-[#141413]',
        muted: 'text-[#141413]/72',
        accentBg: 'bg-[#141413]',
        accentText: 'text-[#141413]',
        rule: 'border-[#141413]/18',
        inkTone: 'dark',
        hex: { bg: '#F4B69C', ink: '#141413', accent: '#141413' },
    },
    parchment: {
        bg: 'bg-[#EFE9DC]',
        ink: 'text-[#162C22]',
        muted: 'text-[#162C22]/70',
        accentBg: 'bg-[#9A6B16]',
        accentText: 'text-[#9A6B16]',
        rule: 'border-[#162C22]/18',
        inkTone: 'dark',
        hex: { bg: '#EFE9DC', ink: '#162C22', accent: '#9A6B16' },
    },
};
