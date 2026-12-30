import React from 'react';
import type { Metadata } from 'next';
import { StatisticsClient } from '@/components/statistics/StatisticsClient';

export const metadata: Metadata = {
    title: 'Статистика | Finance Tracker',
    description: 'Годишни KPI показатели, тенденции, рекорди и анализи',
};

export default function StatisticsPage(): React.ReactElement {
    return <StatisticsClient />;
}
