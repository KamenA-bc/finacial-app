import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ForgotPasswordPage from './page';
import type { UseInstallPromptResult } from '@/hooks/useInstallPrompt';

const mockResetPassword = vi.fn();
const mockUseInstallPrompt = vi.fn<() => UseInstallPromptResult>();

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    resetPassword: mockResetPassword,
  }),
}));

vi.mock('@/hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => mockUseInstallPrompt(),
}));

function makeInstallState(overrides: Partial<UseInstallPromptResult> = {}): UseInstallPromptResult {
  return {
    isStandalone: false,
    platform: 'desktop',
    isIosSafari: false,
    isInAppBrowser: false,
    canPromptInstall: false,
    isDismissed: false,
    promptInstall: vi.fn().mockResolvedValue('unavailable'),
    dismiss: vi.fn(),
    ...overrides,
  };
}

describe('ForgotPasswordPage iOS standalone notice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResetPassword.mockResolvedValue({ error: null });
  });

  it('shows the Bulgarian Safari reset callout only in iOS standalone mode', () => {
    mockUseInstallPrompt.mockReturnValue(makeInstallState({ isStandalone: true, platform: 'ios' }));
    render(<ForgotPasswordPage />);

    const note = screen.getByRole('note');
    expect(note).toBeInTheDocument();
    expect(note).toHaveTextContent(/Safari/);
    expect(note).toHaveTextContent(/отделна сесия/);
  });

  it('hides the callout on non-standalone iOS, Android, and desktop', () => {
    for (const state of [
      makeInstallState({ isStandalone: false, platform: 'ios' }),
      makeInstallState({ isStandalone: true, platform: 'android' }),
      makeInstallState({ isStandalone: false, platform: 'desktop' }),
    ]) {
      mockUseInstallPrompt.mockReturnValue(state);
      const { unmount } = render(<ForgotPasswordPage />);
      expect(screen.queryByRole('note')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('keeps existing password reset form submission functional', async () => {
    mockUseInstallPrompt.mockReturnValue(makeInstallState({ isStandalone: true, platform: 'ios' }));
    render(<ForgotPasswordPage />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith('user@example.com');
    });
    expect(
      screen.getByText('If an account exists with that email, a reset link has been sent.')
    ).toBeInTheDocument();
  });
});
