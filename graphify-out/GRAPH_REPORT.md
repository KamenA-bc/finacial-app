# Graph Report - financial-app  (2026-12-30)

## Corpus Check
- 131 files · ~175,254 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 784 nodes · 2165 edges · 38 communities (30 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1150705c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- statistics/page.tsx
- useInstallPrompt.ts
- excelExport.ts
- DashboardLayout.tsx
- pdfExport.ts
- constants.ts
- recap/index.ts
- check-rls-migrations.mjs
- transactionStore.ts
- shareCard.ts
- ErrorBoundary
- FunFacts.tsx
- 20260919000000_baseline_schema.sql
- useAuth
- logError
- AppIcon.tsx
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- RecapClient.tsx
- QuickTransactionForm.tsx
- TransactionList.tsx
- filterTransactions.ts
- RecordHighlights.tsx
- QrScannerModal.tsx
- [period]/layout.tsx
- useFinancialStore
- public.expense_entries
- MonthCard.tsx
- DashboardClient.tsx
- getCurrencySymbol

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
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/components/auth/AuthProvider.tsx
- `ForgotPasswordPage()` --calls--> `useInstallPrompt()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/hooks/useInstallPrompt.ts

## Import Cycles
- None detected.

## Communities (38 total, 2 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.16
Nodes (21): StoryViewer, StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget() (+13 more)

### Community 1 - "statistics/page.tsx"
Cohesion: 0.25
Nodes (6): fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, StatisticsSkeleton()

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.17
Nodes (25): InstallAppCard(), BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled() (+17 more)

### Community 3 - "excelExport.ts"
Cohesion: 0.32
Nodes (6): buildWorkbook(), COLUMNS_HEADERS, EXCEL_COLORS, ExcelRow, exportToExcel(), getMonthlyTransactions()

### Community 4 - "DashboardLayout.tsx"
Cohesion: 0.11
Nodes (19): metadata, DashboardSkeleton(), HistorySkeleton(), DashboardLayout(), DashboardLayoutProps, getUserDisplayName(), getUserInitials(), evaluateTabSwipe() (+11 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.05
Nodes (83): getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, PaperGrain() (+75 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.07
Nodes (54): LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP, YEAR_2025_NEGATIVE_NET_RECAP, YEAR_2025_PERIOD, YEAR_2026_MONTHS, YEAR_2026_PERIOD, YEAR_2026_RECAP (+46 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 11 - "transactionStore.ts"
Cohesion: 0.09
Nodes (25): CATEGORY_VISUALS, CategoryVisual, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS (+17 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 15 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "useAuth"
Cohesion: 0.19
Nodes (10): LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage(), registerSchema, UpdatePasswordPage(), updatePasswordSchema (+2 more)

### Community 18 - "logError"
Cohesion: 0.05
Nodes (52): POST(), ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, inter, metadata, viewport, AuthContext (+44 more)

### Community 19 - "AppIcon.tsx"
Cohesion: 0.21
Nodes (10): ErrorPage(), ErrorProps, GlobalError(), GlobalErrorProps, AppIcon(), AppIconProps, IconSquircle(), IconSquircleProps (+2 more)

### Community 21 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 24 - "RecapClient.tsx"
Cohesion: 0.12
Nodes (28): generateMetadata(), RecapPage(), RecapPageProps, RecapClient(), RecapClientProps, RecapErrorViewProps, RecapSkeleton(), SLIDE_REGISTRY (+20 more)

### Community 25 - "QuickTransactionForm.tsx"
Cohesion: 0.09
Nodes (40): amountStringSchema, appendMathOperator(), canInsertMathOperator(), EMPTY_EXPENSES, EMPTY_INCOMES, ExpenseFormValues, expenseSchema, IncomeFormValues (+32 more)

### Community 26 - "TransactionList.tsx"
Cohesion: 0.12
Nodes (29): EditTransactionModal(), EditTransactionModalProps, CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialog(), DeleteDialogProps, ExpenseRow(), ExpenseRowProps (+21 more)

### Community 28 - "filterTransactions.ts"
Cohesion: 0.24
Nodes (13): CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery(), matchesAnyKeyword() (+5 more)

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 30 - "QrScannerModal.tsx"
Cohesion: 0.15
Nodes (18): QrScannerModal, CameraState, isMobileDevice(), QrScannerModal(), QrScannerModalProps, ScannerTab, BarcodeDetectorConstructor, BarcodeDetectorInstance (+10 more)

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

### Community 32 - "useFinancialStore"
Cohesion: 0.12
Nodes (25): StatisticsPage(), ExportDropdown(), ExportDropdownProps, ExportFormat, ExportFormat, ExportModal(), ExportModalContent(), ExportModalContentProps (+17 more)

### Community 39 - "MonthCard.tsx"
Cohesion: 0.20
Nodes (15): HistoryPage(), DailyRow(), DailyRowProps, fmt(), formatDayDate(), MonthCard(), MonthCardProps, FinancialData (+7 more)

### Community 40 - "DashboardClient.tsx"
Cohesion: 0.22
Nodes (15): CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart, DashboardClient() (+7 more)

### Community 41 - "getCurrencySymbol"
Cohesion: 0.23
Nodes (10): AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), OverviewCards(), OverviewCardsProps, formatCurrency(), StatDisplay() (+2 more)

## Knowledge Gaps
- **173 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps`, `forgotPasswordSchema`, `ForgotPasswordValues` (+168 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 214 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `useFinancialStore`, `useInstallPrompt.ts`, `constants.ts`, `DashboardClient.tsx`, `transactionStore.ts`, `shareCard.ts`, `ErrorBoundary`, `AppIcon.tsx`, `RecapClient.tsx`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `statistics/page.tsx`, `useInstallPrompt.ts`, `DashboardLayout.tsx`, `constants.ts`, `transactionStore.ts`, `shareCard.ts`, `FunFacts.tsx`, `useAuth`, `logError`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `RecapClient.tsx`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `RecordHighlights.tsx`, `QrScannerModal.tsx`, `useFinancialStore`, `MonthCard.tsx`, `DashboardClient.tsx`, `getCurrencySymbol`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `statistics/page.tsx`, `excelExport.ts`, `pdfExport.ts`, `constants.ts`, `MonthCard.tsx`, `DashboardClient.tsx`, `recap/index.ts`, `transactionStore.ts`, `FunFacts.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `RecordHighlights.tsx`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps` to the rest of the system?**
  _173 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DashboardLayout.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10591133004926108 - nodes in this community are weakly interconnected._
- **Should `constants.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054184132898618224 - nodes in this community are weakly interconnected._
- **Should `recap/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07475678443420379 - nodes in this community are weakly interconnected._