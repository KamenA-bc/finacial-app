import styles from './editorial.module.css';

export interface PaperGrainProps {
    readonly halftone?: boolean;
    readonly className?: string;
}

/**
 * Static Safari-safe risograph paper grain overlay with optional corner halftone.
 * Purely decorative and never animated.
 */
export function PaperGrain({ halftone = false, className = '' }: PaperGrainProps) {
    return (
        <div
            className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`.trim()}
            aria-hidden="true"
        >
            <div className={`absolute inset-0 ${styles.paperGrain}`} />
            {halftone ? (
                <div
                    className={`absolute right-0 top-0 h-40 w-40 ${styles.halftoneCorner}`}
                    data-testid="paper-grain-halftone"
                />
            ) : null}
        </div>
    );
}
