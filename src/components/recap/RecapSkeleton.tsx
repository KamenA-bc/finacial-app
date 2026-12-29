import React from 'react';

export function RecapSkeleton(): React.ReactElement {
  return (
    <div
      data-testid="recap-skeleton"
      role="status"
      aria-busy="true"
      aria-label="Зареждане на финансовия обзор…"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F6F2EA] sm:bg-[#E7E2D8] sm:p-4"
    >
      <span className="sr-only">Зареждане на финансовия обзор…</span>

      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#F6F2EA] text-[#141413] sm:aspect-[9/16] sm:h-[min(860px,calc(100dvh-2rem))] sm:w-auto sm:max-w-[calc(100vw-2rem)] sm:rounded-[28px] sm:shadow-[0_24px_64px_rgba(20,20,19,0.18)] sm:ring-1 sm:ring-stone-900/12">
        <div className="px-3 pt-3">
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3, 4].map((segment) => (
              <div
                key={segment}
                className="h-1 flex-1 rounded-full bg-[#141413]/12 animate-pulse"
              />
            ))}
          </div>

          <div className="mt-2 flex items-center justify-end gap-1.5">
            <div className="h-11 w-11 rounded-full border border-[#141413]/15 bg-[#FAF8F4]/90 animate-pulse" />
            <div className="h-11 w-11 rounded-full border border-[#141413]/15 bg-[#FAF8F4]/90 animate-pulse" />
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between px-5 pt-4 pb-6">
          <div className="flex flex-col gap-4">
            <div className="h-6 w-28 rounded-full bg-[#141413]/10 animate-pulse" />
            <div className="space-y-2.5">
              <div className="h-10 w-3/4 rounded-xl bg-[#141413]/12 animate-pulse" />
              <div className="h-10 w-1/2 rounded-xl bg-[#141413]/10 animate-pulse" />
            </div>
            <div className="h-4 w-5/6 rounded-md bg-[#141413]/8 animate-pulse" />
          </div>

          <div className="rounded-2xl border border-[#141413]/15 bg-[#FAF8F4]/90 p-5">
            <div className="h-3.5 w-24 rounded bg-[#141413]/10 animate-pulse" />
            <div className="mt-3 h-11 w-2/3 rounded-xl bg-[#141413]/12 animate-pulse" />
            <div className="mt-4 h-3 w-full rounded-full bg-[#141413]/8 animate-pulse" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#141413]/15 bg-[#FAF8F4]/90 p-4">
              <div className="h-8 w-16 rounded-lg bg-[#141413]/12 animate-pulse" />
              <div className="mt-2 h-3 w-20 rounded bg-[#141413]/8 animate-pulse" />
            </div>
            <div className="rounded-2xl border border-[#141413]/15 bg-[#FAF8F4]/90 p-4">
              <div className="h-8 w-16 rounded-lg bg-[#141413]/12 animate-pulse" />
              <div className="mt-2 h-3 w-20 rounded bg-[#141413]/8 animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
