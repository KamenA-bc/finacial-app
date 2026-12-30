# Graph Report - financial-app  (2026-12-30)

## Corpus Check
- 136 files · ~177,479 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 806 nodes · 2210 edges · 39 communities (31 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `90885255`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- ExportModal.tsx
- useInstallPrompt.ts
- StatisticsClient.tsx
- TabPagerShell.tsx
- pdfExport.ts
- constants.ts
- recap/index.ts
- check-rls-migrations.mjs
- MonthCard.tsx
- types/index.ts
- CategoryChart.tsx
- shareCard.ts
- ErrorBoundary
- 20260919000000_baseline_schema.sql
- AppIcon.tsx
- logError
- getCurrencySymbol
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- dateUtils.ts
- QuickTransactionForm.tsx
- TransactionList.tsx
- filterTransactions.ts
- RecordHighlights.tsx
- QrScannerModal.tsx
- [period]/layout.tsx
- transactionStore.ts
- public.expense_entries
- ExpenseEntry
- DashboardClient.tsx
- FunFacts.tsx

## God Nodes (most connected - your core abstractions)
1. `getCurrencySymbol()` - 45 edges
2. `logError()` - 42 edges
3. `useFinancialStore` - 42 edges
4. `AppIcon()` - 38 edges
5. `NUMBER_LOCALE` - 29 edges
6. `CURRENCY_FORMAT_OPTIONS` - 28 edges
7. `ExpenseCategory` - 24 edges
8. `IconSquircle()` - 23 edges
9. `ExpenseEntry` - 22 edges
10. `IncomeEntry` - 21 edges

## Surprising Connections (you probably didn't know these)
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useInstallPrompt()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/hooks/useInstallPrompt.ts
- `ForgotPasswordPage()` --calls--> `extractErrorMessage()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/lib/errorLogger.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts

## Import Cycles
- None detected.

## Communities (39 total, 2 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.16
Nodes (21): StoryViewer, StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget() (+13 more)

### Community 1 - "ExportModal.tsx"
Cohesion: 0.12
Nodes (22): ExportDropdown(), ExportDropdownProps, ExportFormat, ExportFormat, ExportModal(), ExportModalContent(), ExportModalContentProps, ExportModalProps (+14 more)

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.19
Nodes (24): BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled(), handleBeforeInstallPrompt() (+16 more)

### Community 3 - "StatisticsClient.tsx"
Cohesion: 0.18
Nodes (8): metadata, fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, StatisticsClient(), StatisticsSkeleton()

### Community 4 - "TabPagerShell.tsx"
Cohesion: 0.09
Nodes (29): metadata, DashboardSkeleton(), DashboardLayout(), DashboardLayoutProps, getUserDisplayName(), getUserInitials(), NAV_ITEMS, buildIndicatorTransform() (+21 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.05
Nodes (86): getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, PaperGrain() (+78 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.06
Nodes (61): RecapClient(), RecapClientProps, RecapErrorViewProps, RecapSkeleton(), SLIDE_REGISTRY, LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP (+53 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "MonthCard.tsx"
Cohesion: 0.19
Nodes (9): metadata, HistoryClient(), HistorySkeleton(), DailyRow(), DailyRowProps, fmt(), formatDayDate(), MonthCard() (+1 more)

### Community 11 - "types/index.ts"
Cohesion: 0.15
Nodes (15): formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS, CategoryFilterValue, FilterScope (+7 more)

### Community 12 - "CategoryChart.tsx"
Cohesion: 0.19
Nodes (11): CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart, CATEGORY_VISUALS (+3 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "AppIcon.tsx"
Cohesion: 0.12
Nodes (21): ErrorProps, ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, GlobalErrorProps, LoginFormValues, LoginPage(), loginSchema (+13 more)

### Community 18 - "logError"
Cohesion: 0.05
Nodes (51): POST(), ErrorPage(), GlobalError(), inter, metadata, viewport, AuthContext, AuthContextValue (+43 more)

### Community 19 - "getCurrencySymbol"
Cohesion: 0.33
Nodes (7): AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), OverviewCards(), OverviewCardsProps, getCurrencySymbol()

### Community 21 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps, MonthlyTrendsChart

### Community 24 - "dateUtils.ts"
Cohesion: 0.13
Nodes (27): generateMetadata(), RecapPage(), RecapPageProps, buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS (+19 more)

### Community 25 - "QuickTransactionForm.tsx"
Cohesion: 0.09
Nodes (40): amountStringSchema, appendMathOperator(), canInsertMathOperator(), EMPTY_EXPENSES, EMPTY_INCOMES, ExpenseFormValues, expenseSchema, IncomeFormValues (+32 more)

### Community 26 - "TransactionList.tsx"
Cohesion: 0.15
Nodes (20): EditTransactionModal(), CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialog(), DeleteDialogProps, ExpenseRow(), formatAmount(), formatShortRowDate() (+12 more)

### Community 28 - "filterTransactions.ts"
Cohesion: 0.22
Nodes (14): TransactionList(), CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery() (+6 more)

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 30 - "QrScannerModal.tsx"
Cohesion: 0.16
Nodes (18): QrScannerModal, CameraState, isMobileDevice(), QrScannerModal(), QrScannerModalProps, ScannerTab, BarcodeDetectorConstructor, BarcodeDetectorInstance (+10 more)

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

### Community 32 - "transactionStore.ts"
Cohesion: 0.31
Nodes (9): deletedTempIds, fetchAllYearRows(), generateTempId(), getChangedFields(), inFlightFetches, isMockTestUser(), RangeCapableQuery, resolveTargetYear() (+1 more)

### Community 39 - "ExpenseEntry"
Cohesion: 0.20
Nodes (16): MonthCardProps, EditTransactionModalProps, ExpenseRowProps, IncomeRowProps, TransactionActionMenuProps, ViewTransactionModalProps, FinancialData, MonthlySummary (+8 more)

### Community 40 - "DashboardClient.tsx"
Cohesion: 0.35
Nodes (8): DashboardClient(), emptySubscribe(), InstallAppCard(), buildCategoryBreakdown(), sumAmount(), useFinancialData(), getCalendarMonthRange(), getCalendarYearRange()

### Community 41 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

## Knowledge Gaps
- **173 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `metadata`, `metadata`, `metadata` (+168 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 218 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `transactionStore.ts`, `ExportModal.tsx`, `useInstallPrompt.ts`, `constants.ts`, `DashboardClient.tsx`, `recap/index.ts`, `shareCard.ts`, `ErrorBoundary`, `AppIcon.tsx`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `ExportModal.tsx`, `StatisticsClient.tsx`, `TabPagerShell.tsx`, `constants.ts`, `recap/index.ts`, `MonthCard.tsx`, `types/index.ts`, `CategoryChart.tsx`, `shareCard.ts`, `logError`, `getCurrencySymbol`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `RecordHighlights.tsx`, `QrScannerModal.tsx`, `FunFacts.tsx`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `ExportModal.tsx`, `StatisticsClient.tsx`, `pdfExport.ts`, `constants.ts`, `DashboardClient.tsx`, `recap/index.ts`, `MonthCard.tsx`, `FunFacts.tsx`, `CategoryChart.tsx`, `types/index.ts`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `RecordHighlights.tsx`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `metadata` to the rest of the system?**
  _173 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ExportModal.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11965811965811966 - nodes in this community are weakly interconnected._
- **Should `TabPagerShell.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09268292682926829 - nodes in this community are weakly interconnected._
- **Should `constants.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05157178038533971 - nodes in this community are weakly interconnected._