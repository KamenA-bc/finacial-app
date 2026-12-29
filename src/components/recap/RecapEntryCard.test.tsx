import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { logError } from '@/lib/errorLogger';
import { RecapEntryCard } from './RecapEntryCard';

vi.mock('@/lib/errorLogger', () => ({
  logError: vi.fn(),
}));

const localDate = (year: number, month: number, day: number): Date =>
  new Date(year, month - 1, day, 12, 0, 0);

describe('RecapEntryCard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(logError).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders yearly prompt from 15 Dec to 6 Jan with correct copy and link href', () => {
    const { unmount } = render(<RecapEntryCard today={localDate(2026, 12, 15)} />);

    expect(screen.getByText('Твоята 2026 е готова')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Виж прегледа' });
    expect(link.getAttribute('href')).toBe('/recap/2026');
    unmount();

    render(<RecapEntryCard today={localDate(2027, 1, 6)} />);
    expect(screen.getByText('Твоята 2026 е готова')).toBeTruthy();
  });

  it('hides yearly prompt on 7 Jan after the window closes', () => {
    const { container } = render(<RecapEntryCard today={localDate(2027, 1, 7)} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders monthly prompt with lowercase Bulgarian month name and link href', () => {
    render(<RecapEntryCard today={localDate(2027, 2, 3)} />);

    expect(screen.getByText('Твоят януари накратко')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Виж прегледа' });
    expect(link.getAttribute('href')).toBe('/recap/2027-01');
  });

  it('returns null outside the active prompt window', () => {
    const { container } = render(<RecapEntryCard today={localDate(2027, 3, 15)} />);
    expect(container.firstChild).toBeNull();
  });

  it('hides card on dismiss and persists only the boolean flag key', () => {
    render(<RecapEntryCard today={localDate(2026, 12, 24)} />);

    const dismissButton = screen.getByRole('button', { name: 'Скрий' });
    fireEvent.click(dismissButton);

    expect(screen.queryByText('Твоята 2026 е готова')).toBeNull();
    expect(window.localStorage.getItem('recap-dismissed:2026')).toBe('1');
    expect(window.localStorage.length).toBe(1);
  });

  it('stays hidden on subsequent mount when dismissal flag is set', () => {
    window.localStorage.setItem('recap-dismissed:2027-01', '1');
    const { container } = render(<RecapEntryCard today={localDate(2027, 2, 2)} />);
    expect(container.firstChild).toBeNull();
  });

  it('does not crash and logs warning when localStorage throws on read and write', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    render(<RecapEntryCard today={localDate(2026, 12, 24)} />);
    expect(screen.getByText('Твоята 2026 е готова')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Скрий' }));
    expect(screen.queryByText('Твоята 2026 е готова')).toBeNull();
    expect(logError).toHaveBeenCalledWith(
      'recap_entry_storage',
      expect.any(Error),
      { periodKey: '2026', operation: 'write' },
      'warning',
    );
  });
});
