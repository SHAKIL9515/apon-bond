import React, { useEffect, useRef, useState } from "react";
import type { AuthUser } from "../../services/authApi";
import { removeEmployeeAvatar, uploadEmployeeAvatar } from "../../services/employeeApi";
import { useAuthenticatedAvatar } from "../../hooks/useAuthenticatedAvatar";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_FILE_BYTES,
  MAX_IMAGE_SIZE_ERROR_MESSAGE_BN,
  MAX_IMAGE_SIZE_ERROR_MESSAGE_EN,
} from "../../constants/upload.constants";

interface StaffProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser;
  onUserUpdated: (updatedUser: AuthUser) => void;
  lang: "en" | "bn";
}

export const StaffProfileModal: React.FC<StaffProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Authenticated stream for current saved avatar
  const { blobUrl: currentAvatarBlobUrl, loading: avatarLoading } = useAuthenticatedAvatar(
    currentUser.profilePictureUrl,
  );

  // Clean up object URLs when unmounting or changing preview
  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setSelectedFile(null);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
        setPreviewBlobUrl(null);
      }
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Extract initials for fallback display (e.g. "Shakir Ahmed" -> "SA")
  const getInitials = (name?: string): string => {
    if (!name || !name.trim()) return "ST";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    // Enforce 15 MB file size limit
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setErrorMsg(t(MAX_IMAGE_SIZE_ERROR_MESSAGE_EN, MAX_IMAGE_SIZE_ERROR_MESSAGE_BN));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Enforce JPEG, PNG, WebP format
    const lowerType = file.type.toLowerCase();
    const isAllowed = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(lowerType);
    if (!isAllowed) {
      setErrorMsg(
        t(
          "Unsupported format. Please select a JPEG, PNG, or WebP image.",
          "অসমর্থিত ফরম্যাট। অনুগ্রহ করে জেপিজি, পিএনজি অথবা ওয়েবপি ছবি নির্বাচন করুন।",
        ),
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Revoke previous preview URL before creating a new one
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewBlobUrl(objectUrl);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await uploadEmployeeAvatar(selectedFile);
      const updatedUser: AuthUser = {
        ...currentUser,
        profilePictureUrl: result.profilePictureUrl,
        ...(result.user ? result.user : {}),
      };

      onUserUpdated(updatedUser);
      setSelectedFile(null);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
        setPreviewBlobUrl(null);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setSuccessMsg(
        t(
          "Profile picture updated successfully.",
          "প্রোফাইল ছবি সফলভাবে আপডেট করা হয়েছে।",
        ),
      );
    } catch (err: any) {
      setErrorMsg(
        err.message ||
          t("Failed to upload profile picture.", "প্রোফাইল ছবি আপলোড করতে ব্যর্থ হয়েছে।"),
      );
    } finally {
      setUploading(false);
    }
  };

  const handleCancelPreview = () => {
    if (uploading) return;
    setSelectedFile(null);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    setErrorMsg(null);
  };

  const handleRemove = async () => {
    if (uploading || removing) return;

    const confirmed = window.confirm(
      t(
        "Are you sure you want to remove your profile picture?",
        "আপনি কি আপনার প্রোফাইল ছবি মুছে ফেলতে চান?",
      ),
    );
    if (!confirmed) return;

    setRemoving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const result = await removeEmployeeAvatar();
      const updatedUser: AuthUser = {
        ...currentUser,
        profilePictureUrl: null,
        ...(result.user ? result.user : {}),
      };

      onUserUpdated(updatedUser);
      setSelectedFile(null);
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
        setPreviewBlobUrl(null);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setSuccessMsg(
        t(
          "Profile picture removed successfully.",
          "প্রোফাইল ছবি সফলভাবে মুছে ফেলা হয়েছে।",
        ),
      );
    } catch (err: any) {
      setErrorMsg(
        err.message ||
          t("Failed to remove profile picture.", "প্রোফাইল ছবি মুছতে ব্যর্থ হয়েছে।"),
      );
    } finally {
      setRemoving(false);
    }
  };

  // Safe close guard: prevent accidental closure while upload or removal is running
  const handleSafeClose = () => {
    if (uploading || removing) return;
    onClose();
  };

  const activeDisplayUrl = previewBlobUrl || currentAvatarBlobUrl;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 9999,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleSafeClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          width: "100%",
          maxWidth: "480px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          border: "1px solid #e2e8f0",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#f8fafc",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#042F2E" }}>
              {t("Staff Profile & Photo", "স্টাফ প্রোফাইল ও ছবি")}
            </h2>
            <p style={{ margin: "3px 0 0", fontSize: "12px", color: "#64748b" }}>
              {t(
                "Manage your staff identity and portal profile picture",
                "আপনার স্টাফ প্রোফাইল ও ছবি পরিচালনা করুন",
              )}
            </p>
          </div>
          <button
            onClick={handleSafeClose}
            disabled={uploading || removing}
            style={{
              background: "transparent",
              border: "none",
              fontSize: "20px",
              cursor: uploading || removing ? "not-allowed" : "pointer",
              color: "#94a3b8",
              padding: "4px 8px",
              borderRadius: "6px",
              lineHeight: 1,
            }}
            title={t("Close", "বন্ধ")}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Messages */}
          {errorMsg && (
            <div
              style={{
                padding: "12px 14px",
                background: "#FEF2F2",
                color: "#B91C1C",
                borderRadius: "8px",
                fontSize: "13px",
                border: "1px solid #FECACA",
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              style={{
                padding: "12px 14px",
                background: "#ECFDF5",
                color: "#047857",
                borderRadius: "8px",
                fontSize: "13px",
                border: "1px solid #A7F3D0",
              }}
            >
              ✅ {successMsg}
            </div>
          )}

          {/* User Info Bar */}
          <div
            style={{
              padding: "12px 16px",
              background: "#F8FAFC",
              borderRadius: "10px",
              border: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "13px",
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: "#0F172A" }}>{currentUser.fullName}</div>
              <div style={{ fontSize: "11px", color: "#64748B" }}>
                {currentUser.phone} {currentUser.email ? `• ${currentUser.email}` : ""}
              </div>
            </div>
            {currentUser.uniqueId && (
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  fontFamily: "monospace",
                  color: "#0D9488",
                  background: "#CCFBF1",
                  padding: "3px 8px",
                  borderRadius: "6px",
                }}
              >
                {currentUser.uniqueId}
              </span>
            )}
          </div>

          {/* Avatar Preview Display */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "14px",
              padding: "16px 0",
            }}
          >
            <div
              style={{
                width: "140px",
                height: "140px",
                borderRadius: "50%",
                overflow: "hidden",
                border: "3px solid #0D9488",
                boxShadow: "0 4px 12px rgba(13, 148, 136, 0.2)",
                background: "#F1F5F9",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
              }}
            >
              {avatarLoading && !previewBlobUrl ? (
                <div style={{ fontSize: "12px", color: "#64748b" }}>
                  {t("Loading...", "লোড হচ্ছে...")}
                </div>
              ) : activeDisplayUrl ? (
                <img
                  src={activeDisplayUrl}
                  alt={currentUser.fullName}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    background: "linear-gradient(135deg, #0D9488 0%, #042F2E 100%)",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "44px",
                    fontWeight: 800,
                    letterSpacing: "0.05em",
                  }}
                >
                  {getInitials(currentUser.fullName)}
                </div>
              )}

              {/* Staging preview badge indicator */}
              {previewBlobUrl && (
                <div
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: 0,
                    right: 0,
                    background: "rgba(13, 148, 136, 0.9)",
                    color: "#ffffff",
                    fontSize: "10px",
                    fontWeight: 700,
                    textAlign: "center",
                    padding: "3px 0",
                    letterSpacing: "0.04em",
                  }}
                >
                  {t("NEW PREVIEW", "নতুন প্রিভিউ")}
                </div>
              )}
            </div>

            <p style={{ margin: 0, fontSize: "12px", color: "#64748b", textAlign: "center" }}>
              {selectedFile
                ? t(
                    `Selected: ${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)`,
                    `নির্বাচিত: ${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(2)} মেগাবাইট)`,
                  )
                : t(
                    "Standard square photo (JPEG, PNG, WebP up to 15 MB). Auto-optimized to 600×600 WebP.",
                    "বর্গাকার ছবি (জেপিজি, পিএনজি, ওয়েবপি সর্বোচ্চ ১৫ মেগাবাইট)। স্বয়ংক্রিয়ভাবে ৬০০×৬০০ ওয়েবপিতে অপ্টিমাইজ হবে।",
                  )}
            </p>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={handleFileChange}
            disabled={uploading || removing}
          />

          {/* Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {selectedFile ? (
              // Actions when a new file is staged
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={uploading}
                  style={{
                    flex: 1,
                    background: "#0D9488",
                    color: "#ffffff",
                    border: "none",
                    padding: "11px 18px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: uploading ? "wait" : "pointer",
                    boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                  }}
                >
                  {uploading
                    ? t("Optimizing & Uploading...", "অপ্টিমাইজ ও আপলোড হচ্ছে...")
                    : t("Confirm & Save Photo", "সংরক্ষণ নিশ্চিত করুন")}
                </button>
                <button
                  type="button"
                  onClick={handleCancelPreview}
                  disabled={uploading}
                  style={{
                    background: "#F1F5F9",
                    color: "#475569",
                    border: "1px solid #CBD5E1",
                    padding: "11px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: uploading ? "not-allowed" : "pointer",
                  }}
                >
                  {t("Cancel", "বাতিল")}
                </button>
              </div>
            ) : (
              // Actions when no new file is staged
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || removing}
                  style={{
                    flex: 1,
                    background: "#0D9488",
                    color: "#ffffff",
                    border: "none",
                    padding: "11px 18px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: uploading || removing ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                  }}
                >
                  📷 {currentUser.profilePictureUrl
                    ? t("Change Photo", "ছবি পরিবর্তন করুন")
                    : t("Upload Photo", "ছবি আপলোড করুন")}
                </button>

                {currentUser.profilePictureUrl && (
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={uploading || removing}
                    style={{
                      background: "#FEE2E2",
                      color: "#991B1B",
                      border: "1px solid #FECACA",
                      padding: "11px 16px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: uploading || removing ? "not-allowed" : "pointer",
                    }}
                  >
                    {removing
                      ? t("Removing...", "মুছে ফেলা হচ্ছে...")
                      : t("Remove Photo", "ছবি মুছে ফেলুন")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "14px 24px",
            borderTop: "1px solid #f1f5f9",
            background: "#f8fafc",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            onClick={handleSafeClose}
            disabled={uploading || removing}
            style={{
              background: "#ffffff",
              color: "#475569",
              border: "1px solid #cbd5e1",
              padding: "8px 18px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: uploading || removing ? "not-allowed" : "pointer",
            }}
          >
            {t("Close", "বন্ধ")}
          </button>
        </div>
      </div>
    </div>
  );
};
