import React from 'react';
import type { Metadata } from 'next';
import { HistoryClient } from '@/components/history/HistoryClient';

export const metadata: Metadata = {
    title: 'История | Finance Tracker',
    description: 'Месечни и дневни финансови обобщения по години',
};

export default function HistoryPage(): React.ReactElement {
    return <HistoryClient />;
}
