import React from 'react';
import styles from './editorialMotion.module.css';

export interface SpringBarProps {
    value: number;
    active: boolean;
    reducedMotion: boolean;
    orientation: 'vertical' | 'horizontal';
    delayMs?: number;
    className?: string;
    trackClassName?: string;
    barClassName?: string;
    children?: React.ReactNode;
}

/**
 * Full-size rounded bar revealed via CSS clip-path inset() with spring easing.
 * Avoids scaleY/scaleX distortion so border-radius stays crisp at any value.
 */
export function SpringBar({
    value,
    active,
    reducedMotion,
    orientation,
    delayMs = 0,
    className = '',
    trackClassName = '',
    barClassName = '',
    children,
}: SpringBarProps): React.ReactElement {
    const safeValue = Number.isFinite(value)
        ? Math.min(1, Math.max(0, value))
        : 0;
    const clampedPct = safeValue * 100;

    const isVertical = orientation === 'vertical';
    const sizeStyle: React.CSSProperties = isVertical
        ? {
              height: `${clampedPct}%`,
              width: '100%',
              bottom: 0,
              left: 0,
          }
        : {
              width: `${clampedPct}%`,
              height: '100%',
              top: 0,
              left: 0,
          };

    const motionClass = reducedMotion
        ? styles.springBarStatic
        : active
          ? isVertical
              ? styles.springBarVerticalActive
              : styles.springBarHorizontalActive
          : isVertical
            ? styles.springBarVerticalHidden
            : styles.springBarHorizontalHidden;

    const trackClasses = `relative overflow-hidden ${trackClassName} ${className}`.trim();
    const barClasses = `absolute ${motionClass} ${barClassName}`.trim();

    return (
        <div className={trackClasses} data-orientation={orientation}>
            <div
                className={barClasses}
                style={{
                    ...sizeStyle,
                    ...(active && !reducedMotion && delayMs > 0
                        ? { animationDelay: `${delayMs}ms` }
                        : {}),
                }}
                data-value={safeValue}
                data-pct={clampedPct}
            >
                {children}
            </div>
        </div>
    );
}
