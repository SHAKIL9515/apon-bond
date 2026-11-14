import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  getAdminDeactivationRequests,
  getAdminDeactivationRequestById,
  approveAdminDeactivationRequest,
  rejectAdminDeactivationRequest,
  type AccountDeactivationRequest,
  type DeactivationRequestStatus,
} from "../../services/adminApi";
import { AuthenticatedAvatar } from "../common/AuthenticatedAvatar";

interface AdminDeactivationReviewTabProps {
  lang: "en" | "bn";
  onAccountDeactivated?: () => void;
}

export const AdminDeactivationReviewTab: React.FC<AdminDeactivationReviewTabProps> = ({
  lang,
  onAccountDeactivated,
}) => {
  const bn = lang === "bn";
  const t = useCallback((en: string, bangla: string) => (bn ? bangla : en), [bn]);

  // Main list state
  const [requests, setRequests] = useState<AccountDeactivationRequest[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters state - PENDING prioritized by default
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "PATIENT" | "NURSE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;

  // Banner notification state
  const [banner, setBanner] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Inspection modal state
  const [selectedRequest, setSelectedRequest] = useState<AccountDeactivationRequest | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Approve dialog state
  const [approvingRequest, setApprovingRequest] = useState<AccountDeactivationRequest | null>(null);
  const [approveNotes, setApproveNotes] = useState("");
  const [approveLoading, setApproveLoading] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  // Reject dialog state
  const [rejectingRequest, setRejectingRequest] = useState<AccountDeactivationRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectLoading, setRejectLoading] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Counters for quick metric pills
  const [metricCounts, setMetricCounts] = useState<{
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
    total: number;
  }>({ pending: 0, approved: 0, rejected: 0, cancelled: 0, total: 0 });

  // Load review queue
  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminDeactivationRequests({
        status: statusFilter !== "ALL" ? (statusFilter as DeactivationRequestStatus) : undefined,
        page,
        limit,
      });
      setRequests(data.requests);
      setTotalCount(data.total);
      setTotalPages(data.totalPages || 1);
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "Failed to load deactivation requests. Please check your connection.",
            "অনুরোধ তালিকা লোড করা সম্ভব হয়নি। অনুগ্রহ করে সংযোগ পরীক্ষা করুন।",
          ),
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, limit, t]);

  // Load summary metrics for quick overview
  const loadMetrics = useCallback(async () => {
    try {
      // Fetch overview counts across all statuses
      const allData = await getAdminDeactivationRequests({ limit: 100 });
      const counts = { pending: 0, approved: 0, rejected: 0, cancelled: 0, total: allData.total };
      allData.requests.forEach((r) => {
        if (r.status === "PENDING") counts.pending++;
        else if (r.status === "APPROVED") counts.approved++;
        else if (r.status === "REJECTED") counts.rejected++;
        else if (r.status === "CANCELLED") counts.cancelled++;
      });
      setMetricCounts(counts);
    } catch {
      // Metrics are non-critical, fail silently
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  // Client-side filtering for search & role
  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      // Role filter
      if (roleFilter !== "ALL" && r.targetRole !== roleFilter) return false;

      // Text search filter
      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchesName = r.targetName.toLowerCase().includes(query);
        const matchesPhone = r.targetPhone.toLowerCase().includes(query);
        const matchesRequester = r.requestedByName.toLowerCase().includes(query);
        const matchesId = r.id.toLowerCase().includes(query);
        const matchesUniqueId = r.targetUniqueId ? r.targetUniqueId.toLowerCase().includes(query) : false;
        const matchesReason = r.reason.toLowerCase().includes(query);
        return matchesName || matchesPhone || matchesRequester || matchesId || matchesUniqueId || matchesReason;
      }

      return true;
    });
  }, [requests, roleFilter, searchQuery]);

  // Fetch full details for a request and open detail view
  const handleOpenDetails = async (req: AccountDeactivationRequest) => {
    setSelectedRequest(req);
    setInspectLoading(true);
    try {
      const fresh = await getAdminDeactivationRequestById(req.id);
      setSelectedRequest(fresh);
    } catch {
      // If fetching fails, retain the existing cached request data
    } finally {
      setInspectLoading(false);
    }
  };

  // Open Approve Confirmation Dialog
  const handleStartApprove = (req: AccountDeactivationRequest) => {
    setApprovingRequest(req);
    setApproveNotes("");
    setApproveError(null);
  };

  // Execute Approval
  const handleConfirmApprove = async () => {
    if (!approvingRequest) return;
    setApproveLoading(true);
    setApproveError(null);

    try {
      const res = await approveAdminDeactivationRequest(approvingRequest.id, approveNotes);
      setBanner({
        type: "success",
        message: t(
          `Successfully approved deactivation for ${approvingRequest.targetName} (${approvingRequest.targetRole}). Target account is now inactive and all active sessions have been revoked.`,
          `${approvingRequest.targetName} (${approvingRequest.targetRole})-এর নিষ্ক্রিয়করণ সফলভাবে অনুমোদিত হয়েছে। অ্যাকাউন্টটি এখন নিষ্ক্রিয় এবং সমস্ত সেশন বাতিল করা হয়েছে।`,
        ),
      });

      // Close modal
      setApprovingRequest(null);
      setApproveNotes("");

      // If detail view was open, update it
      if (selectedRequest && selectedRequest.id === approvingRequest.id) {
        setSelectedRequest(res.request);
      }

      // Notify parent to refresh other directory views/stats
      if (onAccountDeactivated) {
        onAccountDeactivated();
      }

      // Refresh table and counters
      await loadRequests();
      await loadMetrics();
    } catch (err: any) {
      setApproveError(
        err.message ||
          t(
            "Failed to approve deactivation request. The account may have already been modified.",
            "অনুরোধ অনুমোদন ব্যর্থ হয়েছে। অ্যাকাউন্টটি আগেই পরিবর্তিত হতে পারে।",
          ),
      );
    } finally {
      setApproveLoading(false);
    }
  };

  // Open Reject Dialog
  const handleStartReject = (req: AccountDeactivationRequest) => {
    setRejectingRequest(req);
    setRejectionReason("");
    setRejectError(null);
  };

  // Execute Rejection
  const handleConfirmReject = async () => {
    if (!rejectingRequest) return;
    const cleanReason = rejectionReason.trim();
    if (cleanReason.length < 5) {
      setRejectError(
        t(
          "Rejection notes are mandatory and must be at least 5 non-whitespace characters.",
          "প্রত্যাখ্যানের কারণ বাধ্যতামূলক এবং অন্তত ৫ অক্ষরের হতে হবে।",
        ),
      );
      return;
    }

    setRejectLoading(true);
    setRejectError(null);

    try {
      const updated = await rejectAdminDeactivationRequest(rejectingRequest.id, cleanReason);
      setBanner({
        type: "success",
        message: t(
          `Deactivation request for ${rejectingRequest.targetName} was rejected. The target account remains active and unaffected.`,
          `${rejectingRequest.targetName}-এর জন্য নিষ্ক্রিয়করণ অনুরোধ প্রত্যাখ্যান করা হয়েছে। অ্যাকাউন্টটি সক্রিয় ও অক্ষত রয়েছে।`,
        ),
      });

      setRejectingRequest(null);
      setRejectionReason("");

      if (selectedRequest && selectedRequest.id === rejectingRequest.id) {
        setSelectedRequest(updated);
      }

      await loadRequests();
      await loadMetrics();
    } catch (err: any) {
      setRejectError(
        err.message ||
          t("Failed to reject deactivation request.", "অনুরোধ প্রত্যাখ্যান করা সম্ভব হয়নি।"),
      );
    } finally {
      setRejectLoading(false);
    }
  };

  const getStatusBadge = (status: DeactivationRequestStatus) => {
    switch (status) {
      case "PENDING":
        return (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "11.5px",
              fontWeight: 700,
              background: "#FEF3C7",
              color: "#B45309",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              border: "1px solid #FDE68A",
            }}
          >
            <span>⏳</span>
            <span>{t("PENDING REVIEW", "পর্যালোচনা অপেক্ষমাণ")}</span>
          </span>
        );
      case "APPROVED":
        return (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "11.5px",
              fontWeight: 700,
              background: "#DCFCE7",
              color: "#15803D",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              border: "1px solid #BBF7D0",
            }}
          >
            <span>✓</span>
            <span>{t("APPROVED", "অনুমোদিত")}</span>
          </span>
        );
      case "REJECTED":
        return (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "11.5px",
              fontWeight: 700,
              background: "#FEE2E2",
              color: "#991B1B",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              border: "1px solid #FECACA",
            }}
          >
            <span>✕</span>
            <span>{t("REJECTED", "প্রত্যাখ্যাত")}</span>
          </span>
        );
      case "CANCELLED":
        return (
          <span
            style={{
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "11.5px",
              fontWeight: 700,
              background: "#F1F5F9",
              color: "#64748B",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              border: "1px solid #E2E8F0",
            }}
          >
            <span>🚫</span>
            <span>{t("CANCELLED", "বাতিলকৃত")}</span>
          </span>
        );
    }
  };

  return (
    <div>
      {/* Top Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "20px",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
            {t("Account Deactivation Review Queue", "অ্যাকাউন্ট নিষ্ক্রিয়করণ পর্যালোচনা কিউ")}
          </h1>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
            {t(
              "Review, verify, and authorize deactivation requests submitted by healthcare staff. Enforces dual-custody security policy.",
              "স্বাস্থ্যকর্মীদের জমাকৃত অ্যাকাউন্ট নিষ্ক্রিয়করণ অনুরোধ যাচাই ও অনুমোদন করুন। দ্বৈত-অনুমোদন নীতি মেনে পরিচালিত।",
            )}
          </p>
        </div>

        <button
          onClick={() => {
            loadRequests();
            loadMetrics();
          }}
          disabled={loading}
          style={{
            background: "#F1F5F9",
            color: "#334155",
            border: "1px solid #cbd5e1",
            padding: "8px 16px",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <span>🔄</span>
          <span>{loading ? t("Refreshing...", "লোড হচ্ছে...") : t("Refresh Queue", "রিফ্রেশ কিউ")}</span>
        </button>
      </div>

      {/* Dismissible Banner */}
      {banner && (
        <div
          style={{
            padding: "14px 18px",
            borderRadius: "10px",
            marginBottom: "20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: banner.type === "success" ? "#ECFDF5" : "#FEF2F2",
            border: `1px solid ${banner.type === "success" ? "#A7F3D0" : "#FECACA"}`,
            color: banner.type === "success" ? "#065F46" : "#991B1B",
            fontSize: "13.5px",
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "18px" }}>{banner.type === "success" ? "✅" : "⚠️"}</span>
            <span>{banner.message}</span>
          </div>
          <button
            onClick={() => setBanner(null)}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              fontSize: "16px",
              color: "inherit",
              padding: "2px 6px",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Metric Counters Banner */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <div
          onClick={() => {
            setStatusFilter("PENDING");
            setPage(1);
          }}
          style={{
            background: statusFilter === "PENDING" ? "#FEF3C7" : "#FFFFFF",
            border: `1px solid ${statusFilter === "PENDING" ? "#F59E0B" : "#E2E8F0"}`,
            borderRadius: "10px",
            padding: "14px 16px",
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: statusFilter === "PENDING" ? "0 2px 4px rgba(245,158,11,0.15)" : "0 1px 2px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#B45309", textTransform: "uppercase" }}>
            ⏳ {t("Pending Review", "পর্যালোচনা অপেক্ষমাণ")}
          </div>
          <div style={{ fontSize: "24px", fontWeight: 800, color: "#92400E", marginTop: "4px" }}>
            {metricCounts.pending}
          </div>
        </div>

        <div
          onClick={() => {
            setStatusFilter("APPROVED");
            setPage(1);
          }}
          style={{
            background: statusFilter === "APPROVED" ? "#DCFCE7" : "#FFFFFF",
            border: `1px solid ${statusFilter === "APPROVED" ? "#10B981" : "#E2E8F0"}`,
            borderRadius: "10px",
            padding: "14px 16px",
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: statusFilter === "APPROVED" ? "0 2px 4px rgba(16,185,129,0.15)" : "0 1px 2px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#15803D", textTransform: "uppercase" }}>
            ✓ {t("Approved", "অনুমোদিত")}
          </div>
          <div style={{ fontSize: "24px", fontWeight: 800, color: "#065F46", marginTop: "4px" }}>
            {metricCounts.approved}
          </div>
        </div>

        <div
          onClick={() => {
            setStatusFilter("REJECTED");
            setPage(1);
          }}
          style={{
            background: statusFilter === "REJECTED" ? "#FEE2E2" : "#FFFFFF",
            border: `1px solid ${statusFilter === "REJECTED" ? "#EF4444" : "#E2E8F0"}`,
            borderRadius: "10px",
            padding: "14px 16px",
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: statusFilter === "REJECTED" ? "0 2px 4px rgba(239,68,68,0.15)" : "0 1px 2px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#991B1B", textTransform: "uppercase" }}>
            ✕ {t("Rejected", "প্রত্যাখ্যাত")}
          </div>
          <div style={{ fontSize: "24px", fontWeight: 800, color: "#7F1D1D", marginTop: "4px" }}>
            {metricCounts.rejected}
          </div>
        </div>

        <div
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
          style={{
            background: statusFilter === "ALL" ? "#F1F5F9" : "#FFFFFF",
            border: `1px solid ${statusFilter === "ALL" ? "#0EA5E9" : "#E2E8F0"}`,
            borderRadius: "10px",
            padding: "14px 16px",
            cursor: "pointer",
            transition: "all 0.15s ease",
            boxShadow: statusFilter === "ALL" ? "0 2px 4px rgba(14,165,233,0.15)" : "0 1px 2px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 700, color: "#0369A1", textTransform: "uppercase" }}>
            📋 {t("Total Requests", "মোট অনুরোধ")}
          </div>
          <div style={{ fontSize: "24px", fontWeight: 800, color: "#0C4A6E", marginTop: "4px" }}>
            {metricCounts.total}
          </div>
        </div>
      </div>

      {/* Dual Custody Safeguard Callout */}
      <div
        style={{
          background: "#EFF6FF",
          border: "1px solid #BFDBFE",
          borderRadius: "10px",
          padding: "12px 16px",
          marginBottom: "16px",
          fontSize: "13px",
          color: "#1E40AF",
          display: "flex",
          alignItems: "center",
          gap: "10px",
        }}
      >
        <span style={{ fontSize: "18px" }}>🛡️</span>
        <div>
          <strong>{t("Dual-Custody Security Control:", "দ্বৈত-অনুমোদন নিরাপত্তা নিয়ন্ত্রণ:")}</strong>{" "}
          {t(
            "Account deactivations cannot be executed unilaterally by staff. Approving immediately invalidates client/nurse sessions (increments tokenVersion) and revokes access.",
            "কর্মী একতরফাভাবে অ্যাকাউন্ট নিষ্ক্রিয় করতে পারে না। অনুমোদন করার সাথে সাথে ক্লায়েন্ট/নার্সের সমস্ত সেশন বাতিল (টোকেন সংস্করণ বৃদ্ধি) হয়ে যাবে।",
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px",
        }}
      >
        {/* Status Pills */}
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {[
            { id: "PENDING", label: t("Pending", "অপেক্ষমাণ"), badge: metricCounts.pending },
            { id: "APPROVED", label: t("Approved", "অনুমোদিত"), badge: metricCounts.approved },
            { id: "REJECTED", label: t("Rejected", "প্রত্যাখ্যাত"), badge: metricCounts.rejected },
            { id: "CANCELLED", label: t("Cancelled", "বাতিলকৃত"), badge: metricCounts.cancelled },
            { id: "ALL", label: t("All Statuses", "সকল স্ট্যাটাস"), badge: metricCounts.total },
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
                  padding: "7px 14px",
                  borderRadius: "8px",
                  fontSize: "12.5px",
                  fontWeight: active ? 700 : 500,
                  border: "1px solid",
                  borderColor: active ? "#0D9488" : "#cbd5e1",
                  background: active ? "#0D9488" : "#ffffff",
                  color: active ? "#ffffff" : "#334155",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  transition: "all 0.15s ease",
                }}
              >
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    style={{
                      background: active ? "rgba(255,255,255,0.25)" : "#E2E8F0",
                      color: active ? "#ffffff" : "#475569",
                      padding: "1px 6px",
                      borderRadius: "10px",
                      fontSize: "11px",
                      fontWeight: 700,
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Role Filter */}
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              background: "#ffffff",
              color: "#334155",
            }}
          >
            <option value="ALL">{t("All Roles", "সকল ভূমিকা")}</option>
            <option value="PATIENT">{t("Patients Only", "শুধুমাত্র রোগী")}</option>
            <option value="NURSE">{t("Nurses Only", "শুধুমাত্র নার্স")}</option>
          </select>

          <input
            type="text"
            placeholder={t("Search by name, phone, requester, or ID...", "নাম, মোবাইল, কর্মী বা আইডি খুঁজুন...")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              fontSize: "13px",
              width: "260px",
            }}
          />
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "14px",
            background: "#FEF2F2",
            color: "#B91C1C",
            borderRadius: "8px",
            marginBottom: "16px",
            fontSize: "13px",
          }}
        >
          {error}
        </div>
      )}

      {/* Main Table Container */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          overflow: "hidden",
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
        }}
      >
        {loading ? (
          <div style={{ padding: "60px", textAlign: "center", color: "#64748b" }}>
            <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
            <div>{t("Loading deactivation review queue...", "পর্যালোচনা তালিকা লোড হচ্ছে...")}</div>
          </div>
        ) : filteredRequests.length === 0 ? (
          <div style={{ padding: "60px 20px", textAlign: "center", color: "#94a3b8" }}>
            <div style={{ fontSize: "36px", marginBottom: "12px" }}>
              {statusFilter === "PENDING" ? "🎉" : "📂"}
            </div>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#475569", marginBottom: "4px" }}>
              {statusFilter === "PENDING"
                ? t("No pending deactivation requests", "কোন অপেক্ষমাণ নিষ্ক্রিয়করণ অনুরোধ নেই")
                : t("No requests found matching criteria", "নির্ধারিত শর্তে কোন অনুরোধ পাওয়া যায়নি")}
            </div>
            <p style={{ margin: 0, fontSize: "13px" }}>
              {statusFilter === "PENDING"
                ? t("All submitted requests have been reviewed or cancelled.", "সকল জমাকৃত অনুরোধ যাচাই অথবা বাতিল সম্পন্ন হয়েছে।")
                : t("Try switching the status filter or clearing your search.", "অন্যান্য স্ট্যাটাস ফিল্টার নির্বাচন করুন অথবা অনুসন্ধান মুছুন।")}
            </p>
          </div>
        ) : (
          <div className="admin-table-container">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "12px 16px" }}>{t("Target Account", "লক্ষ্য অ্যাকাউন্ট")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Role", "ভূমিকা")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Reason & Clinical Rationale", "নিষ্ক্রিয়করণের কারণ")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Submitted By", "অনুরোধকারী কর্মী")}</th>
                  <th style={{ padding: "12px 16px" }}>{t("Date & Status", "তারিখ ও স্ট্যাটাস")}</th>
                  <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Administrative Actions", "প্রশাসনিক পদক্ষেপ")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req) => (
                  <tr
                    key={req.id}
                    style={{
                      borderBottom: "1px solid #f1f5f9",
                      background: req.status === "PENDING" ? "#FFFDF5" : "#ffffff",
                    }}
                  >
                    {/* Target Account */}
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <AuthenticatedAvatar name={req.targetName} size={36} />
                        <div>
                          <div style={{ fontWeight: 700, color: "#0f172a" }}>{req.targetName}</div>
                          <div style={{ fontSize: "11px", color: "#64748b" }}>
                            📞 {req.targetPhone}
                            {req.targetUniqueId && (
                              <span
                                style={{
                                  marginLeft: "6px",
                                  background: "#E0F2FE",
                                  color: "#0369A1",
                                  padding: "1px 5px",
                                  borderRadius: "4px",
                                  fontFamily: "monospace",
                                  fontWeight: 700,
                                }}
                              >
                                {req.targetUniqueId}
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: "10.5px",
                              color: "#94a3b8",
                              fontFamily: "monospace",
                              marginTop: "2px",
                            }}
                          >
                            ID: {req.targetUserId ? `${req.targetUserId.slice(0, 8)}...` : req.id.slice(0, 8)}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td style={{ padding: "12px 16px" }}>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 700,
                          background: req.targetRole === "NURSE" ? "#CCFBF1" : "#E0F2FE",
                          color: req.targetRole === "NURSE" ? "#0F766E" : "#0369A1",
                        }}
                      >
                        {req.targetRole}
                      </span>
                    </td>

                    {/* Reason */}
                    <td style={{ padding: "12px 16px", maxWidth: "280px" }}>
                      <div
                        style={{
                          fontSize: "12.5px",
                          color: "#334155",
                          lineHeight: 1.4,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                        title={req.reason}
                      >
                        {req.reason}
                      </div>
                      {req.reviewNotes && (
                        <div
                          style={{
                            marginTop: "4px",
                            fontSize: "11.5px",
                            color: req.status === "APPROVED" ? "#166534" : "#991B1B",
                            fontStyle: "italic",
                          }}
                        >
                          <strong>{t("Review note:", "পর্যালোচনা নোট:")}</strong> {req.reviewNotes}
                        </div>
                      )}
                    </td>

                    {/* Submitted By */}
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: 600, color: "#1e293b" }}>{req.requestedByName}</div>
                      <div style={{ fontSize: "11px", color: "#64748b" }}>📞 {req.requestedByPhone}</div>
                    </td>

                    {/* Date & Status */}
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ marginBottom: "4px" }}>{getStatusBadge(req.status)}</div>
                      <div style={{ fontSize: "11px", color: "#64748b" }}>
                        {new Date(req.createdAt).toLocaleDateString()}{" "}
                        <span style={{ color: "#94a3b8" }}>
                          {new Date(req.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                    </td>

                    {/* Administrative Actions */}
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                        {/* Details Button */}
                        <button
                          onClick={() => handleOpenDetails(req)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            background: "#ffffff",
                            fontSize: "12px",
                            fontWeight: 600,
                            color: "#334155",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                          title={t("Inspect Full Details", "বিস্তারিত দেখুন")}
                        >
                          🔍 {t("Details", "বিস্তারিত")}
                        </button>

                        {/* Action buttons for PENDING requests */}
                        {req.status === "PENDING" && (
                          <>
                            <button
                              onClick={() => handleStartApprove(req)}
                              style={{
                                padding: "6px 12px",
                                borderRadius: "6px",
                                border: "1px solid #10B981",
                                background: "#059669",
                                color: "#ffffff",
                                fontSize: "12px",
                                fontWeight: 700,
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                              title={t("Authorize and Deactivate Account", "অ্যাকাউন্ট অনুমোদন ও নিষ্ক্রিয় করুন")}
                            >
                              ✓ {t("Approve", "অনুমোদন")}
                            </button>

                            <button
                              onClick={() => handleStartReject(req)}
                              style={{
                                padding: "6px 12px",
                                borderRadius: "6px",
                                border: "1px solid #EF4444",
                                background: "#DC2626",
                                color: "#ffffff",
                                fontSize: "12px",
                                fontWeight: 700,
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                              title={t("Reject Deactivation Request", "অনুরোধ প্রত্যাখ্যান")}
                            >
                              ✕ {t("Reject", "প্রত্যাখ্যান")}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalCount > limit && (
          <div
            style={{
              padding: "12px 16px",
              background: "#f8fafc",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "13px",
              color: "#64748b",
            }}
          >
            <div>
              {t("Showing", "দেখাচ্ছে")} {filteredRequests.length} {t("of", "এর")} {totalCount}{" "}
              {t("total requests", "টি মোট অনুরোধ")}
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: "5px 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: page <= 1 ? "#f1f5f9" : "#ffffff",
                  color: page <= 1 ? "#94a3b8" : "#334155",
                  fontSize: "12px",
                  cursor: page <= 1 ? "not-allowed" : "pointer",
                }}
              >
                ◀ {t("Previous", "পূর্ববর্তী")}
              </button>
              <span style={{ display: "flex", alignItems: "center", padding: "0 6px", fontWeight: 600 }}>
                {page} / {totalPages}
              </span>
              <button
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                style={{
                  padding: "5px 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: page >= totalPages ? "#f1f5f9" : "#ffffff",
                  color: page >= totalPages ? "#94a3b8" : "#334155",
                  fontSize: "12px",
                  cursor: page >= totalPages ? "not-allowed" : "pointer",
                }}
              >
                {t("Next", "পরবর্তী")} ▶
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: REQUEST DETAILS INSPECTION MODAL */}
      {/* ========================================================= */}
      {selectedRequest && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "600px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
              border: "1px solid #E2E8F0",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "20px 24px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                  {t("Deactivation Request Details", "নিষ্ক্রিয়করণ অনুরোধ বিস্তারিত")}
                </h2>
                <div style={{ fontSize: "11px", color: "#64748B", fontFamily: "monospace", marginTop: "2px" }}>
                  Ref: {selectedRequest.id}
                </div>
              </div>
              <button
                onClick={() => setSelectedRequest(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "20px",
                  cursor: "pointer",
                  color: "#64748B",
                  padding: "4px 8px",
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "24px" }}>
              {inspectLoading && (
                <div style={{ textAlign: "center", color: "#64748b", marginBottom: "16px", fontSize: "12px" }}>
                  ⏳ {t("Refreshing details from server...", "সার্ভার থেকে তথ্য রিফ্রেশ হচ্ছে...")}
                </div>
              )}

              {/* Status Header Pill */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "#F8FAFC",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  border: "1px solid #E2E8F0",
                  marginBottom: "20px",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>
                  {t("Workflow Status:", "অনুরোধের স্ট্যাটাস:")}
                </span>
                <div>{getStatusBadge(selectedRequest.status)}</div>
              </div>

              {/* Target User Section */}
              <div style={{ marginBottom: "20px" }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#0F766E",
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    marginBottom: "8px",
                  }}
                >
                  👤 {t("Target Account Details", "লক্ষ্য অ্যাকাউন্টের বিবরণ")}
                </div>
                <div
                  style={{
                    background: "#F0FDFA",
                    border: "1px solid #CCFBF1",
                    borderRadius: "10px",
                    padding: "14px 16px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px" }}>
                    <AuthenticatedAvatar name={selectedRequest.targetName} size={44} />
                    <div>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#134E4A" }}>
                        {selectedRequest.targetName}
                      </div>
                      <div style={{ fontSize: "12px", color: "#0F766E" }}>
                        {t("Role:", "ভূমিকা:")} <strong>{selectedRequest.targetRole}</strong>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "12px" }}>
                    <div>
                      <span style={{ color: "#64748B" }}>{t("Phone:", "মোবাইল:")}</span>{" "}
                      <strong>{selectedRequest.targetPhone}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>{t("Apon Bond ID:", "আইডি:")}</span>{" "}
                      <strong>{selectedRequest.targetUniqueId || "N/A"}</strong>
                    </div>
                    <div style={{ gridColumn: "1 / -1", fontFamily: "monospace", fontSize: "11px", color: "#64748B" }}>
                      User ID: {selectedRequest.targetUserId || "Unknown"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Submission Details */}
              <div style={{ marginBottom: "20px" }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#334155",
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    marginBottom: "8px",
                  }}
                >
                  📝 {t("Request Information", "অনুরোধ ও কারণ")}
                </div>
                <div
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: "10px",
                    padding: "14px 16px",
                  }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "12px", marginBottom: "12px" }}>
                    <div>
                      <span style={{ color: "#64748B" }}>{t("Requested By:", "অনুরোধকারী:")}</span>{" "}
                      <strong>{selectedRequest.requestedByName}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748B" }}>{t("Staff Phone:", "মোবাইল:")}</span>{" "}
                      <strong>{selectedRequest.requestedByPhone}</strong>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <span style={{ color: "#64748B" }}>{t("Submitted At:", "জমার তারিখ ও সময়:")}</span>{" "}
                      <strong>
                        {new Date(selectedRequest.createdAt).toLocaleString(bn ? "bn-BD" : "en-US")}
                      </strong>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "4px" }}>
                      {t("Reason & Clinical Rationale:", "নিষ্ক্রিয়করণের লিখিত কারণ:")}
                    </div>
                    <div
                      style={{
                        background: "#ffffff",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "13px",
                        color: "#1E293B",
                        lineHeight: 1.5,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {selectedRequest.reason}
                    </div>
                  </div>
                </div>
              </div>

              {/* Administrative Review Section */}
              {selectedRequest.status !== "PENDING" && (
                <div style={{ marginBottom: "12px" }}>
                  <div
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: selectedRequest.status === "APPROVED" ? "#15803D" : "#991B1B",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      marginBottom: "8px",
                    }}
                  >
                    ⚖️ {t("Review & Decision Record", "পর্যালোচনা ও সিদ্ধান্তের রেকর্ড")}
                  </div>
                  <div
                    style={{
                      background:
                        selectedRequest.status === "APPROVED"
                          ? "#F0FDF4"
                          : selectedRequest.status === "REJECTED"
                          ? "#FEF2F2"
                          : "#F8FAFC",
                      border: `1px solid ${
                        selectedRequest.status === "APPROVED"
                          ? "#BBF7D0"
                          : selectedRequest.status === "REJECTED"
                          ? "#FECACA"
                          : "#E2E8F0"
                      }`,
                      borderRadius: "10px",
                      padding: "14px 16px",
                      fontSize: "12.5px",
                    }}
                  >
                    {selectedRequest.status === "APPROVED" && (
                      <div>
                        <div style={{ marginBottom: "6px" }}>
                          <strong>{t("Approved By:", "অনুমোদনকারী:")}</strong>{" "}
                          {selectedRequest.reviewedByName || "Admin"}
                        </div>
                        {selectedRequest.reviewedAt && (
                          <div style={{ marginBottom: "6px", color: "#166534" }}>
                            <strong>{t("Approval Timestamp:", "অনুমোদনের সময়:")}</strong>{" "}
                            {new Date(selectedRequest.reviewedAt).toLocaleString(bn ? "bn-BD" : "en-US")}
                          </div>
                        )}
                        {selectedRequest.reviewNotes && (
                          <div style={{ marginTop: "8px" }}>
                            <strong>{t("Administrative Notes:", "প্রশাসনিক নোট:")}</strong>
                            <div
                              style={{
                                background: "#ffffff",
                                padding: "8px 12px",
                                borderRadius: "6px",
                                border: "1px solid #BBF7D0",
                                marginTop: "4px",
                                color: "#14532D",
                              }}
                            >
                              {selectedRequest.reviewNotes}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {selectedRequest.status === "REJECTED" && (
                      <div>
                        <div style={{ marginBottom: "6px" }}>
                          <strong>{t("Rejected By:", "প্রত্যাখ্যানকারী:")}</strong>{" "}
                          {selectedRequest.reviewedByName || "Admin"}
                        </div>
                        {selectedRequest.reviewedAt && (
                          <div style={{ marginBottom: "6px", color: "#991B1B" }}>
                            <strong>{t("Rejection Timestamp:", "প্রত্যাখ্যানের সময়:")}</strong>{" "}
                            {new Date(selectedRequest.reviewedAt).toLocaleString(bn ? "bn-BD" : "en-US")}
                          </div>
                        )}
                        <div style={{ marginTop: "8px" }}>
                          <strong>{t("Mandatory Rejection Notes:", "প্রত্যাখ্যানের লিখিত কারণ:")}</strong>
                          <div
                            style={{
                              background: "#ffffff",
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: "1px solid #FECACA",
                              marginTop: "4px",
                              color: "#7F1D1D",
                            }}
                          >
                            {selectedRequest.reviewNotes || t("No notes recorded", "কোন মন্তব্য নেই")}
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedRequest.status === "CANCELLED" && (
                      <div>
                        <div style={{ color: "#475569" }}>
                          {t(
                            "This request was voluntarily withdrawn by the requesting staff member before administrative review.",
                            "এই অনুরোধটি প্রশাসনিক পর্যালোচনার পূর্বে অনুরোধকারী কর্মী প্রত্যাহার করেছিলেন।",
                          )}
                        </div>
                        {selectedRequest.cancelledAt && (
                          <div style={{ marginTop: "6px", color: "#64748B" }}>
                            {t("Cancelled at:", "বাতিল করার সময়:")}{" "}
                            {new Date(selectedRequest.cancelledAt).toLocaleString(bn ? "bn-BD" : "en-US")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#F8FAFC",
              }}
            >
              <button
                onClick={() => setSelectedRequest(null)}
                style={{
                  background: "#ffffff",
                  border: "1px solid #CBD5E1",
                  color: "#334155",
                  padding: "8px 16px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Close", "বন্ধ")}
              </button>

              {/* Show Approve/Reject shortcuts if still PENDING */}
              {selectedRequest.status === "PENDING" && (
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    onClick={() => {
                      handleStartReject(selectedRequest);
                    }}
                    style={{
                      background: "#DC2626",
                      border: "none",
                      color: "#ffffff",
                      padding: "8px 16px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ✕ {t("Reject Request", "প্রত্যাখ্যান করুন")}
                  </button>

                  <button
                    onClick={() => {
                      handleStartApprove(selectedRequest);
                    }}
                    style={{
                      background: "#059669",
                      border: "none",
                      color: "#ffffff",
                      padding: "8px 18px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ✓ {t("Approve Deactivation", "নিষ্ক্রিয়করণ অনুমোদন")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: APPROVE CONFIRMATION DIALOG */}
      {/* ========================================================= */}
      {approvingRequest && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1100,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "520px",
              width: "100%",
              boxShadow: "0 25px 50px -12px rgba(0,0,0,0.25)",
              border: "1px solid #FECACA",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "20px 24px",
                background: "#FEF2F2",
                borderBottom: "1px solid #FEE2E2",
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <span style={{ fontSize: "28px" }}>⚠️</span>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#991B1B" }}>
                  {t("Confirm Account Deactivation", "অ্যাকাউন্ট নিষ্ক্রিয়করণ নিশ্চিতকরণ")}
                </h3>
                <div style={{ fontSize: "12px", color: "#B91C1C", marginTop: "2px" }}>
                  {t("High-privilege dual-custody administrative action", "উচ্চ-সুরক্ষা দ্বৈত-অনুমোদন প্রশাসনিক পদক্ষেপ")}
                </div>
              </div>
            </div>

            {/* Content */}
            <div style={{ padding: "24px" }}>
              {approveError && (
                <div
                  style={{
                    padding: "10px 14px",
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                    color: "#991B1B",
                    borderRadius: "8px",
                    fontSize: "13px",
                    marginBottom: "16px",
                  }}
                >
                  {approveError}
                </div>
              )}

              {/* Target info card */}
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: "10px",
                  padding: "14px",
                  marginBottom: "16px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#0F172A" }}>
                  {approvingRequest.targetName}
                </div>
                <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                  {t("Role:", "ভূমিকা:")} <strong>{approvingRequest.targetRole}</strong> | {t("Phone:", "মোবাইল:")}{" "}
                  {approvingRequest.targetPhone}
                </div>
                <div style={{ fontSize: "11px", color: "#94A3B8", fontFamily: "monospace", marginTop: "4px" }}>
                  ID: {approvingRequest.targetUserId}
                </div>
              </div>

              {/* Critical Warnings */}
              <div
                style={{
                  background: "#FFFBEB",
                  border: "1px solid #FDE68A",
                  borderRadius: "10px",
                  padding: "14px 16px",
                  marginBottom: "16px",
                  fontSize: "12.5px",
                  color: "#92400E",
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: "6px" }}>
                  🚨 {t("Security Consequences of Approval:", "অনুমোদনের নিরাপত্তা প্রভাব:")}
                </div>
                <ul style={{ margin: 0, paddingLeft: "18px" }}>
                  <li>
                    {t(
                      "Target account will be immediately marked inactive (is_active = false).",
                      "লক্ষ্য অ্যাকাউন্ট সাথে সাথে নিষ্ক্রিয় (is_active = false) হয়ে যাবে।",
                    )}
                  </li>
                  <li>
                    {t(
                      "All active JWT sessions will be immediately invalidated via token version incrementation.",
                      "টোকেন সংস্করণ বৃদ্ধির মাধ্যমে অবিলম্বে সকল সক্রিয় JWT সেশন বাতিল করা হবে।",
                    )}
                  </li>
                  <li>
                    {t(
                      "Account cannot authenticate or be booked until manually reactivated by an authorized Admin.",
                      "অনুমোদিত অ্যাডমিন কর্তৃক পুনরায় সক্রিয় না করা পর্যন্ত লগইন বা বুকিং সম্ভব হবে না।",
                    )}
                  </li>
                </ul>
              </div>

              {/* Optional Administrative Review Notes */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  {t("Administrative Review Notes (Optional):", "প্রশাসনিক পর্যালোচনা নোট (ঐচ্ছিক):")}
                </label>
                <textarea
                  value={approveNotes}
                  onChange={(e) => setApproveNotes(e.target.value)}
                  placeholder={t(
                    "e.g. Verified patient discharge / nurse resignation documentation on file...",
                    "যেমন: রোগীর ডিসচার্জ অথবা নার্সের পদত্যাগপত্র নথিভুক্ত যাচাই করা হয়েছে...",
                  )}
                  maxLength={2000}
                  rows={3}
                  disabled={approveLoading}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                  }}
                />
              </div>
            </div>

            {/* Actions */}
            <div
              style={{
                padding: "16px 24px",
                background: "#F8FAFC",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setApprovingRequest(null);
                  setApproveError(null);
                }}
                disabled={approveLoading}
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  background: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#334155",
                  cursor: approveLoading ? "not-allowed" : "pointer",
                }}
              >
                {t("Cancel", "বাতিল")}
              </button>

              <button
                type="button"
                onClick={handleConfirmApprove}
                disabled={approveLoading}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#DC2626",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: approveLoading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {approveLoading ? (
                  <>
                    <span>⏳</span>
                    <span>{t("Deactivating Account...", "নিষ্ক্রিয় করা হচ্ছে...")}</span>
                  </>
                ) : (
                  <>
                    <span>✓</span>
                    <span>{t("Confirm & Deactivate Account", "নিশ্চিত করুন ও নিষ্ক্রিয় করুন")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: REJECT CONFIRMATION DIALOG */}
      {/* ========================================================= */}
      {rejectingRequest && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1100,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "520px",
              width: "100%",
              boxShadow: "0 25px 50px -12px rgba(0,0,0,0.25)",
              border: "1px solid #E2E8F0",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "20px 24px",
                background: "#FEF2F2",
                borderBottom: "1px solid #FEE2E2",
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <span style={{ fontSize: "24px" }}>✕</span>
              <div>
                <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "#991B1B" }}>
                  {t("Reject Deactivation Request", "নিষ্ক্রিয়করণ অনুরোধ প্রত্যাখ্যান")}
                </h3>
                <div style={{ fontSize: "12px", color: "#B91C1C", marginTop: "2px" }}>
                  {t("Target account will remain active and untouched", "লক্ষ্য অ্যাকাউন্ট সক্রিয় ও অক্ষত থাকবে")}
                </div>
              </div>
            </div>

            {/* Content */}
            <div style={{ padding: "24px" }}>
              {rejectError && (
                <div
                  style={{
                    padding: "10px 14px",
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                    color: "#991B1B",
                    borderRadius: "8px",
                    fontSize: "13px",
                    marginBottom: "16px",
                  }}
                >
                  {rejectError}
                </div>
              )}

              {/* Target info card */}
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: "10px",
                  padding: "14px",
                  marginBottom: "16px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#0F172A" }}>
                  {rejectingRequest.targetName}
                </div>
                <div style={{ fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                  {t("Role:", "ভূমিকা:")} <strong>{rejectingRequest.targetRole}</strong> | {t("Requested By:", "অনুরোধকারী:")}{" "}
                  {rejectingRequest.requestedByName}
                </div>
              </div>

              {/* Policy note */}
              <p style={{ fontSize: "12.5px", color: "#475569", lineHeight: 1.5, margin: "0 0 16px" }}>
                {t(
                  "To reject this request, explain the administrative or clinical reasoning below. The requesting employee will see these review notes.",
                  "অনুরোধটি প্রত্যাখ্যান করতে নিচে প্রশাসনিক কারণ ব্যাখ্যা করুন। অনুরোধকারী কর্মী এই নোট দেখতে পাবেন।",
                )}
              </p>

              {/* Mandatory Rejection Reason Textarea */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                  <label style={{ fontSize: "12px", fontWeight: 700, color: "#334155" }}>
                    {t("Mandatory Rejection Notes:", "প্রত্যাখ্যানের লিখিত কারণ (বাধ্যতামূলক):")}{" "}
                    <span style={{ color: "#DC2626" }}>*</span>
                  </label>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 600,
                      color: rejectionReason.trim().length >= 5 ? "#16A34A" : "#DC2626",
                    }}
                  >
                    {rejectionReason.trim().length} / 5 {t("min characters", "অক্ষর সর্বনিম্ন")}
                  </span>
                </div>

                <textarea
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    if (rejectError) setRejectError(null);
                  }}
                  placeholder={t(
                    "State the justification for rejection (minimum 5 non-whitespace characters required)...",
                    "প্রত্যাখ্যানের সুনির্দিষ্ট কারণ লিখুন (অন্তত ৫ অক্ষরের হতে হবে)...",
                  )}
                  maxLength={2000}
                  rows={4}
                  disabled={rejectLoading}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: `1px solid ${rejectionReason.trim().length >= 5 ? "#CBD5E1" : "#FCA5A5"}`,
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                  }}
                />

                {rejectionReason.trim().length > 0 && rejectionReason.trim().length < 5 && (
                  <div style={{ fontSize: "11px", color: "#DC2626", marginTop: "4px" }}>
                    ⚠️ {t("Please provide at least 5 characters.", "অনুগ্রহ করে অন্তত ৫টি অক্ষর লিখুন।")}
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div
              style={{
                padding: "16px 24px",
                background: "#F8FAFC",
                borderTop: "1px solid #E2E8F0",
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setRejectingRequest(null);
                  setRejectError(null);
                }}
                disabled={rejectLoading}
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  background: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#334155",
                  cursor: rejectLoading ? "not-allowed" : "pointer",
                }}
              >
                {t("Cancel", "বাতিল")}
              </button>

              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={rejectLoading || rejectionReason.trim().length < 5}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background: rejectionReason.trim().length < 5 ? "#94A3B8" : "#DC2626",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: rejectLoading || rejectionReason.trim().length < 5 ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {rejectLoading ? (
                  <>
                    <span>⏳</span>
                    <span>{t("Rejecting...", "প্রত্যাখ্যান করা হচ্ছে...")}</span>
                  </>
                ) : (
                  <>
                    <span>✕</span>
                    <span>{t("Confirm Rejection", "প্রত্যাখ্যান নিশ্চিত করুন")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
