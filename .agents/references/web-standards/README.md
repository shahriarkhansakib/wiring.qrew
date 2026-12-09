# Web standards reference (vendored)

Selected guides from [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance),
licensed under the Apache License 2.0 (see [`LICENSE`](LICENSE)).

- **Source commit:** `2b4aa13a72dd47cd135b06ce5abfccd92e19b24f` (the version pinned in `skills-lock.json` before issue #17).
- **Kept categories:** `accessibility`, `forms`, `ui-components`, `css`, `security` (81 guides).
- **Not kept:** `built-in-ai`, `html`, `js`, `performance`, `privacy`, `pwa`, `ui-atoms`, `ui-behaviors`, `user-experience`, `visual-design`, `wasm`, `webmcp`, and the upstream `SKILL.md`.

## Changes made to the original files

- Every cross-reference of the form `` `id` (via `npx -y modern-web-guidance@latest retrieve "id"`) `` was rewritten:
  - to a relative link when the referenced guide is kept here;
  - to `` `id` (guide not included in this copy) `` when it is not.
- No other text was changed.

## Rules

- This copy does not update itself. To refresh it, open an issue, take a newer upstream commit, re-apply the changes above, and review the diff.
- The index agents read is `.agents/skills/web-standards/SKILL.md`. Add a guide there whenever one is added here.
- Qrew's rules (`.agents/rules/ui-design-standards.md`) take precedence over these guides.
