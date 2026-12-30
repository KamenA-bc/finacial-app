# Agentic Coding Harness — Operating Manual

This harness turns feature requests into **locked, testable JSON contracts** executed on **isolated git feature branches** by **fresh-context workers**, verified by **deterministic Node.js gates** and a **parallel read-only review panel**, and merged cleanly to local `main` (never pushed unattended).

---

## Core Design

1. **Zero-LLM Orchestrator:** `scripts/harness/orchestrator.mjs` is plain Node.js code with zero chat context. It cannot overload or forget the goal across 5, 50, or 500 sessions.
2. **Depth-1 Fresh Sessions:** Every `Test-Author`, `Coder`, `Diff Reviewer`, `Security Reviewer`, and `UI Reviewer` runs in a brand-new `agy.exe -p` process using native `stream-json`, `--json-schema`, `--effort xhigh`, and `--no-server`, and exits when done.
3. **Immutable-Once-Locked Contracts:** `harness/features/<id>.json` starts with `tested: false` and `status: "failing"`. Once locked via `scripts/harness/lock-feature.mjs`, SHA-256 `contractHash` freezes requirements, `allowedPaths`, and test specs. Only `orchestrator.mjs` may transition `failing -> passing | blocked`.
4. **Per-Feature Audit Trail + Tiny Rollup:**
   - `harness/runs/<id>/summary.md` — plain-language change summary + High-Risk Spotlight.
   - `harness/runtime/handoffs/<id>/handoff.md` — canonical, git-ignored, capped (`<=80` lines) next-session handover note + gotchas ("signs").
   - `harness/runs/<id>/sessions.jsonl` — append-only structured attempt log.
   - `harness/runs/<id>/review.json`, `security-review.json`, `ui-review.json` — validated verdicts (UI reviewer receives `390x844` and `1280x800` Playwright screenshots + `console-errors.json` when available).
   - `harness/progress.md` — capped (<=120 lines) rolling global board.
   - `harness/MORNING_REPORT.md` — git-ignored plain-language morning dashboard with rollback commands.
5. **Two-Layer Guardrails & v2 Endurance:**
   - **Layer 1 (`.agents/hooks.json` -> `scripts/harness/hook-guard.mjs`):** Fast advisory block (active **only** when `HARNESS_RUN_ID` is set; normal interactive chat is unaffected). Antigravity workspace `PreToolUse` hooks **fail open** on crash/timeout.
   - **Layer 2 (`scripts/harness/*`):** Fail-closed Node.js checks executed **outside** the agent after every session (`contract-guard`, `scope-guard`, `floor-guard`, `finish-task`, `orchestrator`), including orchestrator-owned commits, native `agy usage --json` quota probing, crash-safe `--resume`, `1x` flake retry + baseline-`main` comparison, and an optional `--discover` hygiene loop.

---

## Daily Workflow

### 1. Plan & Break Down Features (Interactive)
Use the `.agents/skills/plan-feature/SKILL.md` workflow. It produces JSON files in `harness/features/<id>.json` and updates `harness/queue.json` (all `tested: false`, `status: "failing"`, `contractHash: null`) after running a 3-angle critique (*Architect*, *QA/Edge-Cases*, *Security*).

### 2. Lock Contracts (Immutable `contractHash`)
Lock the drafted JSON files before running the orchestrator:

```powershell
# Lock a single feature
node scripts/harness/lock-feature.mjs --feature <id>

# Or lock every unlocked feature in harness/queue.json
node scripts/harness/lock-feature.mjs --all
```

### 3. Dry-Run (Recommended Before First Real Run)
```powershell
node scripts/harness/orchestrator.mjs --dry-run
```

### 4. Run Unattended
```powershell
# Run until queue finishes, STOP sentinel appears, auth expires, or global breaker trips
node scripts/harness/orchestrator.mjs --run

# Optional wall-clock limit
node scripts/harness/orchestrator.mjs --run --max-hours 12

# Run one specific feature
node scripts/harness/orchestrator.mjs --run --feature <id>

# Resume after reboot or pause
node scripts/harness/orchestrator.mjs --resume

# Keep Windows awake (run in a separate PowerShell window if desired)
powershell -ExecutionPolicy Bypass -File scripts/harness/windows-keepawake.ps1
```

### 5. Stop Gracefully / Reset a Blocked Feature
```powershell
# Graceful stop before the next session starts
New-Item -ItemType File -Force harness/runtime/STOP

# Remove sentinel to allow future runs
Remove-Item harness/runtime/STOP -ErrorAction SilentlyContinue

# Explicitly reset a blocked feature back to failing (human decision)
node scripts/harness/lock-feature.mjs --unblock <id>
```

---

## Unattended Windows Checklist (Before Stepping Away)

1. Confirm `main` working tree is clean (`git status`) and `npm run validate` passes.
2. Confirm PC stays plugged in, sleep/hibernation disabled (or `windows-keepawake.ps1` running), and Windows Update active-hours/restarts paused.
3. Confirm >= 5 GB free disk space.
4. Confirm `agy.exe` is signed in and `harness/config.json` model tiers are calibrated (see Phase 5 notes below).
5. Double-check `harness/queue.json` contains only approved, locked features.
6. Confirm you remember where the kill switch is: create `harness/runtime/STOP`.

---

## Morning-After Review & Safety Workflow

1. Read `harness/MORNING_REPORT.md` first (do not start by scanning raw diffs).
2. Inspect every feature listed in **High-Risk Spotlight** (`supabase/`, `src/proxy.ts`, `AuthProvider.tsx`, `src/app/api/**`, `src/store/transactionStore.ts`, `localStorage`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `SUPABASE_SERVICE_ROLE_KEY`, new external `https://` URLs).
3. Run any pending `e2e-live-db` cross-user RLS checks against your real test Supabase project before pushing.
4. Roll back any merged feature cleanly with one command:
   ```powershell
   git revert -m 1 <merge-sha>
   ```
5. Push to `origin/main` manually only once satisfied.

---

## Phase 5 Calibration Notes (Verified on This PC)

1. **CLI sign-in & model IDs:** `harness/config.json` uses `fast: gemini-helium-low`, `balanced: gemini-helium-medium`, `strong: gemini-4-neon-high`, `strongXHigh: gemini-4-neon-high`. After signing in with your paid Pro account in `agy`, run `agy models` once to confirm `gemini-4-neon-high` matches your account's exact ID.
   *(The orchestrator also passes `--log-file`, redacts OAuth URLs, and aborts within ~3s with `auth_required` if CLI auth ever expires.)*
2. **Permission mode:** Start with `"agentPermissionFlag": "--sandbox"`. Switch to `"--dangerously-skip-permissions"` **only** if `--sandbox` blocks `npm`/Playwright/git inside the isolated worktree (Layer 1 + Layer 2 guards and local-only `main` merges still apply).
3. **Quota messages & Reviewer calibration:** Record exact `agy.exe` quota/rate-limit stderr text on your account to refine `quotaErrorPatterns` if needed, then run **1 small low-risk feature** end-to-end and inspect `harness/runs/<id>/review.json`.
