import { DEFAULT_COLOR_INPUT_HEX } from "@/lib/theme-studio-swatches";
import { parseCssColor, type SemanticTokenMeta, type ThemePreset } from "@/theme";

export type StudioTab = "presets" | "builder" | "rules" | "tokens";

export const TOKEN_GROUPS: Array<"All" | SemanticTokenMeta["group"]> = [
  "All",
  "Surfaces",
  "Text",
  "Borders & Focus",
  "Accent",
  "Status",
  "Geometry & Elevation",
];

export function makeEditableClone(preset: ThemePreset): ThemePreset {
  const cloned = structuredClone(preset);
  if (!cloned.isBuiltIn) {
    return cloned;
  }
  const now = new Date().toISOString();
  return {
    ...cloned,
    id: `custom-${preset.id.replace(/^custom-/, "")}-${Date.now().toString(36)}`,
    name: `${preset.name} Custom`,
    description: `Customized from ${preset.name}`,
    isBuiltIn: false,
    basedOnId: preset.id,
    overrides: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function toHexForColorInput(cssValue: string, fallback = DEFAULT_COLOR_INPUT_HEX): string {
  const rgb = parseCssColor(cssValue);
  if (!rgb) return fallback;
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function buildSavedPreset({
  draftPreset,
  saveTarget,
  isSuperAdmin,
  packagePresetIds,
  personalPresetIds,
}: {
  draftPreset: ThemePreset;
  saveTarget: "update-or-create" | "as-copy";
  isSuperAdmin: boolean;
  packagePresetIds: Set<string>;
  personalPresetIds: Set<string>;
}): ThemePreset {
  const now = new Date().toISOString();
  const slugName =
    draftPreset.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "theme";
  const idPrefix = isSuperAdmin ? "pkg" : "custom";
  if (saveTarget === "as-copy") {
    return {
      ...structuredClone(draftPreset),
      id: `${idPrefix}-${slugName}-${Date.now().toString(36)}`,
      name: `${draftPreset.name.trim() || "Custom"} Copy`,
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
    };
  }
  const hasExistingId = isSuperAdmin
    ? packagePresetIds.has(draftPreset.id)
    : personalPresetIds.has(draftPreset.id);
  return {
    ...draftPreset,
    id: hasExistingId ? draftPreset.id : `${idPrefix}-${slugName}-${Date.now().toString(36)}`,
    name: draftPreset.name.trim() || "Custom Theme",
    isBuiltIn: false,
    updatedAt: now,
  };
}
