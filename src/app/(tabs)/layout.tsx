import React from 'react';
import { TabPagerShell } from '@/components/layout/TabPagerShell';

/**
 * Shared persistent layout for the 3 primary tabs (`/`, `/history`, `/statistics`).
 * On mobile (`< sm`), keeps all 3 views mounted side-by-side inside the
 * Clash Royale–style horizontal swipe pager so adjacent tabs peek smoothly
 * during drags with zero remount flash.
 */
export default function TabsLayout({
    children,
}: {
    children: React.ReactNode;
}): React.ReactElement {
    return <TabPagerShell>{children}</TabPagerShell>;
}
