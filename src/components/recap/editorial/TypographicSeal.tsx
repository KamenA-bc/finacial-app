'use client';

import { useId } from 'react';
import styles from './editorial.module.css';

export interface TypographicSealProps {
    readonly topText: string;
    readonly bottomText: string;
    readonly centerText: string;
    readonly size?: number;
    readonly strokeColor?: string;
    readonly accentColor?: string;
    readonly rotate?: number;
    readonly spin?: boolean;
    readonly reducedMotion?: boolean;
    readonly className?: string;
}

/**
 * Precision circular stamp seal with concentric hairline rings and upright
 * top/bottom circular textPath arcs. Uses useId() so multiple seals never collide.
 */
export function TypographicSeal({
    topText,
    bottomText,
    centerText,
    size = 132,
    strokeColor = '#141413',
    accentColor = '#FF5A36',
    rotate = 0,
    spin = false,
    reducedMotion = false,
    className = '',
}: TypographicSealProps) {
    const rawId = useId().replace(/:/g, '');
    const topArcId = `seal-top-${rawId}`;
    const bottomArcId = `seal-bottom-${rawId}`;
    const shouldSpin = spin && !reducedMotion;

    return (
        <div
            className={`inline-flex shrink-0 items-center justify-center ${className}`.trim()}
            style={{
                width: size,
                height: size,
                transform: `rotate(${rotate}deg)`,
            }}
        >
            <svg
                viewBox="0 0 180 180"
                width={size}
                height={size}
                className={shouldSpin ? styles.sealSpin : undefined}
                role="img"
                aria-label={`${topText} ${centerText} ${bottomText}`.trim()}
            >
                <defs>
                    <path id={topArcId} d="M 28,90 A 62,62 0 1,1 152,90" />
                    <path id={bottomArcId} d="M 28,90 A 62,62 0 0,0 152,90" />
                </defs>

                <circle
                    cx="90"
                    cy="90"
                    r="84"
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.5"
                />
                <circle
                    cx="90"
                    cy="90"
                    r="76"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth="1.5"
                />
                <circle
                    cx="90"
                    cy="90"
                    r="48"
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="1"
                    strokeDasharray="3 4"
                />

                <text
                    fill={strokeColor}
                    fontSize="10"
                    fontWeight="700"
                    className="font-mono uppercase"
                    letterSpacing="0.22em"
                >
                    <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
                        {topText.toUpperCase()}
                    </textPath>
                </text>

                <text
                    fill={strokeColor}
                    fontSize="10"
                    fontWeight="700"
                    className="font-mono uppercase"
                    letterSpacing="0.22em"
                >
                    <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
                        {bottomText.toUpperCase()}
                    </textPath>
                </text>

                <text
                    x="90"
                    y="90"
                    fill={strokeColor}
                    fontSize="26"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="tabular-nums"
                >
                    {centerText}
                </text>
            </svg>
        </div>
    );
}
