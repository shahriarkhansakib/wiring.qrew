const SIDEBAR_COLLAPSED_KEY = "qrew_sidebar_collapsed";

class SidebarCollapsedController {
  private listeners = new Set<() => void>();
  private collapsed = false;
  private hydrated = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getServerSnapshot = () => false;

  getSnapshot = () => {
    if (typeof window !== "undefined" && !this.hydrated) {
      this.hydrated = true;
      try {
        this.collapsed = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
      } catch {
        this.collapsed = false;
      }
    }
    return this.collapsed;
  };

  setCollapsed = (next: boolean | ((prev: boolean) => boolean)) => {
    const prev = this.getSnapshot();
    const resolved = typeof next === "function" ? next(prev) : next;
    if (resolved === prev) return;
    this.collapsed = resolved;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(resolved));
      } catch {}
      if (resolved) {
        document.documentElement.setAttribute("data-sidebar-collapsed", "true");
      } else {
        document.documentElement.removeAttribute("data-sidebar-collapsed");
      }
    }
    this.listeners.forEach((l) => l());
  };
}

export const sidebarCollapsedController = new SidebarCollapsedController();
