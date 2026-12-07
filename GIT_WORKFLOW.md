# Git & GitHub workflow

The workflow is trunk-based and is defined in [`AGENTS.md`](AGENTS.md) (How to work here, Git):
**issue → branch → plan on the issue → draft PR into `main` → CI `verify` → squash merge**.
Agents follow the `task` and `pre-pr-check` skills in `.agents/skills/`. Nobody pushes to `main`
directly.

## Personal showcase remote (for people only)

Agents never run these steps.

- `origin` (`https://github.com/shahriarkhansakib/wiring.qrew.git`) is the actual repository.
- `personal` (`git@github.com:eaRatul/ea_crew_wiring.git`) is a showcase repository connected to
  Vercel (`main` branch, Root Directory blank / `.`).
- The local branch `personal/ratul` tracks `personal/main`.

To show an issue branch there before it is merged:

```bash
git switch personal/ratul
git merge <type>/<issue>-<slug>
git push personal personal/ratul:main
```

To bring in what has landed on `origin/main`, merge `main` into `personal/ratul` and push the same
way. The branch reaches `origin/main` only through its pull request.
