import { isApiError } from "@/api";
import {
  MAX_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  type ProductDto,
  type ProductImageDto,
  type ProductVariantDto,
} from "@/contracts";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_IMAGE_TYPES.join(",");
export const MAX_IMAGE_MB = MAX_IMAGE_BYTES / (1024 * 1024);

/** Checks a file before any request is made: type (jpeg, png, webp) and size (at most 5 MB). */
export function validateImageFile(file: Pick<File, "name" | "type" | "size">): string | null {
  if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return `${file.name}: choose a JPEG, PNG or WebP image.`;
  }
  if (file.size <= 0) return `${file.name}: the file is empty.`;
  if (file.size > MAX_IMAGE_BYTES) {
    return `${file.name}: images can be at most ${MAX_IMAGE_MB} MB.`;
  }
  return null;
}

export interface FilePlan {
  readonly accepted: File[];
  readonly rejected: string[];
}

/** Splits a selection into files to upload and messages for the rest, respecting the 20 image limit. */
export function planUploads(files: readonly File[], existingCount: number): FilePlan {
  const accepted: File[] = [];
  const rejected: string[] = [];
  let room = Math.max(0, MAX_PRODUCT_IMAGES - existingCount);
  for (const file of files) {
    const problem = validateImageFile(file);
    if (problem) {
      rejected.push(problem);
    } else if (room <= 0) {
      rejected.push(`${file.name}: a product can have at most ${MAX_PRODUCT_IMAGES} images.`);
    } else {
      accepted.push(file);
      room -= 1;
    }
  }
  return { accepted, rejected };
}

/** The image ids after moving one image, or `null` when the move changes nothing. */
export function moveImageId(ids: readonly string[], from: number, to: number): string[] | null {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return null;
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

export function sortedImages(images: readonly ProductImageDto[]): ProductImageDto[] {
  return [...images].sort((a, b) => a.position - b.position);
}

/** The thumbnail of a product: its first image, whichever variant it belongs to. */
export function firstImageUrl(product: Pick<ProductDto, "images">): string | null {
  return sortedImages(product.images)[0]?.url ?? null;
}

/**
 * The thumbnail for an order line. Order items carry no product id, so the line's product name is
 * matched against the loaded products. Only an unambiguous match counts: with no product or more
 * than one product of that name, the placeholder shows rather than a guess.
 */
export function imageUrlForProductName(
  products: readonly Pick<ProductDto, "name" | "images">[],
  productName: string
): string | null {
  const matches = products.filter((product) => product.name === productName);
  return matches.length === 1 ? firstImageUrl(matches[0]!) : null;
}

export function variantLabel(variant: Pick<ProductVariantDto, "sku" | "options">): string {
  const options = Object.values(variant.options).filter(Boolean).join(" / ");
  return options ? `${variant.sku} (${options})` : variant.sku;
}

const IMAGE_ERROR_MESSAGES: Record<string, string> = {
  IMAGES_NOT_CONFIGURED: "Image storage is not set up for this workspace yet.",
  IMAGE_LIMIT_REACHED: `A product can have at most ${MAX_PRODUCT_IMAGES} images.`,
  IMAGE_ALREADY_ADDED: "This upload was already added.",
  IMAGE_NOT_UPLOADED: "The file did not reach storage. Try again.",
  IMAGE_MISMATCH: "The uploaded file has the wrong type or size. Choose another file.",
  IMAGE_KEY_INVALID: "The upload does not belong to this product. Try again.",
  IMAGE_ORDER_INVALID: "The image order is out of date. The list was refreshed.",
  IMAGE_NOT_FOUND: "The image was already removed. The list was refreshed.",
  VARIANT_NOT_FOUND: "That variant no longer exists.",
  RECORD_ARCHIVED: "Archived products and variants cannot be changed.",
  PRODUCT_NOT_FOUND: "This product no longer exists.",
};

/** A short, user-facing sentence for a failed image call. */
export function imageErrorMessage(error: unknown, fallback: string): string {
  if (!isApiError(error)) return fallback;
  if (error.status === 403 && error.code === "FORBIDDEN") {
    return "You do not have permission to change product images.";
  }
  // The storage host refuses an expired or mismatched upload URL with a plain 403.
  if (error.status === 403) return "The upload link expired or was refused. Try again.";
  if (error.status === 0) return "Could not reach the server. Check your connection and try again.";
  return IMAGE_ERROR_MESSAGES[error.code] ?? error.message ?? fallback;
}

/** An upload failed in a way another attempt can fix (network, expired URL, storage hiccup). */
export function isRetryableUploadError(error: unknown): boolean {
  if (!isApiError(error)) return true;
  return !["IMAGES_NOT_CONFIGURED", "IMAGE_LIMIT_REACHED", "RECORD_ARCHIVED", "PRODUCT_NOT_FOUND"].includes(
    error.code
  );
}
