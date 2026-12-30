# Graph Report - financial-app  (2026-12-30)

## Corpus Check
- 136 files · ~175,875 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: .css 4, (none) 3, .ttf 2)

## Summary
- 799 nodes · 2193 edges · 43 communities (35 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 41 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `aa9577e8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- StoryViewer.tsx
- editorial/index.ts
- useInstallPrompt.ts
- StatisticsClient.tsx
- TabPagerShell.tsx
- pdfExport.ts
- slideRegistry.tsx
- recap/index.ts
- check-rls-migrations.mjs
- useFinancialStore
- TransactionFilterBar.tsx
- motion/index.ts
- shareCard.ts
- ErrorBoundary
- app/layout.tsx
- 20260919000000_baseline_schema.sql
- AuthProvider.tsx
- logError
- AppIcon.tsx
- constants.ts
- SpendingHabits.tsx
- proxy.ts
- MonthlyTrendsChart.tsx
- dateUtils.ts
- QuickTransactionForm.tsx
- TransactionList.tsx
- filterTransactions.ts
- RecapEntryCard.tsx
- PodiumSlide.tsx
- [period]/layout.tsx
- transactionStore.ts
- RecapClient.tsx
- public.expense_entries
- ExpenseEntry
- getCurrencySymbol
- FunFacts.tsx
- fixtures.core.ts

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
- `PodiumSlot` --references--> `RecapCategoryStat`  [EXTRACTED]
  src/components/recap/slides/PodiumSlide.tsx → src/lib/recap/types.ts
- `POST()` --calls--> `sanitizeMetadata()`  [EXTRACTED]
  src/app/api/log-error/route.ts → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `useInstallPrompt()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/hooks/useInstallPrompt.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts

## Import Cycles
- None detected.

## Communities (43 total, 2 thin omitted)

### Community 0 - "StoryViewer.tsx"
Cohesion: 0.16
Nodes (21): StoryViewer, StoryProgress(), StoryProgressProps, ActiveGesture, formatSlideCounter(), getReducedMotionServerSnapshot(), getReducedMotionSnapshot(), isInteractiveTarget() (+13 more)

### Community 1 - "editorial/index.ts"
Cohesion: 0.10
Nodes (25): buildConicGradient(), ConicEmblem(), ConicEmblemProps, ConicEmblemSlice, MarqueeRibbon(), MarqueeRibbonProps, ASPECT_CLASSES, POSITION_CLASSES (+17 more)

### Community 2 - "useInstallPrompt.ts"
Cohesion: 0.19
Nodes (24): BeforeInstallPromptEvent, detectEnvironment(), dismissInstallPrompt(), ensureInitialized(), getServerSnapshot(), getSnapshot(), handleAppInstalled(), handleBeforeInstallPrompt() (+16 more)

### Community 3 - "StatisticsClient.tsx"
Cohesion: 0.12
Nodes (13): metadata, fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps, fmt(), MonthRecord (+5 more)

### Community 4 - "TabPagerShell.tsx"
Cohesion: 0.05
Nodes (48): metadata, DashboardSkeleton(), QrScannerModal, DashboardLayout(), DashboardLayoutProps, getUserDisplayName(), getUserInitials(), NAV_ITEMS (+40 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.22
Nodes (28): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+20 more)

### Community 6 - "slideRegistry.tsx"
Cohesion: 0.14
Nodes (26): PaperGrain(), PaperGrainProps, getCategoryReactionMedia(), SlideRegistryEntry, BigPictureSlide(), formatAmount(), formatCurrency(), formatSignedCurrency() (+18 more)

### Community 8 - "recap/index.ts"
Cohesion: 0.12
Nodes (40): buildSlides(), createSlide(), categoryOrderIndex(), computeBiggestDayAndExpense(), computeLongestConsecutiveRun(), computeRecap(), computeTopMerchants(), dayNumberFromYMD() (+32 more)

### Community 9 - "check-rls-migrations.mjs"
Cohesion: 0.36
Nodes (5): ALL_COMMANDS, normalizeTableName(), POLICY_ALLOWLIST, stripSqlComments(), validateMigrationsDir()

### Community 10 - "useFinancialStore"
Cohesion: 0.20
Nodes (10): metadata, HistoryClient(), HistorySkeleton(), DailyRow(), DailyRowProps, fmt(), formatDayDate(), MonthCard() (+2 more)

### Community 11 - "TransactionFilterBar.tsx"
Cohesion: 0.15
Nodes (13): CATEGORY_VISUALS, CategoryVisual, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TransactionFilterBarProps, TYPE_OPTIONS (+5 more)

### Community 12 - "motion/index.ts"
Cohesion: 0.15
Nodes (17): ClipReveal(), ClipRevealProps, EditorialStagger(), EditorialStaggerProps, InkStamp(), InkStampProps, KineticNumber(), KineticNumberProps (+9 more)

### Community 13 - "shareCard.ts"
Cohesion: 0.11
Nodes (34): downloadBlob(), isAbortError(), ShareRecapButton(), ShareRecapButtonProps, buildCategoryShares(), buildShareCardModel(), DEFAULT_POSTER_FONTS, DEFAULT_SHARE_THEME (+26 more)

### Community 15 - "app/layout.tsx"
Cohesion: 0.15
Nodes (16): inter, metadata, viewport, WebVitals(), createFlake(), FLAKE_COLORS, getFlakeCount(), isChristmasSeason() (+8 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "AuthProvider.tsx"
Cohesion: 0.13
Nodes (18): ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, LoginFormValues, LoginPage(), loginSchema, RegisterFormValues, RegisterPage() (+10 more)

### Community 18 - "logError"
Cohesion: 0.14
Nodes (18): POST(), GlobalError(), GlobalErrorProps, GlobalErrorListener(), ErrorLogEntry, ErrorSeverity, extractErrorStack(), getClientMetadata() (+10 more)

### Community 19 - "AppIcon.tsx"
Cohesion: 0.16
Nodes (14): ErrorPage(), ErrorProps, AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), OverviewCards(), OverviewCardsProps (+6 more)

### Community 20 - "constants.ts"
Cohesion: 0.21
Nodes (10): ComparisonSlide(), formatMoney(), formatSignedMoney(), formatSignedPct(), RECAP_EXTRA_EMPTY, RECAP_EXTRA_FULL_2026, RECAP_EXTRA_JAN_2026, RECAP_EXTRA_SAME_CURRENCY_MONTH (+2 more)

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
Cohesion: 0.06
Nodes (55): generateMetadata(), RecapPage(), RecapPageProps, buildCalendarGrid(), CalendarDay, DateNavigator(), MONTH_NAMES_SHORT, WEEKDAY_LABELS (+47 more)

### Community 25 - "QuickTransactionForm.tsx"
Cohesion: 0.11
Nodes (36): amountStringSchema, appendMathOperator(), canInsertMathOperator(), EMPTY_EXPENSES, EMPTY_INCOMES, ExpenseFormValues, expenseSchema, IncomeFormValues (+28 more)

### Community 26 - "TransactionList.tsx"
Cohesion: 0.22
Nodes (13): CATEGORY_COLORS, CATEGORY_ICONS, DeleteDialogProps, ExpenseRow(), formatAmount(), formatShortRowDate(), IncomeRow(), PendingDelete (+5 more)

### Community 28 - "filterTransactions.ts"
Cohesion: 0.24
Nodes (13): CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery(), matchesAnyKeyword() (+5 more)

### Community 29 - "RecapEntryCard.tsx"
Cohesion: 0.21
Nodes (12): emptySubscribe(), readDismissedFlag(), RecapEntryCard(), RecapEntryCardProps, subscribeStorage(), writeDismissedFlag(), getActiveRecapPrompt(), RecapPrompt (+4 more)

### Community 30 - "PodiumSlide.tsx"
Cohesion: 0.29
Nodes (10): getCategoryVisual(), buildPodiumSlots(), formatCurrency(), getPlinthColors(), PodiumSlide(), PodiumSlot, formatMoney(), formatSignedMoney() (+2 more)

### Community 31 - "[period]/layout.tsx"
Cohesion: 0.40
Nodes (3): jetbrainsMono, sofiaCondensed, unbounded

### Community 32 - "transactionStore.ts"
Cohesion: 0.16
Nodes (14): deletedTempIds, fetchAllYearRows(), generateTempId(), getChangedFields(), inFlightFetches, isMockTestUser(), RangeCapableQuery, resolveTargetYear() (+6 more)

### Community 34 - "RecapClient.tsx"
Cohesion: 0.24
Nodes (6): RecapClient(), RecapClientProps, RecapErrorViewProps, RecapSkeleton(), SLIDE_REGISTRY, RecapPeriod

### Community 39 - "ExpenseEntry"
Cohesion: 0.18
Nodes (16): MonthCardProps, EditTransactionModalProps, ExpenseRowProps, IncomeRowProps, TransactionActionMenuProps, CATEGORY_COLORS, CATEGORY_ICONS, formatFullDate() (+8 more)

### Community 40 - "getCurrencySymbol"
Cohesion: 0.17
Nodes (19): CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart, DashboardClient() (+11 more)

### Community 41 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 42 - "fixtures.core.ts"
Cohesion: 0.22
Nodes (8): LONG_CYRILLIC_DESCRIPTION, MONTH_2026_11_PERIOD, MONTH_2026_TWO_CATEGORIES_RECAP, YEAR_2025_NEGATIVE_NET_RECAP, YEAR_2025_PERIOD, YEAR_2026_MONTHS, YEAR_2026_PERIOD, YEAR_2026_RECAP

## Knowledge Gaps
- **172 isolated node(s):** `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `metadata`, `metadata`, `metadata` (+167 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 217 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `logError()` connect `logError` to `transactionStore.ts`, `editorial/index.ts`, `RecapClient.tsx`, `useInstallPrompt.ts`, `getCurrencySymbol`, `useFinancialStore`, `shareCard.ts`, `ErrorBoundary`, `AuthProvider.tsx`, `AppIcon.tsx`, `dateUtils.ts`, `RecapEntryCard.tsx`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `AppIcon()` connect `AppIcon.tsx` to `StoryViewer.tsx`, `StatisticsClient.tsx`, `TabPagerShell.tsx`, `slideRegistry.tsx`, `useFinancialStore`, `TransactionFilterBar.tsx`, `shareCard.ts`, `AuthProvider.tsx`, `logError`, `constants.ts`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `QuickTransactionForm.tsx`, `TransactionList.tsx`, `RecapEntryCard.tsx`, `PodiumSlide.tsx`, `RecapClient.tsx`, `ExpenseEntry`, `getCurrencySymbol`, `FunFacts.tsx`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Why does `getCurrencySymbol()` connect `getCurrencySymbol` to `StatisticsClient.tsx`, `TabPagerShell.tsx`, `pdfExport.ts`, `slideRegistry.tsx`, `ExpenseEntry`, `recap/index.ts`, `FunFacts.tsx`, `useFinancialStore`, `fixtures.core.ts`, `TransactionFilterBar.tsx`, `AppIcon.tsx`, `constants.ts`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `dateUtils.ts`, `QuickTransactionForm.tsx`, `TransactionList.tsx`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `ALL_COMMANDS`, `POLICY_ALLOWLIST`, `metadata` to the rest of the system?**
  _172 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `editorial/index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10416666666666667 - nodes in this community are weakly interconnected._
- **Should `StatisticsClient.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12121212121212122 - nodes in this community are weakly interconnected._
- **Should `TabPagerShell.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05370843989769821 - nodes in this community are weakly interconnected._