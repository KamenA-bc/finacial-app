import React from 'react';
import styles from './editorialMotion.module.css';

export interface ClipRevealProps {
    active: boolean;
    reducedMotion: boolean;
    delayMs?: number;
    children: React.ReactNode;
    className?: string;
}

export interface EditorialStaggerProps {
    active: boolean;
    reducedMotion: boolean;
    baseDelayMs?: number;
    stepMs?: number;
    children: React.ReactNode;
    className?: string;
}

/**
 * Masked editorial line reveal. Outer wrapper adds descender padding so
 * Bulgarian Cyrillic glyphs (д, р, у, ц, щ) never clip during the slide.
 */
export function ClipReveal({
    active,
    reducedMotion,
    delayMs = 0,
    children,
    className = '',
}: ClipRevealProps): React.ReactElement {
    const outerClass =
        `overflow-hidden pb-[0.12em] -mb-[0.12em] ${styles.clipMask} ${className}`.trim();

    if (reducedMotion) {
        return (
            <div className={outerClass}>
                <div className={styles.clipInnerStatic}>{children}</div>
            </div>
        );
    }

    return (
        <div className={outerClass}>
            <div
                className={
                    active ? styles.clipInnerActive : styles.clipInnerHidden
                }
                style={active ? { animationDelay: `${delayMs}ms` } : undefined}
                data-delay-ms={delayMs}
            >
                {children}
            </div>
        </div>
    );
}

/**
 * Applies incremental ClipReveal delays across editorial lines or blocks.
 */
export function EditorialStagger({
    active,
    reducedMotion,
    baseDelayMs = 60,
    stepMs = 75,
    children,
    className = '',
}: EditorialStaggerProps): React.ReactElement {
    const items = React.Children.toArray(children);

    return (
        <div className={className || undefined}>
            {items.map((child, index) => {
                const computedDelay = baseDelayMs + index * stepMs;

                if (
                    React.isValidElement<ClipRevealProps>(child) &&
                    child.type === ClipReveal
                ) {
                    return React.cloneElement(child, {
                        key: child.key ?? index,
                        delayMs: child.props.delayMs ?? computedDelay,
                        active: child.props.active ?? active,
                        reducedMotion:
                            child.props.reducedMotion ?? reducedMotion,
                    });
                }

                const key = React.isValidElement(child)
                    ? (child.key ?? index)
                    : index;

                return (
                    <ClipReveal
                        key={key}
                        active={active}
                        reducedMotion={reducedMotion}
                        delayMs={computedDelay}
                    >
                        {child}
                    </ClipReveal>
                );
            })}
        </div>
    );
}
