# Project Goal (North Star Anchor)

> Re-injected verbatim into Planner, Reviewer, and Security Reviewer sessions so long runs stay aligned with the product vision. Keep under ~25 lines.

- **Product:** Mobile-first Bulgarian personal finance tracker (`financial-app`) built with Next.js 16, React 19, TypeScript strict, Tailwind v4, Zustand (in-memory only), and Supabase (PostgreSQL + RLS).
- **Primary User Experience:** Fast, calm, one-handed 360–430px phone UI first, scaling gracefully to desktop. Light theme only (`color-scheme: light`). Bulgarian (Cyrillic) copy and `bg-BG` formatting.
- **Correctness Non-Negotiables:**
  - Currency switches automatically via `getCurrencySymbol(date)` (`лв.` before 2026, `€` from 2026).
  - Timezone-safe dates via `toISODateString()`.
  - Never lose or silently ignore financial mutations (`.eq('user_id', userId)`, `.select('id')`, `withJwtRetry`, `logError`, rollback, `MutationResult`).
  - Zero cross-user data leaks (RLS enabled + `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies + `user_id`-leading index on every user table).
  - Zero PII (amounts, descriptions, emails, tokens) in logs or `localStorage`.
- **Non-Goals (Do Not Build Unless Explicitly Contracted):**
  - Dark mode toggle or `dark:` Tailwind classes.
  - `lucide-react` icons (Hugeicons via `@/components/ui/AppIcon` only).
  - Unrequested refactors, new external SaaS dependencies, or CSP loosening.
  - Persisting financial records or `selectedDate` in `localStorage`.
