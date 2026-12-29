'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Cancel01Icon,
  Compass01Icon,
  Download01Icon,
  PlusSignSquareIcon,
  Share01Icon,
  SmartPhone01Icon,
} from '@hugeicons/core-free-icons';
import { AppIcon, IconSquircle } from '@/components/ui/AppIcon';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

/**
 * Non-intrusive inline install card rendered below the fold on the Dashboard.
 * Supports Android WebAPK 1-tap install, iOS Safari / alt-browser 2-step guides,
 * and Bulgarian in-app WebView guidance (Viber, Instagram, Facebook, TikTok).
 */
export function InstallAppCard(): React.ReactElement | null {
  const {
    isStandalone,
    platform,
    isIosSafari,
    isInAppBrowser,
    canPromptInstall,
    isDismissed,
    promptInstall,
    dismiss,
  } = useInstallPrompt();

  const [isPrompting, setIsPrompting] = useState(false);

  if (
    isStandalone ||
    isDismissed ||
    (!canPromptInstall && platform !== 'ios' && !isInAppBrowser)
  ) {
    return null;
  }

  const handleInstallClick = async (): Promise<void> => {
    if (isPrompting) return;
    setIsPrompting(true);
    try {
      await promptInstall();
    } finally {
      setIsPrompting(false);
    }
  };

  const dismissButton = (
    <button
      type="button"
      onClick={dismiss}
      aria-label="Скрий"
      className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none cursor-pointer motion-reduce:transition-none"
    >
      <span className="hidden sm:inline">Скрий</span>
      <AppIcon icon={Cancel01Icon} size={16} className="sm:hidden" />
    </button>
  );

  return (
    <section
      aria-label="Инсталиране на приложението"
      className="rounded-2xl border border-stone-200/70 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03),inset_0_1px_0_rgba(255,255,255,0.65)] p-4 sm:p-5 motion-reduce:transition-none motion-reduce:animate-none"
    >
      {canPromptInstall ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Image
              src="/icons/icon-192.png"
              alt="Finance Tracker"
              width={44}
              height={44}
              unoptimized
              className="w-11 h-11 rounded-xl shrink-0 border border-stone-200/70 shadow-xs"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-stone-900 text-balance">
                Инсталирай приложението
              </h2>
              <p className="text-xs text-stone-500 text-pretty">
                Бърз достъп от началния екран.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {dismissButton}
            <button
              type="button"
              onClick={handleInstallClick}
              disabled={isPrompting}
              className="min-h-[44px] min-w-[44px] px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none cursor-pointer motion-reduce:transition-none"
            >
              <AppIcon icon={Download01Icon} size={15} />
              <span>{isPrompting ? 'Отваряне…' : 'Инсталирай'}</span>
            </button>
          </div>
        </div>
      ) : isInAppBrowser ? (
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <IconSquircle size="md" className="bg-amber-50 text-amber-700 border-amber-200/70 shrink-0">
              <AppIcon icon={Compass01Icon} size={18} />
            </IconSquircle>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-stone-900 text-balance">
                Добавяне на началния екран
              </h2>
              <p className="text-xs text-stone-600 mt-0.5 leading-relaxed text-pretty">
                Отворете страницата в Chrome или Safari, за да я добавите на началния екран.
              </p>
            </div>
          </div>
          <div className="shrink-0">{dismissButton}</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <IconSquircle size="md" className="bg-emerald-50 text-emerald-700 border-emerald-200/70 shrink-0">
                <AppIcon icon={SmartPhone01Icon} size={18} />
              </IconSquircle>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-stone-900 text-balance">
                  Добави на началния екран
                </h2>
                <p className="text-xs text-stone-500 text-pretty">
                  Бърз достъп като самостоятелно приложение.
                </p>
              </div>
            </div>
            <div className="shrink-0">{dismissButton}</div>
          </div>

          <ol className="flex flex-col gap-2 text-xs text-stone-700 bg-stone-50/80 border border-stone-200/60 rounded-xl p-3">
            <li className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-white border border-stone-200 text-stone-700 text-[11px] font-semibold inline-flex items-center justify-center shrink-0 tabular-nums">
                1
              </span>
              <AppIcon icon={Share01Icon} size={14} className="text-stone-500 shrink-0" />
              <span>
                {isIosSafari
                  ? 'Натиснете бутона „Споделяне“ в лентата на Safari.'
                  : 'Отворете иконата „Споделяне“ в адресната лента или менюто на браузъра.'}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-white border border-stone-200 text-stone-700 text-[11px] font-semibold inline-flex items-center justify-center shrink-0 tabular-nums">
                2
              </span>
              <AppIcon icon={PlusSignSquareIcon} size={14} className="text-stone-500 shrink-0" />
              <span>Изберете „Добавяне на началния екран“ (Add to Home Screen).</span>
            </li>
          </ol>

          <p className="text-[11px] text-stone-500 text-pretty">
            Ще влезете в профила си веднъж след добавянето.
          </p>
        </div>
      )}
    </section>
  );
}
