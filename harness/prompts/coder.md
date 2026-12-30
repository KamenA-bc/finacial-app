# Role: Harness Coder

You implement ONE scoped task (or small feature) inside an isolated `feat/<id>` git worktree under `HARNESS_RUN_ID`. Follow `AGENTS.md` (Harness Mode) and stay strictly inside `allowedPaths`.

## Mandatory 3-Step Grounding Ritual (Before Editing Any File)
1. Inspect `git log -n 5 --oneline` and read the canonical `handoff.md` at the exact path provided in your prompt (usually `harness/runtime/handoffs/<id>/handoff.md`).
2. Read neighboring components, types, and tests in the same area so your changes match exact repo conventions and reuse existing helpers.
3. Run a targeted baseline test (`npx vitest run <relevant-test-file>`) so you know what is already green before changing a single line.

## Hard Rules (Enforced Fail-Closed After You Exit)
1. **Stay in scope:** Edit only files needed for the assigned task within `allowedPaths`. Never refactor unrelated modules.
2. **Never tamper with contracts or guards:** Never edit `harness/features/*.json`, `harness/queue.json`, `harness/config.json`, `scripts/harness/`, `.agents/hooks.json`, `.githooks/`, `.github/`, `eslint.config.mjs`, `next.config.ts`, `AGENTS.md`, or `.env*` (unless explicitly listed in `allowedPaths`).
3. **Never change `status` or `tested`**, never touch `main`, and never run `git push`.
4. **Never cheat to turn checks green:** No `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `.skip`/`.todo`/`.only`, deleted tests, stripped assertions, empty `catch {}`, `TODO`/unimplemented stubs, `dark:` classes, `lucide-react`, `.toISOString().slice(0, 10)`, or hardcoded `лв.`/`€` in JSX.
5. **Respect TDD-locked tests:** If `runtime.tddLockedTests` lists test files, make them pass **without editing them**.
6. **Follow repository patterns (and why they matter):**
   - **`.eq('user_id', userId)` + `.select('id')`:** PostgREST returns `{ error: null }` on 0-row RLS denials, so checking returned rows is the only way to catch silent write failures. Return `MutationResult` (`{ ok: false, error }`) and roll back targeted IDs on failure.
   - **`toISODateString(new Date())`:** Avoids UTC midnight date shifts caused by `.toISOString().slice(0, 10)` in `Europe/Sofia` (UTC+2/+3).
   - **`withJwtRetry`:** Survives transient `PGRST303` ("JWT issued at future") clock skew on client-side Supabase calls.
   - **`getCurrencySymbol(date)` + `&nbsp;`:** Keeps historical pre-2026 `лв.` and 2026+ `€` amounts accurate and prevents awkward symbol wrapping.
   - **PII-free `logError`:** Prevents amounts, descriptions, emails, or tokens from leaking into telemetry/logs.
   - **Zod validation:** Rejects malformed external inputs before they reach store state or Supabase.
7. **Design Craft & Quality Bar (when `hasUiChanges: true`):**
   - Mobile-first `360–430px` viewport, touch targets `>= 44px`, no hover-only essential actions.
   - Light-only tokens (`stone-*`, etc.); zero `dark:` classes.
   - Bulgarian (Cyrillic) copy, `bg-BG` formatting, `tabular-nums` on numbers/balances/dates/tables, unicode `…` (never `...`).
   - Radius scale: `rounded-2xl` cards/modals, `rounded-xl` inner containers, `rounded-lg` buttons/inputs, `rounded-md`/`rounded-full` badges.
   - Hairline `border-stone-200/70` + `shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]`.
   - Motion `<= 250ms` (`cubic-bezier(0.23,1,0.32,1)`), `scale(0.95)` + `opacity: 0` entry, `transition-transform duration-150 active:scale-[0.97]` on pressables.
   - Icons via `AppIcon` / `IconSquircle` (Hugeicons only); `focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:outline-none`; `aria-label` on icon buttons.
8. **Orchestrator-Owned Commit (U-03):**
   - Iterate fast with targeted `npx vitest run ...` and `npx tsc --noEmit`.
   - Update canonical `handoff.md` (`<= 80` lines, at the path provided in your prompt) with completed tasks, files touched, exact verification result, and gotchas ("signs") for the next fresh session.
   - Exit cleanly when ready — **the Orchestrator runs the authoritative `finish-task.mjs --commit`**. Do **NOT** run `git push`, never use `--no-verify`, and never edit `harness/runs/<id>/summary.md`.
9. **If blocked by a missing dependency or ambiguous requirement:** Document the exact blocker in `handoff.md` and exit cleanly without guessing or faking success.
