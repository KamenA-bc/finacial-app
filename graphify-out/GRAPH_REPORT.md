# Graph Report - financial-app  (2026-12-29)

## Corpus Check
- 124 files · ~155,166 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 702 nodes · 1941 edges · 35 communities (28 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a6c7d2b6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- types/index.ts
- filterTransactions.ts
- logError
- QuickTransactionForm.tsx
- pdfExport.ts
- constants.ts
- recap/index.ts
- check-rls-migrations.mjs
- ExpenseEntry
- transactionStore.ts
- EditTransactionModal.tsx
- shareCard.ts
- AppIcon.tsx
- getCurrencySymbol
- 20260919000000_baseline_schema.sql
- ExportDropdown.tsx
- TransactionList.tsx
- useAuth
- IncomeBreakdown.tsx
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- statistics/page.tsx
- FunFacts.tsx
- ErrorBoundary
- dateUtils.ts
- RecordHighlights.tsx
- [period]/layout.tsx
- public.expense_entries

## God Nodes (most connected - your core abstractions)
1. `getCurrencySymbol()` - 45 edges
2. `useFinancialStore` - 39 edges
3. `AppIcon()` - 36 edges
4. `logError()` - 34 edges
5. `NUMBER_LOCALE` - 28 edges
6. `CURRENCY_FORMAT_OPTIONS` - 27 edges
7. `ExpenseCategory` - 22 edges
8. `IconSquircle()` - 21 edges
9. `ExpenseEntry` - 20 edges
10. `useAuth()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/components/auth/AuthProvider.tsx
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts
- `HistoryPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/history/page.tsx → src/components/auth/AuthProvider.tsx

## Import Cycles
- None detected.

## Communities (35 total, 2 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.17
Nodes (20): StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget(), StorySlide (+12 more)

### Community 1 - "types/index.ts"
Cohesion: 0.11
Nodes (19): CATEGORY_VISUALS, CategoryVisual, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS (+11 more)

### Community 2 - "filterTransactions.ts"
Cohesion: 0.24
Nodes (13): CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery(), matchesAnyKeyword() (+5 more)

### Community 3 - "logError"
Cohesion: 0.05
Nodes (50): POST(), ErrorPage(), ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, GlobalError(), inter, metadata (+42 more)

### Community 4 - "QuickTransactionForm.tsx"
Cohesion: 0.12
Nodes (24): ExpenseFormValues, expenseSchema, IncomeFormValues, incomeSchema, QrScannerModal, QuickTransactionForm(), TabType, CameraState (+16 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.05
Nodes (82): getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, PaperGrain() (+74 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.06
Nodes (62): RecapClient(), RecapClientProps, RecapErrorViewProps, StoryViewer, RecapSkeleton(), SLIDE_REGISTRY, LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD (+54 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "ExpenseEntry"
Cohesion: 0.27
Nodes (11): MonthCardProps, EditTransactionModalProps, ExpenseRowProps, IncomeRowProps, TransactionActionMenuProps, FinancialData, MonthlySummary, FilteredTransactionsResult (+3 more)

### Community 11 - "transactionStore.ts"
Cohesion: 0.05
Nodes (57): HistoryPage(), metadata, StatisticsPage(), CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor() (+49 more)

### Community 12 - "EditTransactionModal.tsx"
Cohesion: 0.27
Nodes (8): EditTransactionModal(), DeleteDialog(), CATEGORY_COLORS, CATEGORY_ICONS, formatFullDate(), ViewTransactionModal(), ViewTransactionModalProps, useBodyScrollLock()

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 14 - "AppIcon.tsx"
Cohesion: 0.26
Nodes (8): ErrorProps, GlobalErrorProps, AppIcon(), AppIconProps, IconSquircle(), IconSquircleProps, Props, State

### Community 15 - "getCurrencySymbol"
Cohesion: 0.33
Nodes (7): AnnualSummary(), AnnualSummaryProps, formatCurrency(), formatCurrency(), StatDisplay(), StatDisplayProps, getCurrencySymbol()

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "ExportDropdown.tsx"
Cohesion: 0.25
Nodes (7): DashboardLayoutProps, ExportDropdownProps, ExportFormat, StatusNotification(), ToastState, ToastVariant, useToastStore

### Community 18 - "TransactionList.tsx"
Cohesion: 0.22
Nodes (13): CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialogProps, ExpenseRow(), formatAmount(), formatShortRowDate(), IncomeRow(), PendingDelete (+5 more)

### Community 19 - "useAuth"
Cohesion: 0.19
Nodes (10): LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage(), registerSchema, UpdatePasswordPage(), updatePasswordSchema (+2 more)

### Community 20 - "IncomeBreakdown.tsx"
Cohesion: 0.40
Nodes (5): fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps

### Community 21 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 24 - "statistics/page.tsx"
Cohesion: 0.33
Nodes (4): fmt(), OverviewCards(), OverviewCardsProps, StatisticsSkeleton()

### Community 25 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 28 - "dateUtils.ts"
Cohesion: 0.12
Nodes (30): generateMetadata(), RecapPage(), RecapPageProps, buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS (+22 more)

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

## Knowledge Gaps
- **152 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps`, `forgotPasswordSchema`, `ForgotPasswordValues` (+147 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 192 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `types/index.ts`, `logError`, `QuickTransactionForm.tsx`, `constants.ts`, `recap/index.ts`, `transactionStore.ts`, `EditTransactionModal.tsx`, `shareCard.ts`, `getCurrencySymbol`, `ExportDropdown.tsx`, `TransactionList.tsx`, `useAuth`, `IncomeBreakdown.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `statistics/page.tsx`, `FunFacts.tsx`, `dateUtils.ts`, `RecordHighlights.tsx`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `types/index.ts`, `QuickTransactionForm.tsx`, `pdfExport.ts`, `constants.ts`, `recap/index.ts`, `transactionStore.ts`, `EditTransactionModal.tsx`, `TransactionList.tsx`, `IncomeBreakdown.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `statistics/page.tsx`, `FunFacts.tsx`, `RecordHighlights.tsx`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Why does `logError()` connect `logError` to `constants.ts`, `recap/index.ts`, `transactionStore.ts`, `shareCard.ts`, `AppIcon.tsx`, `ExportDropdown.tsx`, `ErrorBoundary`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps` to the rest of the system?**
  _152 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `types/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11231884057971014 - nodes in this community are weakly interconnected._
- **Should `logError` be split into smaller, more focused modules?**
  _Cohesion score 0.05273937532002048 - nodes in this community are weakly interconnected._
- **Should `QuickTransactionForm.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11724137931034483 - nodes in this community are weakly interconnected._