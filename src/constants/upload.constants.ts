/**
 * Unified image upload constants for the Apon Bond platform.
 * Standard maximum image upload size is exactly 15 MB (15 * 1024 * 1024 = 15,728,640 bytes).
 */

export const MAX_IMAGE_FILE_MB = 15;
export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15,728,640 bytes

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
] as const;

export const MAX_IMAGE_SIZE_ERROR_MESSAGE_EN = "Maximum image size is 15 MB.";
export const MAX_IMAGE_SIZE_ERROR_MESSAGE_BN = "ছবির সর্বোচ্চ সাইজ ১৫ মেগাবাইট।";

export const MAX_DOCUMENT_FILE_MB = 5;
export const MAX_DOCUMENT_FILE_BYTES = 5 * 1024 * 1024; // 5,242,880 bytes (exact)
export const MAX_DOCUMENT_SIZE_ERROR_MESSAGE_EN = "Maximum document size is 5 MB.";
export const MAX_DOCUMENT_SIZE_ERROR_MESSAGE_BN = "নথির সর্বোচ্চ সাইজ ৫ মেগাবাইট।";
