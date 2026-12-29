'use client';

import React, { useEffect, useRef } from 'react';

export interface KineticNumberProps {
    value: number;
    active: boolean;
    reducedMotion: boolean;
    format: (n: number) => string;
    suffix?: string;
    suffixClassName?: string;
    durationMs?: number;
    delayMs?: number;
    className?: string;
}

const DEFAULT_DURATION_MS = 520;
const DEFAULT_DELAY_MS = 80;
const DEFAULT_SUFFIX_CLASS = 'text-[0.55em] font-bold ml-[0.18em]';

/**
 * Normal inline tabular-nums counter driven by requestAnimationFrame with
 * expo-out easing. Mutates textContent directly so digits animate at 60fps
 * with zero React re-renders per frame and perfect typographic baseline
 * alignment with currency suffixes.
 */
export function KineticNumber({
    value,
    active,
    reducedMotion,
    format,
    suffix,
    suffixClassName = DEFAULT_SUFFIX_CLASS,
    durationMs = DEFAULT_DURATION_MS,
    delayMs = DEFAULT_DELAY_MS,
    className = '',
}: KineticNumberProps): React.ReactElement {
    const numRef = useRef<HTMLSpanElement>(null);
    const formatRef = useRef(format);

    const formattedFinal = format(value);
    const fullFinalText = suffix
        ? `${formattedFinal}\u00A0${suffix}`
        : formattedFinal;
    const initialText = reducedMotion ? formattedFinal : format(0);

    useEffect(() => {
        formatRef.current = format;
    }, [format]);

    useEffect(() => {
        const el = numRef.current;
        if (!el) return;

        if (reducedMotion) {
            el.textContent = formatRef.current(value);
            return;
        }

        if (!active) {
            el.textContent = formatRef.current(0);
            return;
        }

        if (durationMs <= 0) {
            el.textContent = formatRef.current(value);
            return;
        }

        let rafId: number | null = null;
        const origin = performance.now();

        const tick = (now: number) => {
            const target = numRef.current;
            if (!target) return;

            const elapsed = now - origin;
            if (elapsed < delayMs) {
                target.textContent = formatRef.current(0);
                rafId = window.requestAnimationFrame(tick);
                return;
            }

            const progress = Math.min(1, (elapsed - delayMs) / durationMs);
            if (progress >= 1) {
                target.textContent = formatRef.current(value);
                rafId = null;
                return;
            }

            const eased = 1 - Math.pow(2, -10 * progress);
            target.textContent = formatRef.current(value * eased);
            rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);

        return () => {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
        };
    }, [active, reducedMotion, value, durationMs, delayMs]);

    return (
        <span
            className={`tabular-nums ${className}`.trim()}
            aria-label={fullFinalText}
        >
            <span ref={numRef} aria-hidden="true">
                {initialText}
            </span>
            {suffix ? (
                <span aria-hidden="true" className={suffixClassName}>
                    {suffix}
                </span>
            ) : null}
        </span>
    );
}
