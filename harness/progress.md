# Harness Progress Board

> Auto-maintained by `scripts/harness/orchestrator.mjs`. Capped at ~120 lines so fresh sessions stay lean.

## Status Summary
- Passing: 0
- Failing (queued): 0
- Blocked: 0

## Active Queue
_No features queued yet. Use `.agents/skills/plan-feature/SKILL.md` to draft feature JSON files, review them, then lock with `node scripts/harness/lock-feature.mjs --all`._

## Recent Outcomes
_None yet._

## Shared Gotchas ("Signs")
- Workspace root (`financial-app/`) is the single git root (`.agents/` lives directly inside it).
- Local Playwright runs against mocked `e2e-test-auth` cookie in `NODE_ENV !== 'production'`.
- Live Supabase cross-user RLS tests (`e2e-live-db`) require manual post-morning sign-off unless test DB credentials are configured.
