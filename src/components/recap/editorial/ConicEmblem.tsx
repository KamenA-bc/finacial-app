export interface ConicEmblemSlice {
    readonly hex: string;
    readonly share: number;
}

export interface ConicEmblemProps {
    readonly categories: readonly ConicEmblemSlice[];
    readonly size?: number;
    readonly label?: string;
    readonly className?: string;
}

function buildConicGradient(categories: readonly ConicEmblemSlice[]): string {
    const positive = categories.filter((c) => c.share > 0);
    const total = positive.reduce((sum, c) => sum + c.share, 0);

    if (positive.length === 0 || total <= 0) {
        return 'conic-gradient(#EAE4D7 0deg 360deg)';
    }

    let cursor = 0;
    const stops = positive.map((slice, index) => {
        const start = cursor;
        const end =
            index === positive.length - 1
                ? 360
                : Math.min(360, cursor + (slice.share / total) * 360);
        cursor = end;
        return `${slice.hex} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`;
    });

    return `conic-gradient(${stops.join(', ')})`;
}

/**
 * Data-driven generative proportion disc built with pure CSS conic-gradient,
 * crisp ink border, Swiss crosshair reticle overlay, and optional center label.
 */
export function ConicEmblem({
    categories,
    size = 112,
    label,
    className = '',
}: ConicEmblemProps) {
    const backgroundImage = buildConicGradient(categories);

    return (
        <div
            className={`relative inline-flex shrink-0 items-center justify-center rounded-full border-2 border-[#141413] ${className}`.trim()}
            style={{ width: size, height: size, backgroundImage }}
            data-testid="conic-emblem"
        >
            <svg
                viewBox="0 0 100 100"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
            >
                <line
                    x1="50"
                    y1="0"
                    x2="50"
                    y2="100"
                    stroke="#141413"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    strokeOpacity="0.6"
                />
                <line
                    x1="0"
                    y1="50"
                    x2="100"
                    y2="50"
                    stroke="#141413"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    strokeOpacity="0.6"
                />
                <circle
                    cx="50"
                    cy="50"
                    r="24"
                    fill="#FAF8F4"
                    stroke="#141413"
                    strokeWidth="1.5"
                />
            </svg>
            {label ? (
                <span className="relative z-10 font-mono text-sm font-bold leading-none text-[#141413] tabular-nums">
                    {label}
                </span>
            ) : null}
        </div>
    );
}
