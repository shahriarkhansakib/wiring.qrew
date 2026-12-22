/**
 * Mock-only switches, read from the PAGE URL (not the fetch URL) on every request, so a
 * tester can design loading, empty and error states:
 *
 *   ?mock_delay=1500          wait 1.5 s before answering (0–60000)
 *   ?mock_error=500           answer every /api/v1 request with that status and envelope
 *                             (400, 401, 403, 404, 409, 422, 500, 503)
 *   ?mock_error_path=offices  only fail requests whose path contains this text
 *   ?mock_error_times=1       fail only the first N matching requests, then answer normally
 *                             (shows that Retry recovers)
 *   ?mock_empty=1             list endpoints return no items
 *   ?mock_images=off          product image storage is not configured: image routes answer
 *                             503 IMAGES_NOT_CONFIGURED and product images are empty
 *   ?mock_receipts=off        private receipt storage is not configured: receipt routes answer
 *                             503 RECEIPTS_NOT_CONFIGURED
 *
 * Client-side navigation drops the query string, which switches injection off again.
 */

export interface MockControls {
  delayMs: number;
  errorStatus: number | null;
  errorPath: string | null;
  errorTimes: number | null;
  empty: boolean;
  imagesOff: boolean;
  receiptsOff: boolean;
}

export const INJECTABLE_ERROR_STATUSES = [400, 401, 403, 404, 409, 422, 500, 503] as const;

const MAX_DELAY_MS = 60_000;

export const NO_MOCK_CONTROLS: MockControls = {
  delayMs: 0,
  errorStatus: null,
  errorPath: null,
  errorTimes: null,
  empty: false,
  imagesOff: false,
  receiptsOff: false,
};

function parsePositiveInt(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Parses a page query string; unknown or invalid values are ignored. */
export function parseMockControls(search: string): MockControls {
  const params = new URLSearchParams(search);
  const delay = parsePositiveInt(params.get("mock_delay"));
  const status = parsePositiveInt(params.get("mock_error"));
  const times = parsePositiveInt(params.get("mock_error_times"));
  const empty = params.get("mock_empty");
  const path = params.get("mock_error_path");

  return {
    delayMs: delay === null ? 0 : Math.min(delay, MAX_DELAY_MS),
    errorStatus:
      status !== null && (INJECTABLE_ERROR_STATUSES as readonly number[]).includes(status)
        ? status
        : null,
    errorPath: path ? path : null,
    errorTimes: times !== null && times > 0 ? times : null,
    empty: empty === "1" || empty === "true",
    imagesOff: params.get("mock_images") === "off",
    receiptsOff: params.get("mock_receipts") === "off",
  };
}

let override: MockControls | null = null;

/** Tests only: force controls instead of reading the page URL. Pass null to clear. */
export function setMockControls(controls: Partial<MockControls> | null): void {
  override = controls ? { ...NO_MOCK_CONTROLS, ...controls } : null;
  resetInjectedErrorCount();
}

export function currentMockControls(): MockControls {
  if (override) return override;
  const search = typeof window === "undefined" ? "" : window.location.search;
  return parseMockControls(search);
}

let injectedErrors = 0;
let injectedErrorsKey = "";

export function resetInjectedErrorCount(): void {
  injectedErrors = 0;
  injectedErrorsKey = "";
}

/**
 * The status to fail this request with, or null to answer normally. Counts injected
 * failures so `mock_error_times` can stop after N.
 */
export function takeInjectedError(controls: MockControls, pathname: string): number | null {
  if (controls.errorStatus === null) return null;
  if (controls.errorPath && !pathname.includes(controls.errorPath)) return null;

  const key = `${controls.errorStatus}|${controls.errorPath ?? ""}|${controls.errorTimes ?? ""}`;
  if (key !== injectedErrorsKey) {
    injectedErrorsKey = key;
    injectedErrors = 0;
  }
  if (controls.errorTimes !== null && injectedErrors >= controls.errorTimes) return null;
  injectedErrors += 1;
  return controls.errorStatus;
}
