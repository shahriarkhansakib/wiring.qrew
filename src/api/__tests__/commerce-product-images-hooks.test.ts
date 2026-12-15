import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { ApiError } from "../errors";
import { invalidateStaleImages } from "../hooks/commerce-product-images";
import { queryKeys } from "../query-keys";

const T = "tenant-1";
const O = "office-1";
const P = "product-1";

function seeded() {
  const qc = new QueryClient();
  const detail = queryKeys.commerce.productDetail(T, O, P);
  const otherDetail = queryKeys.commerce.productDetail(T, O, "product-2");
  const list = queryKeys.commerce.products(T, O, { page: 1 });
  const customers = queryKeys.commerce.customers(T, O);
  for (const key of [detail, otherDetail, list, customers]) qc.setQueryData(key, { ok: true });
  return { qc, detail, otherDetail, list, customers };
}

const apiError = (status: number, code: string) => new ApiError({ status, code, message: "m" });

describe("invalidateStaleImages", () => {
  describe("happy paths", () => {
    it.each(["IMAGE_ORDER_INVALID", "IMAGE_NOT_FOUND"])(
      "marks the product detail and the products list stale on %s",
      (code) => {
        const { qc, detail, list } = seeded();
        invalidateStaleImages(qc, T, O, P, apiError(422, code));
        expect(qc.getQueryState(detail)?.isInvalidated).toBe(true);
        expect(qc.getQueryState(list)?.isInvalidated).toBe(true);
      }
    );
  });

  describe("edge cases", () => {
    it("leaves other products and other commerce data alone", () => {
      const { qc, otherDetail, customers } = seeded();
      invalidateStaleImages(qc, T, O, P, apiError(404, "IMAGE_NOT_FOUND"));
      expect(qc.getQueryState(otherDetail)?.isInvalidated).toBe(false);
      expect(qc.getQueryState(customers)?.isInvalidated).toBe(false);
    });
  });

  describe("error cases", () => {
    it("invalidates nothing for other API errors or non-API errors", () => {
      const { qc, detail, list } = seeded();
      invalidateStaleImages(qc, T, O, P, apiError(403, "FORBIDDEN"));
      invalidateStaleImages(qc, T, O, P, apiError(503, "IMAGES_NOT_CONFIGURED"));
      invalidateStaleImages(qc, T, O, P, new Error("boom"));
      expect(qc.getQueryState(detail)?.isInvalidated).toBe(false);
      expect(qc.getQueryState(list)?.isInvalidated).toBe(false);
    });
  });
});
