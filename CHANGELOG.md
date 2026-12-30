# Changelog

All notable changes to the Finance Tracker project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).


## [2026-12-30]

### Added
- **Clash Royale–Style Side-by-Side Mobile Tab Pager (`src/lib/tabPager.ts`, `src/components/layout/TabPagerShell.tsx`, `src/app/(tabs)/`, `src/components/history/HistoryClient.tsx`, `src/components/statistics/StatisticsClient.tsx`)**:
  - Replaced route-swapping tab swipes with a true side-by-side 3-pane horizontal `translate3d` pager (`Табло` · `История` · `Статистика`) mounted via the `(tabs)` Next.js App Router route group (URLs unchanged, desktop `sm:+` renders only the active child with zero extra DOM).
  - Dragging moves both the outgoing and incoming page simultaneously 1:1 with the thumb, synced with a continuous GPU-only sliding emerald pill (`0.0 → 2.0`) behind the bottom navigation tabs.
  - Tuned from production pager benchmarks (Vaul / Android `ViewPager` / Embla / Apple `UIScrollView`): `10px` direction-lock slop, `|dx| > |dy| * 1.4` horizontal lock, `25%` viewport commit threshold, `0.4 px/ms` rolling 80ms flick velocity (`>= 24px` min distance, anti-reversal guard, `±1` max step), Apple rational edge rubber-banding (`c = 0.40`), `220ms cubic-bezier(0.23, 1, 0.32, 1)` settle curve, mid-transition interrupt grab, independent vertical scroll per pane, and zero-remount URL sync via `history.replaceState`.
  - Protected horizontal scrolling inside `MonthlyTrendsChart` (`data-no-tab-swipe="true"`) and `.recharts-wrapper` (`touch-action: pan-y`). Removed superseded `useTabSwipeNavigation` and `tabSlideIn*` keyframes.
- **Mobile Bottom Tab Bar, Profile Avatar Popover & Centered Export Modal (`src/components/layout/DashboardLayout.tsx`, `src/components/ui/ExportModal.tsx`)**:
  - Replaced the mobile top nav strip and bottom `ExportDropdown` strip on `< sm` viewports with a clean top bar (`[Logo] <page title>` + circular profile avatar ring opening a minimal name/email/`Изход`-only popover), a persistent bottom tab bar (`Табло`, `История`, `Статистика`, `Още`), a minimal `Още` bottom sheet (`Експорт на данни` only), and a centered `ExportModal` locking background interaction (`inert` + `useBodyScrollLock`) with PDF/Excel/CSV and the Google Sheets import helper (desktop `sm:+` layout unchanged).
  - Lazily mounts `ExportModalContent` so `useStatisticsData(year)` runs zero times until the Export modal opens.
  - Added unit tests (`tabPager.test.ts`, `TabPagerShell.test.tsx`, `ExportModal.test.tsx`) and updated `DashboardClient.test.tsx`, `e2e/export.spec.ts`, `e2e/navigation.spec.ts`, and `e2e/quick-entry-ux.spec.ts`.
- **Quick Entry Mobile Capture, Inline Math Strip & 0ms Autocomplete (`src/lib/amountExpression.ts`, `src/lib/descriptionAutocomplete.ts`, `src/components/forms/QuickTransactionForm.tsx`, `e2e/quick-entry-ux.spec.ts`)**:
  - Added pure CSP-safe recursive-descent parser `src/lib/amountExpression.ts` (zero `eval`/`Function`) supporting Bulgarian `,` and `.` decimals, `+ − × ÷` precedence, and `÷2` split; switched `#quick-expense-amount` and `#quick-income-amount` to `type="text" inputMode="decimal"` with a progressively revealed `role="toolbar"` math strip (`+ − × ÷ ÷2` plus live preview & `=`) that preserves mobile keyboard focus (`onPointerDown` `preventDefault`).
  - Added pure 0ms in-memory suggestion engine `src/lib/descriptionAutocomplete.ts` reading solely from `useFinancialStore` (`expenseEntries` / `incomeEntries`, zero DB queries and zero `localStorage` writes) to rank recency-weighted habits and predict modal `{ category, isWorkExpense, isWithKami, isWithOthers }` / `{ isWorkIncome }` with accessible combobox keyboard (`ArrowDown`/`ArrowUp`/`Enter`/`Escape`) and touch support.
  - Added `e2e/quick-entry-ux.spec.ts` covering 375×812 above-the-fold layout, 2-column KPIs, mobile export placement, decimal math strip, and mocked-route autocomplete.

### Changed
- **Compact Mobile Dashboard & Above-the-Fold Quick Entry (`src/components/layout/DashboardLayout.tsx`, `src/components/ui/StatDisplay.tsx`, `src/components/dashboard/DashboardClient.tsx`, `src/components/dashboard/DashboardSkeleton.tsx`)**:
  - Tightened mobile `<main>` top padding (`pt-3 sm:pt-6`), moved `ExportDropdown` out of the mobile top row (`hidden sm:flex`) into a mobile-only bottom strip (`sm:hidden`) above `InstallAppCard` (keeping 1 visible trigger per viewport), compacted Profit Counters into a side-by-side 2-column grid with responsive `StatDisplay` typography, reordered `QuickTransactionForm` above `RecapEntryCard` on mobile (`order-1 lg:order-2` vs `order-2 lg:order-1`), and mirrored the exact geometry in `DashboardSkeleton` for 0.00 CLS.
- **Harness v2 Endurance, Quality Routing & Visual Verification (`harness/`, `scripts/harness/`, `.agents/`, `.github/workflows/ci.yml`, `package.json`, `AGENTS.md`)**:
  - Upgraded the autonomous harness end-to-end (`U-01`–`U-18`): native `agy usage --json` quota probing with hibernation-safe backoff, `stream-json` + `--json-schema` + `--effort xhigh` + `--no-server` reviewer runs, canonical `harness/runtime/handoffs/<id>/handoff.md`, orchestrator-owned commits (`finish-task.mjs --commit`), crash-safe `--resume` with orphan reaping and Windows NTFS atomic-write retries, `1x` flake retry with `flakes.jsonl` and baseline-`main` checks, and optional `--discover` hygiene loop.
  - Added Playwright visual screenshot capture (`scripts/harness/capture-screenshots.mjs`: `390x844` mobile & `1280x800` desktop PNGs + `console-errors.json`) wired into `ui-reviewer.md`'s 4-axis calibrated rubric, plus Track 1 quality-first model routing (`Gemini Neon (High)` for UI craft, complex/high-risk work, and reviewers) and upgraded `coder.md`, `planner.md`, `reviewer.md`, `security-reviewer.md`, `test-author.md`, and `plan-feature/SKILL.md`.
  - Wired `test:harness:unit` into `npm run validate`, added full `npm run test:harness` to CI (`validate` job), and made CI `graph-sync` advisory. Verified 29/29 harness tests passing (`guards.test.mjs`, `orchestrator.test.mjs`, `e2e-harness.test.mjs`).


## [2026-12-29]

### Added
- **Level 1 Installable PWA (`src/app/manifest.ts`, `public/icons/`, `src/hooks/useInstallPrompt.ts`, `src/components/pwa/InstallAppCard.tsx`, `e2e/pwa.spec.ts`)**:
  - Generated 8 lossless **5D Electric Mint & Forest** PNG icon assets (`192`, `512`, `maskable`, `monochrome`, `96×96` shortcut icons, `src/app/apple-icon.png`, `src/app/icon.png`) via Playwright Chromium (`docs/pwa-installable/icons/generate-pwa-icons.mjs`, zero new npm dependencies) with `src/lib/pwa/iconIntegrity.test.ts`.
  - Added `/manifest.webmanifest` (`standalone`, solid `#faf9f7`, Bulgarian `short_name: 'Финанси'`, Android long-press shortcuts `/?tab=expense` and `/?scan=1`).
  - Tightened `src/proxy.ts` `config.matcher` to an exact anchored regex exempting only Next internals, API routes, manifest/PWA icons, and existing `/recap/media/*` static assets (removing the broad image-extension wildcard); covered by `src/proxy.test.ts`.
  - Configured `viewportFit: 'cover'`, `themeColor: '#faf9f7'`, `appleWebApp` (`statusBarStyle: 'default'`), `formatDetection.telephone: false`, `#faf9f7` launch canvas + touch polish in `globals.css`, safe-area insets + mobile GPU-friendly header in `DashboardLayout`, all breakpoints of `StatusNotification`, auth pages, and error boundaries.
  - Added module-level `useSyncExternalStore` hook `useInstallPrompt` (literal `'1'` `pwa-install-dismissed` flag with PII-free `logError` in `catch`), inline below-the-fold `InstallAppCard` (Android 1-tap, iOS Safari/alt-browser 2-step, Bulgarian in-app WebViews), and iOS standalone Safari password-reset callout on `/forgot-password`.
  - Wired allowlisted `/?tab=expense` and `/?scan=1` shortcuts in `DashboardClient` and `QuickTransactionForm` with post-skeleton `window.history.replaceState` preserving history state, hash, and unrelated params, plus explicit `requireUserGesture` ready-state in `QrScannerModal`.
  - Added `e2e/pwa.spec.ts` (and gated `playwright.config.ts` `webServer` when `PLAYWRIGHT_TEST_BASE_URL` is set) and updated `ARCHITECTURE.md`.
- **Personal Year & Month in Review (`/recap/[period]`, `src/lib/recap/`, `src/components/recap/`, `src/components/story/`)**:
  - Added interactive story-style recap route supporting yearly (`YYYY`) and monthly (`YYYY-MM`) periods with server-side validation, pure recap engine (`computeRecap`, `pickPersona`, `buildSlides`, `shareCard`, `prompt`), and PNG share card export.
  - Upgraded to the **editorial Wrapped v2** architecture: route-scoped display fonts (`src/app/recap/[period]/layout.tsx`), full-bleed poster palettes (`EDITORIAL_THEMES` with `inkTone` contrast switching), self-hosted animated WebP reactions (`public/recap/media/` + `ReactionFrame`), thermal receipt (`ThermalReceipt`), Swiss Canvas poster (`shareCard`), editorial primitives (`editorial/`), and reduced-motion-safe v2 motion primitives (`KineticNumber`, `ClipReveal`, `EditorialStagger`, `SpringBar`, `InkStamp`).
  - Removed dead v1 SVG clip-art (`art/`), v1 motion primitives (`OdometerNumber`, `Reveal`, `GrowBar`, `Stamp`, `CoinFlip`, `motion.module.css`), and legacy `RECAP_THEMES`.
  - Added discoverability entry points: editorial poster `RecapEntryCard` on the Dashboard (recurring yearly Dec 15–Jan 6 prompt and Feb–Dec 1–7 monthly prompt, storing only a non-financial `recap-dismissed:<period>` boolean flag in `localStorage`) and a `'Преглед на годината'` button on Statistics when data exists.
  - Hardened recap error telemetry and resilience: wrapped `StoryViewer` and `RecapEntryCard` in `ErrorBoundary`, added PII-free `logError` logging across data loading (`recap_load`), media loading (`recap_media_load`), Canvas font loading (`recap_share_fonts`), share/export (`recap_share`), and dismissal storage (`recap_entry_storage`), plus safe `'Други'`/`'balanced'` fallbacks for legacy/unlisted DB categories.
  - Added Layer-1 branch isolation and subagent model-routing guards in `scripts/harness/hook-guard.mjs` + `AGENTS.md` (mechanically blocking direct `src/`, `supabase/`, `public/`, `e2e/` edits on `main`).
  - Updated `ARCHITECTURE.md` (routes, recap/editorial/media directories, `BGN_PER_EUR` constant, dismissal flag note) and `e2e/recap.spec.ts`.
- **Long-Running Agentic Coding Harness (`harness/`, `scripts/harness/`, `.agents/hooks.json`, `.agents/skills/plan-feature/SKILL.md`)**:
  - Added immutable-once-locked per-feature JSON contracts (`harness/features/<id>.json`), dependency queue (`harness/queue.json`), schemas, North Star anchor (`harness/PROJECT_GOAL.md`), rolling handover board (`harness/progress.md`), and per-feature run log directories (`harness/runs/<id>/`).
  - Added zero-dependency Node.js 24 scripts: `init.mjs` (preflight), `finish-task.mjs` (one-command guards + `validate` + conditional build + isolated mocked Playwright on `:3100` + `graph:update` + safe scoped commit), `lock-feature.mjs` (canonical SHA-256 `contractHash` lock + DAG cycle check + `--unblock` + `--verify`), `contract-guard.mjs`, `scope-guard.mjs`, `floor-guard.mjs` (diff-scoped anti-cheat + redacted secret check), `model-router.mjs` (complexity routing + mechanical safety floor + escalation), `hook-guard.mjs` (Layer-1 `PreToolUse` active only when `HARNESS_RUN_ID` is set), `windows-keepawake.ps1`, and `orchestrator.mjs` (zero-LLM state machine, worktree isolation, quota-reset revival + `resume-state.json`, parallel read-only review panel, opt-in TDD Test-Author, High-Risk Spotlight in `MORNING_REPORT.md`).
  - Added `npm run test:harness` (`node --test scripts/harness/*.test.mjs`, 14 passing tests), concise Harness Mode clause in `AGENTS.md`, `.gitignore` rules (tracking compact harness specs/logs while ignoring `runtime/` and `evidence/`), and `.graphifyignore` exclusions.

### Changed
- **AI Harness Hardening & Graphify Indexing Cleanup**:
  - Updated `.graphifyignore` to exclude configs, docs, changelogs, `*.test.ts(x)`, and `e2e/`, cutting noise from the code map (688 → 425 nodes, 41 → 27 communities) and refreshing `graphify-out/GRAPH_REPORT.md`.
  - Tightened `eslint.config.mjs` with `--max-warnings=0` and errors banning Tailwind `dark:` classes in `src/`, silent promise swallowing (`.then(null, …)` / empty rejection handlers), and hardcoded `лв.`/`€` JSX text literals.
  - Added `scripts/check-rls-migrations.mjs` (+ `node --test` suite) and wired `npm run check:rls` into `npm run validate` and CI.
  - Hardened `.github/workflows/ci.yml` with an advisory (`continue-on-error: true`) `npm audit --omit=dev --audit-level=high` step, Python `3.12`, and normalized full-report `GRAPH_REPORT.md` drift diffing; added `.gitattributes` enforcing LF line endings.
  - Synced `AGENTS.md`, `ARCHITECTURE.md`, `README.md`, and `skills-lock.json` (added local provenance for `emil-design-eng` and `web-design-guidelines`; noted trimmed `graphify/references/`).

### Removed
- **Self-Improvement Skill & Learning Ledger**: Deleted `.agents/rules/self-improvement.md`, `.agents/skills/self-improvement/**`, and `.learnings/**` (18 files), removed `!.learnings/**` from `.gitignore`, dropped `"self-improvement"` from `skills-lock.json`, and unlinked the parent workspace `.learnings` junction. (Prior learnings were already promoted into `AGENTS.md` §2.3–§2.4 and `src/store/transactionStore.ts` + tests.)

## [2026-12-21]

### Added
- **Seasonal Christmas Snowfall Overlay (`src/components/ui/Snowfall.tsx`, `src/app/layout.tsx`)**:
  - Added a non-interactive (`pointer-events-none`, `aria-hidden="true"`) single-`<canvas>` snowfall overlay layered at `z-[5]` (above page surface, below sticky `backdrop-blur` header `z-10`, filter popover `z-40`, and all modals/tooltips/toasts `z-50`).
  - Auto-gated to local calendar dates Dec 1 – Jan 7 (`isChristmasSeason`), with light-mode tuned icy/slate snowflake tints, capped DPR (`<= 2`), adaptive particle counts (32 on phones to 68 on desktop), ~30fps frame throttling, `requestIdleCallback` deferred activation, `visibilitychange` pause/resume, `prefers-reduced-motion` support, and precomputed `fillStyle` + in-place flake recycling.

### Security
- **Next.js Security Patch (`package.json`, `package-lock.json`)**: Upgraded `next` and `eslint-config-next` from `16.4.0` to `16.4.6` to address autumn 2026 Next.js security advisories.

### Fixed
- **Lost Edits on Refresh & Silent 0-Row Writes (`src/store/transactionStore.ts`, `src/components/transactions/EditTransactionModal.tsx`, `src/types/index.ts`)**:
  - Added `!userId` guards, `.select('id')` affected-row verification, and explicit `zeroRows` error logging to `updateIncome`, `updateExpense`, `deleteIncome`, and `deleteExpense` (plus `.eq('user_id', userId)` and `isMockTestUser` guards on deletes).
  - Replaced whole-array snapshot rollback with targeted per-ID rollback so failed mutations never clobber concurrent edits.
  - Returned explicit `MutationResult` (`{ ok, error? }`) from store mutations so `EditTransactionModal` never relies on race-prone global `store.error`.
  - Fixed `fetchTransactions` + `addIncome`/`addExpense` race by tracking explicitly deleted `temp_*` IDs in `deletedTempIds`, preventing spurious compensating `DELETE` calls against newly inserted rows.
  - Awaited follow-up `update`/`delete` inside `addIncome`/`addExpense` with `withJwtRetry`, `.eq('user_id', userId)`, `.select('id')`, and `logError`; coerced `amount: Number(row.amount)` and `description ?? ''` on insert responses.
  - Preserved `isWithKami` when editing income records in `EditTransactionModal`.
- **Auth & Error Logging Hardening (`src/components/auth/AuthProvider.tsx`, `src/lib/errorLogger.ts`, `src/app/api/log-error/route.ts`)**:
  - Synced `setUserId` in `AuthProvider.onAuthStateChange` on session user changes and removed raw `{ email }` from `logError` call sites.
  - Made `sanitizeMetadata` recursive and redacted `updates`, `payload`, `amount`, and `description`; stopped passing raw `updates` objects from `transactionStore.ts`.
  - Checked `!res.ok` on the `/api/log-error` fallback fetch in `persistToSupabase`, sanitized metadata server-side, and logged an explicit server warning when `SUPABASE_SERVICE_ROLE_KEY` is absent.
- **Missing Live `UPDATE` RLS Policies (`supabase/migrations/20261221221200_add_update_rls_policies.sql`)**:
  - Root cause of lost edits confirmed in live Supabase: `income_entries` and `expense_entries` had `SELECT`/`INSERT`/`DELETE` policies only, causing every `UPDATE` to silently affect 0 rows with `error = null`. Added an idempotent migration creating `FOR UPDATE` policies (`auth.uid() = user_id`, `TO authenticated`).
- **Project Guardrail (`AGENTS.md` §3.9)**:
  - Codified mandatory rule prohibiting silent data-mutation failures: every `INSERT`/`UPDATE`/`DELETE` must verify affected rows, guard `!userId`, log failures via `logError` (PII-free), roll back on error, and return explicit `{ ok: false, error }` (`MutationResult`).

## [2026-11-07]

### Changed
- **Harness Modernization & Multi-Agent Compatibility**:
  - Created root-level directory junctions (.agents, .learnings) to bridge Antigravity discovery from the parent workspace root to the application repository.
  - Added native Antigravity self-improvement rule (.agents/rules/self-improvement.md) to drive learning capture into .learnings/.
  - Refreshed knowledge graph (graphify-out/GRAPH_REPORT.md) to synchronize structure with current codebase.

### Fixed
- **Auth Navigation Warning (src/components/auth/AuthProvider.tsx)**: Added documented ESLint suppression for hard full-page redirect to /login on signOut to flush in-memory state and tokens without triggering @next/next/no-location-assign-relative-destination.

## [2026-10-19]

### Fixed
- **Default Selected Date on App Open (`src/store/transactionStore.ts`)**: Removed `localStorage` persistence of `selectedDate` (`finance-tracker-store-cache`) so opening or reloading the app always defaults `selectedDate` to today's local date (`toISODateString(new Date())`) rather than rehydrating a stale past date from a previous session, and reset `selectedDate` to today on sign-out and user switch.

### Changed
- **Agent Governance & Workspace Bridge (`AGENTS.md`, `.learnings/LEARNINGS.md`)**: Promoted `LRN-20261019-001` into `AGENTS.md` §2 (mandatory tier check before editing and zero post-hoc rationalization) and added root `AGENTS.md` include bridge at the parent workspace folder.

## [2026-10-17]

### Added
- **Self-Improvement Skill & Continuous Learning Ledger**: Installed official `pskoett/pskoett-ai-skills@self-improvement` package via `npx skills add`, providing the complete multi-agent continuous learning loop, reference guides (`context-maintenance.md`, `openclaw-integration.md`), helper scripts, and structured templates in `.learnings/` (`LEARNINGS.md`, `ERRORS.md`, `FEATURE_REQUESTS.md`). Tracked package in `skills-lock.json` and allowed `.learnings/**` in `.gitignore`.

### Changed
- **Visual Craft & Design System Unification**:
  - **100% Hugeicons Migration**: Migrated all 16 remaining files from `lucide-react` to `@hugeicons/core-free-icons` rendered through `AppIcon` and `IconSquircle` (`DateNavigator.tsx`, `ExportDropdown.tsx`, `ErrorBoundary.tsx`, `error.tsx`, `global-error.tsx`, `QrScannerModal.tsx`, `history/page.tsx`, `AnnualSummary.tsx`, `MonthCard.tsx`, `statistics/page.tsx`, `IncomeBreakdown.tsx`, `MonthlyTrendsChart.tsx`, `login/page.tsx`, `register/page.tsx`, `forgot-password/page.tsx`, `update-password/page.tsx`). Promoted `no-restricted-imports` for `lucide-react` in `eslint.config.mjs` from `"warn"` to `"error"` and removed `lucide-react` from `package.json`.
  - **Warm Stone Palette & Card Architecture**: Replaced legacy cool `gray-*` tokens and `rounded-xl border-gray-100` card shells across History, Statistics, Auth, DateNavigator, ExportDropdown, and Error surfaces with the warm `stone-*` palette, `rounded-2xl border-stone-200/70` card shells, and subtle specular elevation (`shadow-[0_1px_3px_rgba(0,0,0,0.03),0_1px_2px_rgba(0,0,0,0.02)]`).
  - **Statistics & History Visual Harmony**: Unified section headers across `RecordHighlights.tsx`, `MonthlyTrendsChart.tsx`, `IncomeBreakdown.tsx`, and `FunFacts.tsx` to match `SpendingHabits.tsx` (`IconSquircle` badge + title + subtitle), warmed Recharts grid/axis/separator colors in `MonthlyTrendsChart.tsx`, and standardized currency formatting (`symbol === '€' ? '€...' : '...\u00A0лв.'`).

### Fixed
- **Zero-CLS Skeleton Geometry (`StatisticsSkeleton.tsx`, `HistorySkeleton.tsx`)**: Synchronized `StatisticsSkeleton` Section 2 (`RecordHighlights`) and Section 6 (`FunFacts`) to render parent white cards containing `2×2` and `2+1` inner grids matching the real components, eliminating layout shift on load.
- **Invalid Tailwind Classes & React 19 Effect Resets**: Fixed non-existent `text-gray-150` in `DateNavigator.tsx` and `py-0.2` in `ExportDropdown.tsx`; refactored synchronous `setState` in `useEffect` in `EditTransactionModal.tsx` and `QrScannerModal.tsx` to render-phase state tracking, achieving zero ESLint warnings across the repository.

## [2026-10-14]

### Changed
- **Harness overhaul**: `AGENTS.md` rewritten (persona and subagent protocol removed; added Commands, Security & Data, Currency rule `getCurrencySymbol(date)` €/лв., Testing conventions, Definition of Done, honest legacy `lucide-react` status). `ARCHITECTURE.md` regenerated from current code (`proxy.ts`, routes, `AppIcon`, retry/telemetry libs, real schema). `emil-design-eng` and `web-design-guidelines` skills deduplicated against `AGENTS.md`.
- **graphify skill slimmed**: removed ~230 bundled files (Python engine and per-agent variants) from `.agents/skills/graphify/`; only `skill.md` and a README remain. Engine is installed via `pip install "graphifyy[sql]"`.
- **Graph artifacts**: only `graphify-out/GRAPH_REPORT.md` is tracked; `graph.json`, `graph.html`, `manifest.json`, `cost.json` are git-ignored and regenerated with `npm run graph:update`.

### Added
- **Versioned git hook** `.githooks/pre-commit` (runs `npm run validate`), auto-enabled by the new `prepare` script (`core.hooksPath`).
- **CI**: `next build` step, Node 22 (matches new `engines.node >=22`), and a `graph-sync` job that fails when the committed graph report's structure is stale (graphify pinned to 0.9.61).

### Known issue (not changed here)
- `src/app/api/log-error/route.ts` is unauthenticated and, without `SUPABASE_SERVICE_ROLE_KEY`, falls back to the anon key, which the hardened `error_logs` RLS rejects. Needs a follow-up decision (auth + rate limit, or service-role on the server).

## [2026-09-22]

### Added
- **Home Expense Category**: Added `Home` expense category placed immediately before `Shopping` across the application:
  - `src/types/index.ts`: Added `'Home'` to `ExpenseCategory` union type.
  - `src/lib/constants.ts`: Registered `'Home'` in `EXPENSE_CATEGORIES`, mapped `'Home': 'Home'` in `CATEGORY_BG_MAP`, and added dedicated muted indigo palette color (`#8C85B8`) in `CHART_COLORS`.
  - `src/components/transactions/TransactionList.tsx`: Added `Home01Icon` from Hugeicons and indigo styling tokens (`bg-indigo-50 text-indigo-500 border-indigo-200/70`).
  - `src/components/statistics/SpendingHabits.tsx`: Added `Home01Icon`, category squircle classes, and progress bar background.
  - `supabase/migrations/20260922141600_add_home_expense_category.sql`: Added database migration updating `expense_entries_category_check` CHECK constraint to include `'Home'`.
  - `src/types/index.test.ts` & `src/hooks/useStatisticsData.test.ts`: Added contract tests and updated category count assertions (13 → 14).
- **Edit Modal Button Craft (`EditTransactionModal.tsx`)**: Removed static checkmark badge icon from the primary save button, established clear visual hierarchy with specular depth (`shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]`), hairline separation border, confident padding (`px-5 py-2`), and softened secondary cancel action (`font-medium text-stone-500`).
- **Mobile-First Category Breakdown Redesign (`CategoryChart.tsx`)**: Redesigned category spending breakdown for optimal mobile readability:
  - Added Pareto Top 5 + "Останали" aggregation to prevent 14-slice overcrowding on phone screens.
  - Implemented interactive center touch readout displaying category name, amount in `tabular-nums`, and percentage share without hover tooltip dependency.
  - Replaced unstructured 14-dot legend with a ranked category metric list featuring proportional progress tracks and an inline expand/collapse drawer (`Top 4` default).
  - Replaced restricted Lucide imports with Hugeicons Stroke Rounded (`PieChart01Icon`, `Calendar01Icon`, `ArrowDown01Icon`, `ArrowUp01Icon`).
  - Added component test suite in `src/components/charts/CategoryChart.test.tsx` (5 tests covering aggregation, expand/collapse, touch selection, and empty state).
- **Agent Directive Update (`AGENTS.md`)**: Enshrined strict lifecycle for big/significant changes (`Architecture → Plan → Human User Approval Gate → Code → Test → Human User Local Test Gate → Commit to Git`). Explicitly prohibited proceeding on synthetic/automated review policy stop hook injections, and confirmed express fast-track for small changes (code, test, ship).
- **Strict Light-Theme & Mobile-First Foundation (`CategoryChart.tsx`, `globals.css`, `layout.tsx`, `AGENTS.md`)**:
  - Stripped all spurious `dark:` utility classes across `CategoryChart.tsx`, `QuickTransactionForm.tsx`, and `AppIcon.tsx` that caused contrast failures (white-on-white text and black progress tracks) on phones with system dark mode or forced-dark extensions.
  - Configured `@variant dark (&:where(.dark, .dark *));` and global `color-scheme: light` in `globals.css` with Next.js `viewport` metadata in `layout.tsx` to enforce pure light mode.
  - Updated `AGENTS.md` to formally declare phone viewports as the primary target and ban `dark:` classes until an in-app theme toggle is built.
- **Read-Only Transaction View Modal & Compact Mobile Craft (`ViewTransactionModal.tsx`, `TransactionList.tsx`, `CategoryChart.tsx`)**:
  - Added `ViewTransactionModal` allowing users to tap any transaction card to inspect full, un-truncated descriptions, Bulgarian formatted date, amount hero, and active tags in a clean read-only dialog.
  - Implemented strict hitbox isolation in `TransactionList.tsx` with dedicated tap zones and isolated Edit/Delete action clusters with `e.stopPropagation()` to eliminate accidental mis-clicks.
  - Streamlined category rows in `CategoryChart.tsx` and converted transaction badges into sleek micro-pills (`text-[9px]`) for neat mobile density.
  - Added test suites in `ViewTransactionModal.test.tsx` and `TransactionList.test.tsx`.
- **Category Chart Click-Away Dismissal (`CategoryChart.tsx`)**: Added click-away listener so clicking anywhere outside the chart card or tapping non-interactive whitespace immediately clears active category selection and restores the graph and center readout to their normal state. Added unit test in `CategoryChart.test.tsx`.
- **Compact Mobile Transaction Cards & Quick Action Menu (`TransactionList.tsx`)**: Redesigned transaction cards on mobile viewports by replacing crowded per-row edit/delete action clusters with a single `•••` quick menu button and a thumb-friendly `TransactionActionMenu` action sheet. Reclaimed $>55\text{px}-65\text{px}$ of horizontal space for transaction descriptions, eliminating aggressive text truncation. Updated unit test suite in `TransactionList.test.tsx`.

### Fixed
- **Income Edit Modal Tag Clean-up (`EditTransactionModal.tsx`)**: Removed deprecated "Kami ❤️" tag chip from the income edit modal and ensured edited income records cleanly set `isWithKami: false`. Updated test suite in `EditTransactionModal.test.tsx`.
- **Read-Only View Modal Polish (`ViewTransactionModal.tsx`)**: Removed redundant bottom 'Затвори' and 'Редактирай' buttons to maintain a clean inspection-only view. Closing is handled via the header 'X' button, backdrop tap, or Escape key. Updated tests in `ViewTransactionModal.test.tsx`.
- **Centered Modals & Background Scroll Lock (`useBodyScrollLock.ts`, `ViewTransactionModal.tsx`, `TransactionList.tsx`, `EditTransactionModal.tsx`, `QrScannerModal.tsx`)**: Centered all dialogs and action sheets in the middle of the screen across all viewports (`items-center justify-center p-4`), eliminating bottom sheets. Introduced `useBodyScrollLock` with `overflow: hidden`, `touch-action: none`, and `overscroll-contain` to prevent background scrolling and touch gestures behind active dialogs. Standardized outside tap-to-dismiss by attaching `onClick={onClose}` to outer overlay containers and `e.stopPropagation()` to inner dialog cards. Added unit test in `useBodyScrollLock.test.ts`.

## [2026-09-20]

### Added
- **In-Place Transaction Editing (`EditTransactionModal.tsx`)**: Added an accessible modal dialog allowing users to edit existing income and expense entries directly without deleting and recreating them. Supports modifying amount, date, description, category, and flag chips (`Работни`, `Kami ❤️`, `С Други`) with dynamic currency indicators (`лв.` vs. `€`) and keyboard accessibility (Escape key).
- **Zustand Store Actions (`src/store/transactionStore.ts`)**: Implemented `updateIncome` and `updateExpense` with zero-latency optimistic UI updates, automated date-sorted repositioning, snake_case DB payload mapping, Supabase persistence via `withJwtRetry`, and automatic rollback protection on failure.
- **TransactionList Edit Action (`src/components/transactions/TransactionList.tsx`)**: Added `Pencil` edit button alongside delete action on transaction rows, opening the pre-filled edit modal.
- **Unit Test Coverage**: Added comprehensive test suites in `src/store/transactionStore.test.ts` (8 new tests for store updates & rollbacks) and `src/components/transactions/EditTransactionModal.test.tsx` (9 tests for pre-filled data, form validation, tag toggling, submission, and cancelation).

### Fixed
- **Mobile Action Button Visibility & Contrast (`TransactionList.tsx`)**: Replaced desktop hover-only `opacity-60 text-stone-300` styling with solid, high-contrast action buttons (`bg-stone-100 text-stone-600` for Edit and `text-rose-500 hover:bg-rose-50` for Delete) with comfortable 36px touch hit boxes and tactile press physics (`active:scale-[0.95]`).
- **CategoryChart Mobile Text Wrapping (`CategoryChart.tsx`)**: Made header layout responsive (`flex-col sm:flex-row sm:items-center`) to eliminate collision and awkward line wrapping between category title and time period selector on narrow phone viewports.
- **Transaction Row Alignment (`TransactionList.tsx`)**: Anchored amounts and action buttons in a dedicated right-aligned container to eliminate mid-row floating.

## [2026-09-19]

### Fixed
- **Auth Route Redirection (`src/proxy.ts`)**: Redirect authenticated users visiting `/login` or `/register` to `/` while preserving fast unauthenticated pass-through (`0ms` bypass) and ensuring password recovery routes (`/forgot-password`, `/update-password`) remain accessible.
- **Premature Optimistic Toast (`QuickTransactionForm.tsx`)**: Transaction submission now awaits Supabase persistence before triggering a success toast; on network or database errors, an error toast is surfaced and user input is preserved for retry.
- **Cross-User Cache Leak (`src/store/transactionStore.ts`)**: Persisted state now stores `userId` in local storage; `setUserId` and `fetchTransactions` immediately wipe cached records when switching accounts to prevent data bleed across users.
- **Multi-Device Remote Deletion Sync (`src/store/transactionStore.ts`)**: Remote deletions in Supabase are now purged locally on data sync by treating remote entries for the queried year as authoritative while safely preserving transactions from non-queried years.
- **Barcode Fall-Through Glitch (`src/lib/qrDetector.ts`)**: Replaced single-item check with an iteration loop over all candidate detections from native `BarcodeDetector.detect()`, preventing invalid non-QR or unparsable barcodes from blocking valid receipt QR codes.
- **UTF-8 BOM in CSV Export (`src/lib/csvExport.ts`)**: Prepended UTF-8 Byte Order Mark (`\uFEFF`) to CSV exports to ensure seamless Cyrillic text decoding in desktop Microsoft Excel.
- **Playwright Strict Mode Locator (`e2e/dashboard.spec.ts`)**: Replaced ambiguous `page.locator('header')` query with `page.getByRole('banner')` to eliminate strict mode locator violations during SSR streaming hydration.
- **Telemetry Noise & Extension Suppression (`GlobalErrorListener.tsx`)**: Filtered out unhandled rejections with empty/undefined reasons and ignored third-party browser extension origins (`chrome-extension://`) and benign DOM engine notices (`ResizeObserver loop`).
- **Stale Chunk Auto-Recovery (`ErrorBoundary.tsx`)**: Detected dynamic bundle chunk load errors (`ChunkLoadError`, `Failed to load chunk`) and rendered an update recovery banner with an interactive page reload button.
- **Auth Session Error Handling (`AuthProvider.tsx`)**: Added explicit `.catch()` handler to initial `supabase.auth.getSession()` to prevent unhandled promise rejections on storage/auth failures.
- **Receipt Scanner UX Redesign (`QrScannerModal.tsx`)**: Moved file picker to root to fix gallery button failure, removed obsolete tab bar, introduced context-aware camera-first view on mobile with a single floating frosted-glass gallery shortcut (with comfortable thumb padding and refined glassmorphic transparency), eliminated the redundant bottom footer menu and duplicate gallery button, tailored mobile fallback card without drag & drop text, desktop file-first dropzone with webcam option, and added a 250ms emerald scan confirmation pulse.

### Added
- **AI Harness & Workflow Modernization**: Pruned redundant frontend skills (`frontend-design`, `design-taste-frontend`), installed official public skills (`supabase/agent-skills@supabase-postgres-best-practices` and `lombiq/tailwind-agent-skills@tailwind-4-docs`), established version-controlled Supabase baseline schema migration (`supabase/migrations/20260919000000_baseline_schema.sql`) with strict RLS and composite indexes, consolidated Fintech Calibration Dials and radius hierarchy into `AGENTS.md`, introduced FSM Section 0.2 Operational Tiers (Tier 0 Advisory Mode for read-only Q&A/audits, Tier 1 Express Mode for micro-patches, and Tier 2 Standard Mode), codified Section 0.3 High-Impact Project Gotchas (PGRST303 clock-skew retry, Cyrillic Excel UTF-8 BOM, Next.js 16 dynamic imports `{ ssr: false }`, Sofia timezone anchoring, declarative database migration protocol), codified Section 1.1 Subagent Orchestration Matrix (`security-auditor`, `code-reviewer`, `web-performance-auditor`, `test-engineer`), added `"graph:update"` and `"validate"` npm scripts in `package.json`, added `.graphifyignore` pruning 4,066 noisy skill and parser nodes from the AST knowledge graph (`graphify`), migrated `vitest.config.ts` to `vitest.config.mts` with native ESM `fileURLToPath` to eliminate configLoader warnings, added local mechanical pre-commit hook (`.git/hooks/pre-commit`), and established GitHub Actions CI pipeline (`.github/workflows/ci.yml`).
- **Unit & Integration Tests**: Added regression tests for UTF-8 CSV BOM export (`csvExport.test.ts`), multi-barcode fallback detection (`qrDetector.test.ts`), user-switch cache flush / remote deletion sync (`transactionStore.test.ts`), telemetry extension/undefined noise filtering (`GlobalErrorListener.test.tsx`), chunk load error reload (`ErrorBoundary.test.tsx`), and auth getSession catch (`AuthProvider.test.tsx`).
- **E2E Test**: Added authenticated user redirect test on `/login` in `e2e/auth.spec.ts`.

---

## [2026-09-14]

### Added
- **HistorySkeleton component** (`src/components/history/HistorySkeleton.tsx`) — Zero-overhead, GPU-accelerated skeleton UI matching the Year Selector, AnnualSummary card, and MonthCard list.
- **StatisticsSkeleton component** (`src/components/statistics/StatisticsSkeleton.tsx`) — Comprehensive skeleton matching KPI cards, Record Highlights, Monthly Trends Chart, Spending Habits, and Fun Facts.
- **Next.js App Router streaming fallbacks** (`src/app/loading.tsx`, `src/app/history/loading.tsx`, `src/app/statistics/loading.tsx`) — Instant server-rendered skeleton streaming across page transitions.
- **Unit test suites for Skeletons** (`HistorySkeleton.test.tsx`, `StatisticsSkeleton.test.tsx`) — Ensuring accessibility compliance (`aria-busy="true"`) and structural integrity.

### Changed
- `src/app/history/page.tsx` — Replaced generic centered spinner (`Loader2`) with `HistorySkeleton`.
- `src/app/statistics/page.tsx` — Replaced generic centered spinner (`Loader2`) with `StatisticsSkeleton` and upgraded `MonthlyTrendsChart` dynamic import fallback to a tailored bar chart skeleton.
- `src/components/dashboard/DashboardClient.tsx` — Upgraded `CategoryChart` dynamic import fallback from spinner to donut chart skeleton matching the rest of the dashboard.

---

## [2026-04-08]

### Added
- **"Работни разходи" checkbox** in the Expense Form — Users can now mark an expense as a work expense. Work expenses are visually distinguished with amber-colored amounts (instead of the default rose-red) and a small "Работни" badge in the transaction list, making it easy to tell personal spending from work.
- **"Подаръци" expense category** — New gift category with a `Gift` icon and dedicated chart color.
- `is_work_expense` column support in `expense_entries` Supabase table — New boolean field tracked across insert, select, and CSV export.
- CSV export now includes a **"Работни разходи"** column (Да/Не) for filtering in Google Sheets.

### Changed
- **Expense categories completely replaced** to match `options.md`: Магазини (Храна/Вода), Eating out, Гориво, Градски транспорт, Health/Аптека, Beauty, Shopping, Entertainment, Пътуване, Сметки/Разходи, Фирмени разходи, Подаръци, Други.
- `src/types/index.ts` — `ExpenseCategory` type updated to 13 new categories; added `isWorkExpense` field to `ExpenseEntry`.
- `src/lib/constants.ts` — `EXPENSE_CATEGORIES`, `CATEGORY_BG_MAP`, and `CHART_COLORS` updated to new 13-category set.
- `src/components/transactions/TransactionList.tsx` — `CATEGORY_ICONS` and `CATEGORY_COLORS` maps rewritten for new categories; added new icon imports (`Plane`, `Receipt`, `Sparkles`, `Gift`); removed unused `Zap` import. **Newest transactions now appear at the top** of the list (reversed render order).
- `src/store/transactionStore.ts` — `addExpense` and `fetchTransactions` now handle `is_work_expense` field with snake_case ↔ camelCase mapping.
- `src/components/forms/ExpenseForm.tsx` — Added `isWorkExpense` boolean field to Zod schema; added styled checkbox with amber accent and briefcase icon.
- `src/lib/csvExport.ts` — Added "Работни разходи" column to CSV headers and row output.

### Fixed
- **Broken expense rendering** — `CATEGORY_ICONS` and `CATEGORY_COLORS` in `TransactionList.tsx` still referenced old category names after the category update, causing `undefined` lookups at runtime.
- **Transaction order** — New transactions now appear at the top of the daily list instead of the bottom.

### Docs
- `ARCHITECTURE.md` — Fixed stale values in Constants table: `MAX_PAST_DAYS` (30 → 730), `EXPENSE_CATEGORIES` (6 → 13), `CHART_COLORS` (6 → 13), `NUMBER_LOCALE` (`en-US` → `bg-BG`).
- `types/index.ts` — Fixed stale comment "6 allowed expense categories" → "All allowed expense categories".

---

## [Unreleased]

### Added
- `CHANGELOG.md` — Tracks all changes made to the project from this point forward.
- `ARCHITECTURE.md` — Documents how every file and component in the project is connected, for fast context gathering.
- **Calendar date picker** in the Dashboard's `DateNavigator` — The date label is now a clickable link that opens a compact calendar popup, allowing the user to jump to any date within the last 2 years without tedious day-by-day arrow clicking. Includes month/year navigation, "Today" quick-jump, smooth animations, and click-outside-to-close.
- **New Expense Categories**: Added Medicine/Health, Fuel, Firm Expenses, and Shopping categories, along with their respective icons and chart colors.

### Changed
- `src/components/ui/DateNavigator.tsx` — Rewritten to include an inline calendar dropdown triggered by clicking the date text. The previous/next arrow buttons remain for single-day navigation. Fixed month navigation to properly disable the "previous month" arrow when reaching the 2-year calendar limit.
- `src/lib/constants.ts` — `MAX_PAST_DAYS` expanded from 30 to 730 (~2 years). Added separate `MAX_EXPORT_DAYS = 30` so CSV export continues to cover only the last 30 days.
- `src/lib/csvExport.ts` — Updated to use `MAX_EXPORT_DAYS` instead of `MAX_PAST_DAYS`.
