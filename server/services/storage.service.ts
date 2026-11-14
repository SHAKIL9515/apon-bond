import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { Request } from "express";
import sharp from "sharp";
import { env } from "../config/env.js";

export type AllowedMimeType = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
export type AllowedExtension = "jpg" | "jpeg" | "png" | "webp" | "pdf";

export const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB (15,728,640 bytes)
export const MAX_PROFILE_PHOTO_BYTES = MAX_IMAGE_UPLOAD_BYTES; // 15 MB
export const MAX_SERVICE_IMAGE_BYTES = MAX_IMAGE_UPLOAD_BYTES; // 15 MB
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_MULTIPART_IMAGE_PAYLOAD_BYTES = 18 * 1024 * 1024; // 18 MB payload ceiling for multipart parsing

export const MAX_SAFE_IMAGE_DIMENSION = 16384; // 16K max dimension protection
export const MAX_SAFE_IMAGE_PIXELS = 268402689; // Decompression bomb defense (~268 megapixels)

export interface ImageOptimizationProfile {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  alphaQuality?: number;
}

export const OPTIMIZATION_PROFILES = {
  SERVICE: {
    maxWidth: 1920,
    maxHeight: 1080,
    quality: 84,
    alphaQuality: 85,
  },
  CATEGORY: {
    maxWidth: 1200,
    maxHeight: 800,
    quality: 82,
    alphaQuality: 85,
  },
  PROFILE: {
    maxWidth: 600,
    maxHeight: 600,
    quality: 82,
    alphaQuality: 85,
  },
} as const;

export interface OptimizedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  format: "webp";
  sizeBytes: number;
  hasAlpha: boolean;
}

/**
 * Optimizes an uploaded image buffer:
 * - Detects and corrects EXIF orientation (.rotate())
 * - Constrains dimensions to profile max without enlargement (never upscales)
 * - Preserves aspect ratio (fit: "inside")
 * - Preserves transparency for PNG/WebP (WebP with alphaQuality: 85)
 * - Converts to optimized WebP
 * - Defends against decompression bombs and excessively large pixel dimensions
 */
export async function optimizeImageBuffer(
  buffer: Buffer,
  profile: ImageOptimizationProfile,
): Promise<OptimizedImageResult> {
  try {
    const instance = sharp(buffer, {
      failOn: "error",
      limitInputPixels: MAX_SAFE_IMAGE_PIXELS,
    });

    const meta = await instance.metadata();
    if (!meta.width || !meta.height || !meta.format) {
      throw new Error("Unable to parse image dimensions. Image file may be corrupt.");
    }

    if (meta.width > MAX_SAFE_IMAGE_DIMENSION || meta.height > MAX_SAFE_IMAGE_DIMENSION) {
      throw new Error(`Image dimensions (${meta.width}x${meta.height}) exceed safe limit of ${MAX_SAFE_IMAGE_DIMENSION}px.`);
    }

    const { data, info } = await instance
      .rotate() // Automatically correct EXIF orientation
      .resize({
        width: profile.maxWidth,
        height: profile.maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: profile.quality,
        alphaQuality: profile.alphaQuality ?? 85,
        effort: 4,
      })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      width: info.width,
      height: info.height,
      format: "webp",
      sizeBytes: data.length,
      hasAlpha: !info.channels || info.channels === 4,
    };
  } catch (error: any) {
    throw new Error(`Image optimization error: ${error.message}`);
  }
}

export interface DetectedFileType {
  mime: AllowedMimeType;
  ext: AllowedExtension;
}

export interface ParsedMultipartFile {
  fieldname: string;
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface ParsedMultipartBody {
  fields: Record<string, string>;
  files: ParsedMultipartFile[];
}

export interface SavedDocumentRecord {
  storageKey: string;
  storagePath: string;
  filename: string;
  originalName: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
}

/**
 * Inspects buffer magic bytes (file signature) to detect actual file type.
 * Never trusts user-supplied extensions or client-declared Content-Type.
 */
export function detectMagicBytes(buffer: Buffer): DetectedFileType | null {
  if (!buffer || buffer.length < 4) {
    return null;
  }

  // 1. PDF Magic Bytes: %PDF- (0x25, 0x50, 0x44, 0x46)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return { mime: "application/pdf", ext: "pdf" };
  }

  // 2. PNG Magic Bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // 3. JPEG / JPG Magic Bytes: FF D8 FF
  if (
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // Explicitly check for WebP and GIF to reject them for nurse documents
  // WebP: RIFF .... WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return null;
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38
  ) {
    return null;
  }

  return null;
}

/**
 * Validates document buffer against category constraints, size limits, and magic bytes.
 */
export function validateDocumentFile(
  buffer: Buffer,
  category: string,
  originalFilename: string,
): { valid: true; fileType: DetectedFileType } | { valid: false; error: string } {
  const isProfilePhoto = category === "PROFILE_PHOTO";
  const maxBytes = isProfilePhoto ? MAX_PROFILE_PHOTO_BYTES : MAX_DOCUMENT_BYTES;

  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  if (buffer.length > maxBytes) {
    const limitMB = isProfilePhoto ? "15 MB" : "5 MB";
    const extraMsg = isProfilePhoto ? " Maximum image size is 15 MB." : "";
    return {
      valid: false,
      error: `File size (${(buffer.length / (1024 * 1024)).toFixed(2)} MB) exceeds the maximum allowed limit of ${limitMB}.${extraMsg}`,
    };
  }

  const detected = detectMagicBytes(buffer);
  if (!detected) {
    return {
      valid: false,
      error: "Unsupported or corrupt file format. Only authentic JPG, JPEG, PNG, and PDF files are accepted. WebP, GIF, and other formats are strictly prohibited.",
    };
  }

  if (isProfilePhoto && detected.mime === "application/pdf") {
    return {
      valid: false,
      error: "Profile photo must be an image (JPG, JPEG, or PNG). PDF files are not allowed for profile photos.",
    };
  }

  return { valid: true, fileType: detected };
}

/**
 * Securely stores an uploaded document in the private storage directory.
 * Path: <STORAGE_ROOT>/nurse-documents/<nurseProfileId>/<doc_uuid>.<ext>
 * Defends against path traversal attacks.
 */
export async function saveDocumentToPrivateStorage(
  nurseProfileId: string,
  buffer: Buffer,
  category: string,
  originalName: string,
): Promise<SavedDocumentRecord> {
  const validation = validateDocumentFile(buffer, category, originalName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const isProfilePhoto = category === "PROFILE_PHOTO";
  let finalBuffer = buffer;
  let ext: AllowedExtension = validation.fileType.ext;
  let mime: AllowedMimeType = validation.fileType.mime;

  // Automatically optimize image if PROFILE_PHOTO. Non-image documents (PDFs, etc.) are never processed through Sharp.
  if (isProfilePhoto) {
    const optimized = await optimizeImageBuffer(buffer, OPTIMIZATION_PROFILES.PROFILE);
    finalBuffer = optimized.buffer;
    ext = "webp";
    mime = "image/webp";
  }

  // Sanitize nurseProfileId: alphanumeric, underscores, hyphens only
  const safeProfileId = nurseProfileId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeProfileId || safeProfileId !== nurseProfileId) {
    throw new Error("Invalid nurse profile identifier.");
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, "nurse-documents");
  const targetDir = path.resolve(storageBase, safeProfileId);

  // Path traversal guard
  const relativeFromBase = path.relative(storageBase, targetDir);
  if (relativeFromBase.startsWith("..") || path.isAbsolute(relativeFromBase)) {
    throw new Error("Access denied: Invalid directory path traversal.");
  }

  await fs.promises.mkdir(targetDir, { recursive: true });

  const docUuid = crypto.randomUUID();
  const filename = `doc_${docUuid}.${ext}`;
  const targetPath = path.resolve(targetDir, filename);

  // Second path traversal guard on filename
  const relativeFile = path.relative(targetDir, targetPath);
  if (relativeFile.startsWith("..") || path.isAbsolute(relativeFile)) {
    throw new Error("Access denied: Invalid file path traversal.");
  }

  // Atomic file write via temporary file
  const tmpPath = path.resolve(targetDir, `.tmp_doc_${docUuid}_${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(tmpPath, finalBuffer);
    const stat = await fs.promises.stat(tmpPath);
    if (stat.size === 0) {
      throw new Error("Saved document file is empty.");
    }
    await fs.promises.rename(tmpPath, targetPath);
  } catch (writeErr: any) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw new Error(`Failed to save document: ${writeErr.message}`);
  }

  // Storage key relative to storage root
  const storageKey = `nurse-documents/${safeProfileId}/${filename}`;

  return {
    storageKey,
    storagePath: targetPath,
    filename,
    originalName: sanitizeOriginalName(originalName),
    mimeType: mime,
    fileSizeBytes: finalBuffer.length,
  };
}

/**
 * Resolves absolute path from storage key with traversal protection.
 */
export function resolveDocumentPath(storageKey: string): string {
  const storageBase = path.resolve(env.STORAGE_ROOT);
  const resolved = path.resolve(storageBase, storageKey);

  const relative = path.relative(storageBase, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Access denied: Path traversal detected.");
  }

  return resolved;
}

/**
 * Safely removes a file from storage.
 */
export async function deleteDocumentFile(storageKey: string): Promise<boolean> {
  try {
    const filePath = resolveDocumentPath(storageKey);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Strips dangerous characters from user-provided original filenames for safe metadata display.
 */
export function sanitizeOriginalName(name: string): string {
  const base = path.basename(name || "document");
  return base.replace(/[^a-zA-Z0-9._\- ()]/g, "_").slice(0, 150) || "document";
}

/**
 * Zero-dependency streaming multipart/form-data parser for Node.js requests.
 * Safely parses fields and file buffers without external packages.
 */
export async function parseMultipartRequest(
  req: Request,
  maxTotalBytes = MAX_MULTIPART_IMAGE_PAYLOAD_BYTES, // 18 MB total payload ceiling
): Promise<ParsedMultipartBody> {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return reject(new Error("Request Content-Type must be multipart/form-data."));
    }

    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!boundaryMatch) {
      return reject(new Error("Missing boundary in multipart/form-data header."));
    }

    const boundaryStr = (boundaryMatch[1] || boundaryMatch[2]).trim();
    const boundary = Buffer.from(`--${boundaryStr}`);
    const endBoundary = Buffer.from(`--${boundaryStr}--`);

    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > maxTotalBytes) {
        req.destroy(new Error(`Payload exceeds maximum upload size of ${maxTotalBytes / (1024 * 1024)} MB.`));
      } else {
        chunks.push(chunk);
      }
    });

    req.on("error", (err) => {
      reject(err);
    });

    req.on("end", () => {
      try {
        const bodyBuffer = Buffer.concat(chunks);
        const result: ParsedMultipartBody = {
          fields: {},
          files: [],
        };

        // Split body by boundary
        let start = 0;
        while (start < bodyBuffer.length) {
          const boundaryIndex = bodyBuffer.indexOf(boundary, start);
          if (boundaryIndex === -1) break;

          const nextBoundaryIndex = bodyBuffer.indexOf(boundary, boundaryIndex + boundary.length);
          const partEnd = nextBoundaryIndex !== -1 ? nextBoundaryIndex : bodyBuffer.length;

          const partBuffer = bodyBuffer.slice(boundaryIndex + boundary.length, partEnd);
          start = nextBoundaryIndex !== -1 ? nextBoundaryIndex : bodyBuffer.length;

          // Check if this is the closing boundary
          if (partBuffer.length >= 2 && partBuffer[0] === 0x2d && partBuffer[1] === 0x2d) {
            break;
          }

          // Part headers are separated from body by \r\n\r\n
          const headerEndIndex = partBuffer.indexOf("\r\n\r\n");
          if (headerEndIndex === -1) continue;

          // Header string starts after leading \r\n
          let headerStart = 0;
          if (partBuffer[0] === 0x0d && partBuffer[1] === 0x0a) {
            headerStart = 2;
          }

          const headerText = partBuffer.slice(headerStart, headerEndIndex).toString("utf-8");
          const bodyStart = headerEndIndex + 4;

          // Body ends before trailing \r\n
          let bodyEnd = partBuffer.length;
          if (partBuffer.length >= 2 && partBuffer[partBuffer.length - 2] === 0x0d && partBuffer[partBuffer.length - 1] === 0x0a) {
            bodyEnd = partBuffer.length - 2;
          }

          const dataBuffer = partBuffer.slice(bodyStart, bodyEnd);

          // Parse Content-Disposition
          const dispositionMatch = headerText.match(/Content-Disposition:\s*form-data;\s*name="([^"]+)"(?:;\s*filename="([^"]*)")?/i);
          if (!dispositionMatch) continue;

          const fieldname = dispositionMatch[1];
          const filename = dispositionMatch[2];

          if (filename !== undefined) {
            // It's a file
            const mimeMatch = headerText.match(/Content-Type:\s*([^\r\n;]+)/i);
            const mimetype = mimeMatch ? mimeMatch[1].trim() : "application/octet-stream";

            result.files.push({
              fieldname,
              originalname: filename,
              mimetype,
              size: dataBuffer.length,
              buffer: dataBuffer,
            });
          } else {
            // It's a form field
            result.fields[fieldname] = dataBuffer.toString("utf-8");
          }
        }

        resolve(result);
      } catch (err: any) {
        reject(new Error(`Failed to parse multipart form data: ${err.message}`));
      }
    });
  });
}

/**
 * Detects magic bytes for profile pictures: JPEG, PNG, and WebP.
 */
export function detectAvatarMagicBytes(buffer: Buffer): DetectedFileType | null {
  if (!buffer || buffer.length < 4) return null;

  // 1. PNG
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // 2. JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // 3. WebP: RIFF .... WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

/**
 * Validates a client profile picture:
 * - Allowed types: JPEG, PNG, WebP only.
 * - Maximum size: 15 MB.
 */
export function validateClientProfilePicture(
  buffer: Buffer,
): { valid: true; fileType: DetectedFileType } | { valid: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Uploaded image file is empty." };
  }

  if (buffer.length > MAX_PROFILE_PHOTO_BYTES) {
    return {
      valid: false,
      error: `File size (${(buffer.length / (1024 * 1024)).toFixed(2)} MB) exceeds the maximum allowed limit of 15 MB. Maximum image size is 15 MB.`,
    };
  }

  const detected = detectAvatarMagicBytes(buffer);
  if (!detected || (detected.mime !== "image/jpeg" && detected.mime !== "image/png" && detected.mime !== "image/webp")) {
    return {
      valid: false,
      error: "Unsupported file format. Only JPEG, PNG, and WebP image files are accepted.",
    };
  }

  return { valid: true, fileType: detected };
}

export interface SavedClientAvatar {
  storageKey: string;
  storagePath: string;
  publicUrl: string;
  filename: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
}

/**
 * Securely stores a client profile picture in the storage directory.
 * Path: <STORAGE_ROOT>/client-avatars/<safeUserId>/<avatar_uuid>.<ext>
 * Defends against path traversal attacks.
 */
export async function saveClientProfilePicture(
  userId: string,
  buffer: Buffer,
): Promise<SavedClientAvatar> {
  const validation = validateClientProfilePicture(buffer);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    throw new Error("Invalid client identifier.");
  }

  // Optimize with Sharp (PROFILE profile: max 600x600, quality 82, auto EXIF rotate, preserve aspect ratio)
  const optimized = await optimizeImageBuffer(buffer, OPTIMIZATION_PROFILES.PROFILE);

  const storageBase = path.resolve(env.STORAGE_ROOT, "client-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);

  // Path traversal guard on directory
  const relativeFromBase = path.relative(storageBase, targetDir);
  if (relativeFromBase.startsWith("..") || path.isAbsolute(relativeFromBase)) {
    throw new Error("Access denied: Invalid directory path traversal.");
  }

  await fs.promises.mkdir(targetDir, { recursive: true });

  const avatarUuid = crypto.randomUUID();
  const filename = `avatar_${avatarUuid}.webp`;
  const targetPath = path.resolve(targetDir, filename);

  // Path traversal guard on file
  const relativeFile = path.relative(targetDir, targetPath);
  if (relativeFile.startsWith("..") || path.isAbsolute(relativeFile)) {
    throw new Error("Access denied: Invalid file path traversal.");
  }

  // Atomic file write via temporary file
  const tmpPath = path.resolve(targetDir, `.tmp_avatar_${avatarUuid}_${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(tmpPath, optimized.buffer);
    const stat = await fs.promises.stat(tmpPath);
    if (stat.size === 0) {
      throw new Error("Optimized avatar file is empty.");
    }
    await fs.promises.rename(tmpPath, targetPath);
  } catch (writeErr: any) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw new Error(`Failed to save avatar: ${writeErr.message}`);
  }

  // Safe replacement: Clean up older avatars for this client only AFTER successful save
  try {
    const existingFiles = await fs.promises.readdir(targetDir);
    for (const f of existingFiles) {
      if (f.startsWith("avatar_") && f !== filename) {
        await fs.promises.unlink(path.resolve(targetDir, f)).catch(() => {});
      }
    }
  } catch {}

  const storageKey = `client-avatars/${safeUserId}/${filename}`;
  const publicUrl = `/api/client/avatar/${safeUserId}/${filename}`;

  return {
    storageKey,
    storagePath: targetPath,
    publicUrl,
    filename,
    mimeType: "image/webp",
    fileSizeBytes: optimized.sizeBytes,
  };
}

/**
 * Safely deletes a client profile picture from storage.
 */
export async function deleteClientProfilePicture(userId: string): Promise<boolean> {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    return false;
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, "client-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);

  const relativeFromBase = path.relative(storageBase, targetDir);
  if (relativeFromBase.startsWith("..") || path.isAbsolute(relativeFromBase)) {
    return false;
  }

  try {
    if (fs.existsSync(targetDir)) {
      const files = await fs.promises.readdir(targetDir);
      for (const f of files) {
        if (f.startsWith("avatar_")) {
          await fs.promises.unlink(path.resolve(targetDir, f)).catch(() => {});
        }
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolves the absolute path for a client avatar with path traversal defense.
 */
export function resolveClientAvatarPath(userId: string, filename: string): { filePath: string; mimeType: AllowedMimeType } {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    throw new Error("Invalid client identifier.");
  }

  // Filename must match avatar_<uuid>.<ext>
  if (!/^avatar_[a-zA-Z0-9-]+\.(jpe?g|png|webp)$/i.test(filename)) {
    throw new Error("Invalid avatar filename format.");
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, "client-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);
  const resolved = path.resolve(targetDir, filename);

  const relative = path.relative(targetDir, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Access denied: Path traversal detected.");
  }

  const ext = path.extname(filename).toLowerCase().replace(".", "");
  const mimeType: AllowedMimeType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

  return { filePath: resolved, mimeType };
}

// ============================================================================
// Employee Avatar Storage Management
// Storage root: <STORAGE_ROOT>/employee-avatars/<safeUserId>/
// ============================================================================

export interface SavedEmployeeAvatar {
  storageKey: string;
  storagePath: string;
  publicUrl: string;
  filename: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
}

/**
 * Securely stores an employee profile picture in the storage directory.
 * Path: <STORAGE_ROOT>/employee-avatars/<safeUserId>/<avatar_uuid>.webp
 * Defends against path traversal attacks.
 */
export async function saveEmployeeProfilePicture(
  userId: string,
  buffer: Buffer,
): Promise<SavedEmployeeAvatar> {
  const validation = validateClientProfilePicture(buffer);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    throw new Error("Invalid employee identifier.");
  }

  // Optimize with Sharp (PROFILE profile: max 600x600, quality 82, auto EXIF rotate, preserve aspect ratio)
  const optimized = await optimizeImageBuffer(buffer, OPTIMIZATION_PROFILES.PROFILE);

  const storageBase = path.resolve(env.STORAGE_ROOT, "employee-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);

  // Path traversal guard on directory
  const relativeFromBase = path.relative(storageBase, targetDir);
  if (relativeFromBase.startsWith("..") || path.isAbsolute(relativeFromBase)) {
    throw new Error("Access denied: Invalid directory path traversal.");
  }

  await fs.promises.mkdir(targetDir, { recursive: true });

  const avatarUuid = crypto.randomUUID();
  const filename = `avatar_${avatarUuid}.webp`;
  const targetPath = path.resolve(targetDir, filename);

  // Path traversal guard on file
  const relativeFile = path.relative(targetDir, targetPath);
  if (relativeFile.startsWith("..") || path.isAbsolute(relativeFile)) {
    throw new Error("Access denied: Invalid file path traversal.");
  }

  // Atomic file write via temporary file
  const tmpPath = path.resolve(targetDir, `.tmp_avatar_${avatarUuid}_${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(tmpPath, optimized.buffer);
    const stat = await fs.promises.stat(tmpPath);
    if (stat.size === 0) {
      throw new Error("Optimized avatar file is empty.");
    }
    await fs.promises.rename(tmpPath, targetPath);
  } catch (writeErr: any) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw new Error(`Failed to save avatar: ${writeErr.message}`);
  }

  const storageKey = `employee-avatars/${safeUserId}/${filename}`;
  const publicUrl = `/api/employee/avatar/${safeUserId}/${filename}`;

  return {
    storageKey,
    storagePath: targetPath,
    publicUrl,
    filename,
    mimeType: "image/webp",
    fileSizeBytes: optimized.sizeBytes,
  };
}

/**
 * Cleans up old employee avatars after a successful database update,
 * retaining only the currently active avatar.
 */
export async function cleanupOldEmployeeAvatars(userId: string, currentFilename: string): Promise<void> {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) return;

  const storageBase = path.resolve(env.STORAGE_ROOT, "employee-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);
  try {
    if (fs.existsSync(targetDir)) {
      const files = await fs.promises.readdir(targetDir);
      for (const f of files) {
        if (f.startsWith("avatar_") && f !== currentFilename) {
          await fs.promises.unlink(path.resolve(targetDir, f)).catch(() => {});
        }
      }
    }
  } catch {}
}

/**
 * Safely deletes an employee profile picture from storage.
 */
export async function deleteEmployeeProfilePicture(userId: string): Promise<boolean> {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    return false;
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, "employee-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);

  const relativeFromBase = path.relative(storageBase, targetDir);
  if (relativeFromBase.startsWith("..") || path.isAbsolute(relativeFromBase)) {
    return false;
  }

  try {
    if (fs.existsSync(targetDir)) {
      const files = await fs.promises.readdir(targetDir);
      for (const f of files) {
        if (f.startsWith("avatar_")) {
          await fs.promises.unlink(path.resolve(targetDir, f)).catch(() => {});
        }
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolves the absolute path for an employee avatar with path traversal defense.
 */
export function resolveEmployeeAvatarPath(userId: string, filename: string): { filePath: string; mimeType: AllowedMimeType } {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeUserId || safeUserId !== userId) {
    throw new Error("Invalid employee identifier.");
  }

  // Filename must match avatar_<uuid>.<ext>
  if (!/^avatar_[a-zA-Z0-9-]+\.(jpe?g|png|webp)$/i.test(filename)) {
    throw new Error("Invalid avatar filename format.");
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, "employee-avatars");
  const targetDir = path.resolve(storageBase, safeUserId);
  const resolved = path.resolve(targetDir, filename);

  const relative = path.relative(targetDir, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Access denied: Path traversal detected.");
  }

  const ext = path.extname(filename).toLowerCase().replace(".", "");
  const mimeType: AllowedMimeType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

  return { filePath: resolved, mimeType };
}

// ============================================================================
// Service & Category Image Storage Management
// ============================================================================

export interface SavedServiceImage {
  storageKey: string;
  storagePath: string;
  publicUrl: string;
  filename: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
}

/**
 * Validates a service or category image file:
 * - Allowed types: JPG, JPEG, PNG, WebP only.
 * - Maximum size: 15 MB.
 * - Validates magic bytes.
 */
export function validateServiceImage(
  buffer: Buffer,
): { valid: true; fileType: DetectedFileType } | { valid: false; error: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Uploaded image file is empty." };
  }

  if (buffer.length > MAX_SERVICE_IMAGE_BYTES) {
    return {
      valid: false,
      error: `File size (${(buffer.length / (1024 * 1024)).toFixed(2)} MB) exceeds the maximum allowed limit of 15 MB. Maximum image size is 15 MB.`,
    };
  }

  const detected = detectAvatarMagicBytes(buffer);
  if (!detected || (detected.mime !== "image/jpeg" && detected.mime !== "image/png" && detected.mime !== "image/webp")) {
    return {
      valid: false,
      error: "Unsupported file format. Only JPG, JPEG, PNG, and WebP image files are accepted.",
    };
  }

  return { valid: true, fileType: detected };
}

/**
 * Securely saves a service or category image to storage.
 * Subfolder: <STORAGE_ROOT>/services/ or <STORAGE_ROOT>/categories/
 * Strict path traversal defenses.
 */
export async function saveServiceImage(
  buffer: Buffer,
  categoryOrService: "services" | "categories",
): Promise<SavedServiceImage> {
  const validation = validateServiceImage(buffer);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  if (categoryOrService !== "services" && categoryOrService !== "categories") {
    throw new Error("Invalid image destination type.");
  }

  const profile =
    categoryOrService === "services"
      ? OPTIMIZATION_PROFILES.SERVICE
      : OPTIMIZATION_PROFILES.CATEGORY;

  // Process & optimize using Sharp (Services: 1920x1080 Q84; Categories: 1200x800 Q82; alpha Q85)
  const optimized = await optimizeImageBuffer(buffer, profile);

  const storageBase = path.resolve(env.STORAGE_ROOT, categoryOrService);
  await fs.promises.mkdir(storageBase, { recursive: true });

  const prefix = categoryOrService === "services" ? "srv" : "cat";
  const uuid = crypto.randomUUID();
  const filename = `${prefix}_${uuid}.webp`;
  const targetPath = path.resolve(storageBase, filename);

  // Path traversal guard
  const rel = path.relative(storageBase, targetPath);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Access denied: Invalid file path traversal.");
  }

  // Atomic file write via temporary file
  const tmpPath = path.resolve(storageBase, `.tmp_${prefix}_${uuid}_${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(tmpPath, optimized.buffer);
    const stat = await fs.promises.stat(tmpPath);
    if (stat.size === 0) {
      throw new Error("Optimized image file is empty.");
    }
    await fs.promises.rename(tmpPath, targetPath);
  } catch (writeErr: any) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw new Error(`Failed to save image: ${writeErr.message}`);
  }

  const storageKey = `${categoryOrService}/${filename}`;
  const publicUrl = `/api/uploads/${categoryOrService}/${filename}`;

  return {
    storageKey,
    storagePath: targetPath,
    publicUrl,
    filename,
    mimeType: "image/webp",
    fileSizeBytes: optimized.sizeBytes,
  };
}

/**
 * Resolves the absolute path for a public uploaded service or category image.
 * Defends against path traversal attacks and validates filenames.
 */
export function resolvePublicImagePath(
  categoryOrService: string,
  filename: string,
): { filePath: string; mimeType: AllowedMimeType } {
  if (categoryOrService !== "services" && categoryOrService !== "categories") {
    throw new Error("Invalid resource category.");
  }

  if (!/^(srv|cat)_[a-zA-Z0-9-]+\.(jpe?g|png|webp)$/i.test(filename)) {
    throw new Error("Invalid image filename format.");
  }

  const storageBase = path.resolve(env.STORAGE_ROOT, categoryOrService);
  const resolved = path.resolve(storageBase, filename);

  const relative = path.relative(storageBase, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Access denied: Path traversal detected.");
  }

  const ext = path.extname(filename).toLowerCase().replace(".", "");
  const mimeType: AllowedMimeType =
    ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

  return { filePath: resolved, mimeType };
}

/**
 * Safely removes an unreferenced uploaded file from storage.
 * Never deletes files that are:
 * 1. External URLs or bundled assets (e.g. /images/nursing.jpg).
 * 2. Still referenced by any other service or category record.
 */
export async function safeDeleteUploadedImage(
  imageUrl: string | null | undefined,
  isReferencedCheck: () => Promise<boolean>,
): Promise<boolean> {
  if (!imageUrl || typeof imageUrl !== "string") return false;

  const match = imageUrl.match(/^\/api\/uploads\/(services|categories)\/((?:srv|cat)_[a-zA-Z0-9-]+\.(?:jpe?g|png|webp))$/i);
  if (!match) {
    // External URL or static asset (e.g. /images/nursing.jpg) -> do not delete
    return false;
  }

  const categoryOrService = match[1];
  const filename = match[2];

  // Strictly verify if another entity is still using this image
  const isReferenced = await isReferencedCheck();
  if (isReferenced) {
    return false;
  }

  try {
    const { filePath } = resolvePublicImagePath(categoryOrService, filename);
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
