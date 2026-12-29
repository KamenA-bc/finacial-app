import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RecapClient } from '@/components/recap/RecapClient';
import { formatPeriodLabel, parseRecapPeriod } from '@/lib/recap';

interface RecapPageProps {
  params: Promise<{ period: string }>;
}

export async function generateMetadata({
  params,
}: RecapPageProps): Promise<Metadata> {
  const { period: rawPeriod } = await params;
  const parsed = parseRecapPeriod(rawPeriod, new Date());

  if (!parsed) {
    return {
      title: 'Финансов обзор',
    };
  }

  return {
    title: `Преглед на ${formatPeriodLabel(parsed)}`,
  };
}

export default async function RecapPage({
  params,
}: RecapPageProps): Promise<React.ReactElement> {
  const { period: rawPeriod } = await params;
  const parsed = parseRecapPeriod(rawPeriod, new Date());

  if (!parsed) {
    notFound();
  }

  return <RecapClient period={parsed} />;
}
