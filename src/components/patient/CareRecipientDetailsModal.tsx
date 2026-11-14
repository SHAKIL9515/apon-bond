import React from "react";
import {
  calculateAgeFromDob,
  GENDER_LABELS,
  RELATIONSHIP_LABELS,
  type CareRecipient,
} from "../../services/clientApi";

interface CareRecipientDetailsModalProps {
  recipient: CareRecipient | null;
  onClose: () => void;
  onEdit: (recipient: CareRecipient) => void;
  onDeactivate: (recipient: CareRecipient) => void;
  lang: "en" | "bn";
}

export const CareRecipientDetailsModal: React.FC<CareRecipientDetailsModalProps> = ({
  recipient,
  onClose,
  onEdit,
  onDeactivate,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  if (!recipient) return null;

  const dynamicAge = calculateAgeFromDob(recipient.dateOfBirth);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "14px",
          width: "100%",
          maxWidth: "560px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid #e2e8f0",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#FAFAFA",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "8px",
                background: "#EEF2FF",
                color: "#4F46E5",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              👤
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
                  {recipient.fullName}
                </h3>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "12px",
                    background: recipient.isActive ? "#DCFCE7" : "#F1F5F9",
                    color: recipient.isActive ? "#166534" : "#64748B",
                  }}
                >
                  {recipient.isActive ? t("Active", "সক্রিয়") : t("Inactive / Archived", "নিষ্ক্রিয় / আর্কাইভ")}
                </span>
              </div>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                {bn ? RELATIONSHIP_LABELS[recipient.relationship]?.bn : RELATIONSHIP_LABELS[recipient.relationship]?.en} · {bn ? GENDER_LABELS[recipient.gender]?.bn : GENDER_LABELS[recipient.gender]?.en}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              fontSize: "20px",
              color: "#94a3b8",
              cursor: "pointer",
              padding: "4px 8px",
              borderRadius: "4px",
            }}
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: "20px 24px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Key Identifiers Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
              background: "#F8FAFC",
              padding: "14px",
              borderRadius: "8px",
              border: "1px solid #E2E8F0",
            }}
          >
            <div>
              <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>
                {t("Age / Date of Birth", "বয়স / জন্মতারিখ")}
              </span>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginTop: "2px" }}>
                {recipient.dateOfBirth
                  ? `${recipient.dateOfBirth} (${dynamicAge !== null ? `${dynamicAge} yrs` : ""})`
                  : recipient.approximateAge !== null && recipient.approximateAge !== undefined
                  ? `${recipient.approximateAge} yrs (${t("approx.", "আনুমানিক")})`
                  : t("Not specified", "উল্লেখ নেই")}
              </div>
            </div>

            <div>
              <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>
                {t("Primary Phone", "প্রাথমিক ফোন")}
              </span>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginTop: "2px" }}>
                {recipient.primaryPhone || t("None provided", "দেওয়া হয়নি")}
              </div>
            </div>

            <div style={{ gridColumn: "span 2" }}>
              <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>
                {t("Care Residence Address", "সেবা গ্রহণের ঠিকানা")}
              </span>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginTop: "2px" }}>
                {recipient.address}
              </div>
            </div>

            <div>
              <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>
                {t("Emergency Contact Name", "জরুরী যোগাযোগের নাম")}
              </span>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginTop: "2px" }}>
                {recipient.emergencyContactName || t("None provided", "দেওয়া হয়নি")}
              </div>
            </div>

            <div>
              <span style={{ fontSize: "11px", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>
                {t("Emergency Contact Phone", "জরুরী যোগাযোগের ফোন")}
              </span>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginTop: "2px" }}>
                {recipient.emergencyContactPhone || t("None provided", "দেওয়া হয়নি")}
              </div>
            </div>
          </div>

          {/* Sensitive Special Instructions */}
          {recipient.specialInstructions && (
            <div
              style={{
                background: "#FEFCE8",
                border: "1px solid #FEF08A",
                borderRadius: "8px",
                padding: "14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                <span style={{ fontSize: "13px" }}>🔒</span>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "#854D0E", textTransform: "uppercase" }}>
                  {t("Confidential Special Instructions & Care Notes", "গোপনীয় বিশেষ সেবা নির্দেশনা")}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "13px", color: "#713F12", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                {recipient.specialInstructions}
              </p>
            </div>
          )}

          {/* Timestamps */}
          <div style={{ fontSize: "11px", color: "#94a3b8", display: "flex", justifyContent: "space-between" }}>
            <span>{t("Profile Created:", "প্রোফাইল তৈরি:")} {new Date(recipient.createdAt).toLocaleDateString()}</span>
            <span>{t("Last Updated:", "সর্বশেষ পরিবর্তন:")} {new Date(recipient.updatedAt).toLocaleDateString()}</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: "14px 24px",
            background: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          {recipient.isActive ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onDeactivate(recipient);
              }}
              style={{
                padding: "7px 12px",
                borderRadius: "6px",
                border: "1px solid rgba(239, 68, 68, 0.4)",
                background: "rgba(239, 68, 68, 0.08)",
                color: "#dc2626",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t("Deactivate Recipient", "সেবাগ্রহীতা নিষ্ক্রিয় করুন")}
            </button>
          ) : (
            <span style={{ fontSize: "12px", color: "#94a3b8", fontStyle: "italic" }}>
              {t("Archived recipient cannot be booked.", "আর্কাইভকৃত সেবাগ্রহীতা বুকিং করা যাবে না।")}
            </span>
          )}

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "7px 14px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#475569",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t("Close", "বন্ধ")}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(recipient);
              }}
              style={{
                padding: "7px 16px",
                borderRadius: "6px",
                border: "none",
                background: "#4F46E5",
                color: "#ffffff",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t("Edit Details", "সম্পাদনা")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
