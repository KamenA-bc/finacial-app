# Graph Report - financial-app  (2026-12-29)

## Corpus Check
- 127 files · ~168,963 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 733 nodes · 2024 edges · 37 communities (30 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a660d240`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- RecapEntryCard.tsx
- useInstallPrompt.ts
- logError
- TransactionList.tsx
- pdfExport.ts
- constants.ts
- recap/index.ts
- check-rls-migrations.mjs
- MonthCard.tsx
- DashboardClient.tsx
- transactionStore.ts
- shareCard.ts
- ErrorBoundary.tsx
- getCurrencySymbol
- 20260919000000_baseline_schema.sql
- statistics/page.tsx
- Snowfall.tsx
- AppIcon.tsx
- forgot-password/page.tsx
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- dateUtils.ts
- FunFacts.tsx
- app/layout.tsx
- RecapClient.tsx
- RecordHighlights.tsx
- QuickTransactionForm.tsx
- [period]/layout.tsx
- public.expense_entries

## God Nodes (most connected - your core abstractions)
1. `getCurrencySymbol()` - 45 edges
2. `logError()` - 40 edges
3. `useFinancialStore` - 39 edges
4. `AppIcon()` - 37 edges
5. `NUMBER_LOCALE` - 28 edges
6. `CURRENCY_FORMAT_OPTIONS` - 27 edges
7. `IconSquircle()` - 22 edges
8. `ExpenseCategory` - 22 edges
9. `ExpenseEntry` - 20 edges
10. `useAuth()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `RecapClientProps` --references--> `RecapPeriod`  [EXTRACTED]
  src/components/recap/RecapClient.tsx → src/lib/recap/types.ts
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/components/auth/AuthProvider.tsx
- `ForgotPasswordPage()` --calls--> `useInstallPrompt()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/hooks/useInstallPrompt.ts

## Import Cycles
- None detected.

## Communities (37 total, 1 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.17
Nodes (20): StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget(), StorySlide (+12 more)

### Community 1 - "RecapEntryCard.tsx"
Cohesion: 0.19
Nodes (13): emptySubscribe(), readDismissedFlag(), RecapEntryCard(), RecapEntryCardProps, subscribeStorage(), writeDismissedFlag(), MONTH_NAMES_BG, getActiveRecapPrompt() (+5 more)

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.17
Nodes (25): InstallAppCard(), BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled() (+17 more)

### Community 3 - "logError"
Cohesion: 0.19
Nodes (13): POST(), GlobalError(), GlobalErrorProps, ErrorLogEntry, ErrorSeverity, extractErrorStack(), getClientMetadata(), logError() (+5 more)

### Community 4 - "TransactionList.tsx"
Cohesion: 0.05
Nodes (58): CATEGORY_VISUALS, CategoryVisual, EditTransactionModalProps, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps (+50 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.05
Nodes (82): getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, PaperGrain() (+74 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.06
Nodes (65): generateMetadata(), RecapPage(), RecapPageProps, RecapClient(), LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP, YEAR_2025_NEGATIVE_NET_RECAP (+57 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "MonthCard.tsx"
Cohesion: 0.22
Nodes (14): HistoryPage(), DailyRow(), DailyRowProps, fmt(), formatDayDate(), MonthCard(), MonthCardProps, DailySummary (+6 more)

### Community 11 - "DashboardClient.tsx"
Cohesion: 0.14
Nodes (16): metadata, CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart (+8 more)

### Community 12 - "transactionStore.ts"
Cohesion: 0.18
Nodes (13): AuthContext, AuthContextValue, AuthProviderProps, supabase, deletedTempIds, fetchAllYearRows(), generateTempId(), getChangedFields() (+5 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 14 - "ErrorBoundary.tsx"
Cohesion: 0.20
Nodes (3): ErrorBoundary, Props, State

### Community 15 - "getCurrencySymbol"
Cohesion: 0.19
Nodes (12): fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, fmt(), OverviewCards(), OverviewCardsProps (+4 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "statistics/page.tsx"
Cohesion: 0.27
Nodes (4): HistorySkeleton(), DashboardLayout(), DashboardLayoutProps, StatisticsSkeleton()

### Community 18 - "Snowfall.tsx"
Cohesion: 0.19
Nodes (13): WebVitals(), createFlake(), FLAKE_COLORS, getFlakeCount(), isChristmasSeason(), resetFlake(), Snowfall(), Snowflake (+5 more)

### Community 19 - "AppIcon.tsx"
Cohesion: 0.13
Nodes (19): ErrorPage(), ErrorProps, LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage(), registerSchema (+11 more)

### Community 20 - "forgot-password/page.tsx"
Cohesion: 0.33
Nodes (7): ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, extractErrorMessage(), getBackoffDelay(), isJwtFutureError(), withJwtRetry()

### Community 21 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 24 - "dateUtils.ts"
Cohesion: 0.09
Nodes (38): StatisticsPage(), buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS, ExportDropdown(), ExportDropdownProps (+30 more)

### Community 25 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 26 - "app/layout.tsx"
Cohesion: 0.29
Nodes (5): inter, metadata, viewport, AuthProvider(), GlobalErrorListener()

### Community 28 - "RecapClient.tsx"
Cohesion: 0.24
Nodes (5): RecapClientProps, RecapErrorViewProps, StoryViewer, RecapSkeleton(), SLIDE_REGISTRY

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 30 - "QuickTransactionForm.tsx"
Cohesion: 0.08
Nodes (32): ExpenseFormValues, expenseSchema, IncomeFormValues, incomeSchema, QrScannerModal, QuickTransactionForm(), QuickTransactionFormProps, TabType (+24 more)

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

## Knowledge Gaps
- **157 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps`, `forgotPasswordSchema`, `ForgotPasswordValues` (+152 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 199 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `RecapEntryCard.tsx`, `useInstallPrompt.ts`, `constants.ts`, `recap/index.ts`, `DashboardClient.tsx`, `transactionStore.ts`, `shareCard.ts`, `ErrorBoundary.tsx`, `AppIcon.tsx`, `forgot-password/page.tsx`, `dateUtils.ts`, `app/layout.tsx`, `RecapClient.tsx`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `RecapEntryCard.tsx`, `useInstallPrompt.ts`, `logError`, `TransactionList.tsx`, `constants.ts`, `MonthCard.tsx`, `DashboardClient.tsx`, `shareCard.ts`, `ErrorBoundary.tsx`, `getCurrencySymbol`, `statistics/page.tsx`, `forgot-password/page.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `FunFacts.tsx`, `RecapClient.tsx`, `RecordHighlights.tsx`, `QuickTransactionForm.tsx`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `TransactionList.tsx`, `pdfExport.ts`, `constants.ts`, `recap/index.ts`, `MonthCard.tsx`, `DashboardClient.tsx`, `AppIcon.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `FunFacts.tsx`, `RecordHighlights.tsx`, `QuickTransactionForm.tsx`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps` to the rest of the system?**
  _157 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TransactionList.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.053994732221246705 - nodes in this community are weakly interconnected._
- **Should `constants.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054835651074589126 - nodes in this community are weakly interconnected._
- **Should `recap/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06315789473684211 - nodes in this community are weakly interconnected._