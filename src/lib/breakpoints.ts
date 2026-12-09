export const BREAKPOINTS = {
  sm: 640,
  md: 1024,
  lg: 1440,
} as const;

export type BreakpointKey = keyof typeof BREAKPOINTS;

export const MEDIA_QUERIES = {
  mobile: "(max-width: 639px)",
  tablet: "(min-width: 640px)",
  desktop: "(min-width: 1024px)",
  wide: "(min-width: 1440px)",
} as const;
