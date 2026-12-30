/**
 * Shared route constants and drag-guard helper for the Embla-powered
 * 3-tab mobile horizontal pager (`/`, `/history`, `/statistics`).
 */

export const TAB_ROUTES = ['/', '/history', '/statistics'] as const;

export const TAB_TITLES: readonly string[] = [
    'Табло | Finance Tracker',
    'История | Finance Tracker',
    'Статистика | Finance Tracker',
] as const;

export type TabRoute = (typeof TAB_ROUTES)[number];

/** Left/right margin reserved for iOS Safari & Android system back-swipe gestures. */
export const PAGER_EDGE_GUARD_PX = 20;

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
 * Returns true when a gesture starts inside a control or horizontal scroller
 * that should keep its own touch interaction instead of paging tabs.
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

/** Extracts clientX from a MouseEvent or single-finger TouchEvent. */
export function getGestureClientX(evt: MouseEvent | TouchEvent): number | null {
    if ('touches' in evt) {
        if (evt.touches.length !== 1) return null;
        return evt.touches[0].clientX;
    }
    return evt.clientX;
}
