import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QrScannerModal } from './QrScannerModal';

vi.mock('@/lib/qrDetector', () => ({
  detectQrFromSource: vi.fn().mockResolvedValue(null),
  isSecureCameraContext: vi.fn().mockReturnValue(true),
}));

vi.mock('@/hooks/useBodyScrollLock', () => ({
  useBodyScrollLock: vi.fn(),
}));

describe('QrScannerModal', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalInnerWidth = window.innerWidth;
  const getUserMediaMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getUserMediaMock.mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: getUserMediaMock },
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: originalInnerWidth, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      configurable: true,
    });
  });

  it('waits for explicit user gesture before calling getUserMedia when requireUserGesture is true', async () => {
    render(
      <QrScannerModal
        isOpen={true}
        onClose={vi.fn()}
        onScanSuccess={vi.fn()}
        requireUserGesture={true}
      />
    );

    expect(screen.getByText('Готово за сканиране')).toBeInTheDocument();
    const startBtn = screen.getByRole('button', { name: 'Стартирай камерата' });
    expect(startBtn).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Избери от галерия' })).toBeInTheDocument();
    expect(getUserMediaMock).not.toHaveBeenCalled();

    fireEvent.click(startBtn);
    await waitFor(() => {
      expect(getUserMediaMock).toHaveBeenCalled();
    });
  });

  it('preserves default mobile auto-camera initialization when requireUserGesture is omitted', async () => {
    render(
      <QrScannerModal
        isOpen={true}
        onClose={vi.fn()}
        onScanSuccess={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Стартирай камерата' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(getUserMediaMock).toHaveBeenCalled();
    });
  });
});
