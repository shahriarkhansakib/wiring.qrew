/**
 * Pure route matrix, viewport configuration, and DOM inspection evaluation rules
 * for `scripts/smoke-render.mjs`. Tested directly by `scripts/smoke-render.test.mjs`.
 */

export const SMOKE_MODES = ["light", "dark"];

/** Agreed launch widths (Issue #285 / #286). Touch/mobile enabled below 1024px for `pointer: coarse`. */
export const SMOKE_VIEWPORTS = [
  { name: "360", width: 360, height: 800, isMobile: true, hasTouch: true },
  { name: "768", width: 768, height: 1024, isMobile: true, hasTouch: true },
  { name: "1366", width: 1366, height: 768, isMobile: false, hasTouch: false },
  { name: "1440", width: 1440, height: 900, isMobile: false, hasTouch: false },
  { name: "1920", width: 1920, height: 1080, isMobile: false, hasTouch: false },
];

const OFFICE_BASE = "/office/sst/chittagong-store";

export const SMOKE_ROUTES = [
  // Existing 5 routes
  { path: "/platform/tenants", expectsShell: true, expectsSidebarOnDesktop: true },
  {
    path: "/office-config/sst/chittagong-store/overview",
    expectsShell: true,
    expectsSidebarOnDesktop: true,
  },
  {
    path: "/docs/ui-components/design-system",
    expectsShell: true,
    expectsSidebarOnDesktop: true,
    allowSkeletons: true,
  },
  { path: "/docs/database-schema", expectsShell: true, expectsSidebarOnDesktop: true },
  { path: "/profile", expectsShell: true, expectsSidebarOnDesktop: false },

  // Sign-in pages (no shell)
  { path: "/sign-in", expectsShell: false, expectsSidebarOnDesktop: false },
  { path: "/t/sst/sign-in", expectsShell: false, expectsSidebarOnDesktop: false },

  // Office launch screens (sst / chittagong-store)
  { path: `${OFFICE_BASE}/products`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/inventory`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/clients`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/files`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/finances`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/wallets`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/expenses`, expectsShell: true, expectsSidebarOnDesktop: true },
  { path: `${OFFICE_BASE}/invoices`, expectsShell: true, expectsSidebarOnDesktop: true },

  // Invoice editor (opened by clicking first seed invoice from list)
  {
    id: "office-sst-chittagong-store-invoice-editor",
    path: `${OFFICE_BASE}/invoices`,
    expectsShell: true,
    expectsSidebarOnDesktop: true,
    openAction: "first-invoice",
  },

  // Invoice templates & builder
  {
    path: "/office-config/sst/chittagong-store/invoice-templates",
    expectsShell: true,
    expectsSidebarOnDesktop: true,
  },
  {
    id: "office-config-sst-chittagong-store-template-builder",
    path: "/office-config/sst/chittagong-store/invoice-templates",
    expectsShell: true,
    expectsSidebarOnDesktop: true,
    openAction: "first-template",
  },
];

export function routeSlug(route) {
  const raw = route.id ?? route.path;
  return raw.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "-") || "root";
}

export function routeDisplayName(route) {
  if (route.openAction === "first-invoice") return `${route.path} -> invoice-editor`;
  if (route.openAction === "first-template") return `${route.path} -> template-builder`;
  return route.path;
}

export function formatElementDescriptor(el) {
  if (!el) return "<unknown>";
  const idPart = el.id ? `#${el.id}` : "";
  const clsPart = el.className ? ` class="${el.className}"` : "";
  const textPart = el.text ? ` "${el.text}"` : "";
  return `<${el.tag}${idPart}${clsPart}>${textPart}`;
}

/** True when a button's computed border style is the browser-default `outset`. */
export function isUnstyledButtonBorderStyle(borderStyle) {
  if (!borderStyle || typeof borderStyle !== "string") return false;
  return borderStyle
    .toLowerCase()
    .split(/\s+/)
    .includes("outset");
}

/**
 * Pure check for whether an element crossing the right viewport edge should be flagged
 * as cut-off content. Exempts elements inside a horizontal scroll wrapper or closed drawer.
 */
export function isElementCutOff({
  right,
  left,
  innerWidth,
  inHorizontalScrollContainer,
  inClosedDrawer,
}) {
  if (inHorizontalScrollContainer || inClosedDrawer) return false;
  return right > innerWidth + 1 && left < innerWidth;
}

/**
 * Evaluates a single page inspection result against all smoke invariants and returns
 * a list of human-readable failure messages naming route, mode, width, and offending element.
 */
export function evaluateSmokeInspection({
  route,
  mode,
  viewport,
  httpStatus,
  inspection,
  consoleErrors = [],
  pageErrors = [],
}) {
  const label = `${routeDisplayName(route)} [${mode}, ${viewport.width}px]`;
  const failures = [];

  if (httpStatus === null || httpStatus === undefined || httpStatus >= 400) {
    failures.push(`${label}: HTTP status ${httpStatus ?? "no response"}`);
    return failures;
  }

  if (!inspection) {
    failures.push(`${label}: missing DOM inspection payload`);
    return failures;
  }

  if (inspection.undefinedClasses?.length > 0) {
    const first = inspection.undefinedClasses[0];
    failures.push(
      `${label}: found ${inspection.undefinedClasses.length} element(s) with class "undefined" (first: ${formatElementDescriptor(first)})`
    );
  }

  if (route.expectsShell) {
    if (!inspection.hasMainContent) {
      failures.push(`${label}: #main-content not visible`);
    }
    if ((inspection.headerHeight ?? 0) <= 0) {
      failures.push(
        `${label}: expected topbar <header> height > 0, got ${inspection.headerHeight ?? 0}`
      );
    }
    const expectsSidebar = viewport.width >= 1024 && route.expectsSidebarOnDesktop;
    if (expectsSidebar) {
      if (!inspection.sidebar) {
        failures.push(`${label}: #sidebar element not found`);
      } else {
        if (inspection.sidebar.position !== "fixed") {
          failures.push(
            `${label}: expected #sidebar position "fixed", got "${inspection.sidebar.position}"`
          );
        }
        if (inspection.sidebar.width <= 0) {
          failures.push(
            `${label}: expected #sidebar width > 0, got ${inspection.sidebar.width}`
          );
        }
      }
    }
  }

  if (inspection.scrollWidth > inspection.innerWidth) {
    failures.push(
      `${label}: sideways page scroll (scrollWidth=${inspection.scrollWidth} > innerWidth=${inspection.innerWidth})`
    );
  }

  if (inspection.cutoffElements?.length > 0) {
    const first = inspection.cutoffElements[0];
    failures.push(
      `${label}: ${inspection.cutoffElements.length} cut-off element(s) cross right edge (${first.right}px > ${inspection.innerWidth}px; first: ${formatElementDescriptor(first)})`
    );
  }

  if (inspection.unstyledButtons?.length > 0) {
    const first = inspection.unstyledButtons[0];
    failures.push(
      `${label}: ${inspection.unstyledButtons.length} unstyled <button> element(s) with outset border (first: ${formatElementDescriptor(first)})`
    );
  }

  if (consoleErrors.length > 0) {
    failures.push(`${label}: console error(s): ${consoleErrors.join(" | ")}`);
  }
  if (pageErrors.length > 0) {
    failures.push(`${label}: uncaught page error(s): ${pageErrors.join(" | ")}`);
  }

  return failures;
}

export function formatTimeoutFailure(route, mode, viewport, detail) {
  return `${routeDisplayName(route)} [${mode}, ${viewport.width}px]: timed out waiting for screen to finish loading (${detail})`;
}

/**
 * Only one expected non-2xx API response is ignored during smoke: `GET .../template-upgrade`
 * returning 409 ("already on the latest version"), which the invoice editor handles.
 */
export function isAllowedSmokeResponseError(status, url) {
  if (status !== 409 || typeof url !== "string") return false;
  try {
    const parsed = new URL(url, "http://127.0.0.1");
    return parsed.pathname.endsWith("/template-upgrade");
  } catch {
    return url.split("?")[0].endsWith("/template-upgrade");
  }
}

const CHROMIUM_409_CONSOLE_RE =
  /^Failed to load resource: the server responded with a status of 409\b/;

/**
 * Removes at most `allowedConflictCount` Chromium 409 resource console errors corresponding
 * to observed `isAllowedSmokeResponseError` responses; every other console error still fails.
 */
export function filterSmokeConsoleErrors(consoleErrors, allowedConflictCount = 0) {
  let remaining = Math.max(0, allowedConflictCount);
  const kept = [];
  for (const msg of consoleErrors) {
    if (remaining > 0 && CHROMIUM_409_CONSOLE_RE.test(msg)) {
      remaining -= 1;
      continue;
    }
    kept.push(msg);
  }
  return kept;
}
