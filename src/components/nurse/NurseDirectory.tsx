import React, { useEffect, useState } from "react";
import { getPublicNurses, type PublicNurseCard } from "../../services/nurseApi";

interface NurseDirectoryProps {
  onClose: () => void;
  lang: "en" | "bn";
  onToggleLang?: () => void;
  onVerifyId?: (uniqueId: string) => void;
}

export const NurseDirectory: React.FC<NurseDirectoryProps> = ({
  onClose,
  lang,
  onToggleLang,
  onVerifyId,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [nurses, setNurses] = useState<PublicNurseCard[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  function loadNurses() {
    setLoading(true);
    setError(null);
    getPublicNurses()
      .then((data) => {
        setNurses(data || []);
      })
      .catch((err: any) => {
        setError(
          err.message ||
            t(
              "Unable to load the nurse directory. Please try again.",
              "নার্স তালিকা লোড করা সম্ভব হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
            ),
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    loadNurses();
  }, []);

  function formatDigits(num: number): string {
    if (!bn) return String(num);
    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(num).replace(/[0-9]/g, (d) => bnDigits[Number(d)]);
  }

  function formatGender(gender: string): string {
    const g = (gender || "").trim().toLowerCase();
    if (g === "female" || g === "মহিলা") return t("Female", "মহিলা");
    if (g === "male" || g === "পুরুষ") return t("Male", "পুরুষ");
    return gender;
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "var(--surface, #f8fafc)",
        color: "var(--text, #0f172a)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "inherit",
      }}
    >
      {/* Top Header Bar */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 24px",
          background: "#042F2E",
          color: "#ffffff",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 2px 10px rgba(0,0,0,0.15)",
          flexWrap: "wrap",
          gap: "12px",
          flexShrink: 0,
        }}
      >
        {/* Brand & Page Identifier */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <button
            onClick={onClose}
            aria-label={t("Go to home page", "হোমপেজে যান")}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "12px",
              color: "inherit",
              textAlign: "left",
            }}
          >
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                background: "#0D9488",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
                color: "#ffffff",
                boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
              }}
            >
              👩‍⚕️
            </div>
            <div>
              <div style={{ fontSize: "17px", fontWeight: 800, letterSpacing: "0.4px" }}>
                Apon<span style={{ color: "#38BDF8" }}>Bond</span> · {t("Nurse Directory", "নার্স ডিরেক্টরি")}
              </div>
              <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.72)", fontWeight: 500 }}>
                {t("Approved Professional Healthcare Personnel", "প্রশাসনিক অনুমোদনপ্রাপ্ত পেশাদার নার্সবৃন্দ")}
              </div>
            </div>
          </button>
        </div>

        {/* Right Header Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {onToggleLang && (
            <button
              onClick={onToggleLang}
              style={{
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#ffffff",
                padding: "6px 12px",
                borderRadius: "6px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
              title={t("Toggle Language", "ভাষা পরিবর্তন")}
            >
              {bn ? "English" : "বাংলা"}
            </button>
          )}

          <button
            onClick={onClose}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#0D9488",
              color: "#ffffff",
              border: "none",
              padding: "7px 16px",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "background 0.15s ease",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = "#0f766e";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "#0D9488";
            }}
          >
            <span>←</span>
            <span>{t("Back to Home", "হোমপেজে ফিরুন")}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "32px 20px 48px",
          background: "var(--surface-soft, #f8fafc)",
        }}
      >
        <div style={{ maxWidth: "1140px", margin: "0 auto", width: "100%" }}>
          {/* Hero Banner Section */}
          <div
            style={{
              textAlign: "center",
              marginBottom: "36px",
              padding: "24px 16px 12px",
            }}
          >
            <div
              style={{
                display: "inline-block",
                padding: "4px 14px",
                borderRadius: "20px",
                background: "rgba(13, 148, 136, 0.1)",
                color: "#0D9488",
                fontSize: "12.5px",
                fontWeight: 700,
                marginBottom: "10px",
                letterSpacing: "0.5px",
                textTransform: "uppercase",
              }}
            >
              {t("Apon Bond Healthcare Personnel", "আপন বন্ড স্বাস্থ্যসেবা কর্মী")}
            </div>
            <h1
              style={{
                fontSize: "clamp(24px, 4vw, 32px)",
                fontWeight: 800,
                color: "var(--text, #0f172a)",
                margin: "0 0 10px",
                lineHeight: 1.25,
              }}
            >
              {t("Our Approved Nurses", "আমাদের অনুমোদিত নার্সবৃন্দ")}
            </h1>
            <p
              style={{
                fontSize: "15px",
                color: "var(--muted, #64748b)",
                maxWidth: "680px",
                margin: "0 auto",
                lineHeight: 1.6,
              }}
            >
              {t(
                "Every nurse listed here has completed verification and received clinical administration approval from Apon Bond Healthcare.",
                "এখানে তালিকাভুক্ত প্রত্যেক নার্স আপন বন্ড হেলথকেয়ারের ক্লিনিক্যাল অ্যাডমিনিস্ট্রেশন কর্তৃক সনদ যাচাই ও অনুমোদিত।",
              )}
            </p>
          </div>

          {/* Loading State */}
          {loading && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "60px 20px",
                color: "var(--muted, #64748b)",
              }}
            >
              <div
                style={{
                  width: "44px",
                  height: "44px",
                  border: "4px solid rgba(13, 148, 136, 0.2)",
                  borderTopColor: "#0D9488",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                  marginBottom: "16px",
                }}
              />
              <style>{`
                @keyframes spin {
                  to { transform: rotate(360deg); }
                }
              `}</style>
              <p style={{ fontSize: "15px", fontWeight: 600, margin: 0 }}>
                {t("Loading nurse directory...", "নার্স তালিকা লোড হচ্ছে...")}
              </p>
            </div>
          )}

          {/* Error State */}
          {!loading && error && (
            <div
              style={{
                maxWidth: "520px",
                margin: "0 auto",
                padding: "24px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "12px",
                textAlign: "center",
                color: "#991b1b",
              }}
            >
              <div style={{ fontSize: "32px", marginBottom: "8px" }}>⚠️</div>
              <h3 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 8px" }}>
                {t("Unable to Load Directory", "তালিকা লোড করা যায়নি")}
              </h3>
              <p style={{ fontSize: "14px", margin: "0 0 16px", color: "#7f1d1d" }}>{error}</p>
              <button
                onClick={loadNurses}
                style={{
                  background: "#dc2626",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 18px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Retry", "পুনরায় চেষ্টা করুন")}
              </button>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && nurses.length === 0 && (
            <div
              style={{
                maxWidth: "540px",
                margin: "40px auto",
                padding: "48px 24px",
                background: "var(--surface, #ffffff)",
                border: "1px solid var(--border, #e2edf4)",
                borderRadius: "16px",
                textAlign: "center",
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)",
              }}
            >
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "50%",
                  background: "rgba(13, 148, 136, 0.1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "32px",
                  margin: "0 auto 16px",
                }}
              >
                👩‍⚕️
              </div>
              <h3
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  color: "var(--text, #0f172a)",
                  margin: "0 0 8px",
                }}
              >
                {t("No Nurses Currently Listed", "বর্তমানে কোনো নার্স তালিকাভুক্ত নেই")}
              </h3>
              <p
                style={{
                  fontSize: "14px",
                  color: "var(--muted, #64748b)",
                  margin: "0 0 20px",
                  lineHeight: 1.6,
                }}
              >
                {t(
                  "Our administration team is currently reviewing new nurse applications. Approved professionals will appear here shortly.",
                  "আমাদের অ্যাডমিন টিম বর্তমানে নতুন নার্স আবেদন যাচাই করছে। অনুমোদিত নার্সবৃন্দ অতি শীঘ্রই এখানে প্রদর্শিত হবেন।",
                )}
              </p>
              <button
                onClick={onClose}
                style={{
                  background: "#0D9488",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 20px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Return to Home", "হোমপেজে ফিরুন")}
              </button>
            </div>
          )}

          {/* Approved Nurses Grid */}
          {!loading && !error && nurses.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "24px",
              }}
            >
              {nurses.map((nurse) => (
                <div
                  key={nurse.id}
                  style={{
                    background: "var(--surface, #ffffff)",
                    borderRadius: "14px",
                    border: "1px solid var(--border, #e2edf4)",
                    padding: "24px 20px",
                    boxShadow: "0 4px 16px rgba(15, 23, 42, 0.05)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    transition: "transform 0.2s ease, box-shadow 0.2s ease",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.transform = "translateY(-3px)";
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      "0 8px 24px rgba(13, 148, 136, 0.12)";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.transform = "translateY(0)";
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      "0 4px 16px rgba(15, 23, 42, 0.05)";
                  }}
                >
                  {/* Field 1: Profile Photo */}
                  <div
                    style={{
                      position: "relative",
                      width: "110px",
                      height: "110px",
                      marginBottom: "16px",
                    }}
                  >
                    {nurse.photoUrl ? (
                      <img
                        src={nurse.photoUrl}
                        alt={nurse.fullName}
                        style={{
                          width: "100%",
                          height: "100%",
                          borderRadius: "50%",
                          objectFit: "cover",
                          border: "3px solid #0D9488",
                          boxShadow: "0 4px 12px rgba(13, 148, 136, 0.2)",
                        }}
                        onError={(e) => {
                          // Hide image and display fallback avatar if loading fails
                          const target = e.currentTarget as HTMLImageElement;
                          target.style.display = "none";
                          const fallback = target.nextElementSibling as HTMLElement | null;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: "50%",
                        background: "linear-gradient(135deg, #e0f2fe 0%, #ccfbf1 100%)",
                        border: "3px solid #0D9488",
                        display: nurse.photoUrl ? "none" : "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "44px",
                        boxShadow: "0 4px 12px rgba(13, 148, 136, 0.15)",
                      }}
                    >
                      👩‍⚕️
                    </div>
                  </div>

                  {/* Field 2: Full Name */}
                  <h2
                    style={{
                      fontSize: "18px",
                      fontWeight: 700,
                      color: "var(--text, #0f172a)",
                      margin: "0 0 6px",
                      lineHeight: 1.3,
                    }}
                  >
                    {nurse.fullName}
                  </h2>

                  {/* Apon Bond Unique Identity & BNMC Status */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", marginBottom: "12px" }}>
                    {nurse.uniqueId && (
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "12px",
                          fontWeight: 700,
                          fontFamily: "monospace",
                          color: "#065F46",
                          background: "#ECFDF5",
                          border: "1px solid #A7F3D0",
                          padding: "2px 10px",
                          borderRadius: "14px",
                        }}
                      >
                        <span>🛡️ ID: {nurse.uniqueId}</span>
                        <span style={{ fontSize: "10px", color: "#047857", fontWeight: 700 }}>✓ Verified</span>
                      </div>
                    )}
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#166534",
                        background: "#DCFCE7",
                        padding: "2px 8px",
                        borderRadius: "10px",
                        fontWeight: 600,
                      }}
                    >
                      🩺 {t("BNMC Verified Clinical Nurse", "বিএনএমসি অনুমোদিত ক্লিনিক্যাল নার্স")}
                    </span>
                  </div>

                  {/* Fields 3 & 4: Age & Gender */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "12px",
                      fontSize: "13px",
                      color: "var(--muted, #64748b)",
                      marginBottom: "16px",
                      padding: "4px 12px",
                      background: "var(--surface-soft, #f8fafc)",
                      borderRadius: "20px",
                      border: "1px solid var(--border, #e2edf4)",
                    }}
                  >
                    <span>
                      <strong>{t("Age", "বয়স")}:</strong> {formatDigits(nurse.age)}{" "}
                      {t("yrs", "বছর")}
                    </span>
                    <span style={{ color: "var(--border, #cbd5e1)" }}>•</span>
                    <span>
                      <strong>{t("Gender", "লিঙ্গ")}:</strong> {formatGender(nurse.gender)}
                    </span>
                  </div>

                  {/* Divider */}
                  <div
                    style={{
                      width: "100%",
                      height: "1px",
                      background: "var(--border, #e2edf4)",
                      marginBottom: "16px",
                    }}
                  />

                  {/* Fields 5 & 6: Qualification & Experience */}
                  <div
                    style={{
                      width: "100%",
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                      textAlign: "left",
                    }}
                  >
                    {/* Field 5: Educational Qualification */}
                    <div
                      style={{
                        background: "var(--surface-soft, #f8fafc)",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: "1px solid var(--border, #e2edf4)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: "#0D9488",
                          marginBottom: "3px",
                          letterSpacing: "0.3px",
                        }}
                      >
                        🎓 {t("Educational Qualification", "শিক্ষাগত যোগ্যতা")}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 500,
                          color: "var(--text, #0f172a)",
                          lineHeight: 1.4,
                        }}
                      >
                        {nurse.education}
                      </div>
                    </div>

                    {/* Field 6: Work Experience */}
                    <div
                      style={{
                        background: "var(--surface-soft, #f8fafc)",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: "1px solid var(--border, #e2edf4)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          color: "#0284C7",
                          marginBottom: "3px",
                          letterSpacing: "0.3px",
                        }}
                      >
                        💼 {t("Work Experience", "কাজের অভিজ্ঞতা")}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 500,
                          color: "var(--text, #0f172a)",
                          lineHeight: 1.4,
                        }}
                      >
                        {nurse.experience}
                      </div>
                    </div>

                    {/* Verify ID Card Button */}
                    {nurse.uniqueId && onVerifyId && (
                      <button
                        type="button"
                        onClick={() => onVerifyId(nurse.uniqueId!)}
                        style={{
                          marginTop: "14px",
                          width: "100%",
                          padding: "8px 12px",
                          borderRadius: "8px",
                          border: "1px solid #CBD5E1",
                          background: "#F8FAFC",
                          color: "#0F172A",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "6px",
                          transition: "all 0.15s ease",
                        }}
                        onMouseEnter={(e) => {
                          (e.currentTarget as HTMLElement).style.background = "#E2E8F0";
                        }}
                        onMouseLeave={(e) => {
                          (e.currentTarget as HTMLElement).style.background = "#F8FAFC";
                        }}
                      >
                        🛡️ {t("Verify ID Card", "আইডি কার্ড যাচাই")}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Reassurance Footer Notice */}
          <div
            style={{
              marginTop: "48px",
              padding: "20px 24px",
              background: "rgba(13, 148, 136, 0.05)",
              border: "1px solid rgba(13, 148, 136, 0.15)",
              borderRadius: "12px",
              display: "flex",
              alignItems: "center",
              gap: "16px",
              color: "var(--muted, #475569)",
              fontSize: "13px",
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontSize: "24px", flexShrink: 0 }}>🛡️</div>
            <div>
              <strong style={{ color: "var(--text, #0f172a)" }}>
                {t("Clinical Standard & Quality Assurance", "ক্লিনিক্যাল মান ও গুণগত নিশ্চয়তা")}:
              </strong>{" "}
              {t(
                "All nurses featured in this public directory have been vetted by Apon Bond Healthcare clinical operations. We ensure professional competence, certified healthcare backgrounds, and ethical patient care standards.",
                "এই পাবলিক তালিকায় প্রদর্শিত সকল নার্স আপন বন্ড হেলথকেয়ারের ক্লিনিক্যাল টিম কর্তৃক যাচাইকৃত। আমরা প্রতিটি সেবায় পেশাদার যোগ্যতা, সনদ ও রোগীর নিরাপত্তা নিশ্চিত করি।",
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
