import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { InstallAppCard } from './InstallAppCard';
import type { UseInstallPromptResult } from '@/hooks/useInstallPrompt';

const mockUseInstallPrompt = vi.fn<() => UseInstallPromptResult>();

vi.mock('@/hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => mockUseInstallPrompt(),
}));

function makeState(overrides: Partial<UseInstallPromptResult> = {}): UseInstallPromptResult {
  return {
    isStandalone: false,
    platform: 'desktop',
    isIosSafari: false,
    isInAppBrowser: false,
    canPromptInstall: false,
    isDismissed: false,
    promptInstall: vi.fn().mockResolvedValue('accepted'),
    dismiss: vi.fn(),
    ...overrides,
  };
}

describe('InstallAppCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when already standalone, dismissed, or ineligible desktop', () => {
    mockUseInstallPrompt.mockReturnValue(makeState({ isStandalone: true, canPromptInstall: true }));
    const r1 = render(<InstallAppCard />);
    expect(r1.container.firstChild).toBeNull();
    r1.unmount();

    mockUseInstallPrompt.mockReturnValue(makeState({ isDismissed: true, canPromptInstall: true }));
    const r2 = render(<InstallAppCard />);
    expect(r2.container.firstChild).toBeNull();
    r2.unmount();

    mockUseInstallPrompt.mockReturnValue(makeState({ platform: 'desktop', canPromptInstall: false }));
    const r3 = render(<InstallAppCard />);
    expect(r3.container.firstChild).toBeNull();
  });

  it('renders Android install card and triggers promptInstall and dismiss', async () => {
    const promptInstall = vi.fn().mockResolvedValue('accepted');
    const dismiss = vi.fn();
    mockUseInstallPrompt.mockReturnValue(
      makeState({ platform: 'android', canPromptInstall: true, promptInstall, dismiss })
    );

    render(<InstallAppCard />);

    expect(screen.getByText('Инсталирай приложението')).toBeInTheDocument();
    expect(screen.getByText('Бърз достъп от началния екран.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Finance Tracker' })).toHaveAttribute('src', '/icons/icon-192.png');

    fireEvent.click(screen.getByRole('button', { name: 'Инсталирай' }));
    await waitFor(() => {
      expect(promptInstall).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Скрий' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('renders iOS Safari 2-step install guide with sign-in note', () => {
    mockUseInstallPrompt.mockReturnValue(
      makeState({ platform: 'ios', isIosSafari: true, isInAppBrowser: false })
    );

    render(<InstallAppCard />);

    expect(screen.getByText('Добави на началния екран')).toBeInTheDocument();
    expect(screen.getByText(/лентата на Safari/)).toBeInTheDocument();
    expect(screen.getByText('Ще влезете в профила си веднъж след добавянето.')).toBeInTheDocument();
  });

  it('renders alternate iOS browser copy when not Safari', () => {
    mockUseInstallPrompt.mockReturnValue(
      makeState({ platform: 'ios', isIosSafari: false, isInAppBrowser: false })
    );

    render(<InstallAppCard />);

    expect(screen.getByText(/адресната лента или менюто на браузъра/)).toBeInTheDocument();
  });

  it('renders in-app WebView guidance for Viber/Instagram/TikTok', () => {
    mockUseInstallPrompt.mockReturnValue(
      makeState({ platform: 'android', isInAppBrowser: true, canPromptInstall: false })
    );

    render(<InstallAppCard />);

    expect(
      screen.getByText('Отворете страницата в Chrome или Safari, за да я добавите на началния екран.')
    ).toBeInTheDocument();
  });
});
