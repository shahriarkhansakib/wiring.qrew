import type { FormulaTokenItem } from "./formula-tokens";

export interface DraftEditResult {
  value: string;
  cursor: number;
}

export type AutocompleteContext =
  | {
      active: true;
      query: string;
      replaceStart: number;
      replaceEnd: number;
      hasOpenBracket: boolean;
    }
  | { active: false };

export function formatTokenReference(name: string): string {
  return `[${name.replaceAll("]", "]]")}]`;
}

export function insertAtCursor(
  draft: string,
  selectionStart: number,
  selectionEnd: number,
  text: string,
): DraftEditResult {
  const start = Math.max(0, Math.min(draft.length, selectionStart));
  const end = Math.max(start, Math.min(draft.length, selectionEnd));
  const value = `${draft.slice(0, start)}${text}${draft.slice(end)}`;
  return { value, cursor: start + text.length };
}

export function backspaceAtCursor(
  draft: string,
  selectionStart: number,
  selectionEnd: number,
): DraftEditResult {
  const start = Math.max(0, Math.min(draft.length, selectionStart));
  const end = Math.max(start, Math.min(draft.length, selectionEnd));
  if (end > start) {
    return { value: `${draft.slice(0, start)}${draft.slice(end)}`, cursor: start };
  }
  if (start === 0) return { value: draft, cursor: 0 };
  return { value: `${draft.slice(0, start - 1)}${draft.slice(start)}`, cursor: start - 1 };
}

/**
 * Finds the start index of a `[Token Name]` reference ending right before `cursor`,
 * handling escaped `]]` inside token names. Returns `-1` if `cursor` is not immediately after `]`.
 */
function findPrecedingTokenStart(before: string): number {
  if (!before.endsWith("]")) return -1;
  // Walk backwards from before the closing `]` looking for an unmatched `[`.
  let i = before.length - 2;
  while (i >= 0) {
    if (before[i] === "]") {
      // Escaped `]]` inside a token reference
      if (i > 0 && before[i - 1] === "]") {
        i -= 2;
        continue;
      }
      return -1;
    }
    if (before[i] === "[") {
      return i;
    }
    i -= 1;
  }
  return -1;
}

export function deleteTokenOrWordBeforeCursor(
  draft: string,
  selectionStart: number,
  selectionEnd: number,
): DraftEditResult {
  const start = Math.max(0, Math.min(draft.length, selectionStart));
  const end = Math.max(start, Math.min(draft.length, selectionEnd));
  if (end > start) {
    return { value: `${draft.slice(0, start)}${draft.slice(end)}`, cursor: start };
  }
  if (start === 0) return { value: draft, cursor: 0 };

  const before = draft.slice(0, start);
  const after = draft.slice(start);

  const trimmedEnd = before.replace(/\s+$/, "");
  const tokenStart = findPrecedingTokenStart(trimmedEnd);
  if (tokenStart !== -1) {
    return { value: `${before.slice(0, tokenStart)}${after}`, cursor: tokenStart };
  }

  const wordMatch = /(?:[A-Za-z0-9_.]+|<=|>=|==|!=|[^\sA-Za-z0-9_])\s*$/.exec(before);
  if (wordMatch) {
    const cut = before.length - wordMatch[0].length;
    return { value: `${before.slice(0, cut)}${after}`, cursor: cut };
  }

  return backspaceAtCursor(draft, start, end);
}

/**
 * Determines whether autocomplete should be shown for the current `draft` and `cursor`:
 * - Active inside an unclosed `[...` token reference (e.g. `[Qty` or `[`).
 * - Active on an identifier fragment following start-of-string, whitespace, `(`, `,`, or an operator
 *   (e.g. `qt`, `SUM(rat`), while ignoring pure numbers like `100`.
 */
export function getAutocompleteContext(draft: string, cursor: number): AutocompleteContext {
  const pos = Math.max(0, Math.min(draft.length, cursor));
  const before = draft.slice(0, pos);

  // Check if we are inside an unclosed `[`
  let i = before.length - 1;
  while (i >= 0) {
    if (before[i] === "]") {
      if (i > 0 && before[i - 1] === "]") {
        i -= 2;
        continue;
      }
      break;
    }
    if (before[i] === "[") {
      return {
        active: true,
        query: before.slice(i + 1).replaceAll("]]", "]"),
        replaceStart: i,
        replaceEnd: pos,
        hasOpenBracket: true,
      };
    }
    i -= 1;
  }

  const identMatch = /(?:^|[\s(+\-*/,<>=!])([A-Za-z_][A-Za-z0-9_ ]*)$/.exec(before);
  if (identMatch) {
    const fragment = identMatch[1]!;
    return {
      active: true,
      query: fragment,
      replaceStart: pos - fragment.length,
      replaceEnd: pos,
      hasOpenBracket: false,
    };
  }

  return { active: false };
}

export function filterAutocompleteTokens(
  tokens: readonly FormulaTokenItem[],
  query: string,
): FormulaTokenItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...tokens];

  const prefix: FormulaTokenItem[] = [];
  const contains: FormulaTokenItem[] = [];

  for (const token of tokens) {
    const nameLower = token.name.toLowerCase();
    const subLower = token.subLabel.toLowerCase();
    if (nameLower.startsWith(needle)) {
      prefix.push(token);
    } else if (nameLower.includes(needle) || subLower.includes(needle)) {
      contains.push(token);
    }
  }

  return [...prefix, ...contains];
}

export function applyAutocompleteToken(
  draft: string,
  ctx: Extract<AutocompleteContext, { active: true }>,
  tokenName: string,
): DraftEditResult {
  const ref = formatTokenReference(tokenName);
  let replaceEnd = ctx.replaceEnd;
  if (ctx.hasOpenBracket && draft[replaceEnd] === "]") {
    replaceEnd += 1;
  }
  const value = `${draft.slice(0, ctx.replaceStart)}${ref}${draft.slice(replaceEnd)}`;
  return { value, cursor: ctx.replaceStart + ref.length };
}
