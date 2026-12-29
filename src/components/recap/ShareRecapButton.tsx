'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loading03Icon, Share08Icon } from '@hugeicons/core-free-icons';
import { AppIcon } from '@/components/ui/AppIcon';
import { logError } from '@/lib/errorLogger';
import {
  buildShareCardModel,
  DEFAULT_SHARE_THEME,
  renderShareCardBlob,
  type ShareCardTheme,
} from '@/lib/recap/shareCard';
import type { RecapData } from '@/lib/recap/types';
import { useToastStore } from '@/store/toastStore';

export interface ShareRecapButtonProps {
  readonly recap: RecapData;
  readonly hideAmounts: boolean;
  readonly theme?: ShareCardTheme;
  readonly className?: string;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') {
    return true;
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return true;
  }
  if (typeof err === 'object' && err !== null && 'name' in err) {
    return (err as { name: unknown }).name === 'AbortError';
  }
  return false;
}

function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ShareRecapButton({
  recap,
  hideAmounts,
  theme = DEFAULT_SHARE_THEME,
  className = '',
}: ShareRecapButtonProps) {
  const [isSharing, setIsSharing] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleShare = async () => {
    if (isSharing) return;
    setIsSharing(true);

    try {
      const model = buildShareCardModel(recap, { hideAmounts });
      const blob = await renderShareCardBlob(model, theme);

      if (!blob) {
        throw new Error('Failed to render recap share card');
      }

      const filename = `recap-${recap.period.key}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        typeof navigator.share === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: model.title,
        });
      } else {
        downloadBlob(blob, filename);
      }
    } catch (err) {
      if (isAbortError(err)) {
        return;
      }

      logError('recap_share', err, {
        periodKey: recap.period.key,
        hideAmounts,
      });
      useToastStore.getState().showToast('Неуспешно споделяне на картата', 'error');
    } finally {
      if (mountedRef.current) {
        setIsSharing(false);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      disabled={isSharing}
      aria-busy={isSharing}
      data-story-interactive="true"
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#141413] text-[#FAF8F4] hover:bg-[#141413]/90 border border-[#141413] transition-transform duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#141413]/40 focus-visible:outline-none disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 ${className}`.trim()}
    >
      <AppIcon
        icon={isSharing ? Loading03Icon : Share08Icon}
        size={16}
        className={isSharing ? 'animate-spin' : ''}
        aria-hidden="true"
      />
      <span>Сподели</span>
    </button>
  );
}
