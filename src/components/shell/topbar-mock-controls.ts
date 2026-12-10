import { parseMockControls, type MockControls } from "@/mocks/inject";

export const MOCK_DELAY_DEFAULT_MS = 1500;

export type MockErrorPreset = "500" | "403" | "500-once";

export interface MockErrorOption {
  id: MockErrorPreset;
  label: string;
  badge: string;
  status: number;
  times?: number;
}

export const MOCK_ERROR_OPTIONS: readonly MockErrorOption[] = [
  { id: "500", label: "500 Server Error", badge: "500", status: 500 },
  { id: "403", label: "403 Forbidden", badge: "403", status: 403 },
  { id: "500-once", label: "500 (1× Retry)", badge: "500×1", status: 500, times: 1 },
] as const;

export interface TopbarMockState {
  controls: MockControls;
  delayActive: boolean;
  errorActive: boolean;
  errorPreset: MockErrorPreset | null;
  errorBadgeLabel: string | null;
  emptyActive: boolean;
  activeCount: number;
}

function resolveErrorPreset(controls: MockControls): MockErrorPreset | null {
  if (controls.errorStatus === 500 && controls.errorTimes === 1) {
    return "500-once";
  }
  if (controls.errorStatus === 500 && controls.errorTimes === null) {
    return "500";
  }
  if (controls.errorStatus === 403 && controls.errorTimes === null) {
    return "403";
  }
  return null;
}

export function getTopbarMockState(search: string): TopbarMockState {
  const controls = parseMockControls(search);
  const delayActive = controls.delayMs > 0;
  const errorActive = controls.errorStatus !== null;
  const errorPreset = resolveErrorPreset(controls);
  const errorBadgeLabel =
    errorPreset === "500-once"
      ? "500×1"
      : controls.errorStatus !== null
        ? String(controls.errorStatus)
        : null;
  const emptyActive = controls.empty;
  const activeCount = (delayActive ? 1 : 0) + (errorActive ? 1 : 0) + (emptyActive ? 1 : 0);

  return {
    controls,
    delayActive,
    errorActive,
    errorPreset,
    errorBadgeLabel,
    emptyActive,
    activeCount,
  };
}

function buildHref(pathname: string, params: URLSearchParams): string {
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function toggleMockDelayHref(pathname: string, currentSearch: string): string {
  const params = new URLSearchParams(currentSearch);
  if (getTopbarMockState(currentSearch).delayActive) {
    params.delete("mock_delay");
  } else {
    params.set("mock_delay", String(MOCK_DELAY_DEFAULT_MS));
  }
  return buildHref(pathname, params);
}

export function toggleMockEmptyHref(pathname: string, currentSearch: string): string {
  const params = new URLSearchParams(currentSearch);
  if (getTopbarMockState(currentSearch).emptyActive) {
    params.delete("mock_empty");
  } else {
    params.set("mock_empty", "1");
  }
  return buildHref(pathname, params);
}

export function setMockErrorHref(
  pathname: string,
  currentSearch: string,
  preset: MockErrorPreset | null
): string {
  const params = new URLSearchParams(currentSearch);
  if (preset === null) {
    params.delete("mock_error");
    params.delete("mock_error_times");
  } else if (preset === "500") {
    params.set("mock_error", "500");
    params.delete("mock_error_times");
  } else if (preset === "403") {
    params.set("mock_error", "403");
    params.delete("mock_error_times");
  } else {
    params.set("mock_error", "500");
    params.set("mock_error_times", "1");
  }
  return buildHref(pathname, params);
}

export function clearAllMockParamsHref(pathname: string, currentSearch: string): string {
  const params = new URLSearchParams(currentSearch);
  params.delete("mock_delay");
  params.delete("mock_error");
  params.delete("mock_error_times");
  params.delete("mock_empty");
  return buildHref(pathname, params);
}
