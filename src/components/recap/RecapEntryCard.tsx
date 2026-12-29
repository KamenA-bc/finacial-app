'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import { logError } from '@/lib/errorLogger';
import { getActiveRecapPrompt } from '@/lib/recap/prompt';
import { MONTH_NAMES_BG } from '@/lib/constants';

export interface RecapEntryCardProps {
  /** Optional date override for deterministic testing. */
  today?: Date;
}

const DISMISS_PREFIX = 'recap-dismissed:';

const emptySubscribe = () => () => {};

const subscribeStorage = (callback: () => void): (() => void) => {
  if (typeof window === 'undefined') {
    return () => {};
  }
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('storage', callback);
  };
};

const readDismissedFlag = (storageKey: string, periodKey: string): boolean => {
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch (err) {
    logError('recap_entry_storage', err, { periodKey, operation: 'read' }, 'warning');
    return false;
  }
};

const writeDismissedFlag = (storageKey: string, periodKey: string): void => {
  try {
    window.localStorage.setItem(storageKey, '1');
  } catch (err) {
    logError('recap_entry_storage', err, { periodKey, operation: 'write' }, 'warning');
  }
};

export function RecapEntryCard({ today }: RecapEntryCardProps): React.ReactElement | null {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const prompt = useMemo(() => {
    if (!mounted) {
      return null;
    }
    return getActiveRecapPrompt(today ?? new Date());
  }, [mounted, today]);

  const storageKey = prompt ? `${DISMISS_PREFIX}${prompt.periodKey}` : '';

  const isPersistedDismissed = useSyncExternalStore(
    subscribeStorage,
    () => (storageKey && prompt ? readDismissedFlag(storageKey, prompt.periodKey) : false),
    () => false,
  );

  if (!mounted || !prompt || isPersistedDismissed || dismissedKey === storageKey) {
    return null;
  }

  const isYear = prompt.kind === 'year';
  const monthNumber = isYear ? 0 : Number(prompt.periodKey.slice(5, 7));
  const monthNameLower = isYear
    ? ''
    : MONTH_NAMES_BG[monthNumber - 1].toLocaleLowerCase('bg-BG');

  const eyebrow = isYear ? `${prompt.periodKey} WRAPPED` : 'ОБЗОР';

  const title = isYear
    ? `Твоята ${prompt.periodKey} е готова`
    : `Твоят ${monthNameLower} накратко`;

  const subtitle = isYear
    ? 'Цифри, навици и моменти от цялата година'
    : 'Краткият поглед върху изминалия месец';

  const handleDismiss = (): void => {
    writeDismissedFlag(storageKey, prompt.periodKey);
    setDismissedKey(storageKey);
  };

  return (
    <section
      aria-label={title}
      className="relative rounded-2xl border-2 border-[#141413] bg-[#F6F2EA] p-4 shadow-[4px_4px_0_#141413]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center rounded-full border border-[#141413] bg-[#D7F970] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] text-[#141413] uppercase">
            {eyebrow}
          </span>

          <h2 className="mt-2 text-lg leading-tight font-extrabold tracking-tight text-balance text-[#141413]">
            {title}
          </h2>

          <p className="mt-1 text-xs leading-relaxed text-pretty text-[#141413]/70">
            {subtitle}
          </p>

          <div className="mt-3.5">
            <Link
              href={`/recap/${prompt.periodKey}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#141413] px-5 text-sm font-semibold whitespace-nowrap text-[#FAF8F4] transition-transform duration-150 hover:bg-[#141413]/90 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#141413]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F2EA] focus-visible:outline-none"
            >
              <span>Виж прегледа</span>
              <AppIcon
                icon={ArrowRight01Icon}
                size={16}
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Скрий"
          className="-mt-1.5 -mr-1.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#141413]/60 transition-transform duration-150 hover:bg-[#141413]/8 hover:text-[#141413] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#141413]/40 focus-visible:outline-none"
        >
          <AppIcon icon={Cancel01Icon} size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
