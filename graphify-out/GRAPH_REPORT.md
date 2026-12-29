# Graph Report - financial-app  (2026-12-29)

## Corpus Check
- 128 files · ~184,612 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 740 nodes · 2030 edges · 39 communities (32 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4f8e9b7b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- TransactionFilterBar.tsx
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
- AppIcon.tsx
- getCurrencySymbol
- 20260919000000_baseline_schema.sql
- history/page.tsx
- app/layout.tsx
- useAuth
- statistics/page.tsx
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- ExportDropdown.tsx
- FunFacts.tsx
- excelExport.ts
- RecapClient.tsx
- RecordHighlights.tsx
- QuickTransactionForm.tsx
- [period]/layout.tsx
- useToastStore
- generate-pwa-icons.mjs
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

## Communities (39 total, 1 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.16
Nodes (21): StoryViewer, StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget() (+13 more)

### Community 1 - "TransactionFilterBar.tsx"
Cohesion: 0.16
Nodes (12): CATEGORY_VISUALS, CategoryVisual, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS (+4 more)

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.17
Nodes (25): InstallAppCard(), BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled() (+17 more)

### Community 3 - "logError"
Cohesion: 0.06
Nodes (37): POST(), ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, AuthContext, AuthContextValue, AuthProvider(), AuthProviderProps (+29 more)

### Community 4 - "TransactionList.tsx"
Cohesion: 0.06
Nodes (57): CameraState, isMobileDevice(), QrScannerModal(), QrScannerModalProps, ScannerTab, EditTransactionModalProps, CATEGORY_COLORS, CATEGORY_ICONS (+49 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "constants.ts"
Cohesion: 0.05
Nodes (82): getCategoryVisual(), buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, PaperGrain() (+74 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.07
Nodes (54): LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP, YEAR_2025_NEGATIVE_NET_RECAP, YEAR_2025_PERIOD, YEAR_2026_MONTHS, YEAR_2026_PERIOD, YEAR_2026_RECAP (+46 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "MonthCard.tsx"
Cohesion: 0.21
Nodes (14): DailyRow(), DailyRowProps, fmt(), formatDayDate(), MonthCard(), MonthCardProps, FinancialData, DailySummary (+6 more)

### Community 11 - "DashboardClient.tsx"
Cohesion: 0.20
Nodes (15): CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart, DashboardClient() (+7 more)

### Community 12 - "transactionStore.ts"
Cohesion: 0.18
Nodes (16): deletedTempIds, fetchAllYearRows(), generateTempId(), getChangedFields(), inFlightFetches, isMockTestUser(), RangeCapableQuery, resolveTargetYear() (+8 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 14 - "AppIcon.tsx"
Cohesion: 0.21
Nodes (10): ErrorPage(), ErrorProps, GlobalError(), GlobalErrorProps, AppIcon(), AppIconProps, IconSquircle(), IconSquircleProps (+2 more)

### Community 15 - "getCurrencySymbol"
Cohesion: 0.23
Nodes (10): AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), OverviewCards(), OverviewCardsProps, formatCurrency(), StatDisplay() (+2 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "history/page.tsx"
Cohesion: 0.23
Nodes (5): metadata, DashboardSkeleton(), HistorySkeleton(), DashboardLayout(), DashboardLayoutProps

### Community 18 - "app/layout.tsx"
Cohesion: 0.15
Nodes (16): inter, metadata, viewport, WebVitals(), createFlake(), FLAKE_COLORS, getFlakeCount(), isChristmasSeason() (+8 more)

### Community 19 - "useAuth"
Cohesion: 0.18
Nodes (11): HistoryPage(), LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage(), registerSchema, UpdatePasswordPage() (+3 more)

### Community 20 - "statistics/page.tsx"
Cohesion: 0.25
Nodes (6): fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, StatisticsSkeleton()

### Community 21 - "SpendingHabits.tsx"
Cohesion: 0.24
Nodes (9): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, Tooltip(), TooltipProps (+1 more)

### Community 22 - "proxy.ts"
Cohesion: 0.40
Nodes (3): AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "MonthlyTrendsChart.tsx"
Cohesion: 0.22
Nodes (7): MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 24 - "ExportDropdown.tsx"
Cohesion: 0.13
Nodes (18): StatisticsPage(), ExportDropdown(), ExportDropdownProps, ExportFormat, DayRecord, MonthlyTrendPoint, MonthRecord, StatisticsData (+10 more)

### Community 25 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 26 - "excelExport.ts"
Cohesion: 0.32
Nodes (6): buildWorkbook(), COLUMNS_HEADERS, EXCEL_COLORS, ExcelRow, exportToExcel(), getMonthlyTransactions()

### Community 28 - "RecapClient.tsx"
Cohesion: 0.11
Nodes (29): generateMetadata(), RecapPage(), RecapPageProps, RecapClient(), RecapClientProps, RecapErrorViewProps, RecapSkeleton(), SLIDE_REGISTRY (+21 more)

### Community 29 - "RecordHighlights.tsx"
Cohesion: 0.33
Nodes (5): fmt(), MonthRecord, RecordCardProps, RecordHighlights(), RecordHighlightsProps

### Community 30 - "QuickTransactionForm.tsx"
Cohesion: 0.22
Nodes (8): ExpenseFormValues, expenseSchema, IncomeFormValues, incomeSchema, QrScannerModal, QuickTransactionForm(), QuickTransactionFormProps, TabType

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

### Community 32 - "useToastStore"
Cohesion: 0.38
Nodes (5): EditTransactionModal(), StatusNotification(), ToastState, ToastVariant, useToastStore

### Community 34 - "generate-pwa-icons.mjs"
Cohesion: 0.29
Nodes (5): { chromium }, REPO_ROOT, require, SRC_DIR, TARGETS

## Knowledge Gaps
- **162 isolated node(s):** `require`, `{ chromium }`, `SRC_DIR`, `REPO_ROOT`, `TARGETS` (+157 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 205 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `useInstallPrompt.ts`, `constants.ts`, `DashboardClient.tsx`, `transactionStore.ts`, `shareCard.ts`, `AppIcon.tsx`, `ExportDropdown.tsx`, `RecapClient.tsx`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `TransactionFilterBar.tsx`, `useInstallPrompt.ts`, `logError`, `TransactionList.tsx`, `constants.ts`, `MonthCard.tsx`, `DashboardClient.tsx`, `shareCard.ts`, `getCurrencySymbol`, `history/page.tsx`, `useAuth`, `statistics/page.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `ExportDropdown.tsx`, `FunFacts.tsx`, `RecapClient.tsx`, `RecordHighlights.tsx`, `QuickTransactionForm.tsx`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `useToastStore`, `TransactionFilterBar.tsx`, `TransactionList.tsx`, `pdfExport.ts`, `constants.ts`, `recap/index.ts`, `MonthCard.tsx`, `DashboardClient.tsx`, `statistics/page.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `FunFacts.tsx`, `excelExport.ts`, `RecordHighlights.tsx`, `QuickTransactionForm.tsx`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `require`, `{ chromium }`, `SRC_DIR` to the rest of the system?**
  _162 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `logError` be split into smaller, more focused modules?**
  _Cohesion score 0.06262626262626263 - nodes in this community are weakly interconnected._
- **Should `TransactionList.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
- **Should `constants.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.054835651074589126 - nodes in this community are weakly interconnected._