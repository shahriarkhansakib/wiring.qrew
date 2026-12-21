export interface StageColorOption {
  readonly value: string;
  readonly label: string;
}

export const FILE_STAGE_COLOR_OPTIONS: readonly StageColorOption[] = [
  { value: "", label: "Default" },
  { value: "#2563EB", label: "Blue" },
  { value: "#0D9488", label: "Teal" },
  { value: "#D97706", label: "Amber" },
  { value: "#16A34A", label: "Green" },
  { value: "#9333EA", label: "Purple" },
  { value: "#DC2626", label: "Red" },
  { value: "#475569", label: "Slate" },
];
