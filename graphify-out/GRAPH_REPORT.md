# Graph Report - financial-app  (2026-12-30)

## Corpus Check
- 129 files · ~172,603 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 763 nodes · 2107 edges · 36 communities (28 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9faffcd9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- RecapEntryCard.tsx
- useInstallPrompt.ts
- logError
- filterTransactions.ts
- pdfExport.ts
- editorial/index.ts
- recap/index.ts
- check-rls-migrations.mjs
- Snowfall.tsx
- constants.ts
- shareCard.ts
- ErrorBoundary
- getCurrencySymbol
- 20260919000000_baseline_schema.sql
- AuthProvider.tsx
- app/layout.tsx
- AppIcon.tsx
- forgot-password/page.tsx
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- dateUtils.ts
- QuickTransactionForm.tsx
- TransactionList.tsx
- transactionStore.ts
- RecordHighlights.tsx
- QrScannerModal.tsx
- [period]/layout.tsx
- public.expense_entries

## God Nodes (most connected - your core abstractions)
1. `getCurrencySymbol()` - 45 edges
2. `logError()` - 40 edges
3. `useFinancialStore` - 39 edges
4. `AppIcon()` - 37 edges
5. `NUMBER_LOCALE` - 29 edges
6. `CURRENCY_FORMAT_OPTIONS` - 28 edges
7. `ExpenseCategory` - 24 edges
8. `IconSquircle()` - 22 edges
9. `ExpenseEntry` - 22 edges
10. `IncomeEntry` - 21 edges

## Surprising Connections (you probably didn't know these)
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/components/auth/AuthProvider.tsx
- `ForgotPasswordPage()` --calls--> `useInstallPrompt()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/hooks/useInstallPrompt.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts

## Import Cycles
- None detected.

## Communities (36 total, 2 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.16
Nodes (21): StoryViewer, StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget() (+13 more)

### Community 1 - "RecapEntryCard.tsx"
Cohesion: 0.21
Nodes (12): emptySubscribe(), readDismissedFlag(), RecapEntryCard(), RecapEntryCardProps, subscribeStorage(), writeDismissedFlag(), getActiveRecapPrompt(), RecapPrompt (+4 more)

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.19
Nodes (24): BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled(), handleBeforeInstallPrompt() (+16 more)

### Community 3 - "logError"
Cohesion: 0.18
Nodes (14): POST(), ErrorPage(), GlobalError(), GlobalErrorListener(), ErrorLogEntry, ErrorSeverity, extractErrorStack(), getClientMetadata() (+6 more)

### Community 4 - "filterTransactions.ts"
Cohesion: 0.24
Nodes (13): CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery(), matchesAnyKeyword() (+5 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "editorial/index.ts"
Cohesion: 0.05
Nodes (83): CATEGORY_VISUALS, CategoryVisual, getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon() (+75 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.06
Nodes (62): RecapClient(), RecapClientProps, RecapErrorViewProps, RecapSkeleton(), SLIDE_REGISTRY, LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP (+54 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "Snowfall.tsx"
Cohesion: 0.43
Nodes (7): createFlake(), FLAKE_COLORS, getFlakeCount(), isChristmasSeason(), resetFlake(), Snowfall(), Snowflake

### Community 11 - "constants.ts"
Cohesion: 0.16
Nodes (16): CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, formatAmount(), getCategoryDotColor() (+8 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 15 - "getCurrencySymbol"
Cohesion: 0.23
Nodes (9): AnnualSummary(), AnnualSummaryProps, formatCurrency(), DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps (+1 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "AuthProvider.tsx"
Cohesion: 0.14
Nodes (14): LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage(), registerSchema, UpdatePasswordPage(), updatePasswordSchema (+6 more)

### Community 18 - "app/layout.tsx"
Cohesion: 0.20
Nodes (10): inter, metadata, viewport, AuthProvider(), WebVitals(), calculateMetricRating(), getTelemetrySessionId(), MetricRating (+2 more)

### Community 19 - "AppIcon.tsx"
Cohesion: 0.16
Nodes (16): ErrorProps, GlobalErrorProps, fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, fmt() (+8 more)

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
Nodes (38): generateMetadata(), RecapPage(), RecapPageProps, buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS (+30 more)

### Community 25 - "QuickTransactionForm.tsx"
Cohesion: 0.08
Nodes (42): amountStringSchema, appendMathOperator(), canInsertMathOperator(), EMPTY_EXPENSES, EMPTY_INCOMES, ExpenseFormValues, expenseSchema, IncomeFormValues (+34 more)

### Community 26 - "TransactionList.tsx"
Cohesion: 0.15
Nodes (20): EditTransactionModal(), CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialog(), DeleteDialogProps, ExpenseRow(), formatAmount(), formatShortRowDate() (+12 more)

### Community 28 - "transactionStore.ts"
Cohesion: 0.05
Nodes (64): HistoryPage(), metadata, StatisticsPage(), CategoryChart, DashboardClient(), emptySubscribe(), DashboardSkeleton(), HistorySkeleton() (+56 more)

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 30 - "QrScannerModal.tsx"
Cohesion: 0.16
Nodes (18): QrScannerModal, CameraState, isMobileDevice(), QrScannerModal(), QrScannerModalProps, ScannerTab, BarcodeDetectorConstructor, BarcodeDetectorInstance (+10 more)

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

## Knowledge Gaps
- **163 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps`, `forgotPasswordSchema`, `ForgotPasswordValues` (+158 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 204 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `RecapEntryCard.tsx`, `useInstallPrompt.ts`, `editorial/index.ts`, `recap/index.ts`, `shareCard.ts`, `ErrorBoundary`, `AuthProvider.tsx`, `app/layout.tsx`, `AppIcon.tsx`, `forgot-password/page.tsx`, `dateUtils.ts`, `transactionStore.ts`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `RecapEntryCard.tsx`, `editorial/index.ts`, `recap/index.ts`, `constants.ts`, `shareCard.ts`, `getCurrencySymbol`, `AuthProvider.tsx`, `forgot-password/page.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `transactionStore.ts`, `RecordHighlights.tsx`, `QrScannerModal.tsx`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `pdfExport.ts`, `editorial/index.ts`, `recap/index.ts`, `constants.ts`, `AppIcon.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `transactionStore.ts`, `RecordHighlights.tsx`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps` to the rest of the system?**
  _163 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `editorial/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05156369183829138 - nodes in this community are weakly interconnected._
- **Should `recap/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06140350877192982 - nodes in this community are weakly interconnected._
- **Should `shareCard.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10793650793650794 - nodes in this community are weakly interconnected._