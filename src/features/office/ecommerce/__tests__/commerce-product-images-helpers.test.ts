import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { MAX_IMAGE_BYTES, MAX_PRODUCT_IMAGES } from "@/contracts";
import {
  firstImageUrl,
  imageErrorMessage,
  imageUrlForProductName,
  isRetryableUploadError,
  moveImageId,
  planUploads,
  validateImageFile,
  variantLabel,
} from "../commerce-product-images-helpers";

function file(name: string, type: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type });
}

const image = (id: string, position: number, url = `https://img/${id}`) => ({
  id,
  url,
  variantId: null,
  alt: null,
  position,
});

describe("commerce product image helpers", () => {
  describe("happy paths", () => {
    it("accepts jpeg, png and webp up to 5 MB", () => {
      expect(validateImageFile(file("a.jpg", "image/jpeg", 1000))).toBeNull();
      expect(validateImageFile(file("a.png", "image/png", 1000))).toBeNull();
      expect(validateImageFile(file("a.webp", "image/webp", MAX_IMAGE_BYTES))).toBeNull();
    });

    it("moves an image to a new position", () => {
      expect(moveImageId(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
      expect(moveImageId(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    });

    it("uses the first image by position as the thumbnail", () => {
      expect(firstImageUrl({ images: [image("b", 1), image("a", 0)] })).toBe("https://img/a");
      expect(
        imageUrlForProductName([{ name: "Tee", images: [image("a", 0)] }], "Tee")
      ).toBe("https://img/a");
    });

    it("labels a variant with its options", () => {
      expect(variantLabel({ sku: "TEE-S", options: { Size: "S", Color: "Black" } })).toBe(
        "TEE-S (S / Black)"
      );
    });
  });

  describe("edge cases", () => {
    it("has no thumbnail for zero images or an unknown product name", () => {
      expect(firstImageUrl({ images: [] })).toBeNull();
      expect(imageUrlForProductName([{ name: "Tee", images: [] }], "Mug")).toBeNull();
      expect(imageUrlForProductName([], "Tee")).toBeNull();
    });

    it("does not move an image onto itself or out of range", () => {
      expect(moveImageId(["a", "b"], 1, 1)).toBeNull();
      expect(moveImageId(["a", "b"], 0, 2)).toBeNull();
      expect(moveImageId(["a", "b"], -1, 0)).toBeNull();
    });

    it("keeps only as many files as the 20 image limit leaves room for", () => {
      const files = [file("1.jpg", "image/jpeg", 10), file("2.jpg", "image/jpeg", 10)];
      const plan = planUploads(files, MAX_PRODUCT_IMAGES - 1);
      expect(plan.accepted.map((f) => f.name)).toEqual(["1.jpg"]);
      expect(plan.rejected).toEqual(["2.jpg: a product can have at most 20 images."]);
    });

    it("shows the placeholder when more than one loaded product has the order line's name", () => {
      const products = [
        { name: "Tee", images: [image("a", 0)] },
        { name: "Tee", images: [image("b", 0)] },
        { name: "Mug", images: [image("c", 0)] },
      ];
      expect(imageUrlForProductName(products, "Tee")).toBeNull();
      expect(imageUrlForProductName(products, "Mug")).toBe("https://img/c");
    });

    it("returns null when exactly two loaded products are both named Tee", () => {
      const products = [
        { name: "Tee", images: [image("a", 0)] },
        { name: "Tee", images: [image("b", 0)] },
      ];
      expect(imageUrlForProductName(products, "Tee")).toBeNull();
    });

    it("labels a variant without options by its SKU", () => {
      expect(variantLabel({ sku: "MUG-1", options: {} })).toBe("MUG-1");
    });
  });

  describe("error cases", () => {
    it("rejects a wrong type, an empty file and a file over 5 MB before any upload", () => {
      expect(validateImageFile(file("a.gif", "image/gif", 10))).toBe(
        "a.gif: choose a JPEG, PNG or WebP image."
      );
      expect(validateImageFile(file("a.jpg", "image/jpeg", 0))).toBe("a.jpg: the file is empty.");
      expect(validateImageFile(file("big.jpg", "image/jpeg", MAX_IMAGE_BYTES + 1))).toBe(
        "big.jpg: images can be at most 5 MB."
      );
    });

    it("maps API errors to short sentences", () => {
      const api = (status: number, code: string) =>
        new ApiError({ status, code, message: "server text" });
      expect(imageErrorMessage(api(503, "IMAGES_NOT_CONFIGURED"), "x")).toMatch(/not set up/);
      expect(imageErrorMessage(api(403, "FORBIDDEN"), "x")).toMatch(/permission/);
      expect(imageErrorMessage(api(403, "INVALID_RESPONSE"), "x")).toMatch(/expired/);
      expect(imageErrorMessage(api(0, "NETWORK_ERROR"), "x")).toMatch(/connection/);
      expect(imageErrorMessage(api(500, "SOMETHING"), "x")).toBe("server text");
      expect(imageErrorMessage(new Error("boom"), "fallback")).toBe("fallback");
    });

    it("offers a retry for network and expired-URL failures, not for a missing storage setup", () => {
      const api = (status: number, code: string) =>
        new ApiError({ status, code, message: "m" });
      expect(isRetryableUploadError(api(0, "NETWORK_ERROR"))).toBe(true);
      expect(isRetryableUploadError(api(403, "INVALID_RESPONSE"))).toBe(true);
      expect(isRetryableUploadError(api(503, "IMAGES_NOT_CONFIGURED"))).toBe(false);
      expect(isRetryableUploadError(api(409, "IMAGE_LIMIT_REACHED"))).toBe(false);
    });
  });
});
