export interface FontOption {
  id: string;
  label: string;
  stack: string;
}

export interface TypeRoleSpec {
  id: string;
  label: string;
  sizeToken: string;
  lhToken: string;
  weightToken: string;
  trackingToken: string;
  defaultSize: string;
  defaultLh: string;
  defaultWeight: string;
  defaultTracking: string;
  isMono?: boolean;
}

export interface UiTokenMeta {
  key: string;
  label: string;
  defaultValue: string;
}

export const SANS_FONT_OPTIONS: FontOption[] = [
  {
    id: "system",
    label: "System UI",
    stack: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: "geist",
    label: "Geist",
    stack: 'var(--font-opt-geist), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: "inter",
    label: "Inter",
    stack: 'var(--font-opt-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: "jakarta",
    label: "Plus Jakarta Sans",
    stack: 'var(--font-opt-jakarta), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: "plex-sans",
    label: "IBM Plex Sans",
    stack: 'var(--font-opt-plex-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  {
    id: "dm-sans",
    label: "DM Sans",
    stack: 'var(--font-opt-dm-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
];

export const MONO_FONT_OPTIONS: FontOption[] = [
  {
    id: "system-mono",
    label: "System Mono",
    stack: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
  {
    id: "geist-mono",
    label: "Geist Mono",
    stack: "var(--font-opt-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    stack: "var(--font-opt-jetbrains-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  {
    id: "plex-mono",
    label: "IBM Plex Mono",
    stack: "var(--font-opt-plex-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  },
];

export const TYPE_ROLE_SPECS: TypeRoleSpec[] = [
  {
    id: "label",
    label: "Label",
    sizeToken: "--type-label-size",
    lhToken: "--type-label-lh",
    weightToken: "--type-label-weight",
    trackingToken: "--type-label-tracking",
    defaultSize: "11px",
    defaultLh: "1.2",
    defaultWeight: "600",
    defaultTracking: "0.06em",
  },
  {
    id: "sm",
    label: "Small",
    sizeToken: "--type-sm-size",
    lhToken: "--type-sm-lh",
    weightToken: "--type-sm-weight",
    trackingToken: "--type-sm-tracking",
    defaultSize: "12.5px",
    defaultLh: "1.45",
    defaultWeight: "400",
    defaultTracking: "0em",
  },
  {
    id: "table",
    label: "Table / Dense",
    sizeToken: "--type-table-size",
    lhToken: "--type-table-lh",
    weightToken: "--type-table-weight",
    trackingToken: "--type-table-tracking",
    defaultSize: "13px",
    defaultLh: "1.4",
    defaultWeight: "400",
    defaultTracking: "0em",
  },
  {
    id: "body",
    label: "Body",
    sizeToken: "--type-body-size",
    lhToken: "--type-body-lh",
    weightToken: "--type-body-weight",
    trackingToken: "--type-body-tracking",
    defaultSize: "14px",
    defaultLh: "1.5",
    defaultWeight: "400",
    defaultTracking: "0em",
  },
  {
    id: "h3",
    label: "Heading 3",
    sizeToken: "--type-h3-size",
    lhToken: "--type-h3-lh",
    weightToken: "--type-h3-weight",
    trackingToken: "--type-h3-tracking",
    defaultSize: "15px",
    defaultLh: "1.4",
    defaultWeight: "600",
    defaultTracking: "0em",
  },
  {
    id: "h2",
    label: "Heading 2",
    sizeToken: "--type-h2-size",
    lhToken: "--type-h2-lh",
    weightToken: "--type-h2-weight",
    trackingToken: "--type-h2-tracking",
    defaultSize: "18px",
    defaultLh: "1.35",
    defaultWeight: "600",
    defaultTracking: "-0.015em",
  },
  {
    id: "h1",
    label: "Heading 1",
    sizeToken: "--type-h1-size",
    lhToken: "--type-h1-lh",
    weightToken: "--type-h1-weight",
    trackingToken: "--type-h1-tracking",
    defaultSize: "22px",
    defaultLh: "1.25",
    defaultWeight: "600",
    defaultTracking: "-0.02em",
  },
  {
    id: "display",
    label: "Display",
    sizeToken: "--type-display-size",
    lhToken: "--type-display-lh",
    weightToken: "--type-display-weight",
    trackingToken: "--type-display-tracking",
    defaultSize: "28px",
    defaultLh: "1.2",
    defaultWeight: "700",
    defaultTracking: "-0.025em",
  },
  {
    id: "mono",
    label: "Monospace",
    sizeToken: "--type-mono-size",
    lhToken: "--type-mono-lh",
    weightToken: "--type-mono-weight",
    trackingToken: "--type-mono-tracking",
    defaultSize: "12.5px",
    defaultLh: "1.4",
    defaultWeight: "400",
    defaultTracking: "0em",
    isMono: true,
  },
];

export const MOTION_DURATION_TOKENS: UiTokenMeta[] = [
  { key: "--motion-duration-fast", label: "Fast", defaultValue: "120ms" },
  { key: "--motion-duration-base", label: "Base", defaultValue: "200ms" },
  { key: "--motion-duration-slow", label: "Slow", defaultValue: "280ms" },
];

export const MOTION_EASE_TOKENS: UiTokenMeta[] = [
  {
    key: "--motion-ease-standard",
    label: "Standard",
    defaultValue: "cubic-bezier(0.2, 0, 0, 1)",
  },
  {
    key: "--motion-ease-emphasized",
    label: "Emphasized",
    defaultValue: "cubic-bezier(0.16, 1, 0.3, 1)",
  },
];

export const SPACING_TOKENS: UiTokenMeta[] = [
  { key: "--space-0", label: "0 · 0", defaultValue: "0" },
  { key: "--space-0-5", label: "0.5 · 2px", defaultValue: "2px" },
  { key: "--space-1", label: "1 · 4px", defaultValue: "4px" },
  { key: "--space-1-5", label: "1.5 · 6px", defaultValue: "6px" },
  { key: "--space-2", label: "2 · 8px", defaultValue: "8px" },
  { key: "--space-2-5", label: "2.5 · 10px", defaultValue: "10px" },
  { key: "--space-3", label: "3 · 12px", defaultValue: "12px" },
  { key: "--space-4", label: "4 · 16px", defaultValue: "16px" },
  { key: "--space-5", label: "5 · 20px", defaultValue: "20px" },
  { key: "--space-6", label: "6 · 24px", defaultValue: "24px" },
  { key: "--space-8", label: "8 · 32px", defaultValue: "32px" },
  { key: "--space-10", label: "10 · 40px", defaultValue: "40px" },
  { key: "--space-12", label: "12 · 48px", defaultValue: "48px" },
  { key: "--space-16", label: "16 · 64px", defaultValue: "64px" },
];

export const CONTROL_SIZE_TOKENS: UiTokenMeta[] = [
  { key: "--control-h-sm", label: "Small Height", defaultValue: "28px" },
  { key: "--control-h-md", label: "Medium Height", defaultValue: "32px" },
  { key: "--control-h-lg", label: "Large Height", defaultValue: "40px" },
];

export const ICON_SIZE_TOKENS: UiTokenMeta[] = [
  { key: "--icon-sm", label: "Small Icon", defaultValue: "14px" },
  { key: "--icon-md", label: "Medium Icon", defaultValue: "16px" },
  { key: "--icon-lg", label: "Large Icon", defaultValue: "20px" },
];

export const LAYER_Z_TOKENS: UiTokenMeta[] = [
  { key: "--z-raised", label: "Raised", defaultValue: "10" },
  { key: "--z-sticky", label: "Sticky", defaultValue: "100" },
  { key: "--z-dropdown", label: "Dropdown", defaultValue: "1000" },
  { key: "--z-drawer", label: "Drawer", defaultValue: "1100" },
  { key: "--z-modal", label: "Modal", defaultValue: "1200" },
  { key: "--z-popover", label: "Popover", defaultValue: "1300" },
  { key: "--z-toast", label: "Toast", defaultValue: "1400" },
  { key: "--z-tooltip", label: "Tooltip", defaultValue: "1500" },
];
