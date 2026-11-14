import React, { useEffect, useState } from "react";
import { verifyAponBondIdentity, type VerificationResult } from "../../services/verificationApi";
import { generateOfflineQrSvg } from "../../utils/qrGenerator";

interface IdentityVerificationModalProps {
  initialId?: string;
  onClose: () => void;
  lang: "en" | "bn";
}

export const IdentityVerificationModal: React.FC<IdentityVerificationModalProps> = ({
  initialId = "",
  onClose,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [inputVal, setInputVal] = useState(initialId);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  async function performVerification(idToVerify: string) {
    const trimmed = (idToVerify || "").trim();
    if (!trimmed) {
      setError(t("Please enter an Apon Bond Unique ID.", "অনুগ্রহ করে একটি আপন বন্ড ইউনিক আইডি লিখুন।"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await verifyAponBondIdentity(trimmed);
      setResult(data);
    } catch (err: any) {
      setResult(null);
      setError(err.message || t("Verification failed. Please check the ID.", "যাচাইকরণ ব্যর্থ হয়েছে। আইডিটি যাচাই করুন।"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialId && initialId.trim()) {
      performVerification(initialId.trim());
    }
  }, [initialId]);

  function handleCopyId(id: string) {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }

  function handleCopyLink(link: string) {
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const categoryColor =
    result?.accountCategory === "Nurse"
      ? { bg: "#047857", light: "#ECFDF5", text: "#065F46" }
      : result?.accountCategory === "Employee"
      ? { bg: "#0284C7", light: "#F0F9FF", text: "#0369A1" }
      : { bg: "#4F46E5", light: "#EEF2FF", text: "#3730A3" };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        backgroundColor: "rgba(15, 23, 42, 0.75)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
        fontFamily: "inherit",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "680px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid #E2E8F0",
          overflow: "hidden",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #042F2E 0%, #064E3B 100%)",
            color: "#ffffff",
            padding: "20px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                background: "rgba(255,255,255,0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "22px",
              }}
            >
              🛡️
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: "19px", fontWeight: 700, letterSpacing: "-0.01em" }}>
                {t("Apon Bond Identity Verification Desk", "আপন বন্ড পরিচয় ও আইডি কার্ড যাচাই")}
              </h2>
              <p style={{ margin: 0, fontSize: "13px", opacity: 0.85 }}>
                {t("Centralized Unique ID & Physical Card Verification", "কেন্দ্রীভূত ডিজিটাল ও ফিজিক্যাল আইডি কার্ড যাচাই ব্যবস্থা")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: "rgba(255,255,255,0.12)",
              border: "none",
              color: "#ffffff",
              fontSize: "18px",
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          {/* Search Box */}
          <div
            style={{
              background: "#F8FAFC",
              padding: "16px",
              borderRadius: "14px",
              border: "1px solid #E2E8F0",
              marginBottom: "24px",
            }}
          >
            <label
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 600,
                color: "#334155",
                marginBottom: "8px",
              }}
            >
              {t("Enter Apon Bond Unique ID Number:", "আপন বন্ড ইউনিক আইডি নম্বর লিখুন:")}
            </label>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value.toUpperCase())}
                placeholder="e.g. AB-NUR-000001, AB-CLI-000001, AB-EMP-000001"
                style={{
                  flex: "1 1 240px",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  border: "1.5px solid #CBD5E1",
                  fontSize: "15px",
                  fontWeight: 600,
                  letterSpacing: "0.05em",
                  color: "#0F172A",
                  outline: "none",
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") performVerification(inputVal);
                }}
              />
              <button
                type="button"
                onClick={() => performVerification(inputVal)}
                disabled={loading}
                style={{
                  padding: "12px 24px",
                  borderRadius: "10px",
                  border: "none",
                  background: "#0D9488",
                  color: "#ffffff",
                  fontSize: "14px",
                  fontWeight: 700,
                  cursor: loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  boxShadow: "0 2px 6px rgba(13, 148, 136, 0.3)",
                }}
              >
                {loading ? t("Verifying...", "যাচাই হচ্ছে...") : t("🔍 Verify Identity", "🔍 আইডি যাচাই করুন")}
              </button>
            </div>
            <div style={{ fontSize: "11px", color: "#64748B", marginTop: "8px" }}>
              {t(
                "Supported formats: Nurse (AB-NUR-XXXXXX), Client (AB-CLI-XXXXXX), Employee (AB-EMP-XXXXXX)",
                "সমর্থিত ফরম্যাট: নার্স (AB-NUR-XXXXXX), ক্লায়েন্ট (AB-CLI-XXXXXX), কর্মী (AB-EMP-XXXXXX)",
              )}
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FCA5A5",
                borderRadius: "12px",
                padding: "16px",
                color: "#991B1B",
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <span style={{ fontSize: "20px" }}>⚠️</span>
              <div style={{ fontSize: "14px", fontWeight: 600 }}>{error}</div>
            </div>
          )}

          {/* Verification Result Display */}
          {result && (
            <div
              style={{
                border: `2px solid ${result.isAccountActive ? "#10B981" : "#EF4444"}`,
                borderRadius: "18px",
                background: "#FFFFFF",
                boxShadow: "0 10px 25px -5px rgba(0,0,0,0.06)",
                overflow: "hidden",
              }}
            >
              {/* ID Card Top Ribbon */}
              <div
                style={{
                  background: result.isAccountActive ? categoryColor.bg : "#EF4444",
                  color: "#ffffff",
                  padding: "14px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "20px" }}>
                    {result.accountCategory === "Nurse" ? "🩺" : result.accountCategory === "Employee" ? "💼" : "👤"}
                  </span>
                  <div>
                    <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.08em", opacity: 0.9 }}>
                      {t("Official Apon Bond Identity", "অফিসিয়াল আপন বন্ড পরিচয়")}
                    </div>
                    <div style={{ fontSize: "16px", fontWeight: 800 }}>
                      {result.accountCategory} ID Card
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "12px",
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                  }}
                >
                  {result.isAccountActive
                    ? t("✓ VERIFIED ACTIVE", "✓ সক্রিয় ও ভেরিফাইড")
                    : t("⚠️ SUSPENDED / INACTIVE", "⚠️ স্থগিত / নিষ্ক্রিয়")}
                </div>
              </div>

              {/* ID Card Content */}
              <div style={{ padding: "20px 24px" }}>
                <div
                  style={{
                    display: "flex",
                    gap: "24px",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    marginBottom: "20px",
                  }}
                >
                  {/* Photo or Category Icon */}
                  <div style={{ textAlign: "center" }}>
                    {result.photoUrl ? (
                      <img
                        src={result.photoUrl}
                        alt={result.displayName}
                        style={{
                          width: "90px",
                          height: "90px",
                          borderRadius: "14px",
                          objectFit: "cover",
                          border: "3px solid #E2E8F0",
                          boxShadow: "0 4px 6px rgba(0,0,0,0.08)",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "90px",
                          height: "90px",
                          borderRadius: "14px",
                          background: categoryColor.light,
                          color: categoryColor.text,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "36px",
                          border: `2px solid ${categoryColor.bg}30`,
                        }}
                      >
                        {result.accountCategory === "Nurse" ? "🩺" : result.accountCategory === "Employee" ? "💼" : "👤"}
                      </div>
                    )}
                    <div
                      style={{
                        marginTop: "8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        color: categoryColor.text,
                        background: categoryColor.light,
                        padding: "2px 8px",
                        borderRadius: "6px",
                      }}
                    >
                      {result.accountCategory}
                    </div>
                  </div>

                  {/* Identity Attributes */}
                  <div style={{ flex: "1 1 260px" }}>
                    {/* Unique ID with Copy */}
                    <div style={{ marginBottom: "12px" }}>
                      <div style={{ fontSize: "11px", color: "#64748B", fontWeight: 600, textTransform: "uppercase" }}>
                        {t("Permanent Identity Number", "স্থায়ী পরিচয় নম্বর")}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "2px" }}>
                        <span
                          style={{
                            fontSize: "20px",
                            fontWeight: 800,
                            fontFamily: "monospace",
                            letterSpacing: "0.05em",
                            color: "#0F172A",
                          }}
                        >
                          {result.uniqueId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyId(result.uniqueId)}
                          style={{
                            padding: "4px 10px",
                            borderRadius: "6px",
                            border: "1px solid #CBD5E1",
                            background: copiedId ? "#DCFCE7" : "#F8FAFC",
                            color: copiedId ? "#166534" : "#475569",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                        >
                          {copiedId ? t("✓ Copied", "✓ কপি হয়েছে") : t("📋 Copy", "📋 কপি")}
                        </button>
                      </div>
                    </div>

                    {/* Display Name */}
                    <div style={{ marginBottom: "12px" }}>
                      <div style={{ fontSize: "11px", color: "#64748B", fontWeight: 600, textTransform: "uppercase" }}>
                        {t("Registered Name", "নিবন্ধিত নাম")}
                      </div>
                      <div style={{ fontSize: "17px", fontWeight: 700, color: "#1E293B" }}>
                        {result.displayName}
                      </div>
                    </div>

                    {/* Registration / Issue Date */}
                    <div>
                      <div style={{ fontSize: "11px", color: "#64748B", fontWeight: 600, textTransform: "uppercase" }}>
                        {t("Issue / Registration Date", "ইস্যু / নিবন্ধনের তারিখ")}
                      </div>
                      <div style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>
                        {new Date(result.issuedAt).toLocaleDateString(bn ? "bn-BD" : "en-US", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </div>
                    </div>
                  </div>

                  {/* QR Code Container */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "6px",
                      background: "#F8FAFC",
                      padding: "10px",
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                    }}
                  >
                    <div
                      dangerouslySetInnerHTML={{
                        __html: generateOfflineQrSvg(result.qrVerificationUrl, 100),
                      }}
                    />
                    <div style={{ fontSize: "10px", fontWeight: 600, color: "#64748B" }}>
                      {t("Scan for live verification", "স্ক্যান করে যাচাই করুন")}
                    </div>
                  </div>
                </div>

                {/* Clinical Verification Distinction Section (CRITICAL REQUIREMENT) */}
                {result.accountCategory === "Nurse" && (
                  <div
                    style={{
                      background: result.isClinicalApproved ? "#F0FDF4" : "#FFFBEB",
                      border: `1.5px solid ${result.isClinicalApproved ? "#86EFAC" : "#FDE68A"}`,
                      borderRadius: "12px",
                      padding: "14px 16px",
                      marginBottom: "16px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                      <span style={{ fontSize: "18px" }}>{result.isClinicalApproved ? "🩺✓" : "⏳"}</span>
                      <strong style={{ fontSize: "14px", color: result.isClinicalApproved ? "#166534" : "#92400E" }}>
                        {result.isClinicalApproved
                          ? t("BNMC Clinical Approval: Verified Registered Nurse", "বিএনএমসি ক্লিনিক্যাল অনুমোদন: ভেরিফাইড রেজিস্টার্ড নার্স")
                          : t("Clinical Care Approval: Under Review / Pending", "ক্লিনিক্যাল অনুমোদন: চিকিৎসাগত সেবা প্রদানের অনুমতি প্রক্রিয়াধীন")}
                      </strong>
                    </div>
                    {result.bnmcCategory && (
                      <div style={{ fontSize: "12px", color: "#166534", fontWeight: 600, marginBottom: "4px" }}>
                        {t("BNMC Category:", "বিএনএমসি ক্যাটাগরি:")} {result.bnmcCategory}
                      </div>
                    )}
                    <div style={{ fontSize: "12px", color: result.isClinicalApproved ? "#15803D" : "#B45309" }}>
                      {result.isClinicalApproved
                        ? t(
                            "This professional has completed Bangladesh Nursing & Midwifery Council (BNMC) verification and is clinically authorized for in-home patient care.",
                            "এই পেশাজীবী বাংলাদেশ নার্সিং ও মিডওয়াইফারি কাউন্সিল (BNMC) যাচাই সম্পন্ন করেছেন এবং বাসা-বাড়িতে রোগী পরিচর্যার জন্য ক্লিনিক্যালি অনুমোদিত।",
                          )
                        : t(
                            "A valid Apon Bond ID confirms account identity registration only. Active clinical practice requires BNMC credential verification by the clinical administration desk.",
                            "আপন বন্ড আইডি কেবল অ্যাকাউন্ট রেজিস্ট্রেশন নিশ্চিত করে। সক্রিয় ক্লিনিক্যাল সেবার জন্য প্রশাসনিক ডেস্ক কর্তৃক বিএনএমসি ভেরিফিকেশন বাধ্যতামূলক।",
                          )}
                    </div>
                  </div>
                )}

                {/* Privacy & Anti-Tamper Notice */}
                <div
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: "10px",
                    padding: "12px 14px",
                    fontSize: "11px",
                    color: "#64748B",
                    lineHeight: 1.5,
                  }}
                >
                  🔒 <strong>{t("Privacy & Tamper Protection:", "গোপনীয়তা ও নিরাপত্তা সতর্কতা:")}</strong>{" "}
                  {t(
                    "Personal phone numbers, addresses, national identity card (NID) files, and private documents are protected by strict privacy controls and are never displayed on public verification.",
                    "রোগী বা ব্যবহারকারীর ব্যক্তিগত ফোন নম্বর, ঠিকানা, এনআইডি এবং ব্যক্তিগত নথিপত্র সম্পূর্ণ সুরক্ষিত এবং তা পাবলিক ভেরিফিকেশনে কখনো প্রকাশ করা হয় না।",
                  )}
                </div>

                {/* Actions: Copy Link & Print ID Card */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: "20px",
                    gap: "10px",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleCopyLink(result.qrVerificationUrl)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: "8px",
                      border: "1px solid #CBD5E1",
                      background: copiedLink ? "#DCFCE7" : "#FFFFFF",
                      color: copiedLink ? "#166534" : "#334155",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    {copiedLink ? t("✓ Verification Link Copied", "✓ লিংক কপি হয়েছে") : t("🔗 Copy Verification Link", "🔗 ভেরিফিকেশন লিংক কপি")}
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{
                      padding: "9px 18px",
                      borderRadius: "8px",
                      border: "none",
                      background: "#0F172A",
                      color: "#FFFFFF",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    🖨️ {t("Print / Save ID Card", "আইডি কার্ড প্রিন্ট / সংরক্ষণ")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
