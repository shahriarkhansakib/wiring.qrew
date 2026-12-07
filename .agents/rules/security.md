---
trigger: always_on
---

# Security rules for agents

- **Never tick "I can explain every line"** in a pull request, or ask a tool to. It is the human
  reviewer's statement; leave the box for them.
- No secrets, keys, tokens or passwords in code, seed data, tests, docs, commits or pull requests.
- Never read `.env*` files other than `.env.example`.
- Demo data is fictional: no real personal or client data.
- The Git hard rules are in the root `AGENTS.md`.
