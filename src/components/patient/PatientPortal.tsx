import React, { useEffect, useState } from "react";
import { useAuthenticatedAvatar } from "../../hooks/useAuthenticatedAvatar";
import type { AuthUser } from "../../services/authApi";
import { cancelPatientBooking, getMyBookings, type Booking } from "../../services/bookingApi";
import { CareRecipientsTab } from "./CareRecipientsTab";
import { ClientProfileTab } from "./ClientProfileTab";

interface PatientPortalProps {
  currentUser: AuthUser;
  onClose: () => void;
  onLogout: () => void;
  onBookNewCare: () => void;
  lang: "en" | "bn";
  initialTab?: "bookings" | "care-recipients" | "profile";
  onUserUpdate?: (updatedUser: AuthUser) => void;
}

export const PatientPortal: React.FC<PatientPortalProps> = ({
  currentUser,
  onClose,
  onLogout,
  onBookNewCare,
  lang,
  initialTab,
  onUserUpdate,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [userState, setUserState] = useState<AuthUser>(currentUser);
  const { blobUrl: headerAvatarBlobUrl } = useAuthenticatedAvatar(userState.profilePictureUrl);

  useEffect(() => {
    setUserState(currentUser);
  }, [currentUser]);

  const [activeTab, setActiveTab] = useState<"bookings" | "care-recipients" | "profile">(
    initialTab || "bookings",
  );
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED">("ALL");
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState<boolean>(false);

  function handleCopyUid(uid: string) {
    if (!uid) return;
    navigator.clipboard.writeText(uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  }

  // Cancellation modal state
  const [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("Schedule changed");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = useState<string | null>(null);

  function loadBookings() {
    setLoading(true);
    setError(null);
    getMyBookings()
      .then((data) => {
        setBookings(data);
      })
      .catch((err: any) => {
        setError(
          err.message ||
            t(
              "Unable to load your care booking history. Please try again.",
              "আপনার সেবার বুকিং ইতিহাস লোড করা যায়নি। পুনরায় চেষ্টা করুন।",
            ),
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function handleConfirmCancel() {
    if (!cancellingBooking) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      const res = await cancelPatientBooking(cancellingBooking.id, cancelReason);
      setCancelSuccess(
        t(
          `Care request #${cancellingBooking.referenceCode} was cancelled successfully.`,
          `সেবার অনুরোধ #${cancellingBooking.referenceCode} সফলভাবে বাতিল করা হয়েছে।`,
        ),
      );
      setBookings((prev) =>
        prev.map((b) => (b.id === cancellingBooking.id ? { ...b, status: "CANCELLED" } : b)),
      );
      setTimeout(() => {
        setCancellingBooking(null);
        setCancelSuccess(null);
      }, 1500);
    } catch (err: any) {
      setCancelError(
        err.message ||
          t(
            "Failed to cancel booking. Please try again or call our care desk.",
            "বুকিং বাতিল করা যায়নি। পুনরায় চেষ্টা করুন বা কেয়ার ডেস্কে কল করুন।",
          ),
      );
    } finally {
      setCancelLoading(false);
    }
  }

  const totalBookings = bookings.length;
  const pendingCount = bookings.filter((b) => b.status === "PENDING").length;
  const confirmedCount = bookings.filter((b) => b.status === "CONFIRMED").length;
  const completedCount = bookings.filter((b) => b.status === "COMPLETED").length;

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      b.serviceTitle.toLowerCase().includes(term) ||
      b.area.toLowerCase().includes(term) ||
      b.referenceCode.toLowerCase().includes(term) ||
      (b.assignedNurseName && b.assignedNurseName.toLowerCase().includes(term))
    );
  });

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "var(--bg-main, #f8fafc)",
        color: "var(--text-main, #0f172a)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "inherit",
      }}
    >
      {/* Top Application Bar */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          background: "#0F172A",
          color: "#ffffff",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "50%",
              background: "#4F46E5",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "18px",
              color: "#ffffff",
              overflow: "hidden",
              border: "1.5px solid rgba(255,255,255,0.4)",
              flexShrink: 0,
            }}
          >
            {headerAvatarBlobUrl ? (
              <img
                src={headerAvatarBlobUrl}
                alt={userState.fullName}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <span>{userState.fullName ? userState.fullName.charAt(0).toUpperCase() : "👤"}</span>
            )}
          </div>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, letterSpacing: "0.5px" }}>
              {t("Apon Bond Healthcare · Client Portal", "আপন বন্ড হেলথকেয়ার · ক্লায়েন্ট পোর্টাল")}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)" }}>
              {t("Personal Care Requests & Booking Management", "ব্যক্তিগত সেবা অনুরোধ ও বুকিং ব্যবস্থাপনা")}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <button
            onClick={onBookNewCare}
            style={{
              background: "#4F46E5",
              color: "#ffffff",
              border: "none",
              padding: "7px 14px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
            }}
            title={t("Request a new care service", "নতুন সেবার অনুরোধ পাঠান")}
          >
            <span>+</span>
            <span>{t("Book New Care", "নতুন সেবা বুক করুন")}</span>
          </button>

          {/* Permanent Client Unique ID Badge with Copy */}
          {userState.uniqueId && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                background: "rgba(255,255,255,0.15)",
                border: "1px solid rgba(255,255,255,0.3)",
                padding: "5px 12px",
                borderRadius: "20px",
                fontSize: "12px",
                color: "#FFFFFF",
              }}
            >
              <span>🛡️ {t("Client ID:", "ক্লায়েন্ট আইডি:")}</span>
              <span style={{ fontWeight: 800, fontFamily: "monospace", letterSpacing: "0.05em", color: "#C7D2FE" }}>
                {userState.uniqueId}
              </span>
              <button
                type="button"
                onClick={() => handleCopyUid(userState.uniqueId || "")}
                title={t("Copy Client ID", "ক্লায়েন্ট আইডি কপি করুন")}
                style={{
                  background: copiedUid ? "#10B981" : "rgba(255,255,255,0.2)",
                  border: "none",
                  borderRadius: "4px",
                  color: "#ffffff",
                  fontSize: "11px",
                  padding: "2px 6px",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                {copiedUid ? "✓" : "📋"}
              </button>
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 14px",
              borderRadius: "20px",
              background: "rgba(255,255,255,0.12)",
              fontSize: "13px",
            }}
          >
            <span style={{ fontWeight: 600 }}>{userState.fullName}</span>
            <span
              style={{
                fontSize: "10px",
                padding: "2px 8px",
                borderRadius: "10px",
                background: "#10B981",
                color: "#ffffff",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              {userState.role === "PATIENT" ? "CLIENT" : userState.role}
            </span>
          </div>

          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "1px solid rgba(255,255,255,0.25)",
              color: "#ffffff",
              padding: "6px 12px",
              borderRadius: "6px",
              fontSize: "12px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
            title={t("Return to main website", "মূল ওয়েবসাইটে ফিরে যান")}
          >
            <span>←</span>
            <span>{t("Back to Website", "ওয়েবসাইটে ফিরুন")}</span>
          </button>

          <button
            onClick={() => {
              if (confirm(t("Are you sure you want to sign out?", "আপনি কি নিশ্চিত যে লগআউট করতে চান?"))) {
                onLogout();
              }
            }}
            style={{
              background: "rgba(239, 68, 68, 0.15)",
              border: "1px solid rgba(239, 68, 68, 0.4)",
              color: "#fca5a5",
              padding: "6px 12px",
              borderRadius: "6px",
              fontSize: "12px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
            title={t("Sign out of portal", "পোর্টাল থেকে লগআউট")}
          >
            <span>🚪</span>
            <span>{t("Sign Out", "লগআউট")}</span>
          </button>
        </div>
      </header>

      {/* Portal Navigation Tab Bar */}
      <nav
        style={{
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          overflowX: "auto",
          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab("bookings")}
          style={{
            padding: "12px 18px",
            fontSize: "13px",
            fontWeight: 700,
            color: activeTab === "bookings" ? "#4F46E5" : "#64748B",
            background: "transparent",
            border: "none",
            borderBottom: activeTab === "bookings" ? "3px solid #4F46E5" : "3px solid transparent",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            transition: "all 0.15s ease",
          }}
        >
          <span>📅</span>
          <span>{t("Care Bookings & History", "সেবা বুকিং ও ইতিহাস")}</span>
          <span
            style={{
              fontSize: "11px",
              padding: "1px 7px",
              borderRadius: "10px",
              background: activeTab === "bookings" ? "#EEF2FF" : "#F1F5F9",
              color: activeTab === "bookings" ? "#4F46E5" : "#64748B",
              fontWeight: 700,
            }}
          >
            {bookings.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("care-recipients")}
          style={{
            padding: "12px 18px",
            fontSize: "13px",
            fontWeight: 700,
            color: activeTab === "care-recipients" ? "#4F46E5" : "#64748B",
            background: "transparent",
            border: "none",
            borderBottom: activeTab === "care-recipients" ? "3px solid #4F46E5" : "3px solid transparent",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            transition: "all 0.15s ease",
          }}
        >
          <span>👥</span>
          <span>{t("Care Recipients Directory", "সেবাগ্রহীতা ডিরেক্টরি")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          style={{
            padding: "12px 18px",
            fontSize: "13px",
            fontWeight: 700,
            color: activeTab === "profile" ? "#4F46E5" : "#64748B",
            background: "transparent",
            border: "none",
            borderBottom: activeTab === "profile" ? "3px solid #4F46E5" : "3px solid transparent",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            transition: "all 0.15s ease",
          }}
        >
          <span>👤</span>
          <span>{t("Client Profile & Account", "ক্লায়েন্ট প্রোফাইল ও অ্যাকাউন্ট")}</span>
        </button>
      </nav>

      {/* Main Workspace Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "20px" }}>
          
          {activeTab === "bookings" && (
            <>
          {/* Header Title & Actions */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "var(--text-main, #0f172a)" }}>
                {t("My Care Requests & History", "আমার সেবার অনুরোধ ও ইতিহাস")}
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                {t(
                  "Track the status of your family's care bookings, assigned nurse details, and schedules.",
                  "পরিবারের সেবার বর্তমান অবস্থা, নিয়োগকৃত নার্সের তথ্য ও সময়সূচী ট্র্যাক করুন।",
                )}
              </p>
            </div>
            
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={loadBookings}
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
                onClick={onBookNewCare}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 16px",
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
                <span>{t("Book Care", "সেবা বুক করুন")}</span>
              </button>
            </div>
          </div>

          {/* Metric Summary Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "16px",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: "12px",
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                {t("Total Bookings", "মোট বুকিং")}
              </div>
              <div style={{ fontSize: "28px", fontWeight: 800, color: "#4F46E5", marginTop: "4px" }}>
                {totalBookings}
              </div>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "12px",
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                {t("Confirmed Care", "নিশ্চিত সেবা")}
              </div>
              <div style={{ fontSize: "28px", fontWeight: 800, color: "#16A34A", marginTop: "4px" }}>
                {confirmedCount}
              </div>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "12px",
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                {t("Pending Review", "পর্যালোচনাধীন")}
              </div>
              <div style={{ fontSize: "28px", fontWeight: 800, color: "#D97706", marginTop: "4px" }}>
                {pendingCount}
              </div>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "12px",
                padding: "18px 20px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                {t("Completed Visits", "সম্পন্ন সেবা")}
              </div>
              <div style={{ fontSize: "28px", fontWeight: 800, color: "#0284C7", marginTop: "4px" }}>
                {completedCount}
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              padding: "16px",
              border: "1px solid #e2e8f0",
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {(["ALL", "PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 600,
                    border: "1px solid",
                    borderColor: statusFilter === status ? "#4F46E5" : "#cbd5e1",
                    background: statusFilter === status ? "#4F46E5" : "#ffffff",
                    color: statusFilter === status ? "#ffffff" : "#475569",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {status === "ALL"
                    ? t("All Requests", "সব অনুরোধ")
                    : status === "CONFIRMED"
                      ? t("Confirmed", "নিশ্চিত")
                      : status === "PENDING"
                        ? t("Pending", "অপেক্ষমান")
                        : status === "COMPLETED"
                          ? t("Completed", "সম্পন্ন")
                          : t("Cancelled", "বাতিল")}
                </button>
              ))}
            </div>

            <div style={{ position: "relative", minWidth: "260px", flex: 1, maxWidth: "400px" }}>
              <input
                type="text"
                placeholder={t("Search by reference, service, area...", "রেফারেন্স, সেবা বা এলাকা খুঁজুন...")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px 8px 32px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  outline: "none",
                }}
              />
              <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }}>
                🔍
              </span>
            </div>
          </div>

          {/* Booking List */}
          {loading && (
            <div style={{ textAlign: "center", padding: "48px 0", color: "#64748b" }}>
              <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
              <div>{t("Loading care booking records...", "সেবার তালিকা লোড হচ্ছে...")}</div>
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                borderRadius: "12px",
                padding: "20px",
                textAlign: "center",
              }}
            >
              <p style={{ margin: "0 0 12px", fontSize: "14px", fontWeight: 600 }}>{error}</p>
              <button
                onClick={loadBookings}
                style={{
                  background: "#dc2626",
                  color: "#ffffff",
                  border: "none",
                  padding: "6px 14px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Retry", "পুনরায় চেষ্টা করুন")}
              </button>
            </div>
          )}

          {!loading && !error && filteredBookings.length === 0 && (
            <div
              style={{
                background: "#ffffff",
                border: "1px dashed #cbd5e1",
                borderRadius: "12px",
                padding: "48px 16px",
                textAlign: "center",
                color: "#64748b",
              }}
            >
              <div style={{ fontSize: "36px", marginBottom: "8px" }}>🩺</div>
              <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#0f172a" }}>
                {t("No care requests found", "কোনো সেবার অনুরোধ পাওয়া যায়নি")}
              </h3>
              <p style={{ margin: "0 0 16px", fontSize: "13px" }}>
                {searchTerm || statusFilter !== "ALL"
                  ? t("Try adjusting your search query or filters.", "অনুসন্ধান বা ফিল্টার পরিবর্তন করে দেখুন।")
                  : t("You have not booked any healthcare support yet.", "আপনি এখনো কোনো স্বাস্থ্যসেবার অনুরোধ করেননি।")}
              </p>
              <button
                onClick={onBookNewCare}
                style={{
                  background: "#4F46E5",
                  color: "#ffffff",
                  border: "none",
                  padding: "8px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {t("Book Your First Care", "প্রথম সেবা বুক করুন")}
              </button>
            </div>
          )}

          {!loading && !error && filteredBookings.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: "16px" }}>
              {filteredBookings.map((b) => (
                <div
                  key={b.id}
                  style={{
                    background: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    padding: "18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                  }}
                >
                  {/* Top Bar: Service Title & Status */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        {b.serviceTitle}
                      </h4>
                      <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                        {t("For patient:", "রোগীর নাম:")} <strong>{b.patientName}</strong>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: "3px 10px",
                        borderRadius: "12px",
                        fontSize: "11px",
                        fontWeight: 700,
                        background:
                          b.status === "CONFIRMED"
                            ? "#dcfce7"
                            : b.status === "COMPLETED"
                              ? "#e0f2fe"
                              : b.status === "CANCELLED"
                                ? "#fee2e2"
                                : "#fef3c7",
                        color:
                          b.status === "CONFIRMED"
                            ? "#15803d"
                            : b.status === "COMPLETED"
                              ? "#0369a1"
                              : b.status === "CANCELLED"
                                ? "#b91c1c"
                                : "#b45309",
                      }}
                    >
                      {b.status === "CONFIRMED"
                        ? t("Confirmed", "নিশ্চিত")
                        : b.status === "COMPLETED"
                          ? t("Completed", "সম্পন্ন")
                          : b.status === "CANCELLED"
                            ? t("Cancelled", "বাতিল")
                            : t("Pending", "অপেক্ষমান")}
                    </span>
                  </div>

                  {/* Booking Details Box */}
                  <div
                    style={{
                      background: "#f8fafc",
                      borderRadius: "8px",
                      padding: "10px 12px",
                      fontSize: "12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748b" }}>📅 {t("Date", "তারিখ")}:</span>
                      <strong style={{ color: "#0f172a" }}>{b.preferredDate}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "#64748b" }}>📍 {t("Area", "এলাকা")}:</span>
                      <strong style={{ color: "#0f172a" }}>{b.area}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#64748b" }}>🔖 {t("Reference", "রেফারেন্স")}:</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(b.referenceCode);
                          setCopiedRef(b.referenceCode);
                          setTimeout(() => setCopiedRef(null), 2000);
                        }}
                        style={{
                          background: "#e0e7ff",
                          border: "1px solid #c7d2fe",
                          color: "#4338ca",
                          padding: "1px 6px",
                          borderRadius: "4px",
                          fontSize: "11px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {b.referenceCode} {copiedRef === b.referenceCode ? "✓" : "📋"}
                      </button>
                    </div>

                    {b.assignedNurseName && (
                      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #e2e8f0", paddingTop: "4px" }}>
                        <span style={{ color: "#64748b" }}>🩺 {t("Assigned Nurse", "নিয়োগকৃত নার্স")}:</span>
                        <strong style={{ color: "#166534" }}>{b.assignedNurseName}</strong>
                      </div>
                    )}
                  </div>

                  {/* Status / Action Footer */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: "8px",
                      borderTop: "1px solid #f1f5f9",
                    }}
                  >
                    {b.status === "PENDING" && (
                      <>
                        <span style={{ fontSize: "11px", color: "#d97706" }}>
                          ⏳ {t("Awaiting staff review", "কর্মী পর্যালোচনার অপেক্ষায়")}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCancellingBooking(b);
                            setCancelReason("Schedule changed");
                            setCancelError(null);
                            setCancelSuccess(null);
                          }}
                          style={{
                            background: "transparent",
                            border: "1px solid #f87171",
                            color: "#dc2626",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          ✕ {t("Cancel Request", "বাতিল করুন")}
                        </button>
                      </>
                    )}

                    {b.status === "CONFIRMED" && (
                      <div style={{ fontSize: "11px", color: "#15803d", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>✅</span>
                        <span>{t("Confirmed · 24/7 Helpline: 01711-000000", "নিশ্চিত হয়েছে · হেল্পলাইন: 01711-000000")}</span>
                      </div>
                    )}

                    {b.status === "COMPLETED" && (
                      <div style={{ fontSize: "11px", color: "#0369a1", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>🏆</span>
                        <span>{t("Care visit completed successfully.", "সেবা সম্পন্ন হয়েছে।")}</span>
                      </div>
                    )}

                    {b.status === "CANCELLED" && (
                      <div style={{ fontSize: "11px", color: "#b91c1c", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>🚫</span>
                        <span>{t("This care request has been cancelled.", "অনুরোধটি বাতিল করা হয়েছে।")}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          </>
          )}

          {activeTab === "care-recipients" && (
            <CareRecipientsTab lang={lang} />
          )}

          {activeTab === "profile" && (
            <ClientProfileTab
              lang={lang}
              onProfileUpdated={(updatedProfile) => {
                const updatedUser: AuthUser = {
                  ...userState,
                  profilePictureUrl: updatedProfile.profilePictureUrl || null,
                };
                setUserState(updatedUser);
                onUserUpdate?.(updatedUser);
                try {
                  localStorage.setItem("apon-bond-user", JSON.stringify(updatedUser));
                } catch {}
              }}
            />
          )}

        </div>
      </div>

      {/* Cancellation Dialog Modal */}
      {cancellingBooking && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              padding: "24px",
              maxWidth: "440px",
              width: "100%",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
            }}
          >
            <h3 style={{ margin: "0 0 8px", fontSize: "18px", color: "#0f172a" }}>
              {t("Cancel Care Request", "সেবার অনুরোধ বাতিল করুন")}
            </h3>
            <p style={{ margin: "0 0 16px", fontSize: "13px", color: "#64748b" }}>
              {t(
                `Are you sure you want to cancel booking #${cancellingBooking.referenceCode} (${cancellingBooking.serviceTitle})?`,
                `আপনি কি নিশ্চিত যে বুকিং #${cancellingBooking.referenceCode} (${cancellingBooking.serviceTitle}) বাতিল করতে চান?`,
              )}
            </p>

            <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
              {t("Select cancellation reason:", "বাতিলের কারণ নির্বাচন করুন:")}
            </label>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                fontSize: "13px",
                marginBottom: "16px",
                outline: "none",
              }}
            >
              <option value="Schedule changed">{t("Schedule changed", "সময়সূচি পরিবর্তিত হয়েছে")}</option>
              <option value="Found alternative care">{t("Found alternative care", "বিকল্প সেবা পাওয়া গেছে")}</option>
              <option value="Emergency resolved">{t("Emergency resolved", "জরুরি অবস্থা সমাধান হয়েছে")}</option>
              <option value="Service details mismatch">{t("Service details mismatch", "সেবার বিবরণ ভুল ছিল")}</option>
              <option value="Other reason">{t("Other reason", "অন্যান্য কারণ")}</option>
            </select>

            {cancelError && (
              <div style={{ background: "#fef2f2", color: "#b91c1c", padding: "8px 12px", borderRadius: "6px", fontSize: "12px", marginBottom: "12px" }}>
                {cancelError}
              </div>
            )}

            {cancelSuccess && (
              <div style={{ background: "#f0fdf4", color: "#166534", padding: "8px 12px", borderRadius: "6px", fontSize: "12px", marginBottom: "12px" }}>
                {cancelSuccess}
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setCancellingBooking(null)}
                disabled={cancelLoading}
                style={{
                  background: "transparent",
                  border: "1px solid #cbd5e1",
                  color: "#475569",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: cancelLoading ? "not-allowed" : "pointer",
                }}
              >
                {t("Keep Booking", "বুকিং রাখুন")}
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelLoading}
                style={{
                  background: "#dc2626",
                  border: "none",
                  color: "#ffffff",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: cancelLoading ? "not-allowed" : "pointer",
                }}
              >
                {cancelLoading ? t("Cancelling...", "বাতিল হচ্ছে...") : t("Confirm Cancel", "বাতিল নিশ্চিত করুন")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
