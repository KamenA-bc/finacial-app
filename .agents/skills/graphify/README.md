# graphify skill (trimmed)

This folder intentionally contains only `skill.md` (agent instructions).
The engine is installed from PyPI: `pip install "graphifyy[sql]==0.9.61"`, then `npm run graph:update`.
The upstream bundle (Python sources, `references/*.md`, and per-agent skill variants) was removed to keep the repo lean; `skills-lock.json` keeps the upstream hash for update checks.

Use the installed CLI directly for graph navigation:
- `python -m graphify query "<question>"`
- `python -m graphify affected "<symbol>"`
- `python -m graphify explain "<symbol>"`
- `python -m graphify path "<from>" "<to>"`
- `python -m graphify god-nodes`
