---
name: test-suite
description: Write or extend Vitest tests (store functions, pure helpers, route and config logic, repo scripts) organised into happy paths, edge cases and error cases. Use whenever adding or changing a store method, seed data shape, a pure helper in src/lib, or a repo script.
---

# Test suite

## Where tests go

- **Store and pure logic** (`src/lib/`): `src/lib/__tests__/<name>.test.ts`, run by `pnpm test`.
  Examples: `data-store.test.ts`, `dag-formula-engine.test.ts`, `routes.test.ts`.
- **Feature logic** (`src/features/<workspace>/`): `src/features/<workspace>/__tests__/<name>.test.ts`.
  Test the pure helpers and store methods a view uses, not the rendered markup.
- **Theme engine** (`src/theme/__tests__/`): follow `src/theme/AGENTS.md`; these are excluded from
  the root Vitest run.
- **Repo scripts**: `scripts/<name>.test.mjs`, run by `pnpm test:scripts` (Vitest globals).

## Shape of every new or changed suite

```ts
import { describe, expect, it } from "vitest";

describe("<unit under test>", () => {
  describe("happy paths", () => {
    // the intended use, one test per distinct successful outcome
  });
  describe("edge cases", () => {
    // empty lists, limits, long and Unicode or Bangla text, duplicates, repeated actions
  });
  describe("error cases", () => {
    // invalid input, missing records, invalid status changes, unknown tenant or office ids
  });
});
```

## Catalogue

Edge cases to consider:

- empty lists and empty strings; one item; many items
- limits: zero, the largest allowed value, the longest text
- long, Unicode and Bangla text (`বাংলা`), emoji
- duplicates, and the same action done twice (archive, then archive again)
- a record that belongs to another tenant or office

Error cases to consider:

- invalid input (wrong type, negative money, fractions of the smallest unit)
- a missing record (unknown id)
- an invalid status change (approving something already approved)
- an unknown tenant, office or route

## Checklist

- Assert behaviour (returned data, resulting store state), not internals.
- Reset the store or seed state before each test; tests never depend on each other's order.
- No real network, no real dates where they matter (pass the date in), no random data without a
  fixed seed.
- Test names read as sentences: `it("rejects a negative amount")`.
- Run the suite you changed (`pnpm test` or `pnpm test:scripts`) and report the real result.
