'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Wallet01Icon,
    DashboardSquare01Icon,
    Time02Icon,
    Analytics01Icon,
    Logout01Icon,
    MoreHorizontalIcon,
    Download01Icon,
    ArrowRight01Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { StatusNotification } from '@/components/ui/StatusNotification';
import { ExportModal } from '@/components/ui/ExportModal';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import {
    consumePendingSlideDirection,
    getSlideDirectionBetweenRoutes,
    setPendingSlideDirection,
    useTabSwipeNavigation,
} from '@/hooks/useTabSwipeNavigation';

interface DashboardLayoutProps {
    children: React.ReactNode;
}

function getUserDisplayName(
    user: { email?: string | null; user_metadata?: Record<string, unknown> } | null
): string {
    const metaName =
        typeof user?.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name.trim()
            : typeof user?.user_metadata?.name === 'string'
                ? user.user_metadata.name.trim()
                : '';
    if (metaName) return metaName;
    if (user?.email) return user.email.split('@')[0] || user.email;
    return 'Профил';
}

function getUserInitials(displayName: string, email?: string | null): string {
    const source = displayName !== 'Профил' ? displayName : (email ?? '');
    const parts = source
        .replace(/[@._-]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return 'П';
}

/**
 * Responsive shell for the app:
 * - Desktop (`sm:+`): inline top header navigation + email + sign-out button.
 * - Mobile (`< sm`): clean header with page title + profile avatar ring popover
 *   (name, email, sign-out only), persistent bottom tab bar (`Табло`, `История`,
 *   `Статистика`, `Още`), minimal `Още` sheet (`Експорт на данни` only),
 *   centered `ExportModal` locking background interaction, and deliberate
 *   horizontal swipe navigation between main tabs.
 */
export const DashboardLayout = ({
    children,
}: DashboardLayoutProps): React.ReactElement => {
    const { user, signOut } = useAuth();
    const pathname = usePathname();

    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isMoreOpen, setIsMoreOpen] = useState(false);
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);

    const profilePopoverRef = useRef<HTMLDivElement>(null);
    const avatarBtnRef = useRef<HTMLButtonElement>(null);
    const moreBtnRef = useRef<HTMLButtonElement>(null);
    const mainRef = useRef<HTMLElement>(null);
    const isBackgroundLocked = isExportModalOpen || isMoreOpen;

    useBodyScrollLock(isMoreOpen);

    // Apply GPU-only directional slide-in class directly on DOM (zero re-render, no lingering transform)
    useEffect(() => {
        const dir = consumePendingSlideDirection();
        const el = mainRef.current;
        if (!dir || !el) return;

        const cls = dir === 'left' ? 'animate-tab-in-right' : 'animate-tab-in-left';
        el.classList.add(cls);

        const cleanup = (): void => {
            el.classList.remove(cls);
        };
        el.addEventListener('animationend', cleanup, { once: true });
        const timer = setTimeout(cleanup, 280);

        return () => {
            clearTimeout(timer);
            el.removeEventListener('animationend', cleanup);
            el.classList.remove(cls);
        };
    }, [pathname]);

    const displayName = getUserDisplayName(user);
    const initials = getUserInitials(displayName, user?.email);

    const navLinks = [
        { href: '/', label: 'Табло', icon: <AppIcon icon={DashboardSquare01Icon} size={14} />, mobileIcon: <AppIcon icon={DashboardSquare01Icon} size={18} /> },
        { href: '/history', label: 'История', icon: <AppIcon icon={Time02Icon} size={14} />, mobileIcon: <AppIcon icon={Time02Icon} size={18} /> },
        { href: '/statistics', label: 'Статистика', icon: <AppIcon icon={Analytics01Icon} size={14} />, mobileIcon: <AppIcon icon={Analytics01Icon} size={18} /> },
    ];

    const currentTitle =
        navLinks.find((link) => link.href === pathname)?.label ?? 'Табло';

    // Close overlays cleanly on Escape
    useEffect(() => {
        if (!isProfileOpen && !isMoreOpen) return;

        const handleEsc = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') {
                setIsProfileOpen(false);
                setIsMoreOpen(false);
            }
        };
        document.addEventListener('keydown', handleEsc);
        return () => document.removeEventListener('keydown', handleEsc);
    }, [isProfileOpen, isMoreOpen]);

    // Close profile popover when tapping outside (pointerdown works on iOS Safari)
    useEffect(() => {
        if (!isProfileOpen) return;

        const handlePointerOutside = (e: PointerEvent): void => {
            if (
                profilePopoverRef.current &&
                !profilePopoverRef.current.contains(e.target as Node) &&
                avatarBtnRef.current &&
                !avatarBtnRef.current.contains(e.target as Node)
            ) {
                setIsProfileOpen(false);
            }
        };
        document.addEventListener('pointerdown', handlePointerOutside);
        return () => document.removeEventListener('pointerdown', handlePointerOutside);
    }, [isProfileOpen]);

    // Responsive horizontal swipe navigation with live drag feedback between /, /history, /statistics
    useTabSwipeNavigation({
        pathname,
        disabled: isProfileOpen || isMoreOpen || isExportModalOpen,
        contentRef: mainRef,
    });

    const handleTabLinkClick = (targetHref: string): void => {
        setIsProfileOpen(false);
        setIsMoreOpen(false);
        const dir = getSlideDirectionBetweenRoutes(pathname, targetHref);
        if (dir) setPendingSlideDirection(dir);
    };

    const openExportFromMore = useCallback((): void => {
        setIsMoreOpen(false);
        setIsProfileOpen(false);
        setIsExportModalOpen(true);
    }, []);

    const handleCloseExportModal = useCallback((): void => {
        setIsExportModalOpen(false);
        setTimeout(() => {
            moreBtnRef.current?.focus({ preventScroll: true });
        }, 0);
    }, []);

    return (
        <div className="min-h-dvh bg-[#faf9f7] overflow-x-clip">
            {/* Header */}
            <header
                inert={isBackgroundLocked}
                className="sticky top-0 z-20 pt-[env(safe-area-inset-top)] bg-[#faf9f7]/95 sm:bg-[#faf9f7]/85 sm:backdrop-blur-md border-b border-stone-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
            >
                <div className="max-w-5xl mx-auto pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] h-14 flex items-center gap-2.5 relative">
                    {/* Logo */}
                    <div className="flex items-center justify-center w-7 h-7 rounded-[8px] bg-stone-900 shadow-xs flex-shrink-0">
                        <AppIcon icon={Wallet01Icon} size={14} className="text-white" />
                    </div>

                    {/* Mobile page title */}
                    <span className="font-bold text-[15px] tracking-tight text-stone-900 sm:hidden">
                        {currentTitle}
                    </span>

                    {/* Desktop brand */}
                    <span className="font-semibold text-stone-900 tracking-tight hidden sm:block">
                        Finance Tracker
                    </span>

                    {/* Desktop Navigation */}
                    <nav className="hidden sm:flex items-center gap-1 ml-6">
                        {navLinks.map((link) => {
                            const isActive = pathname === link.href;
                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => handleTabLinkClick(link.href)}
                                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                        isActive
                                            ? 'bg-stone-100 text-stone-900 shadow-2xs ring-1 ring-black/5'
                                            : 'text-stone-500 hover:text-stone-900 hover:bg-stone-50'
                                    }`}
                                >
                                    {link.icon}
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Desktop right: user email + sign out */}
                    <div className="ml-auto hidden sm:flex items-center gap-3 flex-shrink-0">
                        {user && (
                            <span className="text-xs text-stone-500 truncate max-w-[180px]">
                                {user.email}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={signOut}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100/60 transition-transform duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                            aria-label="Изход"
                        >
                            <AppIcon icon={Logout01Icon} size={14} />
                            <span>Изход</span>
                        </button>
                    </div>

                    {/* Mobile top-right: Profile avatar ring ONLY (44px touch target) */}
                    <button
                        ref={avatarBtnRef}
                        type="button"
                        onClick={() => {
                            setIsMoreOpen(false);
                            setIsProfileOpen((prev) => !prev);
                        }}
                        aria-label="Профил"
                        aria-expanded={isProfileOpen}
                        aria-controls={isProfileOpen ? 'mobile-profile-popover' : undefined}
                        className={`ml-auto sm:hidden inline-flex items-center justify-center w-11 h-11 rounded-full border-2 bg-emerald-50 text-emerald-700 text-xs font-extrabold tracking-wide flex-shrink-0 transition-transform duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                            isProfileOpen
                                ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                                : 'border-emerald-200 hover:border-emerald-300'
                        }`}
                    >
                        {initials}
                    </button>

                    {/* Minimal Mobile Profile Popover (name, email, sign-out ONLY) */}
                    {isProfileOpen && (
                        <div
                            id="mobile-profile-popover"
                            ref={profilePopoverRef}
                            role="menu"
                            aria-label="Профил"
                            className="sm:hidden absolute right-3 top-full mt-2 w-60 z-40 origin-top-right bg-white rounded-2xl border border-stone-200/80 shadow-xl p-2 animate-[fadeSlideIn_150ms_cubic-bezier(0.23,1,0.32,1)]"
                        >
                            <div className="flex items-center gap-2.5 px-2 py-2">
                                <span className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-extrabold flex-shrink-0">
                                    {initials}
                                </span>
                                <div className="min-w-0">
                                    <p className="text-[13px] font-bold text-stone-900 truncate leading-tight">
                                        {displayName}
                                    </p>
                                    {user?.email && (
                                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                            {user.email}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="h-px bg-stone-100 my-1 mx-1" />

                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setIsProfileOpen(false);
                                    signOut();
                                }}
                                className="w-full min-h-[44px] px-2.5 rounded-xl flex items-center gap-2.5 text-[13px] font-semibold text-rose-600 hover:bg-rose-50 transition-transform duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                            >
                                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600">
                                    <AppIcon icon={Logout01Icon} size={15} />
                                </span>
                                <span>Изход</span>
                            </button>
                        </div>
                    )}
                </div>
            </header>

            {/* Global Status Notification */}
            <StatusNotification />

            {/* Page body */}
            <main
                ref={mainRef}
                inert={isBackgroundLocked}
                className="max-w-5xl mx-auto pt-3 sm:pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]"
            >
                {children}
            </main>

            {/* Persistent Mobile Bottom Tab Bar */}
            <nav
                inert={isBackgroundLocked}
                aria-label="Основна навигация"
                className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-stone-200/80 pb-[env(safe-area-inset-bottom)]"
            >
                <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
                    {navLinks.map((link) => {
                        const isActive = pathname === link.href;
                        return (
                            <Link
                                key={link.href}
                                href={link.href}
                                onClick={() => handleTabLinkClick(link.href)}
                                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[10.5px] font-semibold transition-transform duration-150 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                                    isActive
                                        ? 'text-emerald-700 bg-emerald-50'
                                        : 'text-stone-500 hover:text-stone-800 hover:bg-stone-50'
                                }`}
                            >
                                {link.mobileIcon}
                                <span>{link.label}</span>
                            </Link>
                        );
                    })}

                    <button
                        ref={moreBtnRef}
                        type="button"
                        onClick={() => {
                            setIsProfileOpen(false);
                            setIsMoreOpen((prev) => !prev);
                        }}
                        aria-label="Още"
                        aria-expanded={isMoreOpen}
                        aria-controls={isMoreOpen ? 'mobile-more-sheet' : undefined}
                        className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[10.5px] font-semibold transition-transform duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                            isMoreOpen
                                ? 'text-stone-900 bg-stone-100'
                                : 'text-stone-500 hover:text-stone-800 hover:bg-stone-50'
                        }`}
                    >
                        <AppIcon icon={MoreHorizontalIcon} size={18} />
                        <span>Още</span>
                    </button>
                </div>
            </nav>

            {/* Minimal Mobile "Още" Sheet (ONLY "Експорт на данни") */}
            {isMoreOpen && (
                <div
                    role="presentation"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setIsMoreOpen(false);
                    }}
                    className="sm:hidden fixed inset-0 z-30 bg-stone-900/30 backdrop-blur-[2px] flex items-end touch-none animate-[fadeSlideIn_150ms_cubic-bezier(0.23,1,0.32,1)]"
                >
                    <section
                        id="mobile-more-sheet"
                        role="menu"
                        aria-label="Още"
                        className="w-full bg-white rounded-t-[22px] border-t border-stone-200/90 shadow-xl px-3 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
                    >
                        <div className="w-9 h-1 rounded-full bg-stone-200 mx-auto mb-2.5" aria-hidden="true" />
                        <button
                            type="button"
                            role="menuitem"
                            onClick={openExportFromMore}
                            className="w-full min-h-[54px] px-3 py-2.5 rounded-2xl border border-stone-200/80 bg-stone-50/80 hover:bg-stone-100 flex items-center gap-3 text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                        >
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex-shrink-0">
                                <AppIcon icon={Download01Icon} size={17} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-[14px] font-semibold text-stone-900 leading-tight">
                                    Експорт на данни
                                </span>
                                <span className="block text-[11px] font-medium text-stone-500 mt-0.5">
                                    PDF, Excel (.xlsx) или CSV
                                </span>
                            </span>
                            <AppIcon icon={ArrowRight01Icon} size={16} className="text-stone-400 flex-shrink-0" />
                        </button>
                    </section>
                </div>
            )}

            {/* Centered Export Modal Dialog (locks background until ×, backdrop tap, or Escape) */}
            <ExportModal
                isOpen={isExportModalOpen}
                onClose={handleCloseExportModal}
            />
        </div>
    );
};
