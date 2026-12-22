import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Input } from "@/components/ui";
import { FormulaBar, type FormulaBarHandle } from "../FormulaBar";
import { FormulaKeypad } from "../FormulaKeypad";

type HookState = unknown[];

const hookStore = vi.hoisted(() => ({
  states: [] as HookState,
  index: 0,
  dirty: false,
  idCounter: 0,
}));

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  const reactMock = {
    ...actual,
    useId: () => `test-id-${++hookStore.idCounter}`,
    useRef: <T,>(initial: T) => {
      const idx = hookStore.index++;
      if (!(idx in hookStore.states)) {
        hookStore.states[idx] = { current: initial };
      }
      return hookStore.states[idx] as { current: T };
    },
    useState: <T,>(initial: T | (() => T)) => {
      const idx = hookStore.index++;
      if (!(idx in hookStore.states)) {
        hookStore.states[idx] = typeof initial === "function" ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = hookStore.states[idx] as T;
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        if (!Object.is(prev, resolved)) {
          hookStore.states[idx] = resolved;
          hookStore.dirty = true;
        }
      };
      return [hookStore.states[idx] as T, setState] as const;
    },
    useMemo: <T,>(factory: () => T) => {
      hookStore.index++;
      return factory();
    },
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => {
      hookStore.index++;
      return fn;
    },
    useImperativeHandle: <T,>(
      ref: React.Ref<T> | undefined,
      create: () => T,
    ) => {
      hookStore.index++;
      if (ref && typeof ref === "object" && "current" in ref) {
        (ref as { current: T | null }).current = create();
      }
    },
  };
  return { ...reactMock, default: reactMock };
});

function renderFormulaBar(props: React.ComponentProps<typeof FormulaBar>): React.ReactElement | null {
  let tree: React.ReactElement | null = null;
  for (let pass = 0; pass < 5; pass++) {
    hookStore.index = 0;
    hookStore.dirty = false;
    hookStore.idCounter = 0;
    tree = FormulaBar(props);
    if (!hookStore.dirty) break;
  }
  return tree;
}

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement) => boolean,
  acc: React.ReactElement[] = [],
): React.ReactElement[] {
  if (!node || typeof node !== "object") return acc;
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, acc);
    return acc;
  }
  const el = node as React.ReactElement<{ children?: React.ReactNode }>;
  if (predicate(el)) acc.push(el);
  if (el.props && el.props.children) {
    findElements(el.props.children, predicate, acc);
  }
  return acc;
}

function findKeypadButton(tree: React.ReactNode, label: string): React.ReactElement {
  const keypads = findElements(tree, (el) => el.type === FormulaKeypad);
  expect(keypads.length).toBe(1);
  const keypadEl = FormulaKeypad(
    keypads[0]!.props as React.ComponentProps<typeof FormulaKeypad>,
  );
  const buttons = findElements(
    keypadEl,
    (el) => (el.props as { children?: unknown }).children === label,
  );
  expect(buttons.length).toBeGreaterThan(0);
  return buttons[0]!;
}

describe("FormulaBar component cursor reset", () => {
  beforeEach(() => {
    hookStore.states = [];
    hookStore.index = 0;
    hookStore.dirty = false;
    hookStore.idCounter = 0;
  });

  describe("happy paths", () => {
    it("inserts at the end of the newly selected cell formula after switching cells (panel and keypad)", () => {
      const barRef: { current: FormulaBarHandle | null } = { current: null };
      const onChangeDraft = vi.fn();

      // 1. Select Row 1 amount and type "1" (moves cursor to index 1)
      let tree = renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: "row:r1",
        targetLabel: "Row: Row 1",
        draft: "",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      const input1 = findElements(tree, (el) => el.type === Input)[0]!;
      (input1.props as { onChange: (e: unknown) => void }).onChange({
        target: { value: "1", selectionStart: 1 },
      });

      // 2. Switch to "Service Fee (5%)" whose formula is "[Services Base] * 0.05"
      onChangeDraft.mockClear();
      tree = renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: "charge:fee",
        targetLabel: "Charge: Service Fee (5%)",
        draft: "[Services Base] * 0.05",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      // 3. Click Insert on Exchange Rate from the Token Pool panel
      barRef.current!.insertToken("Exchange Rate");
      expect(onChangeDraft).toHaveBeenCalledWith("[Services Base] * 0.05[Exchange Rate]");

      // 4. Switch to another cell and click "+" on the FormulaKeypad
      onChangeDraft.mockClear();
      tree = renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: "subtotal:s1",
        targetLabel: "Services Subtotal",
        draft: "[Services Base]",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      const plusBtn = findKeypadButton(tree, "+");
      (plusBtn.props as { onClick: () => void }).onClick();
      expect(onChangeDraft).toHaveBeenCalledWith("[Services Base]+");
    });
  });

  describe("edge cases", () => {
    it("preserves cursor position within the same cell when typing before keypad insert", () => {
      const barRef: { current: FormulaBarHandle | null } = { current: null };
      const onChangeDraft = vi.fn();

      let tree = renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: "column:amt",
        targetLabel: "Column: Amount",
        draft: "[Qty] * 2",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      const input = findElements(tree, (el) => el.type === Input)[0]!;
      (input.props as { onChange: (e: unknown) => void }).onChange({
        target: { value: "[Qty]  * 2", selectionStart: 6 },
      });

      tree = renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: "column:amt",
        targetLabel: "Column: Amount",
        draft: "[Qty]  * 2",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      const plusBtn = findKeypadButton(tree, "+");
      (plusBtn.props as { onClick: () => void }).onClick();
      expect(onChangeDraft).toHaveBeenLastCalledWith("[Qty] + * 2");
    });
  });

  describe("error cases", () => {
    it("ignores insertToken when no formula cell is selected", () => {
      const barRef: { current: FormulaBarHandle | null } = { current: null };
      const onChangeDraft = vi.fn();

      renderFormulaBar({
        ref: barRef,
        canEditFormulas: true,
        targetKey: null,
        targetLabel: null,
        draft: "",
        parseError: null,
        tokens: [],
        cyclicReasons: new Map(),
        onChangeDraft,
        onCommit: vi.fn(),
        onClearSelection: vi.fn(),
      });

      barRef.current!.insertToken("Exchange Rate");
      expect(onChangeDraft).not.toHaveBeenCalled();
    });
  });
});
