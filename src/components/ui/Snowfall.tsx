'use client';

import { useEffect, useRef, useState } from 'react';

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmplitude: number;
  driftSpeed: number;
  driftPhase: number;
  fillStyle: string;
}

/**
 * Light-mode friendly crystalline tints so snow stays visible against
 * the warm off-white (#faf9f7) surface without lowering text contrast.
 */
const FLAKE_COLORS = [
  '148, 163, 184', // slate-400
  '130, 158, 190', // soft ice blue-slate
  '163, 181, 204', // pale winter blue
  '203, 213, 225', // slate-300 highlight
] as const;

const MAX_DPR = 2;
const MAX_FRAME_DELTA_SECONDS = 0.05;
/** Throttle to ~30fps: imperceptible for slow snow, cuts mobile GPU/battery use by 50–75%. */
const MIN_FRAME_INTERVAL_MS = 32;

/**
 * Returns true during the Christmas/holiday window (December 1 – January 7 inclusive).
 * Uses local calendar date so the effect matches the user's holiday season.
 */
export function isChristmasSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0-indexed: 0 = Jan, 11 = Dec
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

/**
 * Scales snowflake count to viewport width so mobile phones stay light on GPU/battery.
 */
export function getFlakeCount(viewportWidth: number): number {
  if (viewportWidth <= 0) return 0;
  if (viewportWidth < 480) return 32;
  if (viewportWidth < 768) return 44;
  if (viewportWidth < 1280) return 56;
  return 68;
}

function resetFlake(flake: Snowflake, width: number, height: number, scatterY: boolean): void {
  const radius = 1.2 + Math.random() * 2.4;
  const color = FLAKE_COLORS[Math.floor(Math.random() * FLAKE_COLORS.length)] ?? FLAKE_COLORS[0];
  const opacity = (0.28 + Math.random() * 0.38).toFixed(3);

  flake.x = Math.random() * width;
  flake.y = scatterY ? Math.random() * height : -radius * 2;
  flake.radius = radius;
  flake.speedY = 18 + radius * 11 + Math.random() * 14;
  flake.driftAmplitude = 8 + Math.random() * 18;
  flake.driftSpeed = 0.4 + Math.random() * 0.7;
  flake.driftPhase = Math.random() * Math.PI * 2;
  flake.fillStyle = `rgba(${color}, ${opacity})`;
}

function createFlake(width: number, height: number, scatterY: boolean): Snowflake {
  const flake: Snowflake = {
    x: 0,
    y: 0,
    radius: 0,
    speedY: 0,
    driftAmplitude: 0,
    driftSpeed: 0,
    driftPhase: 0,
    fillStyle: '',
  };
  resetFlake(flake, width, height, scatterY);
  return flake;
}

/**
 * Non-interactive, canvas-based seasonal snowfall overlay.
 * - Single fixed DOM node with `pointer-events-none` and `aria-hidden="true"`
 * - Layered at `z-[5]` (above page surface, below sticky `backdrop-blur` header `z-10`,
 *   filter popover `z-40`, and all modals/tooltips/toasts `z-50`)
 * - Defers activation via `requestIdleCallback`, throttles to ~30fps,
 *   auto-pauses when the tab is hidden, and disables under `prefers-reduced-motion`
 */
export function Snowfall(): React.ReactElement | null {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!isChristmasSeason()) return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    const cancelScheduledEnable = (): void => {
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
        idleHandle = null;
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
        timeoutHandle = null;
      }
    };

    const scheduleEnable = (): void => {
      cancelScheduledEnable();
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(() => {
          idleHandle = null;
          setEnabled(true);
        }, { timeout: 500 });
      } else {
        timeoutHandle = window.setTimeout(() => {
          timeoutHandle = null;
          setEnabled(true);
        }, 250);
      }
    };

    const syncPreference = (): void => {
      if (motionQuery?.matches) {
        cancelScheduledEnable();
        setEnabled(false);
      } else {
        scheduleEnable();
      }
    };

    syncPreference();
    if (!motionQuery) {
      return cancelScheduledEnable;
    }

    motionQuery.addEventListener('change', syncPreference);
    return () => {
      cancelScheduledEnable();
      motionQuery.removeEventListener('change', syncPreference);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let currentDpr = 0;
    let flakes: Snowflake[] = [];
    let rafId: number | null = null;
    let resizeRafId: number | null = null;
    let lastTime = 0;

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width || window.innerWidth));
      const nextHeight = Math.max(1, Math.round(rect.height || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      // Avoid reallocating the GPU backing store on identical dimensions
      if (nextWidth === width && nextHeight === height && dpr === currentDpr) {
        return;
      }

      const prevWidth = width;
      width = nextWidth;
      height = nextHeight;
      currentDpr = dpr;

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = getFlakeCount(width);
      if (flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () => createFlake(width, height, true));
      } else {
        if (prevWidth > 0 && width < prevWidth) {
          for (const flake of flakes) {
            if (flake.x > width) {
              flake.x = Math.random() * width;
            }
          }
        }
        if (flakes.length < targetCount) {
          while (flakes.length < targetCount) {
            flakes.push(createFlake(width, height, true));
          }
        } else if (flakes.length > targetCount) {
          flakes.length = targetCount;
        }
      }
    };

    const handleResize = (): void => {
      if (resizeRafId !== null) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = null;
        resize();
      });
    };

    const drawFrame = (timestamp: number): void => {
      if (lastTime === 0) {
        lastTime = timestamp;
      } else if (timestamp - lastTime < MIN_FRAME_INTERVAL_MS) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }

      const dt = Math.min((timestamp - lastTime) / 1000, MAX_FRAME_DELTA_SECONDS);
      lastTime = timestamp;

      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        flake.y += flake.speedY * dt;
        flake.driftPhase += flake.driftSpeed * dt;
        const x = flake.x + Math.sin(flake.driftPhase) * flake.driftAmplitude;

        if (flake.y - flake.radius > height) {
          resetFlake(flake, width, height, false);
        }

        ctx.beginPath();
        ctx.arc(x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fillStyle = flake.fillStyle;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = (): void => {
      if (rafId !== null || document.hidden) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(drawFrame);
    };

    const stopLoop = (): void => {
      if (rafId === null) return;
      window.cancelAnimationFrame(rafId);
      rafId = null;
    };

    const handleVisibilityChange = (): void => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    resize();
    startLoop();

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLoop();
      if (resizeRafId !== null) {
        window.cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
    />
  );
}
