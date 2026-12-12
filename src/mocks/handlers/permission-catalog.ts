import { HttpResponse, http } from "msw";
import { currentMockControls } from "../inject";
import { MOCK_PERMISSIONS } from "../permission-catalog-data";

/**
 * Qrew's permission catalog (read-only), used by Super Admin (`/super-admin/permission-catalog`)
 * and the Tenant and Office role studios. Qrew requires a signed-in actor (401 otherwise).
 */
export const permissionCatalogHandlers = [
  http.get("*/api/v1/permissions", () =>
    HttpResponse.json(currentMockControls().empty ? [] : MOCK_PERMISSIONS)
  ),
];
