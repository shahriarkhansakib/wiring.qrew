# Qrew Agent Instructions & Rules Directory

This directory contains instructions and rules for AI coding agents working on the Qrew project.

## Directory Structure

```
.agents/
├── README.md                          # Directory guide & priority specifications
├── claude-code.md                     # Claude-Code-only notes, appended to the generated root CLAUDE.md
├── references/
│   ├── feature-structure.md           # Layout and rules of a folder in src/features/
│   └── web-standards/                 # Vetted guides from modern-web-guidance (Apache-2.0), no npx
├── rules/
│   ├── security.md                    # Security rules for agents (always on)
│   └── ui-design-standards.md         # ⭐ The UI/UX rulebook (always on)
└── skills/
    ├── task/                          # One issue from plan to draft PR (+ review-checklist.md)
    ├── pre-pr-check/                  # The quick CI checks, run locally before pushing
    ├── refactor-screen/               # The ordered recipe for refactoring one screen
    ├── test-suite/                    # Where tests go; happy / edge / error sections
    ├── web-standards/                 # Index of the guides in references/web-standards
    └── unslop/                        # Third-party, pinned in skills-lock.json
```

These are the **sources**. `pnpm agents:sync` (`scripts/sync-agent-config.mjs`) mirrors them for
Claude Code into `CLAUDE.md`, `.claude/rules/` and `.claude/skills/`; never edit those generated
files. CI runs `pnpm agents:check` and fails when they are out of date.

## Reviewer subagent model

`.claude/agents/reviewer.md` (hand-written) runs on `model: sonnet`: reviewing a bounded diff
against a written checklist does not need the session's larger model, and it costs fewer tokens.
If its findings get worse (real defects slip through to people or CI), set it back to
`model: inherit`.

## Rules Priority & Authority

1. **Active Rulebook**:
   - `rules/ui-design-standards.md` is the **sole, authoritative rulebook** for UI/UX design, semantic theme tokens, the 7-interface color palette, responsive design, component standards, and accessibility across Qrew.
   - All historical and draft files have been removed to prevent instruction conflicts.
   - Any AI coding agent must strictly follow `rules/ui-design-standards.md`.
   - Rules need frontmatter with `trigger: always_on`, or `trigger: glob` plus `globs: "a/**, b/**"` (one comma-separated string), or the sync fails.

## The Seven Interfaces Color Palette Quick Reference

### Section 1 — Cool Color Family (Platform Management)
- **Platform Admin** (`platform`): `#0F766E` (Dark: `#2DD4BF`), Tints: `#E6F4F2` / `#B8E2DC`
- **Platform Super Admin** (`super-admin`): `#1D4ED8` (Dark: `#60A5FA`), Tints: `#EFF6FF` / `#DBEAFE`
- **Office Config** (`office-config`): `#4D7C3A` (Dark: `#86C96B`), Tints: `#EDF4E9` / `#D0E3C5`

### Section 2 — Warm Color Family (Tenant Management)
- **Tenant Workspace** (`tenant`): `#B54770` (Dark: `#F08AAE`), Tints: `#F9E9EF` / `#EDC3D2`
- **Tenant Super Admin** (`tenant-super-admin`): `#6D28D9` (Dark: `#C084FC`), Tints: `#F5F3FF` / `#EDE9FE`
- **Office** (`office`): `#B45309` (Dark: `#FB923C`), Tints: `#FBEEE3` / `#F1CFB0`
- **Office Admin Panel** (`office-admin`): `#8A6500` (Dark: `#FACC15`), Tints: `#FAF2D9` / `#EEDDA6`

## Interaction & Hover Rule (Anti-Color Breaking)
- When an element is styled with an interface accent (e.g. `.nav-item.active`, `.footer-action-link`, `.btn-primary`), its `:hover` state **MUST** stay in the accent family: `--accent-hover` for filled accent elements (pressed: `--accent-active`), `--accent-subtle` for tinted accent backgrounds.
- **NEVER** fall back to a neutral surface (`--bg-subtle` or other `--bg-*`) on accent-themed interactive elements, as this causes sudden color-breaking when hovering.
- The legacy `--panel-accent*` and `--color-*` variables no longer exist; never use them (root `AGENTS.md`, Theme Token Convention).
