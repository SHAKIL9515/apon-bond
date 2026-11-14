import React, { useEffect, useState } from "react";
import {
  calculateAgeFromDob,
  getCareRecipients,
  GENDER_LABELS,
  RELATIONSHIP_LABELS,
  type CareRecipient,
} from "../../services/clientApi";
import { CareRecipientModal } from "./CareRecipientModal";
import { DeactivateRecipientModal } from "./DeactivateRecipientModal";
import { CareRecipientDetailsModal } from "./CareRecipientDetailsModal";

interface CareRecipientsTabProps {
  lang: "en" | "bn";
}

export const CareRecipientsTab: React.FC<CareRecipientsTabProps> = ({ lang }) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [recipients, setRecipients] = useState<CareRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  // Modals state
  const [modalMode, setModalMode] = useState<"add" | "edit" | null>(null);
  const [selectedRecipient, setSelectedRecipient] = useState<CareRecipient | null>(null);
  const [deactivatingRecipient, setDeactivatingRecipient] = useState<CareRecipient | null>(null);
  const [detailsRecipient, setDetailsRecipient] = useState<CareRecipient | null>(null);
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);

  function loadRecipients() {
    setLoading(true);
    setError(null);
    getCareRecipients(includeInactive)
      .then((data) => {
        setRecipients(data);
      })
      .catch((err: any) => {
        setError(
          err.message ||
            t(
              "Unable to load care recipients. Please try again.",
              "সেবাগ্রহীতার তালিকা লোড করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।",
            ),
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    loadRecipients();
  }, [includeInactive]);

  function handleAddSuccess(newRecipient: CareRecipient) {
    setRecipients((prev) => [newRecipient, ...prev]);
    setActionSuccessNotice(
      t(
        `Care recipient "${newRecipient.fullName}" added successfully.`,
        `সেবাগ্রহীতা "${newRecipient.fullName}" সফলভাবে যুক্ত করা হয়েছে।`,
      ),
    );
    setTimeout(() => setActionSuccessNotice(null), 4000);
  }

  function handleEditSuccess(updated: CareRecipient) {
    setRecipients((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setActionSuccessNotice(
      t(
        `Care recipient "${updated.fullName}" updated successfully.`,
        `সেবাগ্রহীতা "${updated.fullName}" সফলভাবে আপডেট করা হয়েছে।`,
      ),
    );
    setTimeout(() => setActionSuccessNotice(null), 4000);
  }

  function handleDeactivateSuccess(id: string) {
    setRecipients((prev) =>
      includeInactive
        ? prev.map((r) => (r.id === id ? { ...r, isActive: false } : r))
        : prev.filter((r) => r.id !== id),
    );
    setDeactivatingRecipient(null);
    setActionSuccessNotice(
      t(
        "Care recipient deactivated and archived.",
        "সেবাগ্রহীতাকে নিষ্ক্রিয় ও আর্কাইভ করা হয়েছে।",
      ),
    );
    setTimeout(() => setActionSuccessNotice(null), 4000);
  }

  const activeCount = recipients.filter((r) => r.isActive).length;
  const inactiveCount = recipients.filter((r) => !r.isActive).length;

  const filteredRecipients = recipients.filter((r) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const relLabelEn = RELATIONSHIP_LABELS[r.relationship]?.en.toLowerCase() || "";
    const relLabelBn = RELATIONSHIP_LABELS[r.relationship]?.bn || "";
    return (
      r.fullName.toLowerCase().includes(term) ||
      (r.primaryPhone && r.primaryPhone.includes(term)) ||
      r.address.toLowerCase().includes(term) ||
      relLabelEn.includes(term) ||
      relLabelBn.includes(term)
    );
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Header Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "var(--text-main, #0f172a)" }}>
            {t("Care Recipients Directory", "সেবাগ্রহীতা ডিরেক্টরি")}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
            {t(
              "Manage profiles of family members and loved ones receiving medical or nursing care.",
              "চিকিৎসা ও নার্সিং সেবা গ্রহণকারী পরিবারের সদস্য ও প্রিয়জনদের প্রোফাইল পরিচালনা করুন।",
            )}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button
            onClick={loadRecipients}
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

          <button
            onClick={() => {
              setSelectedRecipient(null);
              setModalMode("add");
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 18px",
              borderRadius: "8px",
              background: "#4F46E5",
              color: "#ffffff",
              border: "none",
              fontWeight: 600,
              fontSize: "13px",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            }}
          >
            <span>+</span>
            <span>{t("Add Care Recipient", "নতুন সেবাগ্রহীতা যোগ করুন")}</span>
          </button>
        </div>
      </div>

      {/* Action Success Alert */}
      {actionSuccessNotice && (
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
          <span>{actionSuccessNotice}</span>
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

      {/* Summary Metrics & Filter Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
          background: "#ffffff",
          padding: "14px 18px",
          borderRadius: "10px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
          {/* Search box */}
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }}>
              🔍
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("Search by name, phone or relationship...", "নাম, ফোন বা সম্পর্ক দিয়ে খুঁজুন...")}
              style={{
                padding: "8px 12px 8px 32px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                outline: "none",
                width: "280px",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* Include Inactive toggle */}
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              color: "#475569",
              cursor: "pointer",
              userSelect: "none",
            }}
          >
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
            />
            <span>{t("Show Inactive / Archived", "নিষ্ক্রিয় / আর্কাইভকৃত দেখান")}</span>
          </label>
        </div>

        {/* Counter badges */}
        <div style={{ display: "flex", gap: "10px", fontSize: "12px" }}>
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              background: "#EEF2FF",
              color: "#4F46E5",
              fontWeight: 700,
            }}
          >
            {t("Total:", "মোট:")} {recipients.length}
          </span>
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              background: "#DCFCE7",
              color: "#166534",
              fontWeight: 700,
            }}
          >
            {t("Active:", "সক্রিয়:")} {activeCount}
          </span>
          {inactiveCount > 0 && (
            <span
              style={{
                padding: "4px 10px",
                borderRadius: "12px",
                background: "#F1F5F9",
                color: "#64748B",
                fontWeight: 700,
              }}
            >
              {t("Inactive:", "নিষ্ক্রিয়:")} {inactiveCount}
            </span>
          )}
        </div>
      </div>

      {/* Recipient Cards Grid */}
      {loading ? (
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
            {t("Loading care recipients...", "সেবাগ্রহীতার তালিকা লোড হচ্ছে...")}
          </div>
        </div>
      ) : filteredRecipients.length === 0 ? (
        <div
          style={{
            padding: "48px 24px",
            textAlign: "center",
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "#EEF2FF",
              color: "#4F46E5",
              fontSize: "24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 14px",
            }}
          >
            👥
          </div>
          <h3 style={{ margin: "0 0 6px", fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
            {searchTerm.trim()
              ? t("No matching care recipients found", "কোন সেবাগ্রহীতা খুঁজে পাওয়া যায়নি")
              : t("No Care Recipients Added Yet", "এখনও কোন সেবাগ্রহীতা যোগ করা হয়নি")}
          </h3>
          <p style={{ margin: "0 0 18px", fontSize: "13px", color: "#64748b", maxWidth: "440px", marginLeft: "auto", marginRight: "auto" }}>
            {searchTerm.trim()
              ? t("Try adjusting your search terms or include inactive recipients.", "অন্য শব্দ দিয়ে খুঁজুন বা আর্কাইভকৃত তালিকা অন্তর্ভুক্ত করুন।")
              : t(
                  "Add family members, parents, or individuals under your care so you can quickly book nursing or home health services for them.",
                  "পরিবারের সদস্য বা প্রিয়জনদের যুক্ত করুন যাতে সহজেই তাঁদের জন্য নার্সিং বা হোম কেয়ার সেবা বুক করতে পারেন।",
                )}
          </p>
          {!searchTerm.trim() && (
            <button
              onClick={() => {
                setSelectedRecipient(null);
                setModalMode("add");
              }}
              style={{
                padding: "8px 20px",
                borderRadius: "8px",
                background: "#4F46E5",
                color: "#ffffff",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + {t("Add First Care Recipient", "প্রথম সেবাগ্রহীতা যোগ করুন")}
            </button>
          )}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
            gap: "16px",
          }}
        >
          {filteredRecipients.map((recipient) => {
            const dynamicAge = calculateAgeFromDob(recipient.dateOfBirth);
            return (
              <div
                key={recipient.id}
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: recipient.isActive ? "1px solid #e2e8f0" : "1px dashed #cbd5e1",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                  padding: "18px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  opacity: recipient.isActive ? 1 : 0.78,
                  position: "relative",
                  transition: "all 0.2s ease",
                }}
              >
                <div>
                  {/* Top card bar: badges */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {/* Relationship Badge */}
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "3px 8px",
                          borderRadius: "6px",
                          background: "#EEF2FF",
                          color: "#4338CA",
                          textTransform: "uppercase",
                        }}
                      >
                        {bn ? RELATIONSHIP_LABELS[recipient.relationship]?.bn : RELATIONSHIP_LABELS[recipient.relationship]?.en}
                      </span>
                      {/* Gender Badge */}
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: "6px",
                          background: "#F1F5F9",
                          color: "#475569",
                        }}
                      >
                        {bn ? GENDER_LABELS[recipient.gender]?.bn : GENDER_LABELS[recipient.gender]?.en}
                      </span>
                    </div>

                    {/* Status Badge */}
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "10px",
                        background: recipient.isActive ? "#DCFCE7" : "#F1F5F9",
                        color: recipient.isActive ? "#166534" : "#64748B",
                      }}
                    >
                      {recipient.isActive ? t("Active", "সক্রিয়") : t("Archived", "আর্কাইভ")}
                    </span>
                  </div>

                  {/* Recipient Full Name */}
                  <h4 style={{ margin: "0 0 8px", fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                    {recipient.fullName}
                  </h4>

                  {/* Age / DOB */}
                  <div style={{ fontSize: "13px", color: "#334155", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <span>🎂</span>
                    <span>
                      {recipient.dateOfBirth
                        ? `${t("DOB:", "জন্ম:")} ${recipient.dateOfBirth} (${dynamicAge !== null ? `${dynamicAge} ${t("yrs", "বছর")}` : ""})`
                        : recipient.approximateAge !== null && recipient.approximateAge !== undefined
                        ? `${t("Age:", "বয়স:")} ${recipient.approximateAge} ${t("yrs (approx)", "বছর (আনুমানিক)")}`
                        : t("Age not specified", "বয়স উল্লেখ নেই")}
                    </span>
                  </div>

                  {/* Phone */}
                  {recipient.primaryPhone && (
                    <div style={{ fontSize: "13px", color: "#334155", marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <span>📞</span>
                      <span>{recipient.primaryPhone}</span>
                    </div>
                  )}

                  {/* Address */}
                  <div style={{ fontSize: "12px", color: "#64748b", marginBottom: "8px", display: "flex", alignItems: "flex-start", gap: "6px" }}>
                    <span style={{ marginTop: "1px" }}>📍</span>
                    <span style={{ lineHeight: 1.4 }}>{recipient.address}</span>
                  </div>

                  {/* Special Instructions Indicator */}
                  {recipient.specialInstructions && (
                    <div
                      style={{
                        fontSize: "11px",
                        background: "#FEFCE8",
                        border: "1px solid #FEF08A",
                        padding: "4px 8px",
                        borderRadius: "4px",
                        color: "#854D0E",
                        marginTop: "6px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      <span>🔒</span>
                      <span>{t("Has special care instructions", "বিশেষ সেবা নির্দেশনা রয়েছে")}</span>
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: "16px",
                    paddingTop: "12px",
                    borderTop: "1px solid #f1f5f9",
                    gap: "8px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setDetailsRecipient(recipient)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#4F46E5",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      padding: "4px 6px",
                    }}
                  >
                    {t("View Details", "বিস্তারিত দেখুন")}
                  </button>

                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRecipient(recipient);
                        setModalMode("edit");
                      }}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                        background: "#ffffff",
                        color: "#334155",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {t("Edit", "সম্পাদনা")}
                    </button>

                    {recipient.isActive && (
                      <button
                        type="button"
                        onClick={() => setDeactivatingRecipient(recipient)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "6px",
                          border: "1px solid #fecaca",
                          background: "#fef2f2",
                          color: "#dc2626",
                          fontSize: "12px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        title={t("Deactivate recipient", "সেবাগ্রহীতা নিষ্ক্রিয় করুন")}
                      >
                        {t("Deactivate", "নিষ্ক্রিয়")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      <CareRecipientModal
        isOpen={modalMode !== null}
        mode={modalMode || "add"}
        recipient={selectedRecipient}
        onClose={() => setModalMode(null)}
        onSuccess={(rec) => {
          if (modalMode === "add") handleAddSuccess(rec);
          else handleEditSuccess(rec);
        }}
        lang={lang}
      />

      {/* Deactivate Confirmation Modal */}
      <DeactivateRecipientModal
        recipient={deactivatingRecipient}
        onClose={() => setDeactivatingRecipient(null)}
        onSuccess={handleDeactivateSuccess}
        lang={lang}
      />

      {/* Recipient Details Modal */}
      <CareRecipientDetailsModal
        recipient={detailsRecipient}
        onClose={() => setDetailsRecipient(null)}
        onEdit={(rec) => {
          setSelectedRecipient(rec);
          setModalMode("edit");
        }}
        onDeactivate={(rec) => setDeactivatingRecipient(rec)}
        lang={lang}
      />
    </div>
  );
};
