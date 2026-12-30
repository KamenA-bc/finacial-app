---
name: plan-feature
description: Breaks a feature request or roadmap batch into small, strictly testable JSON contracts in harness/features/<id>.json + harness/queue.json, runs a 3-angle critique (Architect, QA/Edge Cases, Security), locks contracts via lock-feature.mjs, and proceeds autonomously unless human draft review was requested.
---

# Plan Feature (Harness Initializer Skill)

Use this skill whenever the user wants to break down a new feature (or batch of features for an autonomous run) into harness JSON contracts.

## Procedure

1. **Read context first (lean):**
   - `AGENTS.md`
   - `harness/PROJECT_GOAL.md`
   - `harness/README.md`
   - `harness/schemas/feature.schema.json`
   - `harness/prompts/planner.md`
   - `graphify-out/GRAPH_REPORT.md` (and `ARCHITECTURE.md` if touching routes/tables/store)
2. **Decompose into small, independent features:**
   - Each feature gets `harness/features/<id>.json` with 1–5 small tasks. Include a crisp **Behavioral & Visual Acceptance Spec** per task (explicit user flows, empty/loading/error states, 360–430px mobile ergonomics, observable assertions).
   - Scope `allowedPaths` generously enough to cover necessary shared `src/types/` or `src/lib/` files (avoiding hacky duplication), while keeping sensitive paths (`supabase/`, `src/proxy.ts`, `AuthProvider.tsx`, `src/app/api/`, `transactionStore.ts`, `next.config.ts`) strictly minimal and flagged `risk: "high"`.
   - Assign `complexity` per task honestly: `"trivial"` (copy/label/isolated CSS only), `"standard"` (component/hook/unit test), `"complex"` (auth/`proxy.ts`, RLS/migrations, `transactionStore.ts` races, QR/PDF/crypto).
   - Set `risk: "high"` whenever touching `supabase/`, `src/proxy.ts`, `AuthProvider.tsx`, `src/app/api/`, `src/store/transactionStore.ts`, or `next.config.ts`.
   - Set `hasUiChanges: true` for visible UI changes.
   - Set `useTddTestAuthor: true` only when writing locked failing tests first adds strong value (typically high-risk business/store/RLS logic).
   - Keep **all** `tested` fields `false`, **all** `status` fields `"failing"`, `lockedAt: null`, `contractHash: null`.
   - Add real executable `tests[]` and `featureVerification[]` commands (`npm run check:rls`, `npx vitest run ...`, `npx playwright test ...`, `npm run validate`, `npm run build`), plus a separate `"type": "e2e-live-db"` entry for real cross-user RLS verification.
3. **Run the 3-angle critique before finalizing:**
   - **Architect:** Reuses existing store/hooks/components? Follows `ARCHITECTURE.md`? Minimal `allowedPaths`?
   - **QA / Edge Cases:** Empty states, 0-row Supabase updates, pre-2026 `лв.` vs. 2026 `€`, Cyrillic search/CSV, timezone-safe dates, mobile 360–430px?
   - **Security:** RLS + 4 policies + `user_id`-leading index, `.eq('user_id', userId)`, `.select('id')`, PII-free `logError`, Zod validation, no `localStorage` financial persistence?
   Fix any gaps directly in the draft JSON.
4. **Update `harness/queue.json`:** Register feature IDs in dependency order.
5. **Lock & proceed:**
   Lock contracts via:
   ```powershell
   node scripts/harness/lock-feature.mjs --all
   ```
   Summarize each feature briefly (goal, task count, risk, complexity tiers, tests, pending manual `e2e-live-db` checks) and proceed directly to execution unless the user explicitly asked to review drafts first.
