import React, { useState, useEffect } from "react";
import type { SimpleUser } from "../../services/adminApi";
import {
  createDeactivationRequest,
  type AccountDeactivationRequest,
} from "../../services/employeeApi";

export interface PreselectedTarget {
  id: string;
  name: string;
  role: "PATIENT" | "NURSE";
  phone?: string;
  uniqueId?: string;
}

interface RequestDeactivationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (request: AccountDeactivationRequest) => void;
  lang: "en" | "bn";
  hasPatientPermission: boolean;
  hasNursePermission: boolean;
  preselectedTarget?: PreselectedTarget | null;
  availablePatients?: SimpleUser[];
  availableNurses?: SimpleUser[];
}

export const RequestDeactivationModal: React.FC<RequestDeactivationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang,
  hasPatientPermission,
  hasNursePermission,
  preselectedTarget,
  availablePatients = [],
  availableNurses = [],
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  // Determine initial role based on preselected target or granted permissions
  const initialRole: "PATIENT" | "NURSE" =
    preselectedTarget?.role ||
    (hasPatientPermission ? "PATIENT" : hasNursePermission ? "NURSE" : "PATIENT");

  const [targetRole, setTargetRole] = useState<"PATIENT" | "NURSE">(initialRole);
  const [targetUserId, setTargetUserId] = useState<string>(preselectedTarget?.id || "");
  const [selectedUserName, setSelectedUserName] = useState<string>(preselectedTarget?.name || "");
  const [selectedUserMeta, setSelectedUserMeta] = useState<string>(
    preselectedTarget ? `${preselectedTarget.uniqueId || ""} ${preselectedTarget.phone || ""}`.trim() : "",
  );
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync state if preselected target or permissions change
  useEffect(() => {
    if (preselectedTarget) {
      setTargetRole(preselectedTarget.role);
      setTargetUserId(preselectedTarget.id);
      setSelectedUserName(preselectedTarget.name);
      setSelectedUserMeta(
        `${preselectedTarget.uniqueId || ""} ${preselectedTarget.phone || ""}`.trim(),
      );
    } else {
      const defaultRole = hasPatientPermission ? "PATIENT" : hasNursePermission ? "NURSE" : "PATIENT";
      setTargetRole(defaultRole);
      setTargetUserId("");
      setSelectedUserName("");
      setSelectedUserMeta("");
    }
    setReason("");
    setError(null);
  }, [preselectedTarget, hasPatientPermission, hasNursePermission, isOpen]);

  if (!isOpen) return null;

  const hasAnyPermission = hasPatientPermission || hasNursePermission;
  const isTargetPermitted =
    (targetRole === "PATIENT" && hasPatientPermission) ||
    (targetRole === "NURSE" && hasNursePermission);

  const cleanReason = reason.trim();
  const isReasonValid = cleanReason.length >= 10;
  const isTargetSelected = Boolean(targetUserId.trim());
  const canSubmit = isTargetPermitted && isTargetSelected && isReasonValid && !loading;

  // Filter available active candidates for dropdown
  const candidates = (targetRole === "PATIENT" ? availablePatients : availableNurses).filter(
    (u) => u.isActive !== false,
  );

  const handleRoleChange = (newRole: "PATIENT" | "NURSE") => {
    setTargetRole(newRole);
    setTargetUserId("");
    setSelectedUserName("");
    setSelectedUserMeta("");
    setError(null);
  };

  const handleCandidateSelect = (id: string) => {
    setTargetUserId(id);
    const candidate = candidates.find((c) => c.id === id);
    if (candidate) {
      setSelectedUserName(candidate.fullName);
      setSelectedUserMeta(`${candidate.uniqueId || ""} ${candidate.phone || ""}`.trim());
    } else {
      setSelectedUserName("");
      setSelectedUserMeta("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setLoading(true);
    setError(null);

    try {
      const created = await createDeactivationRequest({
        targetUserId: targetUserId.trim(),
        reason: cleanReason,
      });

      onSuccess(created);
      onClose();
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "Failed to submit deactivation request. Please try again.",
            "নিষ্ক্রিয়করণ অনুরোধ জমা দেওয়া ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(15, 23, 42, 0.7)",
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
          borderRadius: "16px",
          width: "100%",
          maxWidth: "540px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          overflow: "hidden",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          maxHeight: "92vh",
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
            background: "#FAFAFA",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "22px" }}>⚠️</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0F172A" }}>
                {t("Request Account Deactivation", "অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ")}
              </h3>
              <p style={{ margin: 0, fontSize: "12px", color: "#64748B", marginTop: "2px" }}>
                {t(
                  "Submit dual-custody deactivation request for Admin review",
                  "অ্যাডমিন পর্যালোচনার জন্য দ্বৈত-অনুমোদন অনুরোধ জমা দিন",
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            style={{
              background: "transparent",
              border: "none",
              fontSize: "20px",
              color: "#94A3B8",
              cursor: loading ? "not-allowed" : "pointer",
              padding: "4px 8px",
              borderRadius: "6px",
            }}
            title={t("Close", "বন্ধ করুন")}
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          {/* Permission Warning if neither permission held */}
          {!hasAnyPermission ? (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: "10px",
                padding: "16px",
                marginBottom: "20px",
                display: "flex",
                gap: "12px",
                alignItems: "flex-start",
              }}
            >
              <span style={{ fontSize: "20px", color: "#DC2626" }}>🚫</span>
              <div>
                <strong style={{ fontSize: "14px", color: "#991B1B", display: "block" }}>
                  {t("Missing Required Permissions", "অনুমতি অনুপলব্ধ")}
                </strong>
                <p style={{ margin: 0, fontSize: "13px", color: "#B91C1C", marginTop: "4px" }}>
                  {t(
                    "You do not possess the required permissions ('patients:request_deactivate' or 'nurses:request_deactivate') to submit deactivation requests. Please contact an Administrator.",
                    "নিষ্ক্রিয়করণ অনুরোধ জমা দিতে আপনার প্রয়োজনীয় অনুমতি ('patients:request_deactivate' বা 'nurses:request_deactivate') নেই। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।",
                  )}
                </p>
              </div>
            </div>
          ) : null}

          {/* Error Banner */}
          {error && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: "10px",
                padding: "12px 16px",
                marginBottom: "18px",
                color: "#991B1B",
                fontSize: "13px",
                lineHeight: "1.4",
              }}
            >
              <strong>{t("Submission Error", "অনুরোধ ত্রুটি")}: </strong>
              {error}
            </div>
          )}

          {/* Target Role Selector */}
          <div style={{ marginBottom: "18px" }}>
            <label
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 600,
                color: "#334155",
                marginBottom: "8px",
              }}
            >
              {t("Target Account Type", "টার্গেট অ্যাকাউন্টের ধরন")} *
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {/* Patient Option */}
              <button
                type="button"
                disabled={!hasPatientPermission || loading}
                onClick={() => handleRoleChange("PATIENT")}
                style={{
                  padding: "12px",
                  borderRadius: "10px",
                  border:
                    targetRole === "PATIENT" ? "2px solid #0D9488" : "1px solid #E2E8F0",
                  background:
                    targetRole === "PATIENT"
                      ? "#F0FDFA"
                      : !hasPatientPermission
                        ? "#F8FAFC"
                        : "#FFFFFF",
                  color:
                    targetRole === "PATIENT"
                      ? "#0F766E"
                      : !hasPatientPermission
                        ? "#94A3B8"
                        : "#334155",
                  fontWeight: targetRole === "PATIENT" ? 700 : 500,
                  cursor: !hasPatientPermission || loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  fontSize: "13px",
                  opacity: !hasPatientPermission ? 0.6 : 1,
                  transition: "all 0.2s",
                }}
              >
                <span>👤</span>
                <span>{t("Patient / Client", "রোগী / ক্লায়েন্ট")}</span>
                {!hasPatientPermission && (
                  <span style={{ fontSize: "10px", background: "#E2E8F0", padding: "2px 6px", borderRadius: "4px" }}>
                    {t("No Access", "অনুমতি নেই")}
                  </span>
                )}
              </button>

              {/* Nurse Option */}
              <button
                type="button"
                disabled={!hasNursePermission || loading}
                onClick={() => handleRoleChange("NURSE")}
                style={{
                  padding: "12px",
                  borderRadius: "10px",
                  border:
                    targetRole === "NURSE" ? "2px solid #0D9488" : "1px solid #E2E8F0",
                  background:
                    targetRole === "NURSE"
                      ? "#F0FDFA"
                      : !hasNursePermission
                        ? "#F8FAFC"
                        : "#FFFFFF",
                  color:
                    targetRole === "NURSE"
                      ? "#0F766E"
                      : !hasNursePermission
                        ? "#94A3B8"
                        : "#334155",
                  fontWeight: targetRole === "NURSE" ? 700 : 500,
                  cursor: !hasNursePermission || loading ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  fontSize: "13px",
                  opacity: !hasNursePermission ? 0.6 : 1,
                  transition: "all 0.2s",
                }}
              >
                <span>🩺</span>
                <span>{t("Nurse / Caregiver", "নার্স / কেয়ারগিভার")}</span>
                {!hasNursePermission && (
                  <span style={{ fontSize: "10px", background: "#E2E8F0", padding: "2px 6px", borderRadius: "4px" }}>
                    {t("No Access", "অনুমতি নেই")}
                  </span>
                )}
              </button>
            </div>
            {!isTargetPermitted && hasAnyPermission && (
              <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#DC2626" }}>
                {t(
                  `You lack permission to request ${targetRole.toLowerCase()} deactivation.`,
                  `${targetRole === "PATIENT" ? "রোগী" : "নার্স"} অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুমতি আপনার নেই।`,
                )}
              </p>
            )}
          </div>

          {/* Target Account Selection / Input */}
          <div style={{ marginBottom: "18px" }}>
            <label
              style={{
                display: "block",
                fontSize: "13px",
                fontWeight: 600,
                color: "#334155",
                marginBottom: "8px",
              }}
            >
              {t("Select or Enter Target User", "টার্গেট ব্যবহারকারী নির্বাচন করুন")} *
            </label>

            {/* Candidate Dropdown (if candidates loaded) */}
            {candidates.length > 0 && !preselectedTarget ? (
              <div style={{ marginBottom: "10px" }}>
                <select
                  value={targetUserId}
                  onChange={(e) => handleCandidateSelect(e.target.value)}
                  disabled={loading || !isTargetPermitted}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "13px",
                    color: "#0F172A",
                    background: "#FFFFFF",
                  }}
                >
                  <option value="">
                    {t(
                      `-- Select from active ${targetRole === "PATIENT" ? "Patients" : "Nurses"} --`,
                      `-- সক্রিয় ${targetRole === "PATIENT" ? "রোগীদের" : "নার্সদের"} তালিকা থেকে বেছে নিন --`,
                    )}
                  </option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.uniqueId || c.id}) {c.phone ? `— ${c.phone}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {/* Direct Target User ID input */}
            <div>
              <input
                type="text"
                placeholder={t("Or enter Target User ID (e.g. usr_...)", "অথবা সরাসরি ইউজার আইডি লিখুন")}
                value={targetUserId}
                onChange={(e) => {
                  setTargetUserId(e.target.value);
                  setSelectedUserName("");
                  setSelectedUserMeta("");
                }}
                disabled={loading || !isTargetPermitted}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  fontSize: "13px",
                  fontFamily: "monospace",
                  color: "#0F172A",
                  background: !isTargetPermitted ? "#F8FAFC" : "#FFFFFF",
                }}
              />
            </div>

            {/* Selected User Details Badge */}
            {targetUserId && (
              <div
                style={{
                  marginTop: "8px",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  background: "#F1F5F9",
                  border: "1px solid #E2E8F0",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#0F172A" }}>
                    {selectedUserName || t("Target Account", "টার্গেট অ্যাকাউন্ট")}
                  </span>
                  {selectedUserMeta && (
                    <span style={{ fontSize: "12px", color: "#64748B", marginLeft: "8px" }}>
                      ({selectedUserMeta})
                    </span>
                  )}
                  <div style={{ fontSize: "11px", color: "#475569", fontFamily: "monospace", marginTop: "2px" }}>
                    ID: {targetUserId}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "3px 8px",
                    borderRadius: "12px",
                    background: targetRole === "PATIENT" ? "#E0F2FE" : "#DCFCE7",
                    color: targetRole === "PATIENT" ? "#0369A1" : "#15803D",
                  }}
                >
                  {targetRole}
                </span>
              </div>
            )}
          </div>

          {/* Reason for Deactivation Textarea */}
          <div style={{ marginBottom: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
                {t("Reason for Deactivation Request", "নিষ্ক্রিয়করণ অনুরোধের কারণ")} *
              </label>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: isReasonValid ? "#0D9488" : cleanReason.length > 0 ? "#D97706" : "#94A3B8",
                }}
              >
                {cleanReason.length} / 10 {t("chars min", "অক্ষর সর্বনিম্ন")}
              </span>
            </div>

            <textarea
              rows={4}
              placeholder={t(
                "Please describe in detail why this account should be deactivated (e.g. client requested account deletion, staff left organization, duplicate profile, etc.). Minimum 10 characters required.",
                "অ্যাকাউন্টটি কেন নিষ্ক্রিয় করা প্রয়োজন তার সুনির্দিষ্ট বিবরণ লিখুন (যেমন: গ্রাহক অনুরোধ করেছেন, কর্মী অব্যাহতি নিয়েছেন, ডুপ্লিকেট অ্যাকাউন্ট ইত্যাদি)। সর্বনিম্ন ১০ অক্ষর আবশ্যক।",
              )}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={loading || !isTargetPermitted}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "8px",
                border: cleanReason.length > 0 && !isReasonValid ? "1px solid #F59E0B" : "1px solid #CBD5E1",
                fontSize: "13px",
                lineHeight: "1.5",
                color: "#0F172A",
                background: !isTargetPermitted ? "#F8FAFC" : "#FFFFFF",
                resize: "vertical",
              }}
            />
            {cleanReason.length > 0 && !isReasonValid && (
              <p style={{ margin: "4px 0 0", fontSize: "11px", color: "#D97706" }}>
                {t(
                  `Please enter at least ${10 - cleanReason.length} more characters.`,
                  `আরও অন্তত ${10 - cleanReason.length}টি অক্ষর লিখুন।`,
                )}
              </p>
            )}
          </div>

          {/* Dual-Custody Notice */}
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "8px",
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              fontSize: "12px",
              color: "#64748B",
              marginBottom: "20px",
              display: "flex",
              gap: "8px",
              alignItems: "center",
            }}
          >
            <span>ℹ️</span>
            <span>
              {t(
                "Dual-Custody Notice: Submitting this request does not immediately deactivate the account. An Administrator must review and approve it.",
                "দ্বৈত-অনুমোদন নোটিশ: এই অনুরোধ জমা দিলে তাৎক্ষণিকভাবে অ্যাকাউন্ট নিষ্ক্রিয় হবে না। একজন অ্যাডমিন পর্যালোচনা করে এটি অনুমোদন করবেন।",
              )}
            </span>
          </div>

          {/* Footer Actions */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "12px",
              paddingTop: "12px",
              borderTop: "1px solid #F1F5F9",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              style={{
                padding: "9px 18px",
                borderRadius: "8px",
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#475569",
                fontSize: "13px",
                fontWeight: 600,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {t("Cancel", "বাতিল")}
            </button>

            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                padding: "9px 22px",
                borderRadius: "8px",
                border: "none",
                background: canSubmit ? "#0D9488" : "#94A3B8",
                color: "#FFFFFF",
                fontSize: "13px",
                fontWeight: 700,
                cursor: canSubmit ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                boxShadow: canSubmit ? "0 4px 6px -1px rgba(13, 148, 136, 0.3)" : "none",
                transition: "all 0.2s",
              }}
            >
              {loading && (
                <span
                  style={{
                    display: "inline-block",
                    width: "14px",
                    height: "14px",
                    border: "2px solid #ffffff",
                    borderTopColor: "transparent",
                    borderRadius: "50%",
                    animation: "spin 0.8s linear infinite",
                  }}
                />
              )}
              <span>
                {loading
                  ? t("Submitting Request...", "অনুরোধ জমা হচ্ছে...")
                  : t("Submit Request", "অনুরোধ জমা দিন")}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
