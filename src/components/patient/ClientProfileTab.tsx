import React, { useEffect, useRef, useState } from "react";
import { useAuthenticatedAvatar } from "../../hooks/useAuthenticatedAvatar";
import {
  getClientProfile,
  removeClientProfilePicture,
  updateClientProfile,
  uploadClientProfilePicture,
  type ClientProfile,
  type UpdateClientProfileInput,
} from "../../services/clientApi";
import { MAX_IMAGE_FILE_BYTES } from "../../constants/upload.constants";

interface ClientProfileTabProps {
  lang: "en" | "bn";
  onProfileUpdated?: (updated: ClientProfile) => void;
}

const BD_PHONE_REGEX = /^(?:\+?880|0)1[3-9]\d{8}$/;

export const ClientProfileTab: React.FC<ClientProfileTabProps> = ({ lang, onProfileUpdated }) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  // Profile Picture Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const { blobUrl: avatarBlobUrl } = useAuthenticatedAvatar(profile?.profilePictureUrl);

  // Editable Form fields
  const [address, setAddress] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");

  // Validation errors
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function handleCopyUid(uid: string) {
    if (!uid) return;
    navigator.clipboard.writeText(uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  }

  async function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be selected again
    e.target.value = "";
    setAvatarError(null);

    // Enforce 15 MB size ceiling
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setAvatarError(
        t(
          "Image file exceeds limit. Maximum image size is 15 MB.",
          "ছবির আকার সীমা অতিক্রম করেছে। ছবির সর্বোচ্চ সাইজ ১৫ মেগাবাইট।",
        ),
      );
      return;
    }

    // Enforce JPEG, PNG, WebP format
    const validMimes = ["image/jpeg", "image/png", "image/webp"];
    if (!validMimes.includes(file.type.toLowerCase())) {
      setAvatarError(
        t(
          "Only JPEG, PNG, and WebP image formats are supported.",
          "শুধুমাত্র জেপিজি, পিএনজি এবং ওয়েবপি ছবি সমর্থিত।",
        ),
      );
      return;
    }

    setUploadingAvatar(true);
    try {
      const updated = await uploadClientProfilePicture(file);
      setProfile(updated);
      onProfileUpdated?.(updated);
      setSuccessNotice(
        t(
          "Profile picture updated successfully.",
          "প্রোফাইল ছবি সফলভাবে আপডেট করা হয়েছে।",
        ),
      );
      setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err: any) {
      setAvatarError(
        err.message ||
          t(
            "Failed to upload profile picture. Please try again.",
            "প্রোফাইল ছবি আপলোড করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!profile?.profilePictureUrl) return;
    if (
      !window.confirm(
        t(
          "Are you sure you want to remove your profile picture?",
          "আপনি কি আপনার প্রোফাইল ছবি মুছে ফেলতে চান?",
        ),
      )
    ) {
      return;
    }

    setUploadingAvatar(true);
    setAvatarError(null);
    try {
      const updated = await removeClientProfilePicture();
      setProfile(updated);
      onProfileUpdated?.(updated);
      setSuccessNotice(
        t(
          "Profile picture removed successfully.",
          "প্রোফাইল ছবি সফলভাবে মুছে ফেলা হয়েছে।",
        ),
      );
      setTimeout(() => setSuccessNotice(null), 4000);
    } catch (err: any) {
      setAvatarError(
        err.message ||
          t(
            "Failed to remove profile picture. Please try again.",
            "প্রোফাইল ছবি মুছতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  function loadProfile() {
    setLoading(true);
    setError(null);
    getClientProfile()
      .then((data) => {
        setProfile(data);
        setAddress(data.address || "");
        setEmergencyContactName(data.emergencyContactName || "");
        setEmergencyContactPhone(data.emergencyContactPhone || "");
      })
      .catch((err: any) => {
        setError(
          err.message ||
            t(
              "Unable to load your client profile. Please try again.",
              "আপনার ক্লায়েন্ট প্রোফাইল লোড করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।",
            ),
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    loadProfile();
  }, []);

  // Check if form has unsaved modifications
  const isDirty =
    profile !== null &&
    (address !== (profile.address || "") ||
      emergencyContactName !== (profile.emergencyContactName || "") ||
      emergencyContactPhone !== (profile.emergencyContactPhone || ""));

  function handleReset() {
    if (!profile) return;
    setAddress(profile.address || "");
    setEmergencyContactName(profile.emergencyContactName || "");
    setEmergencyContactPhone(profile.emergencyContactPhone || "");
    setFieldErrors({});
    setError(null);
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};

    if (
      emergencyContactPhone.trim() &&
      !BD_PHONE_REGEX.test(emergencyContactPhone.trim().replace(/[\s-]/g, ""))
    ) {
      errs.emergencyContactPhone = t(
        "Enter a valid Bangladesh mobile number (e.g. 01712345678).",
        "একটি সঠিক বাংলাদেশী মোবাইল নম্বর লিখুন (যেমন: 01712345678)।",
      );
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setError(null);
    setSuccessNotice(null);

    try {
      const payload: UpdateClientProfileInput = {
        address: address.trim() || null,
        emergencyContactName: emergencyContactName.trim() || null,
        emergencyContactPhone: emergencyContactPhone.trim() || null,
      };

      const updated = await updateClientProfile(payload);
      setProfile(updated);
      setAddress(updated.address || "");
      setEmergencyContactName(updated.emergencyContactName || "");
      setEmergencyContactPhone(updated.emergencyContactPhone || "");
      setSuccessNotice(
        t(
          "Your client profile has been updated successfully.",
          "আপনার ক্লায়েন্ট প্রোফাইল সফলভাবে আপডেট করা হয়েছে।",
        ),
      );
      setTimeout(() => setSuccessNotice(null), 5000);
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "Failed to save profile changes. Please try again.",
            "প্রোফাইল পরিবর্তন সংরক্ষণ করতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div
        style={{
          padding: "48px",
          textAlign: "center",
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          color: "#64748b",
        }}
      >
        <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
        <div style={{ fontSize: "14px", fontWeight: 600 }}>
          {t("Loading client profile...", "ক্লায়েন্ট প্রোফাইল লোড হচ্ছে...")}
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div
        style={{
          padding: "32px",
          textAlign: "center",
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
        }}
      >
        <p style={{ color: "#ef4444", fontWeight: 600 }}>{error || t("Profile not found", "প্রোফাইল পাওয়া যায়নি")}</p>
        <button
          onClick={loadProfile}
          style={{
            marginTop: "12px",
            padding: "8px 16px",
            borderRadius: "6px",
            background: "#4F46E5",
            color: "#ffffff",
            border: "none",
            cursor: "pointer",
          }}
        >
          {t("Retry", "পুনরায় চেষ্টা করুন")}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "860px", margin: "0 auto", width: "100%" }}>
      {/* Title */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "var(--text-main, #0f172a)" }}>
            {t("Client Profile & Account Details", "ক্লায়েন্ট প্রোফাইল ও অ্যাকাউন্ট বিবরণ")}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
            {t(
              "View your verified client identity and update home care delivery address & emergency contacts.",
              "আপনার নিবন্ধিত ক্লায়েন্ট তথ্য দেখুন এবং হোম কেয়ারের ঠিকানা ও জরুরী যোগাযোগের নম্বর আপডেট করুন।",
            )}
          </p>
        </div>

        <button
          onClick={loadProfile}
          disabled={loading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 16px",
            borderRadius: "8px",
            background: "#ffffff",
            color: "#0f172a",
            border: "1px solid #cbd5e1",
            fontWeight: 600,
            fontSize: "13px",
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          <span>{loading ? "⏳" : "🔄"}</span>
          <span>{loading ? t("Refreshing...", "রিফ্রেশ...") : t("Refresh", "রিফ্রেশ")}</span>
        </button>
      </div>

      {/* Success Alert */}
      {successNotice && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            color: "#065F46",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>✓</span>
          <span>{successNotice}</span>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {/* Avatar / Upload Error Alert */}
      {avatarError && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <span>⚠️</span>
          <span>{avatarError}</span>
        </div>
      )}

      {/* Hidden File Input for Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        onChange={handleAvatarSelect}
        style={{ display: "none" }}
      />

      {/* Header Profile Identity Card */}
      <div
        style={{
          background: "linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)",
          borderRadius: "14px",
          padding: "24px",
          color: "#ffffff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "18px",
          boxShadow: "0 4px 12px rgba(49, 46, 129, 0.25)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px", flexWrap: "wrap" }}>
          {/* Avatar Container with Upload / Replace overlay */}
          <div style={{ position: "relative", width: "70px", height: "70px", flexShrink: 0 }}>
            {avatarBlobUrl ? (
              <img
                src={avatarBlobUrl}
                alt={profile.fullName}
                style={{
                  width: "70px",
                  height: "70px",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "2.5px solid #ffffff",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                  background: "#312E81",
                }}
              />
            ) : (
              <div
                style={{
                  width: "70px",
                  height: "70px",
                  borderRadius: "50%",
                  background: "#4F46E5",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "28px",
                  fontWeight: 800,
                  border: "2px solid rgba(255,255,255,0.4)",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                }}
              >
                {profile.fullName ? profile.fullName.charAt(0).toUpperCase() : "C"}
              </div>
            )}
            {uploadingAvatar && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  background: "rgba(15, 23, 42, 0.7)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "12px",
                  color: "#ffffff",
                  fontWeight: 600,
                }}
              >
                ⏳
              </div>
            )}
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 700, letterSpacing: "0.3px" }}>
                {profile.fullName}
              </h3>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  padding: "2px 8px",
                  borderRadius: "12px",
                  background: "#10B981",
                  color: "#ffffff",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                {t("Client Account", "ক্লায়েন্ট অ্যাকাউন্ট")}
              </span>
            </div>
            <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.75)", marginTop: "4px" }}>
              📞 {profile.phone} {profile.email ? `· ✉️ ${profile.email}` : ""}
            </div>

            {/* Profile Picture Actions */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" }}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                style={{
                  background: "rgba(255,255,255,0.2)",
                  border: "1px solid rgba(255,255,255,0.35)",
                  borderRadius: "6px",
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 600,
                  padding: "4px 10px",
                  cursor: uploadingAvatar ? "not-allowed" : "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span>📷</span>
                <span>
                  {profile.profilePictureUrl
                    ? t("Change Photo", "ছবি পরিবর্তন করুন")
                    : t("Upload Photo", "ছবি আপলোড করুন")}
                </span>
              </button>

              {profile.profilePictureUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={uploadingAvatar}
                  style={{
                    background: "rgba(239,68,68,0.25)",
                    border: "1px solid rgba(239,68,68,0.4)",
                    borderRadius: "6px",
                    color: "#FECACA",
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "4px 10px",
                    cursor: uploadingAvatar ? "not-allowed" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <span>🗑️</span>
                  <span>{t("Remove", "মুছুন")}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Permanent Unique ID Badge */}
        <div
          style={{
            background: "rgba(255,255,255,0.12)",
            border: "1px solid rgba(255,255,255,0.25)",
            padding: "10px 16px",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div>
            <div style={{ fontSize: "11px", color: "#C7D2FE", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px" }}>
              🛡️ {t("Permanent Client ID", "স্থায়ী ক্লায়েন্ট আইডি")}
            </div>
            <div style={{ fontSize: "16px", fontWeight: 800, fontFamily: "monospace", letterSpacing: "0.08em", color: "#ffffff", marginTop: "2px" }}>
              {profile.uniqueId}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleCopyUid(profile.uniqueId)}
            style={{
              background: copiedUid ? "#10B981" : "rgba(255,255,255,0.2)",
              border: "none",
              color: "#ffffff",
              padding: "6px 10px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {copiedUid ? `✓ ${t("Copied", "কপি হয়েছে")}` : `📋 ${t("Copy", "কপি")}`}
          </button>
        </div>
      </div>

      {/* Main Profile Settings Form */}
      <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        
        {/* Section 1: Read-Only System Identity */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            padding: "22px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px", borderBottom: "1px solid #f1f5f9", paddingBottom: "10px" }}>
            <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
              {t("Account Identity (Verified & Protected)", "অ্যাকাউন্ট পরিচিতি (যাচাইকৃত ও সুরক্ষিত)")}
            </h4>
            <span style={{ fontSize: "11px", color: "#64748b", background: "#f8fafc", padding: "2px 8px", borderRadius: "4px" }}>
              🔒 {t("Read-Only", "অপরিবর্তনযোগ্য")}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                {t("Full Registered Name", "নিবন্ধিত পূর্ণ নাম")}
              </label>
              <input
                type="text"
                value={profile.fullName}
                readOnly
                disabled
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: "13px",
                  boxSizing: "border-box",
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                {t("Permanent Unique ID", "স্থায়ী ইউনিক আইডি")}
              </label>
              <input
                type="text"
                value={profile.uniqueId}
                readOnly
                disabled
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  color: "#1e1b4b",
                  fontFamily: "monospace",
                  fontWeight: 700,
                  fontSize: "13px",
                  boxSizing: "border-box",
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                {t("Primary Account Phone", "প্রাথমিক অ্যাকাউন্ট ফোন নম্বর")}
              </label>
              <input
                type="text"
                value={profile.phone}
                readOnly
                disabled
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: "13px",
                  boxSizing: "border-box",
                  cursor: "not-allowed",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "4px" }}>
                {t("Email Address", "ইমেল ঠিকানা")}
              </label>
              <input
                type="text"
                value={profile.email || t("None provided", "দেওয়া হয়নি")}
                readOnly
                disabled
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: "13px",
                  boxSizing: "border-box",
                  cursor: "not-allowed",
                }}
              />
            </div>
          </div>

          <p style={{ margin: "14px 0 0", fontSize: "12px", color: "#64748b", lineHeight: 1.4 }}>
            💡 {t(
              "Your registered name, phone number, and unique ID are permanently bound to your medical account records. To update account identity credentials, please contact our 24/7 care desk.",
              "আপনার নিবন্ধিত নাম, ফোন নম্বর ও ইউনিক আইডি চিকিৎসা রেকর্ডের সাথে স্থায়ীভাবে সংযুক্ত। অ্যাকাউন্ট পরিচিতি পরিবর্তন করতে আমাদের কেয়ার ডেস্কে যোগাযোগ করুন।",
            )}
          </p>
        </div>

        {/* Section 2: Editable Care Details */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            padding: "22px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px", borderBottom: "1px solid #f1f5f9", paddingBottom: "10px" }}>
            <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
              {t("Home Care Delivery Address & Emergency Contact", "হোম কেয়ার ডেলিভারি ঠিকানা ও জরুরী যোগাযোগ")}
            </h4>
            {isDirty && (
              <span style={{ fontSize: "11px", color: "#D97706", background: "#FEF3C7", padding: "2px 8px", borderRadius: "4px", fontWeight: 600 }}>
                ● {t("Unsaved Changes", "সংরক্ষণ করা হয়নি")}
              </span>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Delivery Address */}
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                {t("Primary Home Address / Service Location", "প্রাথমিক হোম ঠিকানা / সেবা গ্রহণের স্থান")}
              </label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t(
                  "House #, Road #, Sector / Block, Area, City (e.g. House 45, Road 11, Banani, Dhaka)",
                  "বাড়ি নং, রোড নং, সেক্টর / ব্লক, এলাকা, শহর (যেমন: বাড়ি ৪৫, রোড ১১, বনানী, ঢাকা)",
                )}
                rows={2}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "7px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                }}
              />
              <span style={{ fontSize: "11px", color: "#64748b", marginTop: "3px", display: "block" }}>
                {t(
                  "Used as the default delivery address when booking home nursing or medical care.",
                  "হোম নার্সিং বা স্বাস্থ্যসেবা বুকিংয়ের সময় ডিফল্ট ঠিকানা হিসেবে ব্যবহৃত হবে।",
                )}
              </span>
            </div>

            {/* Emergency Contact Name & Phone */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Emergency Contact Name", "জরুরী যোগাযোগের ব্যক্তির নাম")}
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder={t("e.g. Brother, Sister, Spouse name", "যেমন: ভাই, বোন বা আত্মীয়ের নাম")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Emergency Contact Phone", "জরুরী যোগাযোগের ফোন নম্বর")}
                </label>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: fieldErrors.emergencyContactPhone ? "1px solid #ef4444" : "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                {fieldErrors.emergencyContactPhone && (
                  <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                    {fieldErrors.emergencyContactPhone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Form Action Buttons */}
          <div
            style={{
              marginTop: "22px",
              paddingTop: "16px",
              borderTop: "1px solid #f1f5f9",
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "12px",
            }}
          >
            {isDirty && (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                style={{
                  padding: "8px 16px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: saving ? "not-allowed" : "pointer",
                }}
              >
                {t("Discard Changes", "পরিবর্তন বাতিল")}
              </button>
            )}

            <button
              type="submit"
              disabled={saving || !isDirty}
              style={{
                padding: "8px 24px",
                borderRadius: "6px",
                border: "none",
                background: isDirty ? "#4F46E5" : "#94a3b8",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: saving || !isDirty ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: isDirty ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              {saving && <span>⏳</span>}
              <span>{saving ? t("Saving Changes...", "সংরক্ষণ করা হচ্ছে...") : t("Save Profile Changes", "পরিবর্তন সংরক্ষণ করুন")}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
