/**
 * Pure physics, geometry, and hit-test helpers for the Clash Royale–style
 * 3-tab horizontal swipe pager (`/`, `/history`, `/statistics`).
 *
 * Tuning benchmarks (research-backed):
 * - Vaul (`CLOSE_THRESHOLD = 0.25`, `VELOCITY_THRESHOLD = 0.4 px/ms`)
 * - Android `ViewPager` (`MIN_FLING_VELOCITY = 400 dp/s`, `MIN_DISTANCE_FOR_FLING = 25 dp`)
 * - Embla Carousel (`dragThreshold = 10 px`, `touch-action: pan-y pinch-zoom`)
 * - Apple `UIScrollView` rational rubber-band formula (`c = 0.40` firmer edge cue)
 * - `AGENTS.md §5` settle curve (`220 ms`, `cubic-bezier(0.23, 1, 0.32, 1)`)
 */

export const TAB_ROUTES = ['/', '/history', '/statistics'] as const;

export const TAB_TITLES: readonly string[] = [
    'Табло | Finance Tracker',
    'История | Finance Tracker',
    'Статистика | Finance Tracker',
] as const;

export type TabRoute = (typeof TAB_ROUTES)[number];

export const PAGER_CONFIG = {
    directionLockSlopPx: 10,
    horizontalDominanceRatio: 1.4,
    commitDistanceRatio: 0.25,
    flickVelocityPxPerMs: 0.4,
    minFlickDistancePx: 24,
    velocityWindowMs: 80,
    edgeGuardPx: 20,
    rubberBandConstant: 0.4,
    settleDurationMs: 220,
    settleEasing: 'cubic-bezier(0.23, 1, 0.32, 1)',
    maxPinchZoomScale: 1.05,
} as const;

export interface VelocitySample {
    readonly x: number;
    readonly t: number;
}

export interface ResolveTargetParams {
    readonly currentIndex: number;
    readonly tabCount: number;
    readonly deltaX: number;
    readonly velocityPxPerMs: number;
    readonly viewportWidth: number;
}

const BLOCKED_TARGET_SELECTOR = [
    'input',
    'textarea',
    'select',
    '[role="slider"]',
    '[role="listbox"]',
    '[role="toolbar"]',
    '[role="dialog"]',
    '[contenteditable="true"]',
    '[data-no-tab-swipe="true"]',
].join(',');

/** Returns `0 | 1 | 2` for main tab routes, or `-1` for any other route. */
export function getTabIndex(pathname: string): number {
    return TAB_ROUTES.indexOf(pathname as TabRoute);
}

/**
 * Apple `UIScrollView` rational rubber-band resistance formula.
 * Continuous at `0` (`f(0) = 0`), preserves sign, never hits a hard wall.
 */
export function computeRubberBand(
    overscrollPx: number,
    dimensionPx: number,
    constant: number = PAGER_CONFIG.rubberBandConstant
): number {
    if (overscrollPx === 0 || dimensionPx <= 0 || constant <= 0) return 0;
    const sign = overscrollPx < 0 ? -1 : 1;
    const absX = Math.abs(overscrollPx);
    return sign * (1 - 1 / ((absX * constant) / dimensionPx + 1)) * dimensionPx;
}

/**
 * Maps a raw track translateX (where `0` = tab 0, `-pageWidth` = tab 1,
 * `-2 * pageWidth` = tab 2) into continuous clamped progress `[0, tabCount - 1]`.
 */
export function clampPagerProgress(
    translateX: number,
    pageWidth: number,
    tabCount: number = TAB_ROUTES.length
): number {
    if (pageWidth <= 0 || tabCount <= 1) return 0;
    const raw = -translateX / pageWidth;
    if (raw <= 0) return 0;
    if (raw >= tabCount - 1) return tabCount - 1;
    return raw;
}

/**
 * Computes raw track translateX including progressive rubber-band damping
 * when dragging past the first (`0`) or last (`tabCount - 1`) tab boundary.
 */
export function computeClampedTrackOffset(
    rawTranslateX: number,
    pageWidth: number,
    tabCount: number = TAB_ROUTES.length
): number {
    const minTranslate = -(tabCount - 1) * pageWidth;
    if (rawTranslateX > 0) {
        return computeRubberBand(rawTranslateX, pageWidth);
    }
    if (rawTranslateX < minTranslate) {
        return minTranslate + computeRubberBand(rawTranslateX - minTranslate, pageWidth);
    }
    return rawTranslateX;
}

/**
 * Computes signed horizontal velocity (`px/ms`) over the most recent
 * `windowMs` (default 80ms) of pointer samples so pause-and-release drags
 * do not falsely trigger a flick, while brisk end-of-drag flicks do.
 */
export function computeRollingVelocity(
    samples: readonly VelocitySample[],
    nowMs: number,
    windowMs: number = PAGER_CONFIG.velocityWindowMs
): number {
    if (samples.length < 2) return 0;
    const latest = samples[samples.length - 1];
    // Real touch drivers emit no move events while a finger pauses — stale sample => 0 velocity
    if (nowMs - latest.t > windowMs) return 0;
    const cutoff = nowMs - windowMs;
    let earliest = latest;

    for (let i = samples.length - 2; i >= 0; i -= 1) {
        const s = samples[i];
        earliest = s;
        if (s.t <= cutoff) break;
    }

    const dt = latest.t - earliest.t;
    if (dt <= 0) return 0;
    return (latest.x - earliest.x) / dt;
}

/**
 * Decides the destination tab index on finger lift.
 * - Dragging left (`deltaX < 0`) moves forward (`+1`); right moves backward (`-1`).
 * - Flicks (`|velocity| >= 0.4 px/ms` AND `|deltaX| >= 24px`) commit immediately.
 * - Slow drags commit at `>= 25%` of viewport width unless reversed by a flick back.
 * - Clamps step to strictly `±1` tab (mirrors `scroll-snap-stop: always`).
 */
export function resolveSwipeTargetTab({
    currentIndex,
    tabCount,
    deltaX,
    velocityPxPerMs,
    viewportWidth,
}: ResolveTargetParams): number {
    if (tabCount <= 1 || viewportWidth <= 0) return 0;

    const safeCurrent = Math.max(0, Math.min(tabCount - 1, currentIndex));
    const absDx = Math.abs(deltaX);
    const absVel = Math.abs(velocityPxPerMs);

    const isFlick =
        absVel >= PAGER_CONFIG.flickVelocityPxPerMs &&
        absDx >= PAGER_CONFIG.minFlickDistancePx;

    if (isFlick) {
        // Flick left (negative velocity) -> next tab; flick right -> previous tab
        const step = velocityPxPerMs < 0 ? 1 : -1;
        // If user dragged one way and flicked back the opposite way, cancel switch
        if (Math.sign(velocityPxPerMs) !== Math.sign(deltaX)) {
            return safeCurrent;
        }
        return Math.max(0, Math.min(tabCount - 1, safeCurrent + step));
    }

    const distanceThreshold = viewportWidth * PAGER_CONFIG.commitDistanceRatio;
    if (absDx >= distanceThreshold) {
        const step = deltaX < 0 ? 1 : -1;
        return Math.max(0, Math.min(tabCount - 1, safeCurrent + step));
    }

    return safeCurrent;
}

/**
 * Checks whether a touch started inside a control or horizontal scroller that
 * must own its own gesture instead of sliding tabs.
 */
export function isBlockedPagerTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    if (target.closest(BLOCKED_TARGET_SELECTOR)) return true;

    let current: Element | null = target;
    while (current && current !== document.body) {
        if (current.scrollWidth > current.clientWidth + 4) {
            const overflowX = window.getComputedStyle(current).overflowX;
            if (overflowX === 'auto' || overflowX === 'scroll') {
                return true;
            }
        }
        current = current.parentElement;
    }

    return false;
}

/**
 * Reads the live computed horizontal translation (`px`) from an element so
 * grabbing the pager mid-animation continues seamlessly from the exact pixel.
 */
export function readTranslateX(el: HTMLElement): number {
    const transform = window.getComputedStyle(el).transform;
    if (!transform || transform === 'none') return 0;

    if (typeof DOMMatrixReadOnly !== 'undefined') {
        try {
            return new DOMMatrixReadOnly(transform).m41;
        } catch {
            // Fall through to regex parsing
        }
    }

    const m2d = transform.match(/^matrix\(([^)]+)\)$/);
    if (m2d) {
        const parts = m2d[1].split(',');
        const tx = Number(parts[4]);
        return Number.isFinite(tx) ? tx : 0;
    }

    const m3d = transform.match(/^matrix3d\(([^)]+)\)$/);
    if (m3d) {
        const parts = m3d[1].split(',');
        const tx = Number(parts[12]);
        return Number.isFinite(tx) ? tx : 0;
    }

    return 0;
}
