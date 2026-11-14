import React, { useState } from "react";
import type { CareRecipient } from "../../services/clientApi";
import { deactivateCareRecipient } from "../../services/clientApi";

interface DeactivateRecipientModalProps {
  recipient: CareRecipient | null;
  onClose: () => void;
  onSuccess: (id: string) => void;
  lang: "en" | "bn";
}

export const DeactivateRecipientModal: React.FC<DeactivateRecipientModalProps> = ({
  recipient,
  onClose,
  onSuccess,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!recipient) return null;

  async function handleConfirm() {
    if (!recipient) return;
    setLoading(true);
    setError(null);
    try {
      await deactivateCareRecipient(recipient.id);
      onSuccess(recipient.id);
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "Failed to deactivate care recipient. Please try again.",
            "সেবাগ্রহীতা নিষ্ক্রিয় করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setLoading(false);
    }
  }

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
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          width: "100%",
          maxWidth: "460px",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          overflow: "hidden",
          border: "1px solid #e2e8f0",
        }}
      >
        <div
          style={{
            padding: "20px 24px 16px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "50%",
              background: "#FEE2E2",
              color: "#DC2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "20px",
              flexShrink: 0,
            }}
          >
            ⚠️
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
              {t("Deactivate Care Recipient?", "সেবাগ্রহীতা নিষ্ক্রিয় করবেন?")}
            </h3>
            <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#64748b" }}>
              {recipient.fullName}
            </p>
          </div>
        </div>

        <div style={{ padding: "20px 24px" }}>
          {error && (
            <div
              style={{
                marginBottom: "16px",
                padding: "10px 14px",
                borderRadius: "6px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: "13px",
              }}
            >
              {error}
            </div>
          )}

          <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#334155", lineHeight: 1.5 }}>
            {t(
              `Are you sure you want to deactivate ${recipient.fullName}?`,
              `আপনি কি নিশ্চিত যে ${recipient.fullName}-কে নিষ্ক্রিয় করতে চান?`,
            )}
          </p>

          <div
            style={{
              background: "#fffbeb",
              border: "1px solid #fef3c7",
              borderRadius: "8px",
              padding: "12px 14px",
              fontSize: "13px",
              color: "#92400e",
              lineHeight: 1.5,
            }}
          >
            <strong>{t("Important Notice:", "গুরুত্বপূর্ণ নোটিশ:")}</strong>{" "}
            {t(
              "Deactivating this recipient will archive their profile. They will no longer appear for selection in new care bookings. Existing historical bookings and medical snapshots are strictly preserved.",
              "নিষ্ক্রিয় করা হলে এই সেবাগ্রহীতার প্রোফাইলটি আর্কাইভ হবে এবং নতুন সেবা বুকিংয়ের সময় নির্বাচন করা যাবে না। তবে পূর্ববর্তী বুকিং রেকর্ড ও হিস্ট্রি সম্পূর্ণ অক্ষুণ্ণ থাকবে।",
            )}
          </div>
        </div>

        <div
          style={{
            padding: "14px 24px",
            background: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#475569",
              fontSize: "13px",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {t("Cancel", "বাতিল")}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            style={{
              padding: "8px 18px",
              borderRadius: "6px",
              border: "none",
              background: "#DC2626",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            {loading && <span>⏳</span>}
            <span>{loading ? t("Deactivating...", "নিষ্ক্রিয় করা হচ্ছে...") : t("Confirm Deactivation", "নিষ্ক্রিয় নিশ্চিত করুন")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
