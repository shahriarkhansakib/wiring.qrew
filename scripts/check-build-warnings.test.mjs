// Tests for scripts/check-build-warnings.mjs.
// Uses Vitest globals (describe, it, expect).
import { checkBuildWarnings } from "./check-build-warnings.mjs";

describe("checkBuildWarnings", () => {
  describe("happy paths", () => {
    it("passes a clean production build log", () => {
      const log = [
        "▲ Next.js 16.4.6 (Turbopack)",
        "✓ Compiled successfully in 14.2s",
        "✓ Generating static pages (34/34)",
        "Route (app)",
        "┌ ○ /",
        "└ ○ /platform/tenants",
      ].join("\n");

      expect(checkBuildWarnings(log)).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("finds a warning buried in the middle of a long build log", () => {
      const prefix = Array.from({ length: 120 }, (_, i) => `info: compiled chunk ${i}`).join("\n");
      const suffix = Array.from({ length: 120 }, (_, i) => `Route /r/${i}`).join("\n");
      const log = [
        prefix,
        "./src/components/shell/Sidebar.module.css:455:1",
        "Parsing CSS source code failed",
        "  455 | :global(body.profile-mode) .sidebar {",
        "'global' is not a valid pseudo-class",
        suffix,
      ].join("\n");

      const problems = checkBuildWarnings(log);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("Parsing CSS source code failed");
      expect(problems[0]).toContain("Sidebar.module.css");
    });

    it("strips ANSI escape codes and handles CRLF line endings", () => {
      const log = "\u001b[33mTurbopack build encountered 1 warning:\u001b[39m\r\n./src/app/globals.css\r\n";
      const problems = checkBuildWarnings(log);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("Turbopack build encountered 1 warning:");
    });
  });

  describe("error cases", () => {
    it("fails when a log contains `Parsing CSS source code failed` and includes the file name", () => {
      const log = [
        "./src/components/shell/Topbar.module.css:33:1",
        "Parsing CSS source code failed",
        "'global' is not a valid pseudo-class",
      ].join("\n");

      const problems = checkBuildWarnings(log);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("src/components/shell/Topbar.module.css");
      expect(problems[0]).toContain("Parsing CSS source code failed");
    });

    it("fails when a log contains `Turbopack build encountered`", () => {
      const log = "Turbopack build encountered 67 warnings:\n./src/components/shell/AppShell.module.css";
      const problems = checkBuildWarnings(log);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("Turbopack build encountered");
      expect(problems[0]).toContain("AppShell.module.css");
    });

    it("throws on non-string input", () => {
      expect(() => checkBuildWarnings(null)).toThrow(TypeError);
    });
  });
});
