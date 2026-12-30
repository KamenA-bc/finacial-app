import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { DashboardClient } from '@/components/dashboard/DashboardClient';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';

export const metadata: Metadata = {
  title: 'Табло | Finance Tracker',
  description: 'Персонално табло за приходи и разходи с анализ в реално време',
};

/**
 * Main dashboard page – Server Component (RSC).
 * Wrapped by `(tabs)/layout.tsx` (`TabPagerShell`).
 */
export default function DashboardPage(): React.ReactElement {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardClient />
    </Suspense>
  );
}
