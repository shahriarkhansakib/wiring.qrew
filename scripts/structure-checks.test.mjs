// Tests for the feature structure checks: file-size-budget.mjs, check-feature-docs.mjs and
// check-global-styles.mjs, each run against a temporary directory.
// Uses Vitest globals (describe, it, expect, beforeEach, afterEach).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkFeatureDocs } from "./check-feature-docs.mjs";
import { checkGlobalStyles } from "./check-global-styles.mjs";
import {
  ceilingFor,
  checkFileSizes,
  countLines,
  writeExceptions,
} from "./file-size-budget.mjs";

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "structure-checks-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function write(rel, content) {
  const full = path.join(tempDir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

function lines(count, eol = "\n") {
  return `${Array.from({ length: count }, (_, i) => `// ${i}`).join(eol)}${eol}`;
}

const BIG = "src/features/demo/Big.tsx";
const ENTRY = { ceiling: 550, reason: "one cohesive table", issue: 34 };

function writeEntries(entries) {
  write("file-size-exceptions.json", `${JSON.stringify(entries, null, 2)}\n`);
}

function readEntries() {
  return JSON.parse(fs.readFileSync(path.join(tempDir, "file-size-exceptions.json"), "utf8"));
}

const sizes = () => checkFileSizes({ rootDir: tempDir });

describe("file size budget", () => {
  describe("happy paths", () => {
    it("passes files under the budget, with no exceptions file", () => {
      write("src/features/demo/Small.tsx", lines(100));
      write("src/features/demo/Small.module.css", lines(100));
      expect(sizes()).toEqual([]);
    });

    it("passes a file over the budget that has an entry", () => {
      write(BIG, lines(500));
      writeEntries({ [BIG]: ENTRY });
      expect(sizes()).toEqual([]);
    });

    it("raises a ceiling with --write and keeps the reason and issue", () => {
      write(BIG, lines(601));
      writeEntries({ [BIG]: ENTRY });
      expect(writeExceptions({ rootDir: tempDir })).toEqual([]);
      expect(readEntries()).toEqual({ [BIG]: { ...ENTRY, ceiling: 650 } });
    });
  });

  describe("edge cases", () => {
    it("allows a file exactly at the budget (400 for TypeScript, 600 for CSS)", () => {
      write("src/lib/exact.ts", lines(400));
      write("src/features/demo/exact.module.css", lines(600));
      expect(sizes()).toEqual([]);
    });

    it("allows a file exactly at its ceiling, such as after a one-line fix", () => {
      write(BIG, lines(550));
      writeEntries({ [BIG]: ENTRY });
      expect(sizes()).toEqual([]);
    });

    it("exempts tests, the theme engine and the schemas copied from qrew1", () => {
      write("src/lib/__tests__/long.test.ts", lines(900));
      write("src/theme/engine.ts", lines(900));
      write("src/contracts/qrew1/common.ts", lines(900));
      write("scripts/outside-src.ts", lines(900));
      expect(sizes()).toEqual([]);
    });

    it("counts CRLF files like LF files, with or without a final newline", () => {
      expect(countLines(lines(400, "\r\n"))).toBe(400);
      expect(countLines("a\nb")).toBe(2);
      expect(countLines("")).toBe(0);
      write("src/lib/crlf.ts", lines(400, "\r\n"));
      expect(sizes()).toEqual([]);
    });

    it("rounds a ceiling up to the next 50 lines", () => {
      expect([ceilingFor(401), ceilingFor(450), ceilingFor(451)]).toEqual([450, 450, 500]);
    });

    it("reports both paths when a file with an entry is renamed", () => {
      write("src/features/demo/Renamed.tsx", lines(500));
      writeEntries({ [BIG]: ENTRY });
      const problems = sizes();
      expect(problems).toHaveLength(2);
      expect(problems[0]).toContain("Renamed.tsx: 500 lines, over the budget");
      expect(problems[1]).toContain("Big.tsx: the entry");
    });
  });

  describe("error cases", () => {
    it("fails a new 500-line file and says how to split it or record an exception", () => {
      write(BIG, lines(500));
      const [problem] = sizes();
      expect(problem).toContain("Split it, or add an entry to file-size-exceptions.json");
      expect(problem).toContain("ceiling 500");
    });

    it("fails a file grown past its ceiling", () => {
      write(BIG, lines(551));
      writeEntries({ [BIG]: ENTRY });
      expect(sizes()).toEqual([expect.stringContaining("pnpm check:size --write")]);
    });

    it("fails a stale entry once the file is under the budget, and --write prunes it", () => {
      write(BIG, lines(300));
      writeEntries({ [BIG]: ENTRY });
      expect(sizes()).toEqual([expect.stringContaining("no longer needed")]);
      expect(writeExceptions({ rootDir: tempDir })).toEqual([]);
      expect(readEntries()).toEqual({});
    });

    it("adds a missing entry with --write but fails until a person gives the reason", () => {
      write(BIG, lines(500));
      const problems = writeExceptions({ rootDir: tempDir });
      expect(readEntries()).toEqual({ [BIG]: { reason: "", issue: null, ceiling: 500 } });
      expect(problems).toEqual([
        expect.stringContaining("write a `reason`"),
        expect.stringContaining("set `issue`"),
      ]);
    });

    it("fails an exceptions file that is not valid JSON or not an object", () => {
      write("file-size-exceptions.json", "{ nope");
      expect(sizes()).toEqual([expect.stringContaining("not valid JSON")]);
      write("file-size-exceptions.json", "[]");
      expect(sizes()).toEqual([expect.stringContaining("must be one object")]);
    });

    it("fails a malformed entry", () => {
      write(BIG, lines(500));
      writeEntries({ [BIG]: null });
      expect(sizes()).toEqual([expect.stringContaining("the entry must be")]);
    });

    it("fails unsorted keys", () => {
      write("src/lib/a.ts", lines(500));
      write("src/lib/b.ts", lines(500));
      writeEntries({ "src/lib/b.ts": ENTRY, "src/lib/a.ts": ENTRY });
      expect(sizes()).toEqual([expect.stringContaining("alphabetical order")]);
    });
  });
});

const DOC = "# Demo\n\n## What\na\n\n## How\nb\n\n## Why\nc\n\n## Data\nd\n";
const docs = () => checkFeatureDocs({ rootDir: tempDir });

describe("feature AGENTS.md check", () => {
  describe("happy paths", () => {
    it("passes a feature folder with all four sections", () => {
      write("src/features/demo/AGENTS.md", DOC);
      expect(docs()).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("checks only direct children: sub-folders need no AGENTS.md", () => {
      write("src/features/demo/AGENTS.md", DOC);
      write("src/features/demo/components/Part.tsx", "export {};\n");
      expect(docs()).toEqual([]);
    });

    it("accepts CRLF line endings and ignores empty folders", () => {
      write("src/features/demo/AGENTS.md", DOC.replace(/\n/g, "\r\n"));
      fs.mkdirSync(path.join(tempDir, "src/features/leftover/components"), { recursive: true });
      expect(docs()).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("fails a new feature folder without an AGENTS.md", () => {
      write("src/features/demo/components/Part.tsx", "export {};\n");
      expect(docs()).toEqual([expect.stringContaining("src/features/demo/AGENTS.md is missing")]);
    });

    it("names each missing section, not counting headings inside code blocks", () => {
      write("src/features/demo/AGENTS.md", "## What\n\n```md\n## How\n```\n\n### Why\n\n## Data\n");
      expect(docs()).toEqual([
        "src/features/demo/AGENTS.md is missing `## How`, `## Why`.",
      ]);
    });
  });
});

const styles = (extra = {}) =>
  checkGlobalStyles({
    rootDir: tempDir,
    allowedFiles: ["tokens.css"],
    allowedImports: ["../styles/tokens.css"],
    allowedPlainCssFiles: [],
    ...extra,
  });

describe("global stylesheet lock", () => {
  beforeEach(() => {
    write("src/styles/tokens.css", ":root {}\n");
    write("src/app/globals.css", '@import "../styles/tokens.css";\n');
  });

  describe("happy paths", () => {
    it("passes allowlisted files and a CSS Module next to a feature or component", () => {
      write("src/features/demo/Foo.module.css", ".foo {}\n");
      write("src/components/demo/Bar.module.css", ".bar {}\n");
      write("src/features/office-config/office-roles.css", ".legacy {}\n");
      expect(
        styles({ allowedPlainCssFiles: ["src/features/office-config/office-roles.css"] }),
      ).toEqual([]);
    });

    it("passes on the repository itself", () => {
      expect(checkGlobalStyles()).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("ignores a commented-out import", () => {
      write(
        "src/app/globals.css",
        '@import "../styles/tokens.css";\n/* @import "../styles/old.css"; */\n',
      );
      expect(styles()).toEqual([]);
    });

    it("allows AGENTS.md and CLAUDE.md documentation files in src/styles", () => {
      write("src/styles/AGENTS.md", "# Shared Styles\n");
      write("src/styles/CLAUDE.md", "See [AGENTS.md](AGENTS.md).\n");
      expect(styles()).toEqual([]);
    });

    it("exempts src/theme/styles/*.css and detects stale plain feature/component CSS entries", () => {
      write("src/theme/styles/styles.css", ":root {}\n");
      expect(styles()).toEqual([]);
      expect(
        styles({ allowedPlainCssFiles: ["src/features/office-config/office-roles.css"] }),
      ).toEqual([
        expect.stringContaining("src/features/office-config/office-roles.css no longer exists"),
      ]);
    });
  });

  describe("error cases", () => {
    it("fails a new @import written without a space", () => {
      write("src/app/globals.css", '@import "../styles/tokens.css";\n@import"./new.css";\n');
      expect(styles()).toEqual([expect.stringContaining("./new.css")]);
    });

    it("fails a new file in src/styles, nested or not", () => {
      write("src/styles/screens/new.css", ".a {}\n");
      expect(styles()).toEqual([expect.stringContaining("src/styles/screens/new.css")]);
    });

    it("fails a new @import in globals.css, including url() form", () => {
      write(
        "src/app/globals.css",
        '@import "../styles/tokens.css";\n@import url("../features/demo/demo.css");\n',
      );
      expect(styles()).toEqual([expect.stringContaining("../features/demo/demo.css")]);
    });

    it("fails an allowlist entry that no longer exists", () => {
      fs.rmSync(path.join(tempDir, "src/styles/tokens.css"));
      write("src/app/globals.css", "");
      expect(styles()).toEqual([
        expect.stringContaining("tokens.css no longer exists"),
        expect.stringContaining('no longer imports "../styles/tokens.css"'),
      ]);
    });

    it("fails a new plain CSS file under src/features/ or src/components/", () => {
      write("src/features/example/foo.css", ".foo {}\n");
      write("src/components/example/bar.css", ".bar {}\n");
      const problems = styles();
      expect(problems).toHaveLength(2);
      expect(problems[0]).toContain("src/components/example/bar.css");
      expect(problems[1]).toContain("src/features/example/foo.css");
    });
  });
});
