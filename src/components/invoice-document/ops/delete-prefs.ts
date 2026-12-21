const PREFIX = "qrew:invoice-doc:skip-delete-confirm:";

export function shouldSkipDeleteConfirm(documentKey?: string): boolean {
  if (!documentKey || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(`${PREFIX}${documentKey}`) === "1";
  } catch {
    return false;
  }
}

export function setSkipDeleteConfirm(documentKey: string, skip: boolean): void {
  if (!documentKey || typeof window === "undefined") return;
  try {
    const key = `${PREFIX}${documentKey}`;
    if (skip) {
      window.localStorage.setItem(key, "1");
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}
