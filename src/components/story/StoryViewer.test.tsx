import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { StoryViewer, type StorySlide, type StorySlideRenderContext } from './StoryViewer';

function mockMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockStageRect(element: HTMLElement, width = 400, height = 800) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
}

function createSlides(
  spy?: (id: string, ctx: StorySlideRenderContext) => void
): StorySlide[] {
  return [
    {
      id: 'slide-1',
      durationMs: 4000,
      render: (ctx) => {
        spy?.('slide-1', ctx);
        return (
          <div>
            <h2>First Slide</h2>
            <button type="button" data-testid="slide-action">
              Action inside slide
            </button>
          </div>
        );
      },
    },
    {
      id: 'slide-2',
      durationMs: 4000,
      inkTone: 'light',
      render: (ctx) => {
        spy?.('slide-2', ctx);
        return (
          <div>
            <h2>Second Slide</h2>
            <input aria-label="Slide note" />
          </div>
        );
      },
    },
    {
      id: 'slide-3',
      durationMs: 4000,
      autoAdvance: false,
      render: (ctx) => {
        spy?.('slide-3', ctx);
        return <h2>Third Slide</h2>;
      },
    },
  ];
}

describe('StoryViewer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    document.body.style.overflow = '';
    document.body.style.touchAction = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.style.overflow = '';
    document.body.style.touchAction = '';
    vi.restoreAllMocks();
  });

  it('renders accessible region, live announcements, padded counter, progress segments, and locks body scroll', () => {
    const onClose = vi.fn();
    const renderSpy = vi.fn();
    const slides = createSlides(renderSpy);

    const { unmount } = render(
      <StoryViewer slides={slides} onClose={onClose} ariaLabel="Преглед на истории" />
    );

    const region = screen.getByRole('region', { name: 'Преглед на истории' });
    expect(region).toHaveAttribute('aria-roledescription', 'story');

    const liveRegion = screen.getByTestId('story-live-region');
    expect(liveRegion).toHaveAttribute('aria-live', 'polite');
    expect(liveRegion).toHaveTextContent('Слайд 1 от 3');

    const counter = screen.getByTestId('story-slide-counter');
    expect(counter).toHaveTextContent('01 / 03');
    expect(counter.className).toContain('text-[#141413]/75');

    // Only active slide is rendered as active
    expect(screen.getByText('First Slide')).toBeInTheDocument();
    expect(screen.queryByText('Second Slide')).not.toBeInTheDocument();
    expect(renderSpy).toHaveBeenCalledWith('slide-1', {
      isActive: true,
      reducedMotion: false,
    });
    expect(renderSpy).not.toHaveBeenCalledWith('slide-2', expect.anything());

    // Progress segments match slide count and use scaleX with transformOrigin left
    const progress = screen.getByTestId('story-progress');
    expect(progress).toHaveAttribute('data-ink-tone', 'dark');

    const segments = screen.getAllByTestId('story-progress-segment');
    expect(segments).toHaveLength(3);
    expect(segments[0]).toHaveAttribute('data-segment-state', 'active');
    expect(segments[1]).toHaveAttribute('data-segment-state', 'upcoming');
    expect(segments[2]).toHaveAttribute('data-segment-state', 'upcoming');

    const fills = screen.getAllByTestId('story-progress-fill');
    expect(fills[0].style.transform).toMatch(/^scaleX\(/);
    expect(fills[0].style.transformOrigin).toBe('left');

    // Body scroll locked on mount, restored on unmount
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('navigates via tap zones with directional transitions, adapts inkTone chrome, and ignores taps on interactive elements', () => {
    const onClose = vi.fn();
    const onIndexChange = vi.fn();
    const slides = createSlides();

    render(
      <StoryViewer
        slides={slides}
        onClose={onClose}
        onIndexChange={onIndexChange}
        ariaLabel="Тест"
      />
    );

    const stage = screen.getByTestId('story-stage');
    mockStageRect(stage, 400, 800);

    // Tap interactive button inside slide does not navigate
    const actionBtn = screen.getByTestId('slide-action');
    fireEvent.pointerDown(actionBtn, { pointerId: 1, clientX: 350, clientY: 400 });
    fireEvent.pointerUp(actionBtn, { pointerId: 1, clientX: 350, clientY: 400 });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 1 от 3');
    expect(onIndexChange).not.toHaveBeenCalled();

    // Tap right 70% (x = 300 of 400 => 75%) advances to slide 2 (forward, light ink)
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 300, clientY: 400 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 300, clientY: 400 });

    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 2 от 3');
    expect(screen.getByTestId('story-slide-counter')).toHaveTextContent('02 / 03');
    expect(screen.getByTestId('story-slide-counter').className).toContain('text-[#FAF8F4]/85');
    expect(screen.getByTestId('story-progress')).toHaveAttribute('data-ink-tone', 'light');
    expect(screen.getByRole('button', { name: 'Пауза' }).className).toContain('text-[#FAF8F4]');
    expect(screen.getByRole('button', { name: 'Затвори' }).className).toContain('text-[#FAF8F4]');
    expect(screen.getByText('Second Slide')).toBeInTheDocument();
    expect(onIndexChange).toHaveBeenCalledWith(1);

    // Forward directional transition classes applied
    const forwardActive = screen.getByTestId('story-slide-active');
    const forwardExiting = screen.getByTestId('story-slide-exiting');
    expect(forwardActive).toHaveAttribute('data-direction', 'forward');
    expect(forwardActive.className).toContain('slideEnterForward');
    expect(forwardExiting.className).toContain('slideExitForward');

    // Wait for outgoing slide exit transition (260ms) to unmount
    act(() => {
      vi.advanceTimersByTime(280);
    });
    expect(screen.queryByTestId('story-slide-exiting')).not.toBeInTheDocument();

    // Tap left 30% (x = 80 of 400 => 20%) goes back to slide 1 (backward, dark ink)
    fireEvent.pointerDown(stage, { pointerId: 3, clientX: 80, clientY: 400 });
    fireEvent.pointerUp(stage, { pointerId: 3, clientX: 80, clientY: 400 });

    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 1 от 3');
    expect(screen.getByTestId('story-slide-counter')).toHaveTextContent('01 / 03');
    expect(screen.getByTestId('story-progress')).toHaveAttribute('data-ink-tone', 'dark');
    expect(onIndexChange).toHaveBeenCalledWith(0);

    const backwardActive = screen.getByTestId('story-slide-active');
    const backwardExiting = screen.getByTestId('story-slide-exiting');
    expect(backwardActive).toHaveAttribute('data-direction', 'backward');
    expect(backwardActive.className).toContain('slideEnterBackward');
    expect(backwardExiting.className).toContain('slideExitBackward');
  });

  it('pauses on press-and-hold over 200ms and resumes on release without navigating', () => {
    const onClose = vi.fn();
    const slides = createSlides();

    render(<StoryViewer slides={slides} onClose={onClose} ariaLabel="Тест" />);

    const stage = screen.getByTestId('story-stage');
    mockStageRect(stage, 400, 800);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 320, clientY: 400 });

    act(() => {
      vi.advanceTimersByTime(250);
    });

    // Pause button reflects paused state while held
    expect(screen.getByRole('button', { name: 'Продължи' })).toBeInTheDocument();

    // Even if held for a long time, slide does not advance
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 1 от 3');

    // Releasing resumes playback and does NOT navigate
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 320, clientY: 400 });
    expect(screen.getByRole('button', { name: 'Пауза' })).toBeInTheDocument();
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 1 от 3');
  });

  it('closes on vertical swipe down greater than 80px', () => {
    const onClose = vi.fn();
    const slides = createSlides();

    render(<StoryViewer slides={slides} onClose={onClose} ariaLabel="Тест" />);

    const stage = screen.getByTestId('story-stage');
    mockStageRect(stage, 400, 800);

    // Small swipe down (50px) does not close or navigate
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 200, clientY: 250 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 200, clientY: 250 });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 1 от 3');

    // Swipe down > 80px closes
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 205, clientY: 310 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 205, clientY: 310 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports explicit close and pause/play buttons with accessible labels and 44px touch targets', () => {
    const onClose = vi.fn();
    const slides = createSlides();

    render(<StoryViewer slides={slides} onClose={onClose} ariaLabel="Тест" />);

    const pauseBtn = screen.getByRole('button', { name: 'Пауза' });
    const closeBtn = screen.getByRole('button', { name: 'Затвори' });

    expect(pauseBtn.className).toContain('min-h-[44px]');
    expect(pauseBtn.className).toContain('min-w-[44px]');
    expect(closeBtn.className).toContain('min-h-[44px]');
    expect(closeBtn.className).toContain('min-w-[44px]');

    fireEvent.click(pauseBtn);
    expect(screen.getByRole('button', { name: 'Продължи' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Продължи' }));
    expect(screen.getByRole('button', { name: 'Пауза' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles keyboard shortcuts (ArrowRight, Space, ArrowLeft, Escape, K) and ignores Space/K on interactive controls', () => {
    const onClose = vi.fn();
    const slides = createSlides();

    render(<StoryViewer slides={slides} onClose={onClose} ariaLabel="Тест" />);

    // ArrowRight -> slide 2
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 2 от 3');

    // Space / K ignored when target is an input inside slide 2
    const input = screen.getByLabelText('Slide note');
    input.focus();
    fireEvent.keyDown(input, { key: ' ', code: 'Space' });
    fireEvent.keyDown(input, { key: 'k' });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 2 от 3');
    expect(screen.getByRole('button', { name: 'Пауза' })).toBeInTheDocument();

    // Blur input -> K toggles pause, Space advances
    input.blur();
    fireEvent.keyDown(window, { key: 'K' });
    expect(screen.getByRole('button', { name: 'Продължи' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k' });
    expect(screen.getByRole('button', { name: 'Пауза' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 3 от 3');

    // ArrowLeft -> slide 2
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('story-live-region')).toHaveTextContent('Слайд 2 от 3');

    // Escape -> onClose
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('propagates reducedMotion: true to slide render context when prefers-reduced-motion matches', () => {
    mockMatchMedia(true);
    const renderSpy = vi.fn();
    const slides = createSlides(renderSpy);

    render(<StoryViewer slides={slides} onClose={vi.fn()} ariaLabel="Намалено движение" />);

    expect(renderSpy).toHaveBeenCalledWith('slide-1', {
      isActive: true,
      reducedMotion: true,
    });

    const activeSlideEl = screen.getByTestId('story-slide-active');
    expect(activeSlideEl.className).toContain('slideEnterReduced');
  });
});
