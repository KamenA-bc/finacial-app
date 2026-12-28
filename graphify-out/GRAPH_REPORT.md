# Graph Report - finacial-app  (2026-12-29)

## Corpus Check
- 74 files · ~45,967 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .ttf 2, .ico 1)

## Summary
- 425 nodes · 1104 edges · 27 communities (21 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0e3cef11`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- useFinancialStore
- TransactionList.tsx
- QuickTransactionForm.tsx
- errorLogger.ts
- QrScannerModal.tsx
- pdfExport.ts
- constants.ts
- excelExport.ts
- RecordHighlights.tsx
- check-rls-migrations.mjs
- Snowfall.tsx
- AppIcon.tsx
- 20260919000000_baseline_schema.sql
- SpendingHabits.tsx
- MonthlyTrendsChart.tsx
- FunFacts.tsx
- proxy.ts
- dateUtils.ts
- getCurrencySymbol
- DashboardClient.tsx
- transactionStore.ts
- public.expense_entries

## God Nodes (most connected - your core abstractions)
1. `getCurrencySymbol()` - 37 edges
2. `useFinancialStore` - 37 edges
3. `AppIcon()` - 28 edges
4. `logError()` - 23 edges
5. `IconSquircle()` - 19 edges
6. `useAuth()` - 17 edges
7. `IncomeEntry` - 17 edges
8. `ExpenseEntry` - 17 edges
9. `NUMBER_LOCALE` - 16 edges
10. `CURRENCY_FORMAT_OPTIONS` - 16 edges

## Surprising Connections (you probably didn't know these)
- `DeleteDialog()` --calls--> `useBodyScrollLock()`  [EXTRACTED]
  src/components/transactions/TransactionList.tsx → src/hooks/useBodyScrollLock.ts
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts
- `HistoryPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/history/page.tsx → src/components/auth/AuthProvider.tsx

## Import Cycles
- None detected.

## Communities (27 total, 1 thin omitted)

### Community 0 - "useFinancialStore"
Cohesion: 0.09
Nodes (33): HistoryPage(), StatisticsPage(), CategoryChart(), getCategoryColor(), HistorySkeleton(), DailyRow(), DailyRowProps, fmt() (+25 more)

### Community 1 - "TransactionList.tsx"
Cohesion: 0.10
Nodes (35): EditTransactionModalProps, CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialog(), DeleteDialogProps, ExpenseRow(), ExpenseRowProps, formatAmount() (+27 more)

### Community 2 - "QuickTransactionForm.tsx"
Cohesion: 0.22
Nodes (9): ExpenseFormValues, expenseSchema, IncomeFormValues, incomeSchema, QuickTransactionForm(), TabType, ToastState, ToastVariant (+1 more)

### Community 3 - "errorLogger.ts"
Cohesion: 0.06
Nodes (46): POST(), ErrorPage(), ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, GlobalError(), GlobalErrorProps, inter (+38 more)

### Community 4 - "QrScannerModal.tsx"
Cohesion: 0.16
Nodes (18): QrScannerModal, CameraState, isMobileDevice(), QrScannerModal(), QrScannerModalProps, ScannerTab, BarcodeDetectorConstructor, BarcodeDetectorInstance (+10 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.18
Nodes (15): CustomTooltip(), CustomTooltipProps, formatTooltipValue(), TabType, EditTransactionModal(), CATEGORY_COLORS, CATEGORY_ICONS, formatFullDate() (+7 more)

### Community 7 - "excelExport.ts"
Cohesion: 0.28
Nodes (7): MONTH_NAMES_BG, buildWorkbook(), COLUMNS_HEADERS, EXCEL_COLORS, ExcelRow, exportToExcel(), getMonthlyTransactions()

### Community 8 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 11 - "Snowfall.tsx"
Cohesion: 0.43
Nodes (7): createFlake(), FLAKE_COLORS, getFlakeCount(), isChristmasSeason(), resetFlake(), Snowfall(), Snowflake

### Community 14 - "AppIcon.tsx"
Cohesion: 0.27
Nodes (8): ErrorProps, fmt(), OverviewCards(), OverviewCardsProps, AppIcon(), AppIconProps, IconSquircle(), IconSquircleProps

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 19 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 20 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 21 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "dateUtils.ts"
Cohesion: 0.19
Nodes (20): buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS, MAX_EXPORT_DAYS, MAX_PAST_DAYS, CSV_HEADERS (+12 more)

### Community 25 - "getCurrencySymbol"
Cohesion: 0.21
Nodes (13): AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), IncomeBreakdownProps, SplitBar(), SplitBarProps, formatCurrency() (+5 more)

### Community 28 - "DashboardClient.tsx"
Cohesion: 0.10
Nodes (15): metadata, CategoryChart, DashboardClient(), emptySubscribe(), DashboardSkeleton(), ErrorBoundary, Props, State (+7 more)

### Community 29 - "transactionStore.ts"
Cohesion: 0.11
Nodes (23): formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS, deletedTempIds, fetchAllYearRows() (+15 more)

## Knowledge Gaps
- **107 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps`, `forgotPasswordSchema`, `ForgotPasswordValues` (+102 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 139 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `useFinancialStore`, `TransactionList.tsx`, `QuickTransactionForm.tsx`, `pdfExport.ts`, `constants.ts`, `excelExport.ts`, `RecordHighlights.tsx`, `AppIcon.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `FunFacts.tsx`, `DashboardClient.tsx`, `transactionStore.ts`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `useFinancialStore`, `TransactionList.tsx`, `QuickTransactionForm.tsx`, `errorLogger.ts`, `QrScannerModal.tsx`, `constants.ts`, `RecordHighlights.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `FunFacts.tsx`, `dateUtils.ts`, `getCurrencySymbol`, `DashboardClient.tsx`, `transactionStore.ts`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Why does `useFinancialStore` connect `useFinancialStore` to `TransactionList.tsx`, `QuickTransactionForm.tsx`, `errorLogger.ts`, `constants.ts`, `dateUtils.ts`, `DashboardClient.tsx`, `transactionStore.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `ErrorProps` to the rest of the system?**
  _107 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `useFinancialStore` be split into smaller, more focused modules?**
  _Cohesion score 0.0851063829787234 - nodes in this community are weakly interconnected._
- **Should `TransactionList.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0953058321479374 - nodes in this community are weakly interconnected._
- **Should `errorLogger.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.055811571940604196 - nodes in this community are weakly interconnected._