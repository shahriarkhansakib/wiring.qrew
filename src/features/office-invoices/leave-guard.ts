export interface FollowedLink {
  readonly href: string;
  readonly target: string;
  readonly download: boolean;
}

/** The in-app address a click on this link would open in this tab; `null` when it would not. */
export function inAppDestination(link: FollowedLink, current: string): string | null {
  if (link.download || (link.target && link.target !== "_self")) return null;
  const from = new URL(current);
  const to = new URL(link.href, current);
  if (to.origin !== from.origin) return null;
  if (to.pathname === from.pathname && to.search === from.search) return null;
  return `${to.pathname}${to.search}${to.hash}`;
}
