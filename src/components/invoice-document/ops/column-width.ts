export const MIN_COLUMN_WIDTH = 56;
export const MAX_COLUMN_WIDTH = 10_000;

export interface ColumnWidthPreset {
  key: "auto" | "80" | "140" | "220" | "320";
  label: string;
  width: number | null;
}

export const COLUMN_WIDTH_PRESETS: readonly ColumnWidthPreset[] = [
  { key: "auto", label: "Auto", width: null },
  { key: "80", label: "Narrow (80px)", width: 80 },
  { key: "140", label: "Medium (140px)", width: 140 },
  { key: "220", label: "Wide (220px)", width: 220 },
  { key: "320", label: "Extra wide (320px)", width: 320 },
];

export function clampColumnWidth(width: number): number {
  if (!Number.isFinite(width)) return MIN_COLUMN_WIDTH;
  return Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, Math.round(width)));
}

export function matchColumnWidthPreset(
  width: number | null,
): ColumnWidthPreset["key"] | "custom" {
  if (width === null) return "auto";
  const match = COLUMN_WIDTH_PRESETS.find((p) => p.width === width);
  return match ? match.key : "custom";
}
