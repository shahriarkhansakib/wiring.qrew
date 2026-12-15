import {
  MAX_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  type ImageContentType,
  type ProductDetailDto,
  type ProductImageDto,
} from "@/contracts";
import { currentMockControls } from "./inject";

/** What the mock object storage knows about one key it issued an upload URL for. */
export interface MockImageObject {
  productId: string;
  contentType: ImageContentType;
  /** The size the caller announced; the PUT must match it exactly. */
  bytes: number;
  expiresAt: number;
  /** The uploaded file; `null` until the PUT arrives. */
  data: ArrayBuffer | null;
  /** The confirmed image row; `null` while the upload is not confirmed. */
  imageId: string | null;
}

export const MOCK_STORAGE_SEGMENT = "mock-storage";
export const UPLOAD_URL_TTL_MS = 5 * 60 * 1000;

const EXTENSIONS: Record<ImageContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function imagesConfigured(): boolean {
  return !currentMockControls().imagesOff;
}

/** Product images as Qrew returns them: ordered by `position`, empty without object storage. */
export function presentImages(product: Pick<ProductDetailDto, "images">): ProductImageDto[] {
  if (!imagesConfigured()) return [];
  return [...product.images].sort((a, b) => a.position - b.position);
}

export function presentProduct(product: ProductDetailDto): ProductDetailDto {
  return { ...product, images: presentImages(product) };
}

/** `tenants/{tenantId}/offices/{officeId}/products/{productId}/{id}.{ext}` as in Qrew. */
export function imageStorageKey(
  tenantId: string,
  officeId: string,
  productId: string,
  id: string,
  contentType: ImageContentType
): string {
  return `${keyPrefix(tenantId, officeId, productId)}${id}.${EXTENSIONS[contentType]}`;
}

export function keyPrefix(tenantId: string, officeId: string, productId: string): string {
  return `tenants/${tenantId}/offices/${officeId}/products/${productId}/`;
}

/** The content type a key was issued for, or `null` for a key of another product. */
export function contentTypeOfKey(key: string, prefix: string): ImageContentType | null {
  if (!key.startsWith(prefix)) return null;
  const ext = key.slice(prefix.length).split(".")[1];
  const found = (Object.entries(EXTENSIONS) as Array<[ImageContentType, string]>).find(
    ([, value]) => value === ext
  );
  return found ? found[0] : null;
}

export function publicImageUrl(origin: string, key: string): string {
  return `${origin}/${MOCK_STORAGE_SEGMENT}/${key}`;
}

export function isBelowImageLimit(count: number): boolean {
  return count < MAX_PRODUCT_IMAGES;
}

export function isAcceptableUpload(object: MockImageObject): boolean {
  return object.data !== null && object.data.byteLength > 0 && object.data.byteLength <= MAX_IMAGE_BYTES;
}
