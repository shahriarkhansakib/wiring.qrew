import {
  ImageUploadDtoSchema,
  ProductImageDtoSchema,
  ProductImageListDtoSchema,
  type ConfirmImageRequest,
  type CreateImageUploadRequest,
  type ReorderImagesRequest,
  type UpdateImageRequest,
} from "@/contracts";
import { apiFetch, apiUploadPresigned } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function imagesBase(tenantId: string, officeId: string, productId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/commerce/products/${enc(productId)}/images`;
}

/** Product images (Qrew#55): upload-url, direct PUT to object storage, confirm, reorder, edit, delete. */
export const commerceProductImagesApi = {
  requestImageUpload(
    tenantId: string,
    officeId: string,
    productId: string,
    body: CreateImageUploadRequest
  ) {
    return apiFetch(`${imagesBase(tenantId, officeId, productId)}/upload-url`, {
      method: "POST",
      body,
      schema: ImageUploadDtoSchema,
    });
  },
  /** The cross-origin PUT to the presigned URL; not a Qrew API call. */
  putImageFile(uploadUrl: string, file: Blob) {
    return apiUploadPresigned(uploadUrl, file, { "Content-Type": file.type });
  },
  confirmImage(tenantId: string, officeId: string, productId: string, body: ConfirmImageRequest) {
    return apiFetch(imagesBase(tenantId, officeId, productId), {
      method: "POST",
      body,
      schema: ProductImageDtoSchema,
    });
  },
  reorderImages(
    tenantId: string,
    officeId: string,
    productId: string,
    body: ReorderImagesRequest
  ) {
    return apiFetch(`${imagesBase(tenantId, officeId, productId)}/order`, {
      method: "PATCH",
      body,
      schema: ProductImageListDtoSchema,
    });
  },
  updateImage(
    tenantId: string,
    officeId: string,
    productId: string,
    imageId: string,
    body: UpdateImageRequest
  ) {
    return apiFetch(`${imagesBase(tenantId, officeId, productId)}/${enc(imageId)}`, {
      method: "PATCH",
      body,
      schema: ProductImageDtoSchema,
    });
  },
  deleteImage(tenantId: string, officeId: string, productId: string, imageId: string) {
    return apiFetch(`${imagesBase(tenantId, officeId, productId)}/${enc(imageId)}`, {
      method: "DELETE",
      schema: null,
    });
  },
};
