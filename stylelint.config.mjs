import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const TOKEN_CALC_PATTERN = "/^(?:calc|min|max|clamp)\\([\\s\\S]*var\\(--[\\s\\S]*\\)$/";
const TOKEN_COLOR_FUNC_PATTERN =
  "/^(?:color-mix|linear-gradient|radial-gradient|repeating-linear-gradient)\\([\\s\\S]*(?:var\\(--|currentColor)[\\s\\S]*\\)$/";

const COLOR_KEYWORDS = ["currentColor", "transparent", "inherit", "none"];
const SCALE_LITERALS = ["0", "1px", "auto", "100%", "inherit", "initial", "unset"];

// The only widths a layout may change at (src/lib/breakpoints.ts: 640, 1024 and 1440).
const MAX_WIDTHS = ["639px", "1023px", "1439px"];
const MIN_WIDTHS = ["640px", "1024px", "1440px"];
const BREAKPOINT_MESSAGE = `Use the shared breakpoints only: max-width ${MAX_WIDTHS.join(", ")} or min-width ${MIN_WIDTHS.join(", ")}.`;

/** @type {import("stylelint").Config} */
const stylelintConfig = {
  ignoreFiles: ["src/theme/**", ".next/**", "out/**", "build/**", "node_modules/**"],
  ignoreDisables: true,
  plugins: [
    require.resolve("stylelint-declaration-strict-value"),
    require.resolve("./scripts/stylelint-tokens.mjs"),
  ],
  rules: {
    "qrew/no-ad-hoc-tokens": true,
    "qrew/known-tokens": true,
    "qrew/border-colors": true,
    "media-feature-name-value-allowed-list": [
      { "max-width": MAX_WIDTHS, "min-width": MIN_WIDTHS },
      {
        message: (name, value) => `Unexpected breakpoint "${name}: ${value}". ${BREAKPOINT_MESSAGE}`,
      },
    ],
    // `(width < 700px)` would get round the list above.
    "media-feature-range-notation": [
      "prefix",
      { message: `Unexpected range syntax in a media query. ${BREAKPOINT_MESSAGE}` },
    ],
    "color-no-hex": [
      true,
      {
        message: (hex) =>
          `Unexpected hex color "${hex}". Use a Tier 2 semantic CSS variable (e.g. var(--bg-surface), var(--text-primary), var(--accent-default)) instead.`,
      },
    ],
    "scale-unlimited/declaration-strict-value": [
      [
        "color",
        "background",
        "background-color",
        "/^border.*-color$/",
        "outline-color",
        "fill",
        "stroke",
        "box-shadow",
        "/^padding/",
        "/^margin/",
        "gap",
        "row-gap",
        "column-gap",
        "font-size",
        "font-weight",
        "line-height",
        "z-index",
        "transition-duration",
        "animation-duration",
      ],
      {
        ignoreFunctions: false,
        ignoreValues: {
          color: [...COLOR_KEYWORDS, TOKEN_COLOR_FUNC_PATTERN],
          background: [...COLOR_KEYWORDS, TOKEN_COLOR_FUNC_PATTERN],
          "background-color": [...COLOR_KEYWORDS, TOKEN_COLOR_FUNC_PATTERN],
          "/^border.*-color$/": [...COLOR_KEYWORDS, TOKEN_COLOR_FUNC_PATTERN],
          "outline-color": [...COLOR_KEYWORDS, TOKEN_COLOR_FUNC_PATTERN],
          fill: COLOR_KEYWORDS,
          stroke: COLOR_KEYWORDS,
          "box-shadow": [
            ...COLOR_KEYWORDS,
            "inset",
            "/^-?\\d+(?:\\.\\d+)?(?:px|rem|em)?$/",
            TOKEN_COLOR_FUNC_PATTERN,
          ],
          "/^padding/": [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          "/^margin/": [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          gap: [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          "row-gap": [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          "column-gap": [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          "font-size": [...SCALE_LITERALS, TOKEN_CALC_PATTERN],
          "font-weight": [...SCALE_LITERALS, "normal"],
          "line-height": [...SCALE_LITERALS, "normal", TOKEN_CALC_PATTERN],
          "z-index": SCALE_LITERALS,
          "transition-duration": [...SCALE_LITERALS, "0s", "0ms"],
          "animation-duration": [...SCALE_LITERALS, "0s", "0ms"],
        },
        message:
          'Unexpected literal "${value}" for "${property}". Use a design token (var(--...)) or calc() on tokens instead.',
      },
    ],
    "declaration-property-value-disallowed-list": [
      {
        "/^(transition|animation)$/": ["/\\b(?!0(?:m?s)\\b)\\d+(?:\\.\\d+)?m?s\\b/i"],
      },
      {
        message: (prop, value) =>
          `Unexpected raw duration in "${prop}: ${value}". Use var(--motion-duration-*) and var(--motion-ease-*) instead.`,
      },
    ],
  },
  overrides: [
    {
      files: ["src/styles/tokens.css"],
      rules: {
        "color-no-hex": null,
        "qrew/no-ad-hoc-tokens": null,
      },
    },
  ],
};

export default stylelintConfig;
