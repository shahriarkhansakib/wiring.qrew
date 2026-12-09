/**
 * The page every Plans & Entitlements component asks for, so the view and its modals share
 * one cached query. The plan catalog is small; the largest allowed page holds it.
 */
export const PLAN_PAGE = { page: 1, pageSize: 100 } as const;
