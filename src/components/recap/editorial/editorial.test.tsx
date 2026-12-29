import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { logError } from '@/lib/errorLogger';
import {
    RECAP_MEDIA,
    getCategoryReactionMedia,
    ReactionFrame,
    PaperGrain,
    TypographicSeal,
    ConicEmblem,
    MarqueeRibbon,
    ThermalReceipt,
} from './index';

vi.mock('@/lib/errorLogger', () => ({
    logError: vi.fn(),
}));

describe('recapMedia', () => {
    it('defines local self-hosted media entries with Bulgarian alt text', () => {
        const entries = Object.values(RECAP_MEDIA);
        expect(entries).toHaveLength(12);
        for (const entry of entries) {
            expect(entry.src.startsWith('/recap/media/')).toBe(true);
            expect(entry.alt.trim().length).toBeGreaterThan(0);
        }
    });

    it('maps categories to the expected reaction media', () => {
        expect(getCategoryReactionMedia('Eating out')).toBe(RECAP_MEDIA.food);
        expect(getCategoryReactionMedia('Магазини (Храна/Вода)')).toBe(RECAP_MEDIA.food);
        expect(getCategoryReactionMedia('Shopping')).toBe(RECAP_MEDIA.shopping);
        expect(getCategoryReactionMedia('Beauty')).toBe(RECAP_MEDIA.shopping);
        expect(getCategoryReactionMedia('Home')).toBe(RECAP_MEDIA.shopping);
        expect(getCategoryReactionMedia('Подаръци')).toBe(RECAP_MEDIA.shopping);
        expect(getCategoryReactionMedia('Entertainment')).toBe(RECAP_MEDIA.shopping);
        expect(getCategoryReactionMedia('Пътуване')).toBe(RECAP_MEDIA.vip);
        expect(getCategoryReactionMedia('Гориво')).toBe(RECAP_MEDIA.vip);
    });
});

describe('ReactionFrame', () => {
    beforeEach(() => {
        vi.mocked(logError).mockClear();
    });

    it('renders placeholder plate when inactive so media is not decoded', () => {
        render(
            <ReactionFrame
                src={RECAP_MEDIA.intro.src}
                alt={RECAP_MEDIA.intro.alt}
                active={false}
                reducedMotion={false}
                caption="ВЪВЕДЕНИЕ"
            />
        );
        expect(screen.getByTestId('reaction-frame-placeholder')).toBeTruthy();
        expect(screen.queryByRole('img')).toBeNull();
        expect(screen.getByText('ВЪВЕДЕНИЕ')).toBeTruthy();
    });

    it('mounts image when active with alt text and unoptimized source', () => {
        render(
            <ReactionFrame
                src={RECAP_MEDIA.win.src}
                alt={RECAP_MEDIA.win.alt}
                active={true}
                reducedMotion={true}
                aspect="square"
            />
        );
        const img = screen.getByRole('img', { name: RECAP_MEDIA.win.alt });
        expect(img.getAttribute('src')).toContain(RECAP_MEDIA.win.src);
    });

    it('logs media load failure and falls back to placeholder plate on image error', () => {
        render(
            <ReactionFrame
                src={RECAP_MEDIA.shocked.src}
                alt={RECAP_MEDIA.shocked.alt}
                active={true}
                reducedMotion={true}
            />
        );
        const img = screen.getByRole('img', { name: RECAP_MEDIA.shocked.alt });
        fireEvent.error(img);

        expect(screen.getByTestId('reaction-frame-placeholder')).toBeTruthy();
        expect(logError).toHaveBeenCalledWith(
            'recap_media_load',
            expect.any(Error),
            { src: RECAP_MEDIA.shocked.src },
            'warning'
        );
    });
});

describe('PaperGrain', () => {
    it('renders halftone dot matrix only when requested', () => {
        const { rerender } = render(<PaperGrain />);
        expect(screen.queryByTestId('paper-grain-halftone')).toBeNull();

        rerender(<PaperGrain halftone />);
        expect(screen.getByTestId('paper-grain-halftone')).toBeTruthy();
    });
});

describe('TypographicSeal', () => {
    it('generates unique path IDs across multiple seals', () => {
        const { container } = render(
            <>
                <TypographicSeal topText="АЛМАНАХ" bottomText="ИСТОРИЯ" centerText="2026" />
                <TypographicSeal topText="РЕКОРД" bottomText="ЛИЧЕН" centerText="12" spin />
            </>
        );
        const paths = Array.from(container.querySelectorAll('defs path')).map((el) =>
            el.getAttribute('id')
        );
        expect(paths).toHaveLength(4);
        expect(new Set(paths).size).toBe(4);
        expect(screen.getByText('2026')).toBeTruthy();
        expect(screen.getByText('12')).toBeTruthy();
    });

    it('disables spinning class when reducedMotion is true', () => {
        const { container } = render(
            <TypographicSeal
                topText="АЛМАНАХ"
                bottomText="ИСТОРИЯ"
                centerText="2026"
                spin
                reducedMotion
            />
        );
        const svg = container.querySelector('svg');
        expect(svg?.getAttribute('class') ?? '').toBe('');
    });
});

describe('ConicEmblem', () => {
    it('builds conic-gradient background and optional centered label', () => {
        render(
            <ConicEmblem
                categories={[
                    { hex: '#FF5A36', share: 60 },
                    { hex: '#2B4EFF', share: 40 },
                ]}
                label="#1"
            />
        );
        const disc = screen.getByTestId('conic-emblem');
        expect(disc.getAttribute('style')).toContain('conic-gradient');
        expect(screen.getByText('#1')).toBeTruthy();
    });
});

describe('MarqueeRibbon', () => {
    it('marks track static when reducedMotion is true', () => {
        render(<MarqueeRibbon text="ГОДИШЕН ОТЧЕТ" reducedMotion={true} tone="light" />);
        const track = screen.getByTestId('marquee-track');
        expect(track.getAttribute('data-reduced-motion')).toBe('true');
        expect(track.textContent).toContain('ГОДИШЕН ОТЧЕТ');
    });
});

describe('ThermalReceipt', () => {
    it('renders header, entries, ОБЩО total, footer note, and serial', () => {
        render(
            <ThermalReceipt
                headerLabel="КАСОВ БОН"
                dateLabel="15.05.2026"
                serial="RC-2026-0042"
                entries={[
                    { description: 'Кафе и закуска', formattedAmount: '12.50\u00A0€' },
                    { description: 'Вечеря', formattedAmount: '48.00\u00A0€' },
                ]}
                totalFormatted={'60.50\u00A0€'}
                footerNote="Благодарим за отчета"
            />
        );
        expect(screen.getByText('КАСОВ БОН')).toBeTruthy();
        expect(screen.getByText('15.05.2026')).toBeTruthy();
        expect(screen.getByText('Кафе и закуска')).toBeTruthy();
        expect(screen.getByText('ОБЩО')).toBeTruthy();
        expect(screen.getByText('60.50 €')).toBeTruthy();
        expect(screen.getByText('Благодарим за отчета')).toBeTruthy();
        expect(screen.getByText('RC-2026-0042')).toBeTruthy();
    });
});
