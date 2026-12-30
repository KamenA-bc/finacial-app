'use client';

import React, {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import useEmblaCarousel from 'embla-carousel-react';
import type { EmblaCarouselType } from 'embla-carousel';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { HistoryClient } from '@/components/history/HistoryClient';
import { StatisticsClient } from '@/components/statistics/StatisticsClient';
import {
    PAGER_EDGE_GUARD_PX,
    TAB_ROUTES,
    TAB_TITLES,
    getGestureClientX,
    getTabIndex,
    isBlockedPagerTarget,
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
function setIndicatorPosition(el: HTMLDivElement | null, progress: number): void {
    if (!el) return;
    const maxTab = TAB_ROUTES.length - 1;
    const clamped = Math.max(0, Math.min(maxTab, progress * maxTab));
    el.style.transform = `translate3d(calc(${clamped * 100}% + ${clamped * 0.25}rem), 0, 0)`;
}

export interface TabPagerShellProps {
    children: React.ReactNode;
}

/**
 * Persistent app shell for `/`, `/history`, and `/statistics`:
 * - Desktop (`sm:+`): renders only the active route child (zero extra DOM/work).
 * - Mobile (`< sm`): Clash Royale–style side-by-side 3-tab horizontal pager
 *   powered by `embla-carousel-react` (~7.5 KB gz, native-feeling momentum,
 *   peeking neighbors, edge resistance, and smooth interrupt handling).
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

    const indicatorRef = useRef<HTMLDivElement>(null);
    const paneRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
    const activeIndexRef = useRef<number>(routeIndex);
    const isOverlayOpenRef = useRef<boolean>(isOverlayOpen);
    const wasMobileRef = useRef<boolean>(isMobile);
    const pendingSelfUrlsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        activeIndexRef.current = activeIndex;
    }, [activeIndex]);

    useEffect(() => {
        isOverlayOpenRef.current = isOverlayOpen;
    }, [isOverlayOpen]);

    const emblaOptions = useMemo(
        () => ({
            loop: false,
            skipSnaps: false,
            duration: 22,
            startIndex: routeIndex,
            watchDrag: (_api: EmblaCarouselType, evt: MouseEvent | TouchEvent): boolean => {
                if (isOverlayOpenRef.current) return false;
                if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return false;
                if (isBlockedPagerTarget(evt.target)) return false;
                if ((window.visualViewport?.scale ?? 1) > 1.05) return false;

                const clientX = getGestureClientX(evt);
                if (clientX === null) return false;
                const width = window.innerWidth;
                return clientX >= PAGER_EDGE_GUARD_PX && clientX <= width - PAGER_EDGE_GUARD_PX;
            },
        }),
        // Keep Embla options stable across tab changes; sync via scrollTo()
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );

    const [emblaRef, emblaApi] = useEmblaCarousel(emblaOptions);

    // Sync bottom-tab indicator pill (continuous 0..1 -> 0..2) and URL/title with Embla
    useEffect(() => {
        if (!emblaApi || !isMobile) return;

        const handleScroll = (): void => {
            setIndicatorPosition(indicatorRef.current, emblaApi.scrollProgress());
        };

        const handleSelect = (): void => {
            const idx = emblaApi.selectedScrollSnap();
            activeIndexRef.current = idx;
            setActiveIndex(idx);

            const nextRoute = TAB_ROUTES[idx];
            if (nextRoute && window.location.pathname !== nextRoute) {
                pendingSelfUrlsRef.current.add(nextRoute);
                window.history.replaceState(window.history.state, '', nextRoute);
            }
            if (TAB_TITLES[idx]) {
                document.title = TAB_TITLES[idx];
            }
        };

        handleScroll();
        emblaApi.on('scroll', handleScroll);
        emblaApi.on('reInit', handleScroll);
        emblaApi.on('select', handleSelect);

        return () => {
            emblaApi.off('scroll', handleScroll);
            emblaApi.off('reInit', handleScroll);
            emblaApi.off('select', handleSelect);
        };
    }, [emblaApi, isMobile]);

    // Sync Embla when route changes externally (MonthCard drill-down, Back/Forward, breakpoint switch)
    useEffect(() => {
        const justEnteredMobile = isMobile && !wasMobileRef.current;
        wasMobileRef.current = isMobile;
        if (!isMobile || !emblaApi) return;

        const targetIdx = getTabIndex(pathname);
        if (targetIdx === -1) return;

        if (pendingSelfUrlsRef.current.delete(pathname)) {
            return;
        }

        if (targetIdx !== emblaApi.selectedScrollSnap()) {
            emblaApi.scrollTo(targetIdx, justEnteredMobile || prefersReducedMotion());
        }
    }, [isMobile, pathname, emblaApi]);

    const handleSelectTab = useCallback(
        (index: number): void => {
            if (index === activeIndexRef.current) {
                paneRefs.current[index]?.scrollTo({
                    top: 0,
                    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                });
                return;
            }
            if (emblaApi) {
                emblaApi.scrollTo(index, prefersReducedMotion());
            }
        },
        [emblaApi]
    );

    // Desktop (`>= 640px`) and SSR: render active route directly inside DashboardLayout
    if (!isMobile) {
        return <DashboardLayout>{children}</DashboardLayout>;
    }

    const panePaddingClass =
        'flex-[0_0_100%] min-w-0 h-full overflow-y-auto overscroll-y-contain pt-3 pb-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]';

    return (
        <DashboardLayout
            isPagerMode={true}
            activeTabIndex={activeIndex}
            tabIndicatorRef={indicatorRef}
            onSelectTab={handleSelectTab}
            onOverlayOpenChange={setIsOverlayOpen}
        >
            <div
                ref={emblaRef}
                data-testid="tab-pager-viewport"
                className="w-full h-full overflow-hidden touch-pan-y touch-pinch-zoom"
            >
                <div
                    data-testid="tab-pager-track"
                    className="flex h-full"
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
