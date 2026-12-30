import React from 'react';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';

/**
 * Segment loading boundary inside `(tabs)/layout.tsx`.
 * Renders bare skeleton (layout shell already wraps the route group).
 */
export default function TabsLoading(): React.ReactElement {
    return <DashboardSkeleton />;
}
