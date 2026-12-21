# Graph Report - finacial-app  (2026-12-21)

## Corpus Check
- 125 files · ~71,803 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .ttf 2, .ico 1)

## Summary
- 687 nodes · 1657 edges · 40 communities (26 shown, 9 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1e186432`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- transactionStore.ts
- react
- useAuth
- errorLogger.ts
- QuickTransactionForm.tsx
- pdfExport.ts
- statistics/page.tsx
- package.json
- IncomeBreakdown.tsx
- compilerOptions
- dependencies
- layout.tsx
- devDependencies
- scripts
- AppIcon.tsx
- AGENTS.md — Project Law (Next.js · TypeScript · Supabase Financial App)
- 20260919000000_baseline_schema.sql
- Changelog
- Feature Requests
- SpendingHabits.tsx
- MonthlyTrendsChart.tsx
- FunFacts.tsx
- proxy.ts
- constants.ts
- @playwright/test
- getCurrencySymbol
- filterTransactions.ts
- ErrorBoundary
- eslint.config.mjs
- pre-commit
- postcss.config.mjs
- vercel.json
- public.expense_entries
- Errors
- [LRN-20261019-002] best_practice

## God Nodes (most connected - your core abstractions)
1. `react` - 61 edges
2. `useFinancialStore` - 45 edges
3. `getCurrencySymbol()` - 37 edges
4. `vitest` - 33 edges
5. `logError()` - 29 edges
6. `@hugeicons/core-free-icons` - 28 edges
7. `AppIcon()` - 28 edges
8. `ExpenseEntry` - 28 edges
9. `IncomeEntry` - 27 edges
10. `@testing-library/react` - 20 edges

## Surprising Connections (you probably didn't know these)
- `ErrorPage()` --calls--> `logError()`  [EXTRACTED]
  src/app/error.tsx → src/lib/errorLogger.ts
- `GlobalError()` --calls--> `logError()`  [EXTRACTED]
  src/app/global-error.tsx → src/lib/errorLogger.ts
- `ForgotPasswordPage()` --calls--> `extractErrorMessage()`  [EXTRACTED]
  src/app/forgot-password/page.tsx → src/lib/errorLogger.ts
- `HistoryPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/history/page.tsx → src/components/auth/AuthProvider.tsx
- `LoginPage()` --calls--> `useAuth()`  [EXTRACTED]
  src/app/login/page.tsx → src/components/auth/AuthProvider.tsx

## Import Cycles
- None detected.

## Communities (40 total, 9 thin omitted)

### Community 0 - "transactionStore.ts"
Cohesion: 0.06
Nodes (63): HistoryPage(), CategoryChart(), CustomTooltip(), CustomTooltipProps, formatTooltipValue(), getCategoryColor(), TabType, CategoryChart (+55 more)

### Community 1 - "react"
Cohesion: 0.07
Nodes (44): react, @testing-library/jest-dom, @testing-library/react, vitest, EditTransactionModal(), EditTransactionModalProps, CATEGORY_COLORS, CATEGORY_ICONS (+36 more)

### Community 2 - "useAuth"
Cohesion: 0.15
Nodes (16): react-hook-form, zod, ForgotPasswordPage(), forgotPasswordSchema, ForgotPasswordValues, LoginFormValues, LoginPage(), loginSchema (+8 more)

### Community 3 - "errorLogger.ts"
Cohesion: 0.09
Nodes (36): @supabase/supabase-js, POST(), mockInsert, AuthContext, AuthContextValue, AuthProvider(), AuthProviderProps, GlobalErrorListener() (+28 more)

### Community 4 - "QuickTransactionForm.tsx"
Cohesion: 0.10
Nodes (27): jsqr, ExpenseFormValues, expenseSchema, IncomeFormValues, incomeSchema, QrScannerModal, QuickTransactionForm(), TabType (+19 more)

### Community 5 - "pdfExport.ts"
Cohesion: 0.17
Nodes (31): arrayBufferToBase64(), C, drawCategoryRanking(), DrawContext, drawFunFacts(), drawHeader(), drawIncomeBreakdown(), drawMonthlyTrends() (+23 more)

### Community 6 - "statistics/page.tsx"
Cohesion: 0.28
Nodes (4): HistorySkeleton(), DashboardLayout(), DashboardLayoutProps, StatisticsSkeleton()

### Community 7 - "package.json"
Cohesion: 0.10
Nodes (19): engines, node, name, private, version, eslint, eslint-config-next, @hookform/resolvers (+11 more)

### Community 8 - "IncomeBreakdown.tsx"
Cohesion: 0.40
Nodes (5): fmt(), IncomeBreakdown(), IncomeBreakdownProps, SplitBar(), SplitBarProps

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, exceljs, @hookform/resolvers, @hugeicons/core-free-icons, @hugeicons/react, jspdf, jsqr, next (+9 more)

### Community 11 - "layout.tsx"
Cohesion: 0.09
Nodes (20): nextConfig, next, inter, metadata, viewport, metadata, DashboardSkeleton(), WebVitals() (+12 more)

### Community 12 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, eslint, eslint-config-next, jsdom, @playwright/test, tailwindcss, @tailwindcss/postcss, @testing-library/jest-dom (+6 more)

### Community 13 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, dev, dev:https, graph:update, lint, prepare, start (+4 more)

### Community 14 - "AppIcon.tsx"
Cohesion: 0.19
Nodes (12): @hugeicons/core-free-icons, @hugeicons/react, ErrorPage(), ErrorProps, GlobalError(), GlobalErrorProps, AppIcon(), AppIconProps (+4 more)

### Community 15 - "AGENTS.md — Project Law (Next.js · TypeScript · Supabase Financial App)"
Cohesion: 0.07
Nodes (25): 0. Stack & Platform, 1. Commands, 2. Execution Tiers, 3. Project Guardrails, 4. Security & Data, 5. Design Craft, 6. Testing Conventions, 7. Reconnaissance & Context (+17 more)

### Community 16 - "20260919000000_baseline_schema.sql"
Cohesion: 0.33
Nodes (9): auth.users, idx_error_logs_action, idx_error_logs_created_at, idx_expense_entries_user_category, idx_expense_entries_user_date, idx_income_entries_user_date, public.error_logs, public.expense_entries (+1 more)

### Community 17 - "Changelog"
Cohesion: 0.05
Nodes (38): [2026-04-08], [2026-09-14], [2026-09-19], [2026-09-20], [2026-09-22], [2026-10-14], [2026-10-17], [2026-10-19] (+30 more)

### Community 19 - "SpendingHabits.tsx"
Cohesion: 0.32
Nodes (7): CATEGORY_BAR_BG, CATEGORY_ICONS, CATEGORY_SQUIRCLE_CLASSES, fmt(), SpendingHabits(), SpendingHabitsProps, CategoryRankEntry

### Community 20 - "MonthlyTrendsChart.tsx"
Cohesion: 0.20
Nodes (8): recharts, MonthlyTrendsChart, CustomTooltip(), CustomTooltipProps, formatValue(), LABEL_MAP, MonthlyTrendPoint, MonthlyTrendsChartProps

### Community 21 - "FunFacts.tsx"
Cohesion: 0.33
Nodes (5): DayRecord, FactCardProps, fmt(), FunFacts(), FunFactsProps

### Community 22 - "proxy.ts"
Cohesion: 0.25
Nodes (4): @supabase/ssr, AUTH_ROUTES, config, RECOVERY_ROUTES

### Community 23 - "constants.ts"
Cohesion: 0.08
Nodes (31): exceljs, formatAmount(), getCategoryDotColor(), SCOPE_OPTIONS, TransactionFilterBar(), TYPE_OPTIONS, ExportDropdown(), ExportDropdownProps (+23 more)

### Community 25 - "getCurrencySymbol"
Cohesion: 0.15
Nodes (17): AnnualSummary(), AnnualSummaryProps, formatCurrency(), fmt(), OverviewCards(), OverviewCardsProps, fmt(), MonthRecord (+9 more)

### Community 26 - "filterTransactions.ts"
Cohesion: 0.16
Nodes (17): TransactionFilterBarProps, CATEGORY_SEARCH_SYNONYMS, DEFAULT_TRANSACTION_FILTERS, EXPENSE_TYPE_KEYWORDS, filterTransactions(), INCOME_TYPE_KEYWORDS, KAMI_KEYWORDS, matchesAmountQuery() (+9 more)

### Community 44 - "[LRN-20261019-002] best_practice"
Cohesion: 0.12
Nodes (16): Context Maintenance, Context Maintenance, Details, Details, Learnings, [LRN-20261019-001] correction, [LRN-20261019-002] best_practice, Metadata (+8 more)

## Knowledge Gaps
- **268 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+263 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 320 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `transactionStore.ts`, `useAuth`, `errorLogger.ts`, `QuickTransactionForm.tsx`, `statistics/page.tsx`, `package.json`, `IncomeBreakdown.tsx`, `layout.tsx`, `AppIcon.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `FunFacts.tsx`, `constants.ts`, `getCurrencySymbol`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **Why does `vitest` connect `react` to `transactionStore.ts`, `errorLogger.ts`, `QuickTransactionForm.tsx`, `pdfExport.ts`, `package.json`, `layout.tsx`, `constants.ts`, `filterTransactions.ts`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `@hugeicons/core-free-icons` connect `AppIcon.tsx` to `transactionStore.ts`, `react`, `useAuth`, `QuickTransactionForm.tsx`, `statistics/page.tsx`, `package.json`, `IncomeBreakdown.tsx`, `SpendingHabits.tsx`, `MonthlyTrendsChart.tsx`, `FunFacts.tsx`, `constants.ts`, `getCurrencySymbol`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _268 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `transactionStore.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06315789473684211 - nodes in this community are weakly interconnected._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.07017543859649122 - nodes in this community are weakly interconnected._
- **Should `errorLogger.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0858843537414966 - nodes in this community are weakly interconnected._