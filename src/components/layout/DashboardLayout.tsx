'use client';

import React from 'react';
import {
    Wallet01Icon,
    DashboardSquare01Icon,
    Time02Icon,
    Analytics01Icon,
    Logout01Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthProvider';
import { StatusNotification } from '@/components/ui/StatusNotification';

interface DashboardLayoutProps {
    children: React.ReactNode;
}

/**
 * Responsive shell for the dashboard.
 * Includes navigation links, user email display, and sign-out button.
 */
export const DashboardLayout = ({
    children,
}: DashboardLayoutProps): React.ReactElement => {
    const { user, signOut } = useAuth();
    const pathname = usePathname();

    const navLinks = [
        { href: '/', label: 'Табло', icon: <AppIcon icon={DashboardSquare01Icon} size={14} /> },
        { href: '/history', label: 'История', icon: <AppIcon icon={Time02Icon} size={14} /> },
        { href: '/statistics', label: 'Статистика', icon: <AppIcon icon={Analytics01Icon} size={14} /> },
    ];

    return (
        <div className="min-h-dvh bg-[#faf9f7]">
            {/* Header */}
            <header className="sticky top-0 z-10 pt-[env(safe-area-inset-top)] bg-[#faf9f7]/95 sm:bg-[#faf9f7]/85 sm:backdrop-blur-md border-b border-stone-200/70 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                <div className="max-w-5xl mx-auto pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] h-14 flex items-center gap-2">
                    {/* Logo */}
                    <div className="flex items-center justify-center w-7 h-7 rounded-[8px] bg-stone-900 shadow-xs flex-shrink-0">
                        <AppIcon icon={Wallet01Icon} size={14} className="text-white" />
                    </div>
                    <span className="font-semibold text-stone-900 tracking-tight hidden sm:block">
                        Finance Tracker
                    </span>

                    {/* Navigation */}
                    <nav className="flex items-center gap-0.5 sm:gap-1 ml-2 sm:ml-6">
                        {navLinks.map((link) => {
                            const isActive = pathname === link.href;
                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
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

                    {/* Right: user + sign out */}
                    <div className="ml-auto flex items-center gap-3 flex-shrink-0">
                        {user && (
                            <span className="text-xs text-stone-500 hidden sm:block truncate max-w-[180px]">
                                {user.email}
                            </span>
                        )}
                        <button
                            onClick={signOut}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100/60 transition-colors cursor-pointer"
                            aria-label="Изход"
                        >
                            <AppIcon icon={Logout01Icon} size={14} />
                            <span className="hidden sm:inline">Изход</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Global Status Notification */}
            <StatusNotification />

            {/* Page body */}
            <main className="max-w-5xl mx-auto pt-3 sm:pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
                {children}
            </main>
        </div>
    );
};
