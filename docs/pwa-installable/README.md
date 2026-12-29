# PWA Installable Feature (`pwa-installable`) — Start Here

This directory holds the complete, **multi-agent-reviewed Tier 2 implementation plan** and **chosen app icon source assets** for making **Finance Tracker** a seamless, installable **Level 1 PWA** across **Android Chrome (primary)** and **Apple iOS Safari (EU/Bulgaria compatible)**.

> **Status:** Ready to implement. Zero application code has been modified yet.

---

## Locked-In Decisions

| Decision | Choice |
|---|---|
| **Feature Scope** | Level 1 Installable PWA (no service worker, no offline queue, no push, no store packaging) |
| **Chosen App Icon** | **5D · Electric Mint & Forest** (2+1 stepped card deck on deep forest green `#065F46 → #022C22` with lime `#BEF264`, teal `#2DD4BF`, and crisp white front card) |
| **Home-Screen `short_name`** | `"Финанси"` *(confirm if the user asks to change it)* |
| **Install Card Placement** | Inline **below the fold** at the bottom of `DashboardClient.tsx` (0.00 above-the-fold CLS, zero overlap with keyboards/modals) |
| **Icon PNG Pipeline** | Lossless render from `docs/pwa-installable/icons/*.svg` via **already-installed `@playwright/test` Chromium** (`generate-pwa-icons.mjs`) — zero new dependencies |
| **Theme & Status Bar** | Strict light theme (`#faf9f7` canvas/manifest/`themeColor`, `appleWebApp.statusBarStyle: 'default'`) |
| **Git Branch** | `feat/pwa-installable` (required by `AGENTS.md §2` before editing `src/`, `public/`, or `e2e/`) |

---

## How to Read & Execute (For the Next Agent)

1. Read `AGENTS.md` first (mandatory tier check: **Tier 2**).
2. Read the files in this folder in order:
   1. [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — exact file-by-file spec, regexes, security rules, and architectural decisions.
   2. [PLATFORM_RESEARCH.md](./PLATFORM_RESEARCH.md) — verified Android vs. Apple iOS Safari quirks, EU DMA status, and Next.js `^16.4.6` rules.
   3. [CHECKLIST.md](./CHECKLIST.md) — execution sequence, automated gates, and manual Android/iPhone test checklist.
3. Confirm branch isolation:
   ```powershell
   git checkout -b feat/pwa-installable
   ```
4. Execute Phases A → D in [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md), starting with running the icon generator:
   ```powershell
   node docs/pwa-installable/icons/generate-pwa-icons.mjs
   ```
5. Do **not** commit or push until `npm run validate`, `npm run build`, and Playwright pass **and** the human finishes local/real-device testing (`AGENTS.md §2` Gate 3).

---

## Directory Contents

```
docs/pwa-installable/
├── README.md                        # This handoff entry point
├── IMPLEMENTATION_PLAN.md           # Complete reviewed Tier 2 technical spec
├── PLATFORM_RESEARCH.md             # Android Chrome vs. Apple iOS Safari matrix
├── CHECKLIST.md                     # Step-by-step build, automated & real-device checklist
└── icons/
    ├── generate-pwa-icons.mjs       # Reproducible Playwright Chromium SVG → PNG script
    ├── icon-master.svg              # 5D Electric Mint & Forest (1024×1024, opaque)
    ├── icon-maskable.svg            # 5D scaled 0.84× inside Android 80% safe zone
    ├── icon-monochrome.svg          # Single-color silhouette (Android 13+ themed icons)
    ├── shortcut-add.svg             # 96×96 Android shortcut: Добави разход
    ├── shortcut-scan.svg            # 96×96 Android shortcut: Сканирай касова бележка
    └── preview-5d.png               # Approved visual reference render
```
