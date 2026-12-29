import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { computeRecap } from '@/lib/recap/computeRecap';
import { parseRecapPeriod } from '@/lib/recap/period';
import type { RecapData } from '@/lib/recap/types';
import { useToastStore } from '@/store/toastStore';

const { mockLogError, mockRenderShareCardBlob } = vi.hoisted(() => ({
  mockLogError: vi.fn(),
  mockRenderShareCardBlob: vi.fn(),
}));

vi.mock('@/lib/errorLogger', () => ({
  logError: mockLogError,
}));

vi.mock('@/lib/recap/shareCard', async () => {
  const actual = await vi.importActual<typeof import('@/lib/recap/shareCard')>(
    '@/lib/recap/shareCard',
  );
  return {
    ...actual,
    renderShareCardBlob: mockRenderShareCardBlob,
  };
});

import { ShareRecapButton } from './ShareRecapButton';

function createRecapFixture(): RecapData {
  const today = new Date(2026, 11, 31);
  const period = parseRecapPeriod('2026', today)!;
  return computeRecap({
    income: [
      {
        id: 'inc-1',
        date: '2026-01-10',
        amount: 2500,
        description: 'Секретна заплата',
        isWorkIncome: true,
        isWithKami: false,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        date: '2026-01-15',
        amount: 320,
        description: 'Секретен търговец',
        category: 'Eating out',
        isWorkExpense: false,
        isWithKami: false,
        isWithOthers: false,
      },
    ],
    period,
    today,
  });
}

describe('ShareRecapButton', () => {
  const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
  const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    useToastStore.setState({
      isOpen: false,
      message: '',
      variant: 'success',
      id: 0,
    });
  });

  afterEach(() => {
    cleanup();

    if (originalCanShare) {
      Object.defineProperty(navigator, 'canShare', originalCanShare);
    } else {
      delete (navigator as unknown as { canShare?: unknown }).canShare;
    }

    if (originalShare) {
      Object.defineProperty(navigator, 'share', originalShare);
    } else {
      delete (navigator as unknown as { share?: unknown }).share;
    }

    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders an accessible touch-friendly button with no <img> blob preview', () => {
    const recap = createRecapFixture();
    const { container } = render(<ShareRecapButton recap={recap} hideAmounts={false} />);

    const button = screen.getByRole('button', { name: 'Сподели' });
    expect(button.getAttribute('data-story-interactive')).toBe('true');
    expect(button.className).toContain('min-h-[44px]');
    expect(button.className).toContain('rounded-lg');
    expect(button.className).toContain('active:scale-[0.97]');
    expect(button.className).toContain('focus-visible:ring-2');
    expect(container.querySelector('img')).toBeNull();
  });

  it('shares the PNG file via navigator.share when navigator.canShare supports files and shows busy state', async () => {
    const recap = createRecapFixture();
    const pngBlob = new Blob(['png-data'], { type: 'image/png' });

    let resolveBlob!: (blob: Blob) => void;
    mockRenderShareCardBlob.mockReturnValue(
      new Promise<Blob>((resolve) => {
        resolveBlob = resolve;
      }),
    );

    const canShare = vi.fn().mockReturnValue(true);
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShare });
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });

    const createObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;

    render(<ShareRecapButton recap={recap} hideAmounts={true} />);
    const button = screen.getByRole('button', { name: 'Сподели' }) as HTMLButtonElement;

    fireEvent.click(button);

    await waitFor(() => {
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('aria-busy')).toBe('true');
    });

    resolveBlob(pngBlob);

    await waitFor(() => {
      expect(share).toHaveBeenCalledTimes(1);
    });

    const sharePayload = share.mock.calls[0][0] as { files: File[]; title: string };
    expect(sharePayload.files).toHaveLength(1);
    expect(sharePayload.files[0].name).toBe('recap-2026.png');
    expect(sharePayload.files[0].type).toBe('image/png');
    expect(sharePayload.title).toContain('2026');
    expect(canShare).toHaveBeenCalledTimes(1);
    expect(createObjectURL).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-busy')).toBe('false');
    });
  });

  it('falls back to anchor download and revokes the object URL when Web Share files are unsupported', async () => {
    const recap = createRecapFixture();
    const pngBlob = new Blob(['png-data'], { type: 'image/png' });
    mockRenderShareCardBlob.mockResolvedValue(pngBlob);

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn(),
    });

    const createObjectURL = vi.fn().mockReturnValue('blob:recap-2026');
    const revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      const { container } = render(<ShareRecapButton recap={recap} hideAmounts={false} />);
      fireEvent.click(screen.getByRole('button', { name: 'Сподели' }));

      await waitFor(() => {
        expect(clickSpy).toHaveBeenCalledTimes(1);
      });

      const clickedAnchor = clickSpy.mock.instances[0] as HTMLAnchorElement;
      expect(clickedAnchor.download).toBe('recap-2026.png');
      expect(clickedAnchor.href).toBe('blob:recap-2026');
      expect(createObjectURL).toHaveBeenCalledWith(pngBlob);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:recap-2026');
      expect(container.querySelector('img')).toBeNull();
      expect(mockLogError).not.toHaveBeenCalled();
    } finally {
      clickSpy.mockRestore();
    }
  });

  it('ignores AbortError silently without logging or showing an error toast', async () => {
    const recap = createRecapFixture();
    const pngBlob = new Blob(['png-data'], { type: 'image/png' });
    mockRenderShareCardBlob.mockResolvedValue(pngBlob);

    const abortError = new DOMException('User cancelled', 'AbortError');
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(abortError),
    });

    render(<ShareRecapButton recap={recap} hideAmounts={false} />);
    const button = screen.getByRole('button', { name: 'Сподели' }) as HTMLButtonElement;
    fireEvent.click(button);

    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });

    expect(mockLogError).not.toHaveBeenCalled();
    expect(useToastStore.getState().isOpen).toBe(false);
  });

  it('logs non-abort failures with PII-free metadata and shows an error toast', async () => {
    const recap = createRecapFixture();
    const pngBlob = new Blob(['png-data'], { type: 'image/png' });
    mockRenderShareCardBlob.mockResolvedValue(pngBlob);

    const shareFailure = new Error('Share sheet failed');
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(shareFailure),
    });

    render(<ShareRecapButton recap={recap} hideAmounts={true} />);
    fireEvent.click(screen.getByRole('button', { name: 'Сподели' }));

    await waitFor(() => {
      expect(mockLogError).toHaveBeenCalledTimes(1);
    });

    expect(mockLogError).toHaveBeenCalledWith('recap_share', shareFailure, {
      periodKey: '2026',
      hideAmounts: true,
    });

    const loggedMetadata = JSON.stringify(mockLogError.mock.calls[0][2]);
    expect(loggedMetadata).not.toContain('Секретна заплата');
    expect(loggedMetadata).not.toContain('Секретен търговец');
    expect(loggedMetadata).not.toContain('2500');
    expect(loggedMetadata).not.toContain('320');

    const toast = useToastStore.getState();
    expect(toast.isOpen).toBe(true);
    expect(toast.variant).toBe('error');
  });

  it('logs and shows an error toast when canvas rendering returns null', async () => {
    const recap = createRecapFixture();
    mockRenderShareCardBlob.mockResolvedValue(null);

    render(<ShareRecapButton recap={recap} hideAmounts={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Сподели' }));

    await waitFor(() => {
      expect(mockLogError).toHaveBeenCalledTimes(1);
    });

    expect(mockLogError).toHaveBeenCalledWith(
      'recap_share',
      expect.any(Error),
      {
        periodKey: '2026',
        hideAmounts: false,
      },
    );
    expect(useToastStore.getState().isOpen).toBe(true);
    expect(useToastStore.getState().variant).toBe('error');
  });
});
