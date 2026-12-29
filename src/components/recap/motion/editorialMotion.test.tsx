import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import {
    KineticNumber,
    ClipReveal,
    EditorialStagger,
    SpringBar,
    InkStamp,
} from './index';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('KineticNumber', () => {
    it('renders a normal inline span with tabular-nums, aria-label, and no flex odometer slots', () => {
        const format = (n: number) => n.toFixed(2);
        const { container } = render(
            <KineticNumber
                value={123.45}
                active={false}
                reducedMotion={false}
                format={format}
                suffix="€"
            />
        );

        const root = container.firstElementChild as HTMLElement;
        expect(root.tagName).toBe('SPAN');
        expect(root.className).toContain('tabular-nums');
        expect(root.getAttribute('aria-label')).toBe('123.45\u00A0€');
        expect(container.querySelectorAll('[data-digit]').length).toBe(0);

        const numSpan = root.firstElementChild as HTMLElement;
        expect(numSpan.getAttribute('aria-hidden')).toBe('true');
        expect(numSpan.textContent).toBe('0.00');

        const suffixSpan = root.lastElementChild as HTMLElement;
        expect(suffixSpan.getAttribute('aria-hidden')).toBe('true');
        expect(suffixSpan.textContent).toBe('€');
        expect(suffixSpan.className).toContain('text-[0.55em]');
    });

    it('renders the final value immediately with no rAF loop when reducedMotion is true', () => {
        const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
        const format = (n: number) => n.toFixed(0);
        const { container } = render(
            <KineticNumber
                value={420}
                active={true}
                reducedMotion={true}
                format={format}
                suffix="лв."
            />
        );

        const root = container.firstElementChild as HTMLElement;
        expect(root.getAttribute('aria-label')).toBe('420\u00A0лв.');
        expect(root.firstElementChild?.textContent).toBe('420');
        expect(rafSpy).not.toHaveBeenCalled();
    });

    it('animates via requestAnimationFrame and sets exact final text on completion', () => {
        let currentNow = 100;
        const callbacks: FrameRequestCallback[] = [];
        vi.spyOn(performance, 'now').mockImplementation(() => currentNow);
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
            callbacks.push(cb);
            return callbacks.length;
        });
        const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');

        const format = (n: number) => n.toFixed(0);
        const { container, unmount } = render(
            <KineticNumber
                value={1000}
                active={true}
                reducedMotion={false}
                format={format}
                delayMs={80}
                durationMs={520}
            />
        );

        const numSpan = container.firstElementChild
            ?.firstElementChild as HTMLElement;
        expect(callbacks.length).toBe(1);

        // Before delay expires
        currentNow = 140;
        callbacks.shift()?.(currentNow);
        expect(numSpan.textContent).toBe('0');

        // Midway through animation
        currentNow = 340;
        callbacks.shift()?.(currentNow);
        const midValue = Number(numSpan.textContent);
        expect(midValue).toBeGreaterThan(0);
        expect(midValue).toBeLessThan(1000);

        // At completion
        currentNow = 700;
        callbacks.shift()?.(currentNow);
        expect(numSpan.textContent).toBe('1000');

        unmount();
        expect(cancelSpy).not.toHaveBeenCalled();
    });

    it('cancels pending requestAnimationFrame on unmount', () => {
        vi.spyOn(performance, 'now').mockReturnValue(0);
        vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(99);
        const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');

        const { unmount } = render(
            <KineticNumber
                value={500}
                active={true}
                reducedMotion={false}
                format={(n) => n.toFixed(0)}
            />
        );

        unmount();
        expect(cancelSpy).toHaveBeenCalledWith(99);
    });
});

describe('ClipReveal and EditorialStagger', () => {
    it('adds Cyrillic descender padding on the outer mask wrapper', () => {
        const { container } = render(
            <ClipReveal active={true} reducedMotion={false} delayMs={90}>
                <span>Празнични разходи</span>
            </ClipReveal>
        );

        const outer = container.firstElementChild as HTMLElement;
        expect(outer.className).toContain('overflow-hidden');
        expect(outer.className).toContain('pb-[0.12em]');
        expect(outer.className).toContain('-mb-[0.12em]');

        const inner = outer.firstElementChild as HTMLElement;
        expect(inner.className).toContain('clipInnerActive');
        expect(inner.style.animationDelay).toBe('90ms');
    });

    it('renders static resting state when reducedMotion is true', () => {
        const { container } = render(
            <ClipReveal active={false} reducedMotion={true}>
                <span>Статичен ред</span>
            </ClipReveal>
        );

        const inner = container.firstElementChild
            ?.firstElementChild as HTMLElement;
        expect(inner.className).toContain('clipInnerStatic');
        expect(inner.style.animationDelay).toBe('');
    });

    it('EditorialStagger increments delays using baseDelayMs=60 and stepMs=75', () => {
        const { container } = render(
            <EditorialStagger active={true} reducedMotion={false}>
                <span>Едно</span>
                <span>Две</span>
                <span>Три</span>
            </EditorialStagger>
        );

        const nodes = Array.from(
            container.querySelectorAll<HTMLElement>('[data-delay-ms]')
        );
        expect(nodes.map((el) => el.getAttribute('data-delay-ms'))).toEqual([
            '60',
            '135',
            '210',
        ]);
    });
});

describe('SpringBar', () => {
    it('sizes vertical and horizontal bars in percentage and animates with clip-path classes', () => {
        const { container, rerender } = render(
            <SpringBar
                value={0.62}
                active={true}
                reducedMotion={false}
                orientation="vertical"
                delayMs={120}
                barClassName="rounded-t-xl bg-emerald-600"
            />
        );

        const vBar = container.firstElementChild
            ?.firstElementChild as HTMLElement;
        expect(vBar.style.height).toBe('62%');
        expect(vBar.style.transform).toBe('');
        expect(vBar.className).toContain('springBarVerticalActive');
        expect(vBar.style.animationDelay).toBe('120ms');

        rerender(
            <SpringBar
                value={1.5}
                active={true}
                reducedMotion={false}
                orientation="horizontal"
            />
        );
        const hBar = container.firstElementChild
            ?.firstElementChild as HTMLElement;
        expect(hBar.style.width).toBe('100%');
        expect(hBar.style.transform).toBe('');
        expect(hBar.className).toContain('springBarHorizontalActive');
    });

    it('clamps invalid values to 0 and renders static unclipped bar under reducedMotion', () => {
        const { container } = render(
            <SpringBar
                value={Number.NaN}
                active={false}
                reducedMotion={true}
                orientation="horizontal"
            />
        );

        const bar = container.firstElementChild
            ?.firstElementChild as HTMLElement;
        expect(bar.style.width).toBe('0%');
        expect(bar.className).toContain('springBarStatic');
    });
});

describe('InkStamp', () => {
    it('applies --stamp-rot and ink stamp animation when active', () => {
        const { container } = render(
            <InkStamp active={true} reducedMotion={false} delayMs={150}>
                <span>54%</span>
            </InkStamp>
        );

        const stamp = container.firstElementChild as HTMLElement;
        expect(stamp.className).toContain('inkStampActive');
        expect(stamp.style.getPropertyValue('--stamp-rot')).toBe('-4deg');
        expect(stamp.style.animationDelay).toBe('150ms');
    });

    it('renders instant rotated resting state when reducedMotion is true', () => {
        const { container } = render(
            <InkStamp
                active={false}
                reducedMotion={true}
                rotateDeg={-7}
            >
                <span>ТОП</span>
            </InkStamp>
        );

        const stamp = container.firstElementChild as HTMLElement;
        expect(stamp.style.transform).toBe('rotate(-7deg)');
        expect(stamp.className).not.toContain('inkStampActive');
    });
});

describe('editorialMotion.module.css contract', () => {
    it('includes prefers-reduced-motion safety, linear() springs with cubic-bezier fallback, and clip-path bars', () => {
        const cssPath = path.join(__dirname, 'editorialMotion.module.css');
        const css = fs.readFileSync(cssPath, 'utf8');

        expect(css).toContain('@media (prefers-reduced-motion: reduce)');
        expect(css).toContain('clip-path: inset(100% 0 0 0)');
        expect(css).toContain('clip-path: inset(0 100% 0 0)');
        expect(css).toContain('cubic-bezier(0.16, 1, 0.3, 1)');
        expect(css).toContain('linear(');
        expect(css).not.toContain('scaleY(');
        expect(css).not.toContain('scaleX(');
    });
});
