import styles from './editorial.module.css';

export interface ThermalReceiptEntry {
    readonly description: string;
    readonly formattedAmount: string;
}

export interface ThermalReceiptProps {
    readonly headerLabel: string;
    readonly dateLabel: string;
    readonly serial: string;
    readonly entries: readonly ThermalReceiptEntry[];
    readonly totalFormatted: string;
    readonly footerNote?: string;
    readonly rotate?: number;
    readonly className?: string;
}

const SAWTOOTH_POINTS_TOP = Array.from({ length: 20 }, (_, i) => {
    const x1 = i * 16;
    const xm = x1 + 8;
    const x2 = x1 + 16;
    return `${x1},10 ${xm},0 ${x2},10`;
}).join(' ');

const SAWTOOTH_POINTS_BOTTOM = Array.from({ length: 20 }, (_, i) => {
    const x1 = i * 16;
    const xm = x1 + 8;
    const x2 = x1 + 16;
    return `${x1},0 ${xm},10 ${x2},0`;
}).join(' ');

/**
 * Editorial thermal paper receipt with razor-sharp SVG serrated edges,
 * monospace tabular figures, dashed dividers, and a pure CSS barcode.
 */
export function ThermalReceipt({
    headerLabel,
    dateLabel,
    serial,
    entries,
    totalFormatted,
    footerNote,
    rotate = -1.5,
    className = '',
}: ThermalReceiptProps) {
    return (
        <div
            className={`${styles.receiptWrap} w-full max-w-[320px] ${className}`.trim()}
            style={{ transform: `rotate(${rotate}deg)` }}
        >
            <svg
                viewBox="0 0 320 10"
                preserveAspectRatio="none"
                className="block h-[10px] w-full"
                aria-hidden="true"
            >
                <polygon points={`0,10 ${SAWTOOTH_POINTS_TOP} 320,10`} fill="#FAF7F0" />
            </svg>
            <div className="bg-[#FAF7F0] px-5 py-4 font-[family-name:var(--font-recap-mono)] text-[#141413] tabular-nums">
                <div className="text-center">
                    <p className="text-[11px] font-bold uppercase tracking-[0.22em]">
                        {headerLabel}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-[#141413]/65">
                        {dateLabel}
                    </p>
                </div>

                <div className="my-3 border-t border-dashed border-[#141413]/30" />

                <ul className="space-y-1.5 text-[11px] leading-snug">
                    {entries.map((entry, idx) => (
                        <li
                            key={`${idx}-${entry.description}`}
                            className="flex items-baseline justify-between gap-3"
                        >
                            <span className="min-w-0 truncate">{entry.description}</span>
                            <span className="shrink-0 font-semibold tabular-nums">
                                {entry.formattedAmount}
                            </span>
                        </li>
                    ))}
                </ul>

                <div className="my-3 border-t border-dashed border-[#141413]/30" />

                <div className="flex items-baseline justify-between gap-3 text-xs font-bold uppercase tracking-[0.1em]">
                    <span>ОБЩО</span>
                    <span className="shrink-0 tabular-nums">{totalFormatted}</span>
                </div>

                {footerNote ? (
                    <p className="mt-2.5 text-center text-[10px] leading-relaxed text-[#141413]/65">
                        {footerNote}
                    </p>
                ) : null}

                <div className="mt-3.5">
                    <div
                        className={`${styles.receiptBarcode} mx-auto w-full max-w-[220px]`}
                        aria-hidden="true"
                    />
                    <p className="mt-1.5 text-center text-[9px] font-semibold uppercase tracking-[0.2em] text-[#141413]/60">
                        {serial}
                    </p>
                </div>
            </div>
            <svg
                viewBox="0 0 320 10"
                preserveAspectRatio="none"
                className="block h-[10px] w-full"
                aria-hidden="true"
            >
                <polygon points={`0,0 ${SAWTOOTH_POINTS_BOTTOM} 320,0`} fill="#FAF7F0" />
            </svg>
        </div>
    );
}
