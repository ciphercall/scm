/** Allowed MIME types for product-request line photos. */
export const PRODUCT_REQUEST_IMAGE_ACCEPT =
  ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export const PRODUCT_REQUEST_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const PRODUCT_REQUEST_MAX_IMAGES = 2;
export const PRODUCT_REQUEST_MAX_EDGE = 1600;
export const PRODUCT_REQUEST_JPEG_QUALITY = 0.82;
export const PRODUCT_REQUEST_MAX_PREPARED_BYTES = 5 * 1024 * 1024;

/**
 * @param {File} file
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export function validateProductRequestImageFile(file) {
  if (!file) {
    return { ok: false, message: "No image file selected." };
  }

  const mime = (file.type || "").toLowerCase();
  if (!PRODUCT_REQUEST_IMAGE_MIMES.has(mime)) {
    return {
      ok: false,
      message: "Only JPEG, PNG, or WebP images are allowed.",
    };
  }

  return { ok: true };
}

/**
 * Resize/compress a product-request image for upload (max edge 1600px, JPEG ~0.82).
 * Server still converts to 400×400 WebP; this cuts wire size and timeouts.
 *
 * @param {File} file
 * @returns {Promise<File>}
 */
export async function prepareProductRequestImage(file) {
  const validation = validateProductRequestImageFile(file);
  if (!validation.ok) {
    throw new Error(validation.message);
  }

  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    const maxEdge = PRODUCT_REQUEST_MAX_EDGE;
    const scale =
      Math.max(width, height) > maxEdge
        ? maxEdge / Math.max(width, height)
        : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to prepare image for upload.");
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error("Unable to compress image for upload."));
          }
        },
        "image/jpeg",
        PRODUCT_REQUEST_JPEG_QUALITY,
      );
    });

    if (blob.size > PRODUCT_REQUEST_MAX_PREPARED_BYTES) {
      throw new Error(
        "Image is still too large after compression (max 5 MB). Try a smaller photo.",
      );
    }

    const baseName = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close?.();
  }
}
