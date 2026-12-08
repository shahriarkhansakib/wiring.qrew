// Tests for scripts/check-css-module-keys.mjs, run against temporary directories.
// Uses Vitest globals (describe, it, expect, beforeEach, afterEach).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkCssModuleKeys,
  extractCssModuleKeys,
  findAccessedModuleKeys,
} from "./check-css-module-keys.mjs";

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "css-module-keys-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function write(rel, content) {
  const full = path.join(tempDir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

describe("checkCssModuleKeys", () => {
  describe("happy paths", () => {
    it("passes when every styles.x and styles['x'] key exists in the imported .module.css", () => {
      write(
        "src/components/Demo.module.css",
        [
          ".panel { display: flex; }",
          ".panelHeader { padding: var(--space-2); }",
          ".item-active { opacity: 1; }",
          "@media (max-width: 768px) { .mobileOnly { display: block; } }",
        ].join("\n"),
      );
      write(
        "src/components/Demo.tsx",
        [
          'import styles from "./Demo.module.css";',
          "export function Demo() {",
          '  return <div className={`${styles.panel} ${styles["item-active"]} ${styles.mobileOnly}`}><header className={styles.panelHeader} /></div>;',
          "}",
        ].join("\n"),
      );

      expect(checkCssModuleKeys({ rootDir: tempDir })).toEqual([]);
    });

    it("resolves @/ aliased CSS Module imports", () => {
      write("src/components/Shared.module.css", ".card { border-radius: var(--radius-md); }\n");
      write(
        "src/features/Home.tsx",
        'import s from "@/components/Shared.module.css";\nexport const Home = () => <div className={s.card} />;\n',
      );

      expect(checkCssModuleKeys({ rootDir: tempDir })).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("passes a module with no :global selectors and ignores numbers/urls inside declarations", () => {
      const css = [
        ".box { opacity: 0.5; background-image: url(/assets/bg.png); }",
        ".box.open { transform: scale(1.2); }",
      ].join("\n");
      expect([...extractCssModuleKeys(css)].sort()).toEqual(["box", "open"]);
    });

    it("ignores classes inside :global(...) and :global { ... } when collecting local keys", () => {
      const css = [
        ":global(body.profile-mode) .sidebar { display: none; }",
        ".btn:global(.qrew-ui-btn) { color: inherit; }",
        ":global { .externalClass { color: red; } }",
      ].join("\n");
      expect([...extractCssModuleKeys(css)].sort()).toEqual(["btn", "sidebar"]);
    });

    it("ignores commented-out styles.x references", () => {
      const src = [
        'import styles from "./A.module.css";',
        "// styles.ghostClass",
        "/* styles.anotherGhost */",
        "export const x = styles.realClass;",
      ].join("\n");
      expect(findAccessedModuleKeys(src, "styles")).toEqual(["realClass"]);
    });

    it("skips dynamic template-literal and computed key accesses like styles[`x-${y}`]", () => {
      write("src/components/Dynamic.module.css", ".itemA { color: inherit; }\n");
      write(
        "src/components/Dynamic.tsx",
        [
          'import styles from "./Dynamic.module.css";',
          "export const Dynamic = ({ suffix, keyName }: { suffix: string; keyName: string }) => (",
          "  <div className={`${styles[`item-${suffix}`]} ${styles[keyName]} ${styles.itemA}`} />",
          ");",
        ].join("\n"),
      );
      expect(checkCssModuleKeys({ rootDir: tempDir })).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("fails with the file and key when styles.x is missing from .module.css", () => {
      write("src/components/Card.module.css", ".card { display: block; }\n");
      write(
        "src/components/Card.tsx",
        'import styles from "./Card.module.css";\nexport const Card = () => <div className={styles.missingKey} />;\n',
      );

      const problems = checkCssModuleKeys({ rootDir: tempDir });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("src/components/Card.tsx");
      expect(problems[0]).toContain("missingKey");
      expect(problems[0]).toContain("Card.module.css");
    });

    it("fails with the file and key when styles['x'] is missing from .module.css", () => {
      write("src/components/Card.module.css", ".card { display: block; }\n");
      write(
        "src/components/Card.tsx",
        'import styles from "./Card.module.css";\nexport const Card = () => <div className={styles["missing-bracket"]} />;\n',
      );

      const problems = checkCssModuleKeys({ rootDir: tempDir });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("src/components/Card.tsx");
      expect(problems[0]).toContain("missing-bracket");
    });

    it("fails when a class only exists inside :global(...) and is accessed via styles.x", () => {
      write("src/components/Card.module.css", ":global(.onlyGlobal) .local { display: block; }\n");
      write(
        "src/components/Card.tsx",
        'import styles from "./Card.module.css";\nexport const Card = () => <div className={styles.onlyGlobal} />;\n',
      );

      const problems = checkCssModuleKeys({ rootDir: tempDir });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("onlyGlobal");
    });

    it("fails when the imported .module.css file does not exist", () => {
      write(
        "src/components/Missing.tsx",
        'import styles from "./Missing.module.css";\nexport const M = () => <div className={styles.root} />;\n',
      );

      const problems = checkCssModuleKeys({ rootDir: tempDir });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("does not exist");
    });
  });
});
