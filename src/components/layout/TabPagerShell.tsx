'use client';

import React, {
    Suspense,
    useCallback,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { HistoryClient } from '@/components/history/HistoryClient';
import { StatisticsClient } from '@/components/statistics/StatisticsClient';
import {
    PAGER_CONFIG,
    TAB_ROUTES,
    TAB_TITLES,
    clampPagerProgress,
    computeClampedTrackOffset,
    computeRollingVelocity,
    getTabIndex,
    isBlockedPagerTarget,
    readTranslateX,
    resolveSwipeTargetTab,
    type VelocitySample,
} from '@/lib/tabPager';

const MOBILE_MEDIA_QUERY = '(max-width: 639.98px)';

const subscribeMobileQuery = (callback: () => void): (() => void) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
    }
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    mq.addEventListener('change', callback);
    return () => mq.removeEventListener('change', callback);
};

const getMobileSnapshot = (): boolean => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
};

const getServerSnapshot = (): boolean => false;

function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Uses rem gap (0.25rem = gap-1) so pill alignment stays exact under root font scaling. */
function buildIndicatorTransform(progress: number): string {
    return `translate3d(calc(${progress * 100}% + ${progress * 0.25}rem), 0, 0)`;
}

export interface TabPagerShellProps {
    children: React.ReactNode;
}

/**
 * Persistent app shell for `/`, `/history`, and `/statistics`:
 * - Desktop (`sm:+`): renders only the active route child (zero extra DOM/work).
 * - Mobile (`< sm`): mounts all 3 tab views side-by-side inside a 100%-wide
 *   horizontal `translate3d` track so dragging reveals the adjacent page
 *   simultaneously 1:1 with the thumb (Clash Royale–style), complete with
 *   continuous bottom-tab indicator interpolation, rolling-window flick physics,
 *   Apple-style edge rubber-banding, independent vertical scrolling per tab,
 *   and zero-remount URL synchronization via `window.history.replaceState`.
 *
 * Note on hydration: `getServerSnapshot` returns `false` so SSR emits the
 * single active route child immediately; on mobile `< 640px`, client hydration
 * switches once to the 3-pane pager (`transactionStore` deduplicates data
 * fetches via `inFlightFetches` + `FETCH_DEDUP_MS`).
 */
export function TabPagerShell({ children }: TabPagerShellProps): React.ReactElement {
    const pathname = usePathname();
    const isMobile = useSyncExternalStore(
        subscribeMobileQuery,
        getMobileSnapshot,
        getServerSnapshot
    );

    const routeIndex = Math.max(0, getTabIndex(pathname));
    const [activeIndex, setActiveIndex] = useState<number>(routeIndex);
    const [isOverlayOpen, setIsOverlayOpen] = useState(false);

    const viewportRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLDivElement>(null);
    const paneRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
    const activeIndexRef = useRef<number>(routeIndex);
    const wasMobileRef = useRef<boolean>(isMobile);
    const pendingSelfUrlsRef = useRef<Set<string>>(new Set());
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const rafIdRef = useRef<number | null>(null);

    useEffect(() => {
        activeIndexRef.current = activeIndex;
    }, [activeIndex]);

    const applyTransforms = useCallback(
        (translateX: number, pageWidth: number, withTransition: boolean): void => {
            const track = trackRef.current;
            const indicator = indicatorRef.current;
            const duration =
                withTransition && !prefersReducedMotion()
                    ? PAGER_CONFIG.settleDurationMs
                    : 0;
            const transitionValue =
                duration > 0
                    ? `transform ${duration}ms ${PAGER_CONFIG.settleEasing}`
                    : 'none';

            if (track) {
                track.style.transition = transitionValue;
                if (duration > 0) {
                    track.style.willChange = 'transform';
                }
                track.style.transform = `translate3d(${translateX}px, 0, 0)`;
            }
            if (indicator) {
                const progress = clampPagerProgress(translateX, pageWidth, TAB_ROUTES.length);
                indicator.style.transition = transitionValue;
                indicator.style.transform = buildIndicatorTransform(progress);
            }
        },
        []
    );

    const scheduleSettleCleanup = useCallback((durationMs: number): void => {
        if (settleTimerRef.current !== null) {
            clearTimeout(settleTimerRef.current);
        }
        settleTimerRef.current = setTimeout(() => {
            settleTimerRef.current = null;
            if (trackRef.current) {
                trackRef.current.style.willChange = 'auto';
                trackRef.current.style.transition = 'none';
            }
            if (indicatorRef.current) {
                indicatorRef.current.style.transition = 'none';
            }
        }, durationMs + 30);
    }, []);

    const snapToTab = useCallback(
        (
            nextIndex: number,
            { animate = true, syncUrl = true }: { animate?: boolean; syncUrl?: boolean } = {}
        ): void => {
            const clamped = Math.max(0, Math.min(TAB_ROUTES.length - 1, nextIndex));
            const width = viewportRef.current?.clientWidth || window.innerWidth;
            const targetTranslate = -clamped * width;
            const useAnim = animate && !prefersReducedMotion();

            activeIndexRef.current = clamped;
            setActiveIndex(clamped);
            applyTransforms(targetTranslate, width, useAnim);
            scheduleSettleCleanup(useAnim ? PAGER_CONFIG.settleDurationMs : 0);

            if (syncUrl) {
                const nextRoute = TAB_ROUTES[clamped];
                if (window.location.pathname !== nextRoute) {
                    pendingSelfUrlsRef.current.add(nextRoute);
                    window.history.replaceState(window.history.state, '', nextRoute);
                }
            }

            if (typeof document !== 'undefined' && TAB_TITLES[clamped]) {
                document.title = TAB_TITLES[clamped];
            }
        },
        [applyTransforms, scheduleSettleCleanup]
    );

    const handleSelectTab = useCallback(
        (index: number): void => {
            if (index === activeIndexRef.current) {
                // Native iOS/Android behavior: re-tapping active tab smoothly scrolls it to top
                paneRefs.current[index]?.scrollTo({
                    top: 0,
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                });
                return;
            }
            snapToTab(index, { animate: true, syncUrl: true });
        },
        [snapToTab]
    );

    // Sync pager when route changes externally (MonthCard drill-down, browser Back/Forward, breakpoint switch)
    useEffect(() => {
        const justEnteredMobile = isMobile && !wasMobileRef.current;
        wasMobileRef.current = isMobile;
        if (!isMobile) return;

        const targetIdx = getTabIndex(pathname);
        if (targetIdx === -1) return;

        if (pendingSelfUrlsRef.current.delete(pathname)) {
            return;
        }

        if (targetIdx !== activeIndexRef.current) {
            snapToTab(targetIdx, { animate: !justEnteredMobile, syncUrl: false });
        }
    }, [isMobile, pathname, snapToTab]);

    // Align pixel offsets cleanly on initial mobile mount and viewport resize/rotation
    useEffect(() => {
        if (!isMobile) return;

        const align = (): void => {
            const width = viewportRef.current?.clientWidth || window.innerWidth;
            applyTransforms(-activeIndexRef.current * width, width, false);
            if (trackRef.current) {
                trackRef.current.style.willChange = 'auto';
            }
        };

        align();
        window.addEventListener('resize', align);
        return () => {
            window.removeEventListener('resize', align);
        };
    }, [isMobile, applyTransforms]);

    // True 1:1 horizontal finger tracking + rolling-window flick physics + edge rubber-banding
    useEffect(() => {
        if (!isMobile || isOverlayOpen) return;
        const viewport = viewportRef.current;
        const track = trackRef.current;
        if (!viewport || !track) return;

        let gesture: {
            id: number;
            startX: number;
            startY: number;
            startTranslateX: number;
            pageWidth: number;
            axis: 'pending' | 'x' | 'y';
            samples: VelocitySample[];
            latestTranslateX: number;
        } | null = null;

        const flushFrame = (tx: number, pageWidth: number): void => {
            if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = requestAnimationFrame(() => {
                rafIdRef.current = null;
                applyTransforms(tx, pageWidth, false);
            });
        };

        const cancelInFlightHorizontalDrag = (): void => {
            if (!gesture) return;
            const wasHorizontal = gesture.axis === 'x';
            const pageWidth = gesture.pageWidth;
            gesture = null;
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
            if (wasHorizontal) {
                applyTransforms(-activeIndexRef.current * pageWidth, pageWidth, true);
                scheduleSettleCleanup(PAGER_CONFIG.settleDurationMs);
            }
        };

        const handleTouchStart = (e: TouchEvent): void => {
            if (e.touches.length !== 1) {
                cancelInFlightHorizontalDrag();
                return;
            }
            if ((window.visualViewport?.scale ?? 1) > PAGER_CONFIG.maxPinchZoomScale) {
                cancelInFlightHorizontalDrag();
                return;
            }
            if (document.querySelector('[role="dialog"], [aria-modal="true"]')) {
                cancelInFlightHorizontalDrag();
                return;
            }
            if (isBlockedPagerTarget(e.target)) {
                cancelInFlightHorizontalDrag();
                return;
            }

            const touch = e.touches[0];
            const pageWidth = viewport.clientWidth || window.innerWidth;
            if (
                touch.clientX < PAGER_CONFIG.edgeGuardPx ||
                touch.clientX > pageWidth - PAGER_CONFIG.edgeGuardPx
            ) {
                cancelInFlightHorizontalDrag();
                return;
            }

            // Capture current position WITHOUT cancelling the transition yet;
            // we only freeze the track once horizontal intent locks so taps and
            // vertical scrolls never strand the pager mid-screen.
            const liveTranslate = readTranslateX(track);
            const now = performance.now();
            gesture = {
                id: touch.identifier ?? 0,
                startX: touch.clientX,
                startY: touch.clientY,
                startTranslateX: liveTranslate,
                pageWidth,
                axis: 'pending',
                samples: [{ x: touch.clientX, t: now }],
                latestTranslateX: liveTranslate,
            };
        };

        const handleTouchMove = (e: TouchEvent): void => {
            if (!gesture) return;
            if (e.touches.length !== 1) {
                cancelInFlightHorizontalDrag();
                return;
            }

            let touch: Touch | null = null;
            for (let i = 0; i < e.touches.length; i += 1) {
                if (e.touches[i].identifier === gesture.id) {
                    touch = e.touches[i];
                    break;
                }
            }
            if (!touch) return;

            const dx = touch.clientX - gesture.startX;
            const dy = touch.clientY - gesture.startY;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);

            if (gesture.axis === 'pending') {
                if (Math.hypot(dx, dy) < PAGER_CONFIG.directionLockSlopPx) {
                    return;
                }
                if (absDx > absDy * PAGER_CONFIG.horizontalDominanceRatio) {
                    gesture.axis = 'x';
                    // Freeze cleanly at the live position now that horizontal drag owns the gesture
                    if (settleTimerRef.current !== null) {
                        clearTimeout(settleTimerRef.current);
                        settleTimerRef.current = null;
                    }
                    gesture.startTranslateX = readTranslateX(track);
                    gesture.startX = touch.clientX;
                    gesture.samples = [{ x: touch.clientX, t: performance.now() }];
                    track.style.willChange = 'transform';
                    track.style.transition = 'none';
                } else {
                    gesture.axis = 'y';
                    return;
                }
            }

            if (gesture.axis !== 'x') return;

            // If browser already claimed native vertical scroll, abort and settle back
            if (!e.cancelable) {
                cancelInFlightHorizontalDrag();
                return;
            }

            e.preventDefault();

            const effectiveDx = touch.clientX - gesture.startX;
            const now = performance.now();
            gesture.samples.push({ x: touch.clientX, t: now });
            if (gesture.samples.length > 12) {
                gesture.samples.shift();
            }

            const rawTranslate = gesture.startTranslateX + effectiveDx;
            const clampedTranslate = computeClampedTrackOffset(
                rawTranslate,
                gesture.pageWidth,
                TAB_ROUTES.length
            );
            gesture.latestTranslateX = clampedTranslate;

            flushFrame(clampedTranslate, gesture.pageWidth);
        };

        const finishGesture = (cancelled: boolean): void => {
            if (!gesture) return;
            const g = gesture;
            gesture = null;

            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }

            if (g.axis !== 'x') return;

            if (cancelled) {
                snapToTab(activeIndexRef.current, { animate: true, syncUrl: false });
                return;
            }

            const velocity = computeRollingVelocity(
                g.samples,
                performance.now(),
                PAGER_CONFIG.velocityWindowMs
            );

            // Compute baseIndex from where the drag visually began (handles mid-transition grabs)
            const baseIndex = Math.max(
                0,
                Math.min(TAB_ROUTES.length - 1, Math.round(-g.startTranslateX / g.pageWidth))
            );
            const deltaFromBase = g.latestTranslateX - -baseIndex * g.pageWidth;

            const targetIndex = resolveSwipeTargetTab({
                currentIndex: baseIndex,
                tabCount: TAB_ROUTES.length,
                deltaX: deltaFromBase,
                velocityPxPerMs: velocity,
                viewportWidth: g.pageWidth,
            });

            snapToTab(targetIndex, { animate: true, syncUrl: true });
        };

        const handleTouchEnd = (): void => finishGesture(false);
        const handleTouchCancel = (): void => finishGesture(true);

        viewport.addEventListener('touchstart', handleTouchStart, { passive: true });
        viewport.addEventListener('touchmove', handleTouchMove, { passive: false });
        viewport.addEventListener('touchend', handleTouchEnd, { passive: true });
        viewport.addEventListener('touchcancel', handleTouchCancel, { passive: true });

        return () => {
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
            if (settleTimerRef.current !== null) {
                clearTimeout(settleTimerRef.current);
                settleTimerRef.current = null;
            }
            track.style.willChange = 'auto';
            track.style.transition = 'none';
            viewport.removeEventListener('touchstart', handleTouchStart);
            viewport.removeEventListener('touchmove', handleTouchMove);
            viewport.removeEventListener('touchend', handleTouchEnd);
            viewport.removeEventListener('touchcancel', handleTouchCancel);
        };
    }, [isMobile, isOverlayOpen, applyTransforms, scheduleSettleCleanup, snapToTab]);

    // Desktop (`>= 640px`) and SSR: render active route directly inside DashboardLayout
    if (!isMobile) {
        return <DashboardLayout>{children}</DashboardLayout>;
    }

    const panePaddingClass =
        'w-full shrink-0 h-full overflow-y-auto overscroll-y-contain pt-3 pb-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]';

    return (
        <DashboardLayout
            isPagerMode={true}
            activeTabIndex={activeIndex}
            tabIndicatorRef={indicatorRef}
            onSelectTab={handleSelectTab}
            onOverlayOpenChange={setIsOverlayOpen}
        >
            <div
                ref={viewportRef}
                data-testid="tab-pager-viewport"
                className="w-full h-full overflow-hidden touch-pan-y touch-pinch-zoom select-auto"
            >
                <div
                    ref={trackRef}
                    data-testid="tab-pager-track"
                    className="flex h-full w-full"
                >
                    {/* Pane 0: Табло (Dashboard) */}
                    <div
                        ref={(el) => {
                            paneRefs.current[0] = el;
                        }}
                        data-testid="tab-pane-0"
                        aria-hidden={activeIndex !== 0}
                        inert={activeIndex !== 0}
                        className={panePaddingClass}
                    >
                        <Suspense fallback={<DashboardSkeleton />}>
                            <DashboardClient />
                        </Suspense>
                    </div>

                    {/* Pane 1: История (History) */}
                    <div
                        ref={(el) => {
                            paneRefs.current[1] = el;
                        }}
                        data-testid="tab-pane-1"
                        aria-hidden={activeIndex !== 1}
                        inert={activeIndex !== 1}
                        className={panePaddingClass}
                    >
                        <HistoryClient />
                    </div>

                    {/* Pane 2: Статистика (Statistics) */}
                    <div
                        ref={(el) => {
                            paneRefs.current[2] = el;
                        }}
                        data-testid="tab-pane-2"
                        aria-hidden={activeIndex !== 2}
                        inert={activeIndex !== 2}
                        className={panePaddingClass}
                    >
                        <StatisticsClient />
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
