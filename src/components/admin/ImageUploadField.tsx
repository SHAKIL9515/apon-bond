import React, { useEffect, useRef, useState } from "react";
import {
  uploadAdminServiceImage,
  deleteAdminServiceImage,
  uploadAdminCategoryImage,
  deleteAdminCategoryImage,
} from "../../services/adminServiceApi";
import { MAX_IMAGE_FILE_BYTES } from "../../constants/upload.constants";

export interface ImageUploadFieldProps {
  label: string;
  value?: string | null;
  onChange: (imageUrl: string | null) => void;
  type: "services" | "categories";
  entityId?: string; // Optional: if editing an existing entity
  lang: "en" | "bn";
  disabled?: boolean;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  value,
  onChange,
  type,
  entityId,
  lang,
  disabled = false,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Staged local file state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);

  // UI state
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Auto-dismiss success notification
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Clean up object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  // Handle local file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be re-selected if needed
    e.target.value = "";
    setErrorMessage(null);
    setSuccessMessage(null);

    // Validate size (15 MB ceiling)
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setErrorMessage(
        t(
          `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds 15 MB limit. Maximum image size is 15 MB.`,
          `ছবির আকার (${(file.size / (1024 * 1024)).toFixed(2)} MB) ১৫ মেগাবাইট সীমা অতিক্রম করেছে। ছবির সর্বোচ্চ সাইজ ১৫ মেগাবাইট।`,
        ),
      );
      return;
    }

    // Validate extension & declared mime
    const validMimes = ["image/jpeg", "image/png", "image/webp"];
    const ext = file.name.split(".").pop()?.toLowerCase();
    const validExts = ["jpg", "jpeg", "png", "webp"];

    if (!validMimes.includes(file.type.toLowerCase()) && (!ext || !validExts.includes(ext))) {
      setErrorMessage(
        t(
          "Unsupported format. Only JPG, JPEG, PNG, and WebP images are allowed.",
          "অসমর্থিত ফরম্যাট। শুধুমাত্র জেপিজি (JPG), পিএনজি (PNG) এবং ওয়েবপি (WebP) ছবি গ্রহণযোগ্য।",
        ),
      );
      return;
    }

    // Revoke previous local object URL
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }

    const preview = URL.createObjectURL(file);
    setSelectedFile(file);
    setLocalPreviewUrl(preview);
  };

  // Perform upload
  const handleUpload = async () => {
    if (!selectedFile) return;

    setUploading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      let res;
      if (type === "services") {
        res = await uploadAdminServiceImage(selectedFile, entityId);
      } else {
        res = await uploadAdminCategoryImage(selectedFile, entityId);
      }

      onChange(res.imageUrl);
      setSelectedFile(null);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl(null);
      }

      setSuccessMessage(
        t(
          "Image uploaded and applied successfully!",
          "ছবি সফলভাবে আপলোড ও যুক্ত করা হয়েছে!",
        ),
      );
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          t(
            "Failed to upload image. Please check format and try again.",
            "ছবি আপলোড করতে ব্যর্থ হয়েছে। ফরম্যাট যাচাই করে পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setUploading(false);
    }
  };

  // Cancel staged local file
  const handleCancelSelection = () => {
    setSelectedFile(null);
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    setErrorMessage(null);
  };

  // Remove existing image
  const handleRemove = async () => {
    if (
      !window.confirm(
        t(
          "Are you sure you want to remove this image?",
          "আপনি কি নিশ্চিত যে আপনি এই ছবিটি মুছে ফেলতে চান?",
        ),
      )
    ) {
      return;
    }

    setRemoving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      // If editing existing saved entity with an image, invoke delete endpoint
      if (entityId && value) {
        if (type === "services") {
          await deleteAdminServiceImage(entityId);
        } else {
          await deleteAdminCategoryImage(entityId);
        }
      }

      onChange(null);
      setSelectedFile(null);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl(null);
      }

      setSuccessMessage(
        t("Image removed successfully.", "ছবি সফলভাবে মুছে ফেলা হয়েছে।"),
      );
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          t("Failed to remove image. Please try again.", "ছবি মুছতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।"),
      );
    } finally {
      setRemoving(false);
    }
  };

  // Current display image: either staged local preview OR currently saved image URL
  const activeDisplayUrl = localPreviewUrl || value;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {/* Label and Info */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <label
          style={{
            display: "block",
            fontSize: "12px",
            fontWeight: 700,
            color: "#475569",
          }}
        >
          {label}
        </label>
        <span style={{ fontSize: "11px", color: "#64748b" }}>
          {t("JPG, PNG, WebP (Max 15 MB)", "জেপিজি, পিএনজি, ওয়েবপি (সর্বোচ্চ ১৫ এমবি)")}
        </span>
      </div>

      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        onChange={handleFileChange}
        disabled={disabled || uploading || removing}
      />

      {/* Error Notice */}
      {errorMessage && (
        <div
          style={{
            padding: "8px 12px",
            background: "#FEF2F2",
            border: "1px solid #FCA5A5",
            borderRadius: "6px",
            color: "#991B1B",
            fontSize: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>⚠️ {errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            style={{
              background: "none",
              border: "none",
              color: "#991B1B",
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Success Notice */}
      {successMessage && (
        <div
          style={{
            padding: "8px 12px",
            background: "#ECFDF5",
            border: "1px solid #6EE7B7",
            borderRadius: "6px",
            color: "#065F46",
            fontSize: "12px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <span>✅</span>
          <span>{successMessage}</span>
        </div>
      )}

      {/* Main Image Upload & Preview Container */}
      {activeDisplayUrl ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            padding: "12px",
            background: "#F8FAFC",
            borderRadius: "8px",
            border: selectedFile ? "2px dashed #0D9488" : "1px solid #E2E8F0",
          }}
        >
          {/* Thumbnail Preview */}
          <div
            style={{
              width: "80px",
              height: "80px",
              borderRadius: "8px",
              overflow: "hidden",
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <img
              src={activeDisplayUrl}
              alt="Service or Category preview"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
              onError={(e) => {
                // Fallback on broken image
                (e.target as HTMLElement).style.display = "none";
              }}
            />
          </div>

          {/* Action Details & Buttons */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {selectedFile ? (
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F766E", marginBottom: "2px" }}>
                  ✨ {t("New Image Selected (Local Preview)", "নতুন ছবি নির্বাচিত (লোকাল প্রিভিউ)")}
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "#64748B",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    marginBottom: "8px",
                  }}
                >
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(0)} KB)
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={uploading || disabled}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "6px",
                      border: "none",
                      background: "#0D9488",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: uploading ? "wait" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      boxShadow: "0 1px 2px rgba(13, 148, 136, 0.2)",
                    }}
                  >
                    {uploading ? (
                      <>
                        <span style={{ display: "inline-block", animation: "spin 1s linear infinite" }}>⏳</span>
                        <span>{t("Uploading...", "আপলোড হচ্ছে...")}</span>
                      </>
                    ) : (
                      <>
                        <span>⬆️</span>
                        <span>{t("Upload & Apply", "আপলোড ও যুক্ত করুন")}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelSelection}
                    disabled={uploading}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "6px",
                      border: "1px solid #CBD5E1",
                      background: "#FFFFFF",
                      color: "#475569",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {t("Cancel", "বাতিল")}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: "12px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
                  🖼️ {t("Current Image Attached", "বর্তমান ছবি সংযুক্ত")}
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: "#94A3B8",
                    fontFamily: "monospace",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    maxWidth: "260px",
                    marginBottom: "8px",
                  }}
                >
                  {value}
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={disabled || removing}
                    style={{
                      padding: "5px 12px",
                      borderRadius: "6px",
                      border: "1px solid #0D9488",
                      background: "#F0FDFA",
                      color: "#0F766E",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <span>🔄</span>
                    <span>{t("Replace Image", "ছবি পরিবর্তন")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={disabled || removing}
                    style={{
                      padding: "5px 12px",
                      borderRadius: "6px",
                      border: "1px solid #FECACA",
                      background: "#FEF2F2",
                      color: "#DC2626",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: removing ? "wait" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    {removing ? (
                      <span>{t("Removing...", "মুছে ফেলা হচ্ছে...")}</span>
                    ) : (
                      <>
                        <span>🗑️</span>
                        <span>{t("Remove Image", "ছবি মুছুন")}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Empty State Dropzone */
        <div
          onClick={() => {
            if (!disabled && !uploading) {
              fileInputRef.current?.click();
            }
          }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px 16px",
            border: "2px dashed #CBD5E1",
            borderRadius: "8px",
            background: "#F8FAFC",
            cursor: disabled ? "not-allowed" : "pointer",
            transition: "all 0.15s ease",
            textAlign: "center",
          }}
          onMouseEnter={(e) => {
            if (!disabled) {
              e.currentTarget.style.borderColor = "#0D9488";
              e.currentTarget.style.background = "#F0FDFA";
            }
          }}
          onMouseLeave={(e) => {
            if (!disabled) {
              e.currentTarget.style.borderColor = "#CBD5E1";
              e.currentTarget.style.background = "#F8FAFC";
            }
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              background: "#E2E8F0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "18px",
              marginBottom: "8px",
            }}
          >
            📸
          </div>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#1E293B", marginBottom: "2px" }}>
            {t("Click to upload an image from your computer", "কম্পিউটার থেকে ছবি আপলোড করতে ক্লিক করুন")}
          </div>
          <div style={{ fontSize: "11px", color: "#64748B" }}>
            {t("Supports JPG, JPEG, PNG, or WebP up to 2 MB", "জেপিজি, পিএনজি বা ওয়েবপি সর্বোচ্চ ২ এমবি")}
          </div>
        </div>
      )}
    </div>
  );
};
