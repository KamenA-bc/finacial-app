import styles from './editorial.module.css';

export interface MarqueeRibbonProps {
    readonly text: string;
    readonly reducedMotion: boolean;
    readonly className?: string;
    readonly tone?: 'dark' | 'light';
}

const REPEAT_COUNT = 6;

/**
 * Edge-to-edge editorial tape strip with GPU translate3d infinite marquee.
 * Becomes static when reducedMotion is true.
 */
export function MarqueeRibbon({
    text,
    reducedMotion,
    className = '',
    tone = 'dark',
}: MarqueeRibbonProps) {
    const toneClass =
        tone === 'light'
            ? 'text-[#FAF8F4] border-[#FAF8F4]/25'
            : 'text-[#141413] border-[#141413]/20';
    const segment = Array.from({ length: REPEAT_COUNT }, () => text).join('  /  ');

    return (
        <div
            className={`w-full overflow-hidden border-y py-1.5 ${toneClass} ${className}`.trim()}
            aria-label={text}
        >
            <div
                className={
                    reducedMotion
                        ? 'flex whitespace-nowrap font-mono text-[10px] font-bold uppercase tracking-[0.2em]'
                        : `${styles.marqueeTrack} whitespace-nowrap font-mono text-[10px] font-bold uppercase tracking-[0.2em]`
                }
                data-testid="marquee-track"
                data-reduced-motion={reducedMotion ? 'true' : 'false'}
            >
                <span className="pr-8">{segment}</span>
                <span className="pr-8" aria-hidden="true">
                    {segment}
                </span>
            </div>
        </div>
    );
}
