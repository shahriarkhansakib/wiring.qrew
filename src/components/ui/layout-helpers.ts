export const SPACE_TOKENS = [
  "0",
  "0-5",
  "1",
  "1-5",
  "2",
  "2-5",
  "3",
  "4",
  "5",
  "6",
  "8",
  "10",
  "12",
  "16",
] as const;

export type SpaceToken = (typeof SPACE_TOKENS)[number];

const SPACE_TOKEN_SET: ReadonlySet<string> = new Set(SPACE_TOKENS);

export function resolveSpaceToken(value: unknown, fallback: SpaceToken = "4"): SpaceToken {
  if (typeof value === "string" && SPACE_TOKEN_SET.has(value)) {
    return value as SpaceToken;
  }
  return fallback;
}

export function spaceTokenToVar(value: unknown, fallback: SpaceToken = "4"): string {
  return `var(--space-${resolveSpaceToken(value, fallback)})`;
}

/* ---------- Stack ---------- */

export type StackDirection = "vertical" | "horizontal";
export type StackAlign = "start" | "center" | "end" | "stretch" | "baseline";
export type StackJustify = "start" | "center" | "end" | "between" | "around";
export type StackElement = "div" | "section" | "nav" | "ul" | "ol";

const STACK_DIRECTIONS: ReadonlySet<string> = new Set(["vertical", "horizontal"]);
const STACK_ALIGNS: ReadonlySet<string> = new Set([
  "start",
  "center",
  "end",
  "stretch",
  "baseline",
]);
const STACK_JUSTIFIES: ReadonlySet<string> = new Set([
  "start",
  "center",
  "end",
  "between",
  "around",
]);
const STACK_ELEMENTS: ReadonlySet<string> = new Set(["div", "section", "nav", "ul", "ol"]);

export function resolveStackDirection(value: unknown): StackDirection {
  return typeof value === "string" && STACK_DIRECTIONS.has(value)
    ? (value as StackDirection)
    : "vertical";
}

export function resolveStackAlign(value: unknown, direction: StackDirection): StackAlign {
  if (typeof value === "string" && STACK_ALIGNS.has(value)) {
    return value as StackAlign;
  }
  return direction === "horizontal" ? "center" : "stretch";
}

export function resolveStackJustify(value: unknown): StackJustify {
  return typeof value === "string" && STACK_JUSTIFIES.has(value)
    ? (value as StackJustify)
    : "start";
}

export function resolveStackWrap(value: unknown, direction: StackDirection): boolean {
  if (typeof value === "boolean") return value;
  return direction === "horizontal";
}

export function resolveStackElement(value: unknown): StackElement {
  return typeof value === "string" && STACK_ELEMENTS.has(value) ? (value as StackElement) : "div";
}

/* ---------- Grid & DescriptionList ---------- */

export type GridColumnCount = 1 | 2 | 3 | 4;

export interface ResponsiveGridColumns {
  base?: GridColumnCount;
  sm?: GridColumnCount;
  md?: GridColumnCount;
  lg?: GridColumnCount;
}

export type GridColumns = GridColumnCount | ResponsiveGridColumns;
export type GridAutoMode = "fit" | "fill";
export type GridAlign = "start" | "center" | "end" | "stretch";
export type GridElement = "div" | "section" | "ul" | "ol";

const VALID_COLUMN_COUNTS: ReadonlySet<number> = new Set([1, 2, 3, 4]);
const GRID_AUTO_MODES: ReadonlySet<string> = new Set(["fit", "fill"]);
const GRID_ALIGNS: ReadonlySet<string> = new Set(["start", "center", "end", "stretch"]);
const GRID_ELEMENTS: ReadonlySet<string> = new Set(["div", "section", "ul", "ol"]);

/** Strictly positive CSS lengths in px, rem, em, or ch for fluid auto-fit/auto-fill grids. */
export const MIN_ITEM_WIDTH_PATTERN = /^(?:\d+(?:\.\d+)?)(?:px|rem|em|ch)$/;

export function resolveGridColumnCount(
  value: unknown,
  fallback: GridColumnCount = 1,
): GridColumnCount {
  if (typeof value === "number" && VALID_COLUMN_COUNTS.has(value)) {
    return value as GridColumnCount;
  }
  return fallback;
}

export function resolveGridColumns(columns: unknown): {
  base: GridColumnCount;
  sm?: GridColumnCount;
  md?: GridColumnCount;
  lg?: GridColumnCount;
} {
  if (typeof columns === "number") {
    const count = resolveGridColumnCount(columns, 1);
    if (count === 1) return { base: 1 };
    if (count === 2) return { base: 1, sm: 2 };
    if (count === 3) return { base: 1, sm: 2, md: 3 };
    return { base: 1, sm: 2, md: 4 };
  }

  if (columns && typeof columns === "object" && !Array.isArray(columns)) {
    const record = columns as Record<string, unknown>;
    const resolved: {
      base: GridColumnCount;
      sm?: GridColumnCount;
      md?: GridColumnCount;
      lg?: GridColumnCount;
    } = {
      base: resolveGridColumnCount(record.base, 1),
    };
    if (record.sm !== undefined) resolved.sm = resolveGridColumnCount(record.sm, resolved.base);
    if (record.md !== undefined) {
      resolved.md = resolveGridColumnCount(record.md, resolved.sm ?? resolved.base);
    }
    if (record.lg !== undefined) {
      resolved.lg = resolveGridColumnCount(record.lg, resolved.md ?? resolved.sm ?? resolved.base);
    }
    return resolved;
  }

  return { base: 1 };
}

export function resolveMinItemWidth(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!MIN_ITEM_WIDTH_PATTERN.test(trimmed)) return null;
  const numeric = Number.parseFloat(trimmed);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return trimmed;
}

export function resolveGridAutoMode(value: unknown): GridAutoMode {
  return typeof value === "string" && GRID_AUTO_MODES.has(value) ? (value as GridAutoMode) : "fit";
}

export function resolveGridAlign(value: unknown): GridAlign {
  return typeof value === "string" && GRID_ALIGNS.has(value) ? (value as GridAlign) : "stretch";
}

export function resolveGridElement(value: unknown): GridElement {
  return typeof value === "string" && GRID_ELEMENTS.has(value) ? (value as GridElement) : "div";
}

/* ---------- Toolbar, Section, EmptyState, DescriptionList ---------- */

export type ToolbarVariant = "plain" | "surface" | "attached";
export type PageHeaderHeadingTag = "h1" | "h2";
export type SectionHeadingLevel = "h2" | "h3";
export type SectionVariant = "plain" | "surface";
export type EmptyStateVariant = "plain" | "dashed" | "card";
export type EmptyStateSize = "sm" | "md";
export type DescriptionListVariant = "plain" | "bordered";

const TOOLBAR_VARIANTS: ReadonlySet<string> = new Set(["plain", "surface", "attached"]);
const PAGE_HEADER_HEADING_TAGS: ReadonlySet<string> = new Set(["h1", "h2"]);
const SECTION_HEADING_LEVELS: ReadonlySet<string> = new Set(["h2", "h3"]);
const SECTION_VARIANTS: ReadonlySet<string> = new Set(["plain", "surface"]);
const EMPTY_STATE_VARIANTS: ReadonlySet<string> = new Set(["plain", "dashed", "card"]);
const EMPTY_STATE_SIZES: ReadonlySet<string> = new Set(["sm", "md"]);
const DESCRIPTION_LIST_VARIANTS: ReadonlySet<string> = new Set(["plain", "bordered"]);

export function resolvePageHeaderHeadingTag(value: unknown): PageHeaderHeadingTag {
  return typeof value === "string" && PAGE_HEADER_HEADING_TAGS.has(value)
    ? (value as PageHeaderHeadingTag)
    : "h1";
}

export function resolveToolbarVariant(value: unknown): ToolbarVariant {
  return typeof value === "string" && TOOLBAR_VARIANTS.has(value)
    ? (value as ToolbarVariant)
    : "plain";
}

export function resolveSectionHeadingLevel(value: unknown): SectionHeadingLevel {
  return typeof value === "string" && SECTION_HEADING_LEVELS.has(value)
    ? (value as SectionHeadingLevel)
    : "h2";
}

export function resolveSectionVariant(value: unknown): SectionVariant {
  return typeof value === "string" && SECTION_VARIANTS.has(value)
    ? (value as SectionVariant)
    : "plain";
}

export function resolveEmptyStateVariant(value: unknown): EmptyStateVariant {
  return typeof value === "string" && EMPTY_STATE_VARIANTS.has(value)
    ? (value as EmptyStateVariant)
    : "plain";
}

export function resolveEmptyStateSize(value: unknown): EmptyStateSize {
  return typeof value === "string" && EMPTY_STATE_SIZES.has(value)
    ? (value as EmptyStateSize)
    : "md";
}

export function resolveDescriptionListVariant(value: unknown): DescriptionListVariant {
  return typeof value === "string" && DESCRIPTION_LIST_VARIANTS.has(value)
    ? (value as DescriptionListVariant)
    : "plain";
}
