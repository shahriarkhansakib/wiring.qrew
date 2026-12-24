## Summary

<!-- What changed and WHY, in a few sentences, in your own words. -->

Closes #

## How to test

<!-- Exact clicks or commands, and what you should see. Include the Vercel preview URL and the route(s) to open. -->

1.

## Screenshots

<!-- UI changes only: before / after, light and dark, mobile and desktop where it matters. Required (light, dark, 360px, 1366px, plus `pnpm test:smoke` output) whenever changing `src/components/shell/`, `src/styles/`, any `*.module.css`, or `next.config.ts`. Delete this section otherwise. -->

## Backend notes

<!-- The prototype is the spec for qrew1. List the data this change reads and writes and the rules behind each action
     (validation, allowed status changes, who may do it). Write "none" if the change is purely visual. -->

## Definition of done

- [ ] Acceptance criteria of the issue are met and checked in the Vercel preview
- [ ] Tests added or updated, in happy / edge / error sections (or not needed: purely visual)
- [ ] CI `verify` is green
- [ ] Light and dark themes both checked
- [ ] Every changed folder's `AGENTS.md` is updated
- [ ] No secrets, real data, debug logs or unrelated changes
- [ ] I can explain every line of this PR *(the human reviewer ticks this; authors' agents leave it)*
