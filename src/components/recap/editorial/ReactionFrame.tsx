'use client';

import { useState } from 'react';
import Image from 'next/image';
import { logError } from '@/lib/errorLogger';

export type ReactionFrameAspect = 'wide' | 'square' | 'compact';

export interface ReactionFrameProps {
    readonly src: string;
    readonly alt: string;
    readonly active: boolean;
    readonly reducedMotion: boolean;
    readonly caption?: string;
    readonly rotate?: number;
    readonly aspect?: ReactionFrameAspect;
    readonly objectPosition?: 'center' | 'bottom' | 'top';
    readonly className?: string;
}

const ASPECT_CLASSES: Record<ReactionFrameAspect, string> = {
    wide: 'aspect-[16/10]',
    square: 'aspect-square',
    compact: 'aspect-[4/3]',
};

const POSITION_CLASSES: Record<'center' | 'bottom' | 'top', string> = {
    center: 'object-center',
    bottom: 'object-bottom',
    top: 'object-top',
};

/**
 * Editorial zine-cutout media frame. Mounts animated WebP assets only while
 * the parent slide is active so background slides never decode media.
 * Logs media load failures via PII-free logError and falls back to the paper plate.
 */
export function ReactionFrame({
    src,
    alt,
    active,
    reducedMotion,
    caption,
    rotate = -1.5,
    aspect = 'wide',
    objectPosition = 'center',
    className = '',
}: ReactionFrameProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const hasFailed = failedSrc === src;

    const transformStyle = {
        transform: `rotate(${rotate}deg)`,
    };

    const motionClass = reducedMotion
        ? ''
        : 'transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]';

    const handleMediaError = (): void => {
        setFailedSrc(src);
        logError(
            'recap_media_load',
            new Error('Failed to load recap media asset'),
            { src },
            'warning'
        );
    };

    return (
        <figure
            className={`relative overflow-hidden rounded-xl border-2 border-[#141413] bg-[#FAF8F4] shadow-[4px_4px_0_#141413] ${motionClass} ${className}`.trim()}
            style={transformStyle}
        >
            <div className={`relative w-full overflow-hidden bg-[#EAE4D7] ${ASPECT_CLASSES[aspect]}`}>
                {active && !hasFailed ? (
                    <Image
                        src={src}
                        alt={alt}
                        fill
                        unoptimized
                        loading="eager"
                        decoding="async"
                        onError={handleMediaError}
                        sizes="(max-width: 480px) 100vw, 430px"
                        className={`object-cover ${POSITION_CLASSES[objectPosition]}`}
                    />
                ) : (
                    <div
                        className="h-full w-full bg-[#EAE4D7]"
                        data-testid="reaction-frame-placeholder"
                        aria-hidden="true"
                    />
                )}
            </div>
            {caption ? (
                <figcaption className="border-t-2 border-[#141413] bg-[#141413] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#FAF8F4]">
                    {caption}
                </figcaption>
            ) : null}
        </figure>
    );
}
