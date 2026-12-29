import React from 'react';
import styles from './editorialMotion.module.css';

export interface InkStampProps {
    active: boolean;
    reducedMotion: boolean;
    delayMs?: number;
    rotateDeg?: number;
    children: React.ReactNode;
    className?: string;
}

/**
 * Editorial ink-stamp entrance animating scale + rotation + opacity with a
 * subtle spring overshoot. Snaps straight to the resting angle when
 * reducedMotion is enabled.
 */
export function InkStamp({
    active,
    reducedMotion,
    delayMs = 0,
    rotateDeg = -4,
    children,
    className = '',
}: InkStampProps): React.ReactElement {
    if (reducedMotion) {
        return (
            <div
                className={className || undefined}
                style={{ transform: `rotate(${rotateDeg}deg)` }}
                data-rotate-deg={rotateDeg}
            >
                {children}
            </div>
        );
    }

    const animClass = active ? styles.inkStampActive : styles.inkStampHidden;
    const style = {
        '--stamp-rot': `${rotateDeg}deg`,
        ...(active ? { animationDelay: `${delayMs}ms` } : {}),
    } as React.CSSProperties;

    return (
        <div
            className={`${animClass} ${className}`.trim()}
            style={style}
            data-delay-ms={delayMs}
            data-rotate-deg={rotateDeg}
        >
            {children}
        </div>
    );
}
