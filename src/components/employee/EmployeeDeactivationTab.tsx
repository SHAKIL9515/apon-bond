import React, { useState, useEffect, useCallback } from "react";
import type { SimpleUser } from "../../services/adminApi";
import {
  getMyDeactivationRequests,
  cancelMyDeactivationRequest,
  type AccountDeactivationRequest,
  type DeactivationRequestStatus,
} from "../../services/employeeApi";
import { RequestDeactivationModal, type PreselectedTarget } from "./RequestDeactivationModal";

interface EmployeeDeactivationTabProps {
  lang: "en" | "bn";
  hasPatientPermission: boolean;
  hasNursePermission: boolean;
  availablePatients?: SimpleUser[];
  availableNurses?: SimpleUser[];
}

export const EmployeeDeactivationTab: React.FC<EmployeeDeactivationTabProps> = ({
  lang,
  hasPatientPermission,
  hasNursePermission,
  availablePatients = [],
  availableNurses = [],
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [requests, setRequests] = useState<AccountDeactivationRequest[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Filter state
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const limit = 20;

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [preselectedTarget, setPreselectedTarget] = useState<PreselectedTarget | null>(null);
  const [cancellingRequest, setCancellingRequest] = useState<AccountDeactivationRequest | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const hasAnyPermission = hasPatientPermission || hasNursePermission;

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyDeactivationRequests({
        status: statusFilter !== "ALL" ? (statusFilter as DeactivationRequestStatus) : undefined,
        page,
        limit,
      });
      setRequests(data.requests);
      setTotalCount(data.total);
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "Failed to load deactivation requests. Please try again.",
            "অনুরোধ তালিকা লোড করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, t]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleOpenCreateModal = (target?: PreselectedTarget) => {
    setPreselectedTarget(target || null);
    setShowCreateModal(true);
  };

  const handleCreateSuccess = (created: AccountDeactivationRequest) => {
    setSuccessBanner(
      t(
        `Deactivation request for ${created.targetName} submitted successfully.`,
        `${created.targetName}-এর জন্য নিষ্ক্রিয়করণ অনুরোধ সফলভাবে জমা হয়েছে।`,
      ),
    );
    loadRequests();
  };

  const handleConfirmCancel = async () => {
    if (!cancellingRequest) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      await cancelMyDeactivationRequest(cancellingRequest.id);
      setSuccessBanner(
        t(
          `Request for ${cancellingRequest.targetName} cancelled successfully.`,
          `${cancellingRequest.targetName}-এর অনুরোধ সফলভাবে প্রত্যাহার করা হয়েছে।`,
        ),
      );
      setCancellingRequest(null);
      loadRequests();
    } catch (err: any) {
      setCancelError(
        err.message ||
          t("Failed to cancel deactivation request.", "অনুরোধ প্রত্যাহার করা সম্ভব হয়নি।"),
      );
    } finally {
      setCancelLoading(false);
    }
  };

  // Status badge styling helper
  const getStatusBadge = (status: DeactivationRequestStatus) => {
    switch (status) {
      case "PENDING":
        return {
          bg: "#FEF3C7",
          color: "#92400E",
          border: "#FDE68A",
          icon: "⏳",
          label: t("Pending Admin Review", "অ্যাডমিন পর্যালোচনার অপেক্ষায়"),
        };
      case "APPROVED":
        return {
          bg: "#D1FAE5",
          color: "#065F46",
          border: "#A7F3D0",
          icon: "✓",
          label: t("Approved & Deactivated", "অনুমোদিত ও নিষ্ক্রিয়"),
        };
      case "REJECTED":
        return {
          bg: "#FEE2E2",
          color: "#991B1B",
          border: "#FECACA",
          icon: "✕",
          label: t("Rejected by Admin", "অ্যাডমিন কর্তৃক প্রত্যাখ্যাত"),
        };
      case "CANCELLED":
        return {
          bg: "#F1F5F9",
          color: "#475569",
          border: "#E2E8F0",
          icon: "⊘",
          label: t("Cancelled by Staff", "কর্মী কর্তৃক প্রত্যাহারকৃত"),
        };
    }
  };

  return (
    <div style={{ padding: "24px 32px" }}>
      {/* Top Header Row */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "20px",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "24px" }}>⚠️</span>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "#0F172A" }}>
              {t("Account Deactivation Requests", "অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ")}
            </h2>
          </div>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748B" }}>
            {t(
              "Submit dual-custody deactivation requests for Patient and Nurse accounts, and monitor Admin review decisions.",
              "রোগী ও নার্স অ্যাকাউন্টের জন্য নিষ্ক্রিয়করণ অনুরোধ জমা দিন এবং অ্যাডমিন পর্যালোচনার সিদ্ধান্ত ট্র্যাক করুন।",
            )}
          </p>
        </div>

        {/* Primary Action Button */}
        {hasAnyPermission ? (
          <button
            onClick={() => handleOpenCreateModal()}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "#0D9488",
              color: "#ffffff",
              border: "none",
              padding: "10px 20px",
              borderRadius: "10px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 4px 6px -1px rgba(13, 148, 136, 0.25)",
              transition: "all 0.2s",
            }}
          >
            <span style={{ fontSize: "16px" }}>+</span>
            <span>{t("Request Deactivation", "নিষ্ক্রিয়করণের অনুরোধ")}</span>
          </button>
        ) : (
          <div
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              background: "#F1F5F9",
              border: "1px solid #E2E8F0",
              fontSize: "12px",
              color: "#64748B",
            }}
          >
            🔒 {t("Request submission requires permissions", "অনুরোধ জমা দিতে অনুমতির প্রয়োজন")}
          </div>
        )}
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div
          style={{
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            color: "#065F46",
            borderRadius: "10px",
            padding: "12px 18px",
            marginBottom: "20px",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span>✅</span>
            <span>{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner(null)}
            style={{ background: "transparent", border: "none", color: "#065F46", cursor: "pointer", fontSize: "16px" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            borderRadius: "10px",
            padding: "14px 18px",
            marginBottom: "20px",
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <strong>{t("Error", "ত্রুটি")}: </strong>
            {error}
          </div>
          <button
            onClick={loadRequests}
            style={{
              background: "#991B1B",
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

      {/* Filter Tabs */}
      <div
        style={{
          display: "flex",
          gap: "8px",
          marginBottom: "20px",
          borderBottom: "1px solid #E2E8F0",
          paddingBottom: "12px",
          overflowX: "auto",
        }}
      >
        {[
          { id: "ALL", label: t("All Requests", "সকল অনুরোধ") },
          { id: "PENDING", label: t("Pending", "অপেক্ষমাণ") },
          { id: "APPROVED", label: t("Approved", "অনুমোদিত") },
          { id: "REJECTED", label: t("Rejected", "প্রত্যাখ্যাত") },
          { id: "CANCELLED", label: t("Cancelled", "বাতিলকৃত") },
        ].map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                border: "none",
                background: active ? "#0D9488" : "#F1F5F9",
                color: active ? "#ffffff" : "#475569",
                fontSize: "13px",
                fontWeight: active ? 700 : 500,
                cursor: "pointer",
                transition: "all 0.2s",
                whiteSpace: "nowrap",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      {loading && requests.length === 0 ? (
        <div
          style={{
            padding: "60px 20px",
            textAlign: "center",
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #E2E8F0",
          }}
        >
          <div
            style={{
              display: "inline-block",
              width: "28px",
              height: "28px",
              border: "3px solid #0D9488",
              borderTopColor: "transparent",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
              marginBottom: "12px",
            }}
          />
          <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
            {t("Loading your deactivation requests...", "অনুরোধ তালিকা লোড হচ্ছে...")}
          </p>
        </div>
      ) : requests.length === 0 ? (
        <div
          style={{
            padding: "60px 20px",
            textAlign: "center",
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #E2E8F0",
          }}
        >
          <span style={{ fontSize: "40px", display: "block", marginBottom: "12px" }}>📋</span>
          <h4 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 700, color: "#1E293B" }}>
            {t("No Deactivation Requests Found", "কোনো নিষ্ক্রিয়করণ অনুরোধ পাওয়া যায়নি")}
          </h4>
          <p style={{ margin: 0, fontSize: "13px", color: "#64748B", maxWidth: "420px", marginInline: "auto" }}>
            {statusFilter === "ALL"
              ? t(
                  "You have not submitted any account deactivation requests yet.",
                  "আপনি এখনো কোনো অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ জমা দেননি।",
                )
              : t(
                  `No requests found matching status "${statusFilter}".`,
                  `"${statusFilter}" স্ট্যাটাসে কোনো অনুরোধ নেই।`,
                )}
          </p>
          {hasAnyPermission && statusFilter === "ALL" && (
            <button
              onClick={() => handleOpenCreateModal()}
              style={{
                marginTop: "16px",
                padding: "8px 18px",
                borderRadius: "8px",
                background: "#0D9488",
                color: "#ffffff",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + {t("Submit First Request", "প্রথম অনুরোধ জমা দিন")}
            </button>
          )}
        </div>
      ) : (
        /* Requests Table */
        <div
          style={{
            background: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #E2E8F0",
            overflow: "hidden",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", color: "#475569", fontWeight: 600 }}>
                  <th style={{ padding: "12px 16px" }}>{t("Target Account", "টার্গেট অ্যাকাউন্ট")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Reason", "অনুরোধের কারণ")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Status", "স্ট্যাটাস")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Submitted On", "জমার সময়")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Review / Notes", "পর্যালোচনা / মন্তব্য")}</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Actions", "পদক্ষেপ")}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((req) => {
                  const badge = getStatusBadge(req.status);
                  const isPending = req.status === "PENDING";
                  const createdDate = new Date(req.createdAt).toLocaleString(bn ? "bn-BD" : "en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  });

                  return (
                    <tr
                      key={req.id}
                      style={{
                        borderBottom: "1px solid #F1F5F9",
                        transition: "background 0.15s",
                      }}
                    >
                      {/* Target Account Info */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              padding: "2px 6px",
                              borderRadius: "4px",
                              background: req.targetRole === "PATIENT" ? "#E0F2FE" : "#DCFCE7",
                              color: req.targetRole === "PATIENT" ? "#0369A1" : "#15803D",
                            }}
                          >
                            {req.targetRole}
                          </span>
                          <span style={{ fontWeight: 700, color: "#0F172A" }}>{req.targetName}</span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748B" }}>
                          {req.targetUniqueId && <span style={{ marginRight: "6px" }}>{req.targetUniqueId}</span>}
                          {req.targetPhone && <span>{req.targetPhone}</span>}
                        </div>
                        <div style={{ fontSize: "10px", color: "#94A3B8", fontFamily: "monospace", marginTop: "2px" }}>
                          ID: {req.targetUserId || "N/A"}
                        </div>
                      </td>

                      {/* Reason */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top", maxWidth: "280px" }}>
                        <p
                          style={{
                            margin: 0,
                            color: "#334155",
                            lineHeight: "1.5",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          {req.reason}
                        </p>
                      </td>

                      {/* Status */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top", whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            padding: "4px 10px",
                            borderRadius: "12px",
                            fontSize: "11px",
                            fontWeight: 700,
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}
                        >
                          <span>{badge.icon}</span>
                          <span>{badge.label}</span>
                        </span>
                      </td>

                      {/* Submitted Date */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top", whiteSpace: "nowrap", color: "#64748B", fontSize: "12px" }}>
                        {createdDate}
                      </td>

                      {/* Review / Notes */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top", maxWidth: "240px" }}>
                        {req.reviewNotes ? (
                          <div
                            style={{
                              background: req.status === "REJECTED" ? "#FEF2F2" : "#F8FAFC",
                              border: req.status === "REJECTED" ? "1px solid #FECACA" : "1px solid #E2E8F0",
                              padding: "6px 10px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              color: req.status === "REJECTED" ? "#991B1B" : "#334155",
                              lineHeight: "1.4",
                            }}
                          >
                            <span style={{ fontWeight: 600, display: "block", fontSize: "11px", color: req.status === "REJECTED" ? "#B91C1C" : "#64748B" }}>
                              {t("Admin Note", "অ্যাডমিন মন্তব্য")} ({req.reviewedByName || "Admin"}):
                            </span>
                            {req.reviewNotes}
                          </div>
                        ) : req.status === "CANCELLED" ? (
                          <span style={{ fontSize: "12px", color: "#94A3B8", fontStyle: "italic" }}>
                            {t("Cancelled before review", "পর্যালোচনার পূর্বে প্রত্যাহার")}
                          </span>
                        ) : isPending ? (
                          <span style={{ fontSize: "12px", color: "#D97706", fontStyle: "italic" }}>
                            {t("Awaiting decision", "সিদ্ধান্তের অপেক্ষায়")}
                          </span>
                        ) : (
                          <span style={{ fontSize: "12px", color: "#94A3B8" }}>—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: "14px 16px", verticalAlign: "top", textAlign: "right", whiteSpace: "nowrap" }}>
                        {isPending ? (
                          <button
                            onClick={() => setCancellingRequest(req)}
                            style={{
                              background: "#FFFFFF",
                              border: "1px solid #CBD5E1",
                              color: "#DC2626",
                              padding: "5px 12px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                              transition: "all 0.15s",
                            }}
                            title={t("Cancel this pending request", "এই অপেক্ষমাণ অনুরোধটি বাতিল করুন")}
                          >
                            {t("Cancel Request", "বাতিল করুন")}
                          </button>
                        ) : (
                          <span style={{ color: "#CBD5E1", fontSize: "12px" }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Row */}
          {totalCount > limit && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 20px",
                borderTop: "1px solid #E2E8F0",
                background: "#F8FAFC",
                fontSize: "12px",
                color: "#64748B",
              }}
            >
              <span>
                {t(
                  `Showing ${(page - 1) * limit + 1}-${Math.min(page * limit, totalCount)} of ${totalCount} requests`,
                  `${totalCount}টি অনুরোধের মধ্যে ${(page - 1) * limit + 1}-${Math.min(page * limit, totalCount)} দেখানো হচ্ছে`,
                )}
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    cursor: page <= 1 ? "not-allowed" : "pointer",
                    opacity: page <= 1 ? 0.5 : 1,
                  }}
                >
                  {t("Previous", "পূর্ববর্তী")}
                </button>
                <button
                  disabled={page * limit >= totalCount}
                  onClick={() => setPage((p) => p + 1)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    cursor: page * limit >= totalCount ? "not-allowed" : "pointer",
                    opacity: page * limit >= totalCount ? 0.5 : 1,
                  }}
                >
                  {t("Next", "পরবর্তী")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Request Deactivation Modal */}
      <RequestDeactivationModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setPreselectedTarget(null);
        }}
        onSuccess={handleCreateSuccess}
        lang={lang}
        hasPatientPermission={hasPatientPermission}
        hasNursePermission={hasNursePermission}
        preselectedTarget={preselectedTarget}
        availablePatients={availablePatients}
        availableNurses={availableNurses}
      />

      {/* Cancel Confirmation Modal */}
      {cancellingRequest && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10001,
            background: "rgba(15, 23, 42, 0.7)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !cancelLoading) setCancellingRequest(null);
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              width: "100%",
              maxWidth: "460px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              overflow: "hidden",
              border: "1px solid #e2e8f0",
              padding: "24px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <span style={{ fontSize: "28px" }}>⚠️</span>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0F172A" }}>
                  {t("Cancel Deactivation Request?", "নিষ্ক্রিয়করণ অনুরোধ প্রত্যাহার করবেন?")}
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748B" }}>
                  {t("This action will mark the request as CANCELLED.", "এই পদক্ষেপটি অনুরোধটিকে বাতিল হিসেবে চিহ্নিত করবে।")}
                </p>
              </div>
            </div>

            {cancelError && (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  color: "#991B1B",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  marginBottom: "14px",
                }}
              >
                {cancelError}
              </div>
            )}

            <p style={{ margin: "0 0 20px", fontSize: "13px", color: "#334155", lineHeight: "1.5" }}>
              {t(
                `Are you sure you want to cancel the pending deactivation request for "${cancellingRequest.targetName}"? The account will remain active.`,
                `আপনি কি নিশ্চিত যে "${cancellingRequest.targetName}"-এর অপেক্ষমাণ নিষ্ক্রিয়করণ অনুরোধটি বাতিল করতে চান? অ্যাকাউন্টটি সক্রিয় থাকবে।`,
              )}
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setCancellingRequest(null)}
                disabled={cancelLoading}
                style={{
                  padding: "8px 16px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: cancelLoading ? "not-allowed" : "pointer",
                }}
              >
                {t("No, Keep Request", "না, অনুরোধ রাখুন")}
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelLoading}
                style={{
                  padding: "8px 18px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#DC2626",
                  color: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: cancelLoading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {cancelLoading && (
                  <span
                    style={{
                      display: "inline-block",
                      width: "12px",
                      height: "12px",
                      border: "2px solid #ffffff",
                      borderTopColor: "transparent",
                      borderRadius: "50%",
                      animation: "spin 0.8s linear infinite",
                    }}
                  />
                )}
                <span>{cancelLoading ? t("Cancelling...", "বাতিল হচ্ছে...") : t("Yes, Cancel Request", "হ্যাঁ, বাতিল করুন")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
