import React, { useEffect, useState } from "react";
import type { AuthUser } from "../../services/authApi";
import {
  getAdminStats,
  getAdminBookings,
  updateAdminBookingStatus,
  getAdminEmployees,
  createAdminEmployee,
  updateAdminEmployee,
  updateEmployeePermissions,
  updateEmployeeStatus,
  getAdminPatients,
  getAdminNurses,
  getActivityLogs,
  getPermissionCatalogue,
  type AdminStats,
  type AdminEmployee,
  type ActivityLogItem,
  type SimpleUser,
  type Permission,
} from "../../services/adminApi";
import type { Booking } from "../../services/bookingApi";

interface AdminPortalProps {
  currentUser: AuthUser;
  onClose: () => void;
  lang: "en" | "bn";
}

type TabType = "overview" | "employees" | "permissions" | "bookings" | "users" | "activity";

const PERMISSION_GROUPS: Record<
  string,
  { label: string; bnLabel: string; permissions: { id: Permission; desc: string; bnDesc: string }[] }
> = {
  bookings: {
    label: "Care Bookings",
    bnLabel: "সেবা বুকিং ব্যবস্থাপনা",
    permissions: [
      { id: "bookings:read", desc: "View all customer care bookings & schedules", bnDesc: "সকল গ্রাহকের বুকিং তালিকা ও সময়সূচী দেখুন" },
      { id: "bookings:write", desc: "Confirm, complete, or reassign service bookings", bnDesc: "বুকিং নিশ্চিত, সম্পন্ন বা পুনর্বণ্টন করুন" },
    ],
  },
  services: {
    label: "Clinical Services",
    bnLabel: "ক্লিনিক্যাল সেবা",
    permissions: [
      { id: "services:read", desc: "Inspect clinical packages, rates & shifts", bnDesc: "সেবা প্যাকেজ, রেট ও শিফট বিবরণ দেখুন" },
      { id: "services:write", desc: "Update or adjust care service offerings", bnDesc: "সেবা প্যাকেজ ও বিবরণ আপডেট করুন" },
    ],
  },
  messages: {
    label: "Customer Inquiries",
    bnLabel: "গ্রাহক বার্তা ও জিজ্ঞাসা",
    permissions: [
      { id: "messages:read", desc: "Read customer contact messages & requests", bnDesc: "গ্রাহক যোগাযোগ ও বার্তার তালিকা দেখুন" },
      { id: "messages:write", desc: "Respond to customer inquiries and notes", bnDesc: "গ্রাহক বার্তার উত্তর ও স্ট্যাটাস পরিবর্তন করুন" },
    ],
  },
  patients: {
    label: "Patient Care Profiles",
    bnLabel: "রোগী ও সেবাগ্রহীতার তথ্য",
    permissions: [
      { id: "patients:read", desc: "View registered patient accounts and history", bnDesc: "নিবন্ধিত রোগী অ্যাকাউন্ট ও পূর্বের ইতিহাস দেখুন" },
      { id: "patients:write", desc: "Update patient records & contact details", bnDesc: "রোগীর তথ্য ও যোগাযোগের বিবরণ আপডেট করুন" },
    ],
  },
  nurses: {
    label: "Nursing & Caregiver Roster",
    bnLabel: "নার্স ও পরিচর্যাকারী তালিকা",
    permissions: [
      { id: "nurses:read", desc: "View active nurses and credentials", bnDesc: "সকল সক্রিয় নার্স ও যোগ্যতার তালিকা দেখুন" },
      { id: "nurses:write", desc: "Manage nurse profiles and shift allocations", bnDesc: "নার্স প্রোফাইল ও শিফট বণ্টন পরিচালনা করুন" },
    ],
  },
};

export const AdminPortal: React.FC<AdminPortalProps> = ({ currentUser, onClose, lang }) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [activeTab, setActiveTab] = useState<TabType>("overview");

  // Overview stats state
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Employees state
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeesError, setEmployeesError] = useState<string | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState<"all" | "active" | "inactive">("all");

  // Permissions catalogue state
  const [catalogue, setCatalogue] = useState<Permission[]>([]);
  const [editingPermissionsEmp, setEditingPermissionsEmp] = useState<AdminEmployee | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>([]);
  const [permSaving, setPermSaving] = useState(false);

  // Create Employee state
  const [showCreateEmpModal, setShowCreateEmpModal] = useState(false);
  const [createEmpLoading, setCreateEmpLoading] = useState(false);
  const [createEmpError, setCreateEmpError] = useState<string | null>(null);

  // Edit Employee state
  const [editingEmp, setEditingEmp] = useState<AdminEmployee | null>(null);
  const [editEmpLoading, setEditEmpLoading] = useState(false);
  const [editEmpError, setEditEmpError] = useState<string | null>(null);

  // Bookings state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [bookingStatusFilter, setBookingStatusFilter] = useState("ALL");
  const [bookingSearch, setBookingSearch] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);

  // Users (Patients & Nurses) state
  const [patients, setPatients] = useState<SimpleUser[]>([]);
  const [nurses, setNurses] = useState<SimpleUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userTypeFilter, setUserTypeFilter] = useState<"patients" | "nurses">("patients");
  const [userSearch, setUserSearch] = useState("");

  // Activity logs state
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const isAdmin = currentUser.role === "ADMIN";

  // Data fetchers
  const loadStats = async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (err: any) {
      setStatsError(err.message || "Failed to load dashboard overview.");
    } finally {
      setStatsLoading(false);
    }
  };

  const loadEmployees = async () => {
    setEmployeesLoading(true);
    setEmployeesError(null);
    try {
      const data = await getAdminEmployees();
      setEmployees(data);
    } catch (err: any) {
      setEmployeesError(err.message || "Failed to load employees.");
    } finally {
      setEmployeesLoading(false);
    }
  };

  const loadBookings = async () => {
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const data = await getAdminBookings(bookingStatusFilter, bookingSearch);
      setBookings(data);
    } catch (err: any) {
      setBookingsError(err.message || "Failed to load bookings.");
    } finally {
      setBookingsLoading(false);
    }
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const [pData, nData] = await Promise.all([getAdminPatients(), getAdminNurses()]);
      setPatients(pData);
      setNurses(nData);
    } catch {
      // ignore
    } finally {
      setUsersLoading(false);
    }
  };

  const loadLogs = async () => {
    setLogsLoading(true);
    try {
      const data = await getActivityLogs(50);
      setLogs(data);
    } catch {
      // ignore
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    getPermissionCatalogue().then(setCatalogue).catch(() => {});
    loadStats();
    loadEmployees();
    loadBookings();
    loadUsers();
    loadLogs();
  }, []);

  // Filtered employees
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.fullName.toLowerCase().includes(employeeSearch.toLowerCase()) ||
      emp.phone.includes(employeeSearch) ||
      (emp.email && emp.email.toLowerCase().includes(employeeSearch.toLowerCase()));
    const matchesStatus =
      employeeFilter === "all" ? true : employeeFilter === "active" ? emp.isActive : !emp.isActive;
    return matchesSearch && matchesStatus;
  });

  // Filtered users (patients or nurses)
  const currentUsersList = userTypeFilter === "patients" ? patients : nurses;
  const filteredUsers = currentUsersList.filter((u) => {
    return (
      u.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.phone.includes(userSearch) ||
      (u.email && u.email.toLowerCase().includes(userSearch.toLowerCase()))
    );
  });

  // Action handlers
  const handleToggleStatus = async (emp: AdminEmployee) => {
    const actionLabel = emp.isActive ? t("deactivate", "নিষ্ক্রিয় করতে") : t("activate", "সক্রিয় করতে");
    if (!confirm(t(`Are you sure you want to ${actionLabel} ${emp.fullName}?`, `আপনি কি নিশ্চিত যে ${emp.fullName}-কে ${actionLabel} চান?`))) {
      return;
    }
    try {
      const updated = await updateEmployeeStatus(emp.id, !emp.isActive);
      setEmployees((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      loadLogs();
      loadStats();
    } catch (err: any) {
      alert(err.message || "Failed to update employee status.");
    }
  };

  const handleOpenPermModal = (emp: AdminEmployee) => {
    setEditingPermissionsEmp(emp);
    setSelectedPerms([...emp.permissions]);
  };

  const handleSavePermissions = async () => {
    if (!editingPermissionsEmp) return;
    setPermSaving(true);
    try {
      const updatedPerms = await updateEmployeePermissions(editingPermissionsEmp.id, selectedPerms);
      setEmployees((prev) =>
        prev.map((e) => (e.id === editingPermissionsEmp.id ? { ...e, permissions: updatedPerms } : e)),
      );
      setEditingPermissionsEmp(null);
      loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to update permissions.");
    } finally {
      setPermSaving(false);
    }
  };

  const handleCreateEmployeeSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateEmpLoading(true);
    setCreateEmpError(null);

    const fd = new FormData(e.currentTarget);
    const fullName = (fd.get("fullName") as string)?.trim();
    const phone = (fd.get("phone") as string)?.trim();
    const email = (fd.get("email") as string)?.trim() || undefined;
    const password = (fd.get("password") as string)?.trim();

    try {
      const newEmp = await createAdminEmployee({
        fullName,
        phone,
        email,
        password,
        permissions: selectedPerms,
        isActive: true,
      });
      setEmployees((prev) => [newEmp, ...prev]);
      setShowCreateEmpModal(false);
      setSelectedPerms([]);
      loadStats();
      loadLogs();
    } catch (err: any) {
      setCreateEmpError(err.message || "Failed to create employee.");
    } finally {
      setCreateEmpLoading(false);
    }
  };

  const handleEditEmployeeSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingEmp) return;
    setEditEmpLoading(true);
    setEditEmpError(null);

    const fd = new FormData(e.currentTarget);
    const fullName = (fd.get("fullName") as string)?.trim();
    const phone = (fd.get("phone") as string)?.trim();
    const email = (fd.get("email") as string)?.trim() || undefined;

    try {
      const updated = await updateAdminEmployee(editingEmp.id, { fullName, phone, email });
      setEmployees((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      setEditingEmp(null);
      loadLogs();
    } catch (err: any) {
      setEditEmpError(err.message || "Failed to update employee.");
    } finally {
      setEditEmpLoading(false);
    }
  };

  const handleBookingStatusChange = async (
    bookingId: string,
    newStatus: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
    assignedNurseName?: string,
  ) => {
    setUpdatingBookingId(bookingId);
    try {
      const updated = await updateAdminBookingStatus(bookingId, newStatus, assignedNurseName);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      loadStats();
      loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to update booking status.");
    } finally {
      setUpdatingBookingId(null);
    }
  };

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
          background: "#042F2E",
          color: "#ffffff",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "8px",
              background: "#14B8A6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "18px",
              color: "#042F2E",
            }}
          >
            AB
          </div>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, letterSpacing: "0.5px" }}>
              {t("Apon Bond Healthcare · Management Portal", "আপন বন্ড হেলথকেয়ার · অ্যাডমিন পোর্টাল")}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)" }}>
              {t("Central Operations & Employee Permission System", "কেন্দ্রীয় পরিচালনা ও কর্মী অনুমতি নিয়ন্ত্রণ")}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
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
            <span style={{ fontWeight: 600 }}>{currentUser.fullName}</span>
            <span
              style={{
                fontSize: "10px",
                padding: "2px 8px",
                borderRadius: "10px",
                background: "#14B8A6",
                color: "#042F2E",
                fontWeight: 800,
                textTransform: "uppercase",
              }}
            >
              {currentUser.role}
            </span>
          </div>

          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.15)",
              border: "1px solid rgba(255,255,255,0.25)",
              color: "#ffffff",
              padding: "7px 16px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.2s",
            }}
            title={t("Return to Public Website", "মূল ওয়েবসাইটে ফিরে যান")}
          >
            {t("← Back to Website", "← ওয়েবসাইটে ফিরুন")}
          </button>
        </div>
      </header>

      {/* Main Layout: Sidebar Navigation + Content Area */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* Sidebar */}
        <aside
          style={{
            width: "240px",
            background: "#064E3B",
            color: "#ffffff",
            display: "flex",
            flexDirection: "column",
            padding: "16px 10px",
            borderRight: "1px solid rgba(255,255,255,0.1)",
            flexShrink: 0,
          }}
        >
          <div style={{ padding: "0 10px 14px", fontSize: "11px", fontWeight: 700, color: "#5EEAD4", textTransform: "uppercase", letterSpacing: "1px" }}>
            {t("Navigation Menu", "মেনু নির্বাচন")}
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {[
              { id: "overview", label: t("Dashboard Overview", "ড্যাশবোর্ড সারসংক্ষেপ"), icon: "📊" },
              { id: "employees", label: t("Employee Directory", "কর্মী ব্যবস্থাপনা"), icon: "👥" },
              { id: "permissions", label: t("Custom Permissions", "অনুমতি তালিকা"), icon: "🛡️" },
              { id: "bookings", label: t("Care Bookings", "সেবা বুকিং সমূহ"), icon: "📅" },
              { id: "users", label: t("Patients & Nurses", "রোগী ও নার্স তালিকা"), icon: "🩺" },
              { id: "activity", label: t("Audit Activity Logs", "কার্যক্রম নিরীক্ষা"), icon: "📝" },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id as TabType)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: "none",
                    background: active ? "#14B8A6" : "transparent",
                    color: active ? "#042F2E" : "#E2E8F0",
                    fontWeight: active ? 700 : 500,
                    fontSize: "13.5px",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <span style={{ fontSize: "16px" }}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div style={{ marginTop: "auto", padding: "12px 10px", borderTop: "1px solid rgba(255,255,255,0.1)", fontSize: "11px", color: "rgba(255,255,255,0.6)" }}>
            <div>{t("Server Status: Active", "সার্ভার স্ট্যাটাস: সক্রিয়")}</div>
            <div style={{ color: "#5EEAD4", fontWeight: 600 }}>PostgreSQL Secure Storage</div>
          </div>
        </aside>

        {/* Content Body */}
        <main
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "24px 32px",
            background: "var(--bg-main, #f8fafc)",
          }}
        >
          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div>
              <div style={{ marginBottom: "20px" }}>
                <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                  {t("Executive Dashboard Overview", "এক্সিকিউটিভ ড্যাশবোর্ড ওভারভিউ")}
                </h1>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                  {t("Real-time clinical booking metrics, staff readiness, and operational statistics.", "রিয়েল-টাইম ক্লিনিক্যাল বুকিং মেট্রিক্স, কর্মী প্রস্তুতি এবং পরিচালনা পরিসংখ্যান।")}
                </p>
              </div>

              {statsLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading dashboard statistics...", "পরিসংখ্যান লোড হচ্ছে...")}</div>}
              {statsError && <div style={{ padding: "16px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "20px" }}>{statsError}</div>}

              {stats && (
                <>
                  {/* Stats Cards Grid */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                      gap: "16px",
                      marginBottom: "28px",
                    }}
                  >
                    {[
                      { label: t("Total Care Bookings", "মোট বুকিং"), val: stats.counts.totalBookings, bg: "#E0F2FE", color: "#0369A1", icon: "📋" },
                      { label: t("Pending Reviews", "অপেক্ষমান বুকিং"), val: stats.counts.pendingBookings, bg: "#FEF3C7", color: "#B45309", icon: "⏳" },
                      { label: t("Confirmed Bookings", "নিশ্চিত সেবা"), val: stats.counts.confirmedBookings, bg: "#DCFCE7", color: "#15803D", icon: "✅" },
                      { label: t("Completed Services", "সম্পন্ন সেবা"), val: stats.counts.completedBookings, bg: "#EDE9FE", color: "#6D28D9", icon: "🏆" },
                      { label: t("Registered Patients", "মোট রোগী"), val: stats.counts.totalPatients, bg: "#F1F5F9", color: "#334155", icon: "🩺" },
                      { label: t("Rostered Nurses", "নার্স কর্মী"), val: stats.counts.totalNurses, bg: "#CCFBF1", color: "#0F766E", icon: "👩‍⚕️" },
                      { label: t("Management Staff", "ম্যানেজমেন্ট স্টাফ"), val: stats.counts.totalEmployees, bg: "#FFE4E6", color: "#BE123C", icon: "💼" },
                    ].map((card, i) => (
                      <div
                        key={i}
                        style={{
                          background: "#ffffff",
                          borderRadius: "12px",
                          padding: "18px",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
                          border: "1px solid #e2e8f0",
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                        }}
                      >
                        <div
                          style={{
                            width: "48px",
                            height: "48px",
                            borderRadius: "10px",
                            background: card.bg,
                            color: card.color,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "22px",
                          }}
                        >
                          {card.icon}
                        </div>
                        <div>
                          <div style={{ fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>{card.val}</div>
                          <div style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>{card.label}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Action Bar */}
                  <div
                    style={{
                      background: "#ffffff",
                      borderRadius: "12px",
                      padding: "18px 24px",
                      marginBottom: "28px",
                      border: "1px solid #e2e8f0",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "14px",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "16px", fontWeight: 700, color: "#042F2E" }}>
                        {t("Operations & Quick Actions", "প্রয়োজনীয় অ্যাকশন")}
                      </div>
                      <div style={{ fontSize: "13px", color: "#64748b" }}>
                        {t("Direct shortcuts to manage staff, view new bookings, or update rosters.", "সরাসরি বুকিং যাচাই ও স্টাফ অ্যাকাউন্ট পরিচালনা করুন।")}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "10px" }}>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setActiveTab("employees");
                            setShowCreateEmpModal(true);
                          }}
                          style={{
                            background: "#0D9488",
                            color: "#ffffff",
                            border: "none",
                            padding: "9px 18px",
                            borderRadius: "8px",
                            fontSize: "13px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {t("+ Add New Employee", "+ নতুন কর্মী যোগ করুন")}
                        </button>
                      )}
                      <button
                        onClick={() => setActiveTab("bookings")}
                        style={{
                          background: "#F1F5F9",
                          color: "#1e293b",
                          border: "1px solid #cbd5e1",
                          padding: "9px 18px",
                          borderRadius: "8px",
                          fontSize: "13px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {t("Manage Bookings", "বুকিং পরিচালনা")}
                      </button>
                    </div>
                  </div>

                  {/* Recent Bookings Snapshot */}
                  <div
                    style={{
                      background: "#ffffff",
                      borderRadius: "12px",
                      padding: "20px",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        {t("Recent Care Booking Activity", "সাম্প্রতিক বুকিং অ্যাক্টিভিটি")}
                      </h3>
                      <button
                        onClick={() => setActiveTab("bookings")}
                        style={{ background: "transparent", border: "none", color: "#0D9488", fontWeight: 700, fontSize: "13px", cursor: "pointer" }}
                      >
                        {t("View All Bookings →", "সকল বুকিং দেখুন →")}
                      </button>
                    </div>

                    {stats.recentBookings.length === 0 ? (
                      <div style={{ padding: "24px", textAlign: "center", color: "#94a3b8" }}>{t("No bookings recorded yet.", "কোন বুকিং নেই।")}</div>
                    ) : (
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                          <thead>
                            <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                              <th style={{ padding: "10px 12px" }}>{t("Ref Code", "রেফারেন্স")}</th>
                              <th style={{ padding: "10px 12px" }}>{t("Patient", "রোগীর নাম")}</th>
                              <th style={{ padding: "10px 12px" }}>{t("Service", "সেবা")}</th>
                              <th style={{ padding: "10px 12px" }}>{t("Preferred Date", "তারিখ")}</th>
                              <th style={{ padding: "10px 12px" }}>{t("Area", "এলাকা")}</th>
                              <th style={{ padding: "10px 12px" }}>{t("Status", "স্ট্যাটাস")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stats.recentBookings.map((b) => (
                              <tr key={b.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                <td style={{ padding: "10px 12px", fontWeight: 700, color: "#0D9488" }}>{b.referenceCode}</td>
                                <td style={{ padding: "10px 12px" }}>
                                  <div style={{ fontWeight: 600 }}>{b.patientName}</div>
                                  <div style={{ fontSize: "11px", color: "#64748b" }}>{b.patientPhone}</div>
                                </td>
                                <td style={{ padding: "10px 12px" }}>{b.serviceTitle}</td>
                                <td style={{ padding: "10px 12px" }}>{b.preferredDate}</td>
                                <td style={{ padding: "10px 12px" }}>{b.area}</td>
                                <td style={{ padding: "10px 12px" }}>
                                  <span
                                    style={{
                                      padding: "3px 8px",
                                      borderRadius: "6px",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      background:
                                        b.status === "CONFIRMED"
                                          ? "#DCFCE7"
                                          : b.status === "COMPLETED"
                                          ? "#EDE9FE"
                                          : b.status === "CANCELLED"
                                          ? "#FEE2E2"
                                          : "#FEF3C7",
                                      color:
                                        b.status === "CONFIRMED"
                                          ? "#15803D"
                                          : b.status === "COMPLETED"
                                          ? "#6D28D9"
                                          : b.status === "CANCELLED"
                                          ? "#991B1B"
                                          : "#B45309",
                                    }}
                                  >
                                    {b.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: EMPLOYEES */}
          {activeTab === "employees" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                <div>
                  <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                    {t("Employee & Staff Management", "কর্মী ও স্টাফ ব্যবস্থাপনা")}
                  </h1>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                    {t("Manage healthcare staff accounts, active statuses, and granular authorization.", "স্টাফ অ্যাকাউন্ট তৈরি, সম্পাদনা ও কাস্টম পারমিশন নিয়ন্ত্রণ করুন।")}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setSelectedPerms([]);
                      setShowCreateEmpModal(true);
                    }}
                    style={{
                      background: "#0D9488",
                      color: "#ffffff",
                      border: "none",
                      padding: "10px 20px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                      boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                    }}
                  >
                    {t("+ New Employee Account", "+ নতুন কর্মী অ্যাকাউন্ট")}
                  </button>
                )}
              </div>

              {/* Filters Bar */}
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  marginBottom: "20px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  placeholder={t("Search by name, phone or email...", "নাম, ফোন বা ইমেল দ্বারা খুঁজুন...")}
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    minWidth: "260px",
                  }}
                />

                <div style={{ display: "flex", gap: "6px" }}>
                  {(["all", "active", "inactive"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setEmployeeFilter(f)}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: 600,
                        border: "1px solid #cbd5e1",
                        background: employeeFilter === f ? "#0D9488" : "#ffffff",
                        color: employeeFilter === f ? "#ffffff" : "#475569",
                        cursor: "pointer",
                      }}
                    >
                      {f === "all" ? t("All Staff", "সকল কর্মী") : f === "active" ? t("Active", "সক্রিয়") : t("Deactivated", "নিষ্ক্রিয়")}
                    </button>
                  ))}
                </div>
              </div>

              {employeesLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading employee list...", "কর্মী তালিকা লোড হচ্ছে...")}</div>}
              {employeesError && <div style={{ padding: "16px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "20px" }}>{employeesError}</div>}

              {/* Employee Table */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              >
                {filteredEmployees.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                    {t("No employees found matching criteria.", "কোন কর্মী তথ্য পাওয়া যায়নি।")}
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                        <th style={{ padding: "12px 16px" }}>{t("Employee", "কর্মী")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Contact", "যোগাযোগ")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Status", "স্ট্যাটাস")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Assigned Permissions", "নির্ধারিত পারমিশন")}</th>
                        <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Actions", "পদক্ষেপ")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((emp) => (
                        <tr key={emp.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 700, color: "#0f172a" }}>{emp.fullName}</div>
                            <div style={{ fontSize: "11px", color: "#64748b" }}>ID: {emp.id}</div>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 600 }}>{emp.phone}</div>
                            {emp.email && <div style={{ fontSize: "11px", color: "#64748b" }}>{emp.email}</div>}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span
                              style={{
                                padding: "3px 9px",
                                borderRadius: "10px",
                                fontSize: "11px",
                                fontWeight: 700,
                                background: emp.isActive ? "#DCFCE7" : "#FEE2E2",
                                color: emp.isActive ? "#15803D" : "#991B1B",
                              }}
                            >
                              {emp.isActive ? t("Active", "সক্রিয়") : t("Deactivated", "নিষ্ক্রিয়")}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            {emp.permissions.length === 0 ? (
                              <span style={{ color: "#94a3b8", fontSize: "12px" }}>{t("No permissions assigned", "কোন পারমিশন নেই")}</span>
                            ) : (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                {emp.permissions.map((p) => (
                                  <span
                                    key={p}
                                    style={{
                                      fontSize: "11px",
                                      background: "#F1F5F9",
                                      color: "#334155",
                                      padding: "2px 6px",
                                      borderRadius: "4px",
                                      fontWeight: 600,
                                      border: "1px solid #e2e8f0",
                                    }}
                                  >
                                    {p}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "12px 16px", textAlign: "right" }}>
                            {isAdmin && (
                              <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                                <button
                                  onClick={() => handleOpenPermModal(emp)}
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    color: "#0369a1",
                                    cursor: "pointer",
                                  }}
                                  title={t("Manage Permissions", "পারমিশন নির্ধারণ")}
                                >
                                  🛡️ {t("Permissions", "পারমিশন")}
                                </button>
                                <button
                                  onClick={() => setEditingEmp(emp)}
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    color: "#334155",
                                    cursor: "pointer",
                                  }}
                                  title={t("Edit Profile", "প্রোফাইল সম্পাদনা")}
                                >
                                  ✏️ {t("Edit", "এডিট")}
                                </button>
                                <button
                                  onClick={() => handleToggleStatus(emp)}
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    background: emp.isActive ? "#FEF2F2" : "#F0FDF4",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    color: emp.isActive ? "#B91C1C" : "#15803D",
                                    cursor: "pointer",
                                  }}
                                  title={emp.isActive ? t("Deactivate Account", "অ্যাকাউন্ট নিষ্ক্রিয় করুন") : t("Activate Account", "অ্যাকাউন্ট সক্রিয় করুন")}
                                >
                                  {emp.isActive ? t("Deactivate", "বন্ধ করুন") : t("Activate", "চালু করুন")}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CUSTOM PERMISSIONS MATRIX */}
          {activeTab === "permissions" && (
            <div>
              <div style={{ marginBottom: "20px" }}>
                <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                  {t("Granular Permission Catalogue", "কাস্টম পারমিশন ক্যাটালগ")}
                </h1>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                  {t("Detailed catalogue of 10 granular capabilities. Deny-by-default server authorization.", "১০টি নির্দিষ্ট সিস্টেম সক্ষমতা যা সার্ভার সাইডে কঠোরভাবে যাচাই করা হয়।")}
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "20px" }}>
                {Object.entries(PERMISSION_GROUPS).map(([key, group]) => (
                  <div
                    key={key}
                    style={{
                      background: "#ffffff",
                      borderRadius: "12px",
                      padding: "20px",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                    }}
                  >
                    <div style={{ fontSize: "16px", fontWeight: 800, color: "#042F2E", marginBottom: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
                      <span>🛡️</span>
                      <span>{t(group.label, group.bnLabel)}</span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {group.permissions.map((p) => {
                        const assignedCount = employees.filter((e) => e.permissions.includes(p.id)).length;
                        return (
                          <div
                            key={p.id}
                            style={{
                              padding: "10px",
                              borderRadius: "8px",
                              background: "#f8fafc",
                              border: "1px solid #e2e8f0",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <code style={{ fontSize: "12px", fontWeight: 700, color: "#0D9488", background: "#CCFBF1", padding: "2px 6px", borderRadius: "4px" }}>
                                {p.id}
                              </code>
                              <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>
                                {assignedCount} {t("staff assigned", "জন কর্মী")}
                              </span>
                            </div>
                            <div style={{ fontSize: "12px", color: "#475569", marginTop: "6px" }}>
                              {t(p.desc, p.bnDesc)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: BOOKINGS MANAGEMENT */}
          {activeTab === "bookings" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                <div>
                  <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                    {t("Care Service Booking Management", "রোগী ও সেবা বুকিং পরিচালনা")}
                  </h1>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                    {t("Inspect patient and guest care requests, assign rostered nurses, and update statuses.", "বুকিং স্ট্যাটাস পরিবর্তন এবং নার্স নির্ধারণ করুন।")}
                  </p>
                </div>
                <button
                  onClick={loadBookings}
                  style={{
                    background: "#F1F5F9",
                    color: "#334155",
                    border: "1px solid #cbd5e1",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  🔄 {t("Refresh Bookings", "রিফ্রেশ করুন")}
                </button>
              </div>

              {/* Booking Filters */}
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  marginBottom: "20px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  placeholder={t("Search by Ref, Patient, Phone or Service...", "রেফারেন্স, রোগী, ফোন বা সেবা লিখে খুঁজুন...")}
                  value={bookingSearch}
                  onChange={(e) => setBookingSearch(e.target.value)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    minWidth: "280px",
                  }}
                />

                <div style={{ display: "flex", gap: "6px" }}>
                  {["ALL", "PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"].map((st) => (
                    <button
                      key={st}
                      onClick={() => setBookingStatusFilter(st)}
                      style={{
                        padding: "8px 12px",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: 600,
                        border: "1px solid #cbd5e1",
                        background: bookingStatusFilter === st ? "#0D9488" : "#ffffff",
                        color: bookingStatusFilter === st ? "#ffffff" : "#475569",
                        cursor: "pointer",
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {bookingsLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading bookings...", "বুকিং তালিকা লোড হচ্ছে...")}</div>}
              {bookingsError && <div style={{ padding: "16px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "20px" }}>{bookingsError}</div>}

              {/* Bookings Table */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              >
                {bookings.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                    {t("No bookings found.", "কোন বুকিং পাওয়া যায়নি।")}
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                        <th style={{ padding: "12px 16px" }}>{t("Ref Code", "রেফারেন্স")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Patient & Contact", "রোগী ও যোগাযোগ")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Service & Shift", "সেবা ও শিফট")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Date & Area", "তারিখ ও স্থান")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Assigned Nurse", "নির্ধারিত নার্স")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Current Status", "বর্তমান অবস্থা")}</th>
                        <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Update Status", "স্ট্যাটাস পরিবর্তন")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.map((b) => (
                        <tr key={b.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px", fontWeight: 800, color: "#0D9488" }}>
                            {b.referenceCode}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 700, color: "#0f172a" }}>{b.patientName}</div>
                            <div style={{ fontSize: "11px", color: "#64748b" }}>{b.patientPhone}</div>
                            {b.userId ? (
                              <span style={{ fontSize: "10px", color: "#0369a1", fontWeight: 700 }}>Registered Patient</span>
                            ) : (
                              <span style={{ fontSize: "10px", color: "#b45309", fontWeight: 700 }}>Guest User</span>
                            )}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 600 }}>{b.serviceTitle}</div>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ fontWeight: 600 }}>{b.preferredDate}</div>
                            <div style={{ fontSize: "11px", color: "#64748b" }}>{b.area}</div>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            {b.assignedNurseName ? (
                              <span style={{ fontWeight: 600, color: "#0D9488" }}>👩‍⚕️ {b.assignedNurseName}</span>
                            ) : (
                              <span style={{ color: "#94a3b8", fontSize: "12px" }}>{t("Unassigned", "অনির্ধারিত")}</span>
                            )}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: "8px",
                                fontSize: "11px",
                                fontWeight: 800,
                                background:
                                  b.status === "CONFIRMED"
                                    ? "#DCFCE7"
                                    : b.status === "COMPLETED"
                                    ? "#EDE9FE"
                                    : b.status === "CANCELLED"
                                    ? "#FEE2E2"
                                    : "#FEF3C7",
                                color:
                                  b.status === "CONFIRMED"
                                    ? "#15803D"
                                    : b.status === "COMPLETED"
                                    ? "#6D28D9"
                                    : b.status === "CANCELLED"
                                    ? "#991B1B"
                                    : "#B45309",
                              }}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", textAlign: "right" }}>
                            <select
                              disabled={updatingBookingId === b.id}
                              value={b.status}
                              onChange={(e) =>
                                handleBookingStatusChange(b.id, e.target.value as any)
                              }
                              style={{
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid #cbd5e1",
                                fontSize: "12px",
                                fontWeight: 600,
                                background: "#ffffff",
                                cursor: "pointer",
                              }}
                            >
                              <option value="PENDING">PENDING</option>
                              <option value="CONFIRMED">CONFIRMED</option>
                              <option value="COMPLETED">COMPLETED</option>
                              <option value="CANCELLED">CANCELLED</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PATIENTS & NURSES */}
          {activeTab === "users" && (
            <div>
              <div style={{ marginBottom: "20px" }}>
                <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                  {t("Patients & Healthcare Professionals", "রোগী ও স্বাস্থ্যকর্মী তালিকা")}
                </h1>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                  {t("Access registered patient profiles and rostered clinical nursing staff.", "নিবন্ধিত রোগী এবং সেবাদানকারী নার্সদের সম্পূর্ণ তালিকা।")}
                </p>
              </div>

              {/* Selector Bar */}
              <div style={{ display: "flex", gap: "12px", marginBottom: "20px", alignItems: "center" }}>
                <div style={{ display: "flex", gap: "6px", background: "#e2e8f0", padding: "4px", borderRadius: "8px" }}>
                  <button
                    onClick={() => setUserTypeFilter("patients")}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "6px",
                      border: "none",
                      fontSize: "13px",
                      fontWeight: 700,
                      background: userTypeFilter === "patients" ? "#ffffff" : "transparent",
                      color: userTypeFilter === "patients" ? "#042F2E" : "#64748b",
                      cursor: "pointer",
                    }}
                  >
                    🩺 {t("Patients", "রোগীগণ")} ({patients.length})
                  </button>
                  <button
                    onClick={() => setUserTypeFilter("nurses")}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "6px",
                      border: "none",
                      fontSize: "13px",
                      fontWeight: 700,
                      background: userTypeFilter === "nurses" ? "#ffffff" : "transparent",
                      color: userTypeFilter === "nurses" ? "#042F2E" : "#64748b",
                      cursor: "pointer",
                    }}
                  >
                    👩‍⚕️ {t("Rostered Nurses", "নার্সবৃন্দ")} ({nurses.length})
                  </button>
                </div>

                <input
                  type="text"
                  placeholder={t("Search by name, phone or email...", "নাম, ফোন বা ইমেল দিয়ে খুঁজুন...")}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    minWidth: "260px",
                  }}
                />
              </div>

              {usersLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading user directory...", "তথ্য লোড হচ্ছে...")}</div>}

              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              >
                {filteredUsers.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                    {t("No records found.", "কোন তথ্য নেই।")}
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                        <th style={{ padding: "12px 16px" }}>{t("Full Name", "নাম")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Phone Number", "মোবাইল")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Email Address", "ইমেল")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Role", "ভূমিকা")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Joined Date", "যোগদানের তারিখ")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px", fontWeight: 700, color: "#0f172a" }}>{u.fullName}</td>
                          <td style={{ padding: "12px 16px", fontWeight: 600 }}>{u.phone}</td>
                          <td style={{ padding: "12px 16px", color: "#64748b" }}>{u.email || "-"}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <span
                              style={{
                                padding: "2px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                background: u.role === "NURSE" ? "#CCFBF1" : "#E0F2FE",
                                color: u.role === "NURSE" ? "#0F766E" : "#0369A1",
                              }}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", color: "#64748b" }}>
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: ACTIVITY AUDIT LOGS */}
          {activeTab === "activity" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                <div>
                  <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                    {t("Operational Audit Trail & Activity Logs", "অপারেশনাল অডিট ট্রেইল ও কার্যক্রম লগ")}
                  </h1>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                    {t("Immutable log of administrative actions, permission grants, and booking status updates.", "অপরিবর্তনীয় অডিট লগ যা নিরাপত্তা ও দায়বদ্ধতা নিশ্চিত করে।")}
                  </p>
                </div>
                <button
                  onClick={loadLogs}
                  style={{
                    background: "#F1F5F9",
                    color: "#334155",
                    border: "1px solid #cbd5e1",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  🔄 {t("Refresh Logs", "রিফ্রেশ")}
                </button>
              </div>

              {logsLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading audit logs...", "লগ লোড হচ্ছে...")}</div>}

              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              >
                {logs.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                    {t("No activity logs recorded yet.", "কোন অডিট রেকর্ড নেই।")}
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                        <th style={{ padding: "12px 16px" }}>{t("Timestamp", "সময়")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Actor", "সম্পাদনকারী")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Action", "অ্যাকশন")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Target", "লক্ষ্য")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Details", "বিবরণ")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px", color: "#64748b", whiteSpace: "nowrap" }}>
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td style={{ padding: "12px 16px", fontWeight: 700, color: "#042F2E" }}>
                            {log.actorName}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span
                              style={{
                                padding: "3px 8px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                fontWeight: 700,
                                background: "#EFF6FF",
                                color: "#1D4ED8",
                              }}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", fontWeight: 600 }}>
                            {log.targetType} {log.targetId ? `(${log.targetId.slice(0, 10)}...)` : ""}
                          </td>
                          <td style={{ padding: "12px 16px", color: "#475569" }}>
                            {log.details ? (
                              <code style={{ fontSize: "11px", background: "#f8fafc", padding: "2px 6px", borderRadius: "4px" }}>
                                {JSON.stringify(log.details)}
                              </code>
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL 1: CREATE EMPLOYEE */}
      {showCreateEmpModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "540px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                {t("Create New Staff Account", "নতুন কর্মী অ্যাকাউন্ট তৈরি করুন")}
              </h2>
              <button
                onClick={() => setShowCreateEmpModal(false)}
                style={{ background: "transparent", border: "none", fontSize: "20px", cursor: "pointer", color: "#64748b" }}
              >
                ✕
              </button>
            </div>

            {createEmpError && (
              <div style={{ padding: "12px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "16px", fontSize: "13px" }}>
                {createEmpError}
              </div>
            )}

            <form onSubmit={handleCreateEmployeeSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Full Name *", "পূর্ণ নাম *")}
                </label>
                <input
                  name="fullName"
                  required
                  placeholder={t("e.g. Farhan Ahmed", "উদা: ফারহান আহমেদ")}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Mobile Phone Number *", "মোবাইল নম্বর *")}
                </label>
                <input
                  name="phone"
                  required
                  placeholder="01XXXXXXXXX"
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Email Address (Optional)", "ইমেল ঠিকানা (ঐচ্ছিক)")}
                </label>
                <input
                  name="email"
                  type="email"
                  placeholder="staff@aponbond.com"
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Temporary Password *", "পাসওয়ার্ড *")}
                </label>
                <input
                  name="password"
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              {/* Initial Permissions Selection */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "8px", color: "#334155" }}>
                  {t("Grant Initial Permissions", "প্রাথমিক পারমিশন নির্বাচন")}
                </label>
                <div style={{ maxHeight: "180px", overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: "8px", padding: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  {catalogue.map((p) => {
                    const isChecked = selectedPerms.includes(p);
                    return (
                      <label key={p} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPerms([...selectedPerms, p]);
                            } else {
                              setSelectedPerms(selectedPerms.filter((item) => item !== p));
                            }
                          }}
                        />
                        <code style={{ fontSize: "11.5px", color: "#0D9488", fontWeight: 700 }}>{p}</code>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                <button
                  type="button"
                  onClick={() => setShowCreateEmpModal(false)}
                  style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  {t("Cancel", "বাতিল")}
                </button>
                <button
                  type="submit"
                  disabled={createEmpLoading}
                  style={{ padding: "9px 20px", borderRadius: "8px", border: "none", background: "#0D9488", color: "#ffffff", fontWeight: 700, cursor: "pointer" }}
                >
                  {createEmpLoading ? t("Creating...", "তৈরি হচ্ছে...") : t("Create Employee", "অ্যাকাউন্ট তৈরি করুন")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT EMPLOYEE PROFILE */}
      {editingEmp && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "480px",
              padding: "24px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                {t("Edit Employee Information", "কর্মী তথ্য সম্পাদনা")}
              </h2>
              <button
                onClick={() => setEditingEmp(null)}
                style={{ background: "transparent", border: "none", fontSize: "20px", cursor: "pointer", color: "#64748b" }}
              >
                ✕
              </button>
            </div>

            {editEmpError && (
              <div style={{ padding: "12px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "16px", fontSize: "13px" }}>
                {editEmpError}
              </div>
            )}

            <form onSubmit={handleEditEmployeeSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Full Name", "পূর্ণ নাম")}
                </label>
                <input
                  name="fullName"
                  defaultValue={editingEmp.fullName}
                  required
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Phone Number", "মোবাইল নম্বর")}
                </label>
                <input
                  name="phone"
                  defaultValue={editingEmp.phone}
                  required
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "4px", color: "#334155" }}>
                  {t("Email Address", "ইমেল ঠিকানা")}
                </label>
                <input
                  name="email"
                  type="email"
                  defaultValue={editingEmp.email || ""}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  {t("Cancel", "বাতিল")}
                </button>
                <button
                  type="submit"
                  disabled={editEmpLoading}
                  style={{ padding: "9px 20px", borderRadius: "8px", border: "none", background: "#0D9488", color: "#ffffff", fontWeight: 700, cursor: "pointer" }}
                >
                  {editEmpLoading ? t("Saving...", "সংরক্ষণ হচ্ছে...") : t("Save Changes", "পরিবর্তন সংরক্ষণ করুন")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: MANAGE PERMISSIONS DRAWER/MODAL */}
      {editingPermissionsEmp && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "580px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "24px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div>
                <h2 style={{ fontSize: "18px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                  {t("Manage Staff Permissions", "কর্মী পারমিশন নিয়ন্ত্রণ")}
                </h2>
                <div style={{ fontSize: "13px", color: "#64748b", marginTop: "2px" }}>
                  {editingPermissionsEmp.fullName} ({editingPermissionsEmp.phone})
                </div>
              </div>
              <button
                onClick={() => setEditingPermissionsEmp(null)}
                style={{ background: "transparent", border: "none", fontSize: "20px", cursor: "pointer", color: "#64748b" }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: "16px", padding: "10px", background: "#F0FDF4", borderRadius: "8px", fontSize: "12px", color: "#166534" }}>
              💡 {t("Select permissions to grant. Unchecked items are revoked automatically upon save.", "নির্দিষ্ট অধিকারের চেকবক্স সক্রিয় করুন। আনচেক করা পারমিশন স্বয়ংক্রিয়ভাবে প্রত্যাহার হবে।")}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {Object.entries(PERMISSION_GROUPS).map(([gKey, group]) => (
                <div key={gKey} style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px" }}>
                  <div style={{ fontWeight: 700, fontSize: "13px", color: "#042F2E", marginBottom: "8px" }}>
                    {t(group.label, group.bnLabel)}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {group.permissions.map((p) => {
                      const isChecked = selectedPerms.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "10px",
                            padding: "6px 8px",
                            borderRadius: "6px",
                            background: isChecked ? "#F0FDFA" : "#ffffff",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedPerms([...selectedPerms, p.id]);
                              } else {
                                setSelectedPerms(selectedPerms.filter((item) => item !== p.id));
                              }
                            }}
                            style={{ marginTop: "3px" }}
                          />
                          <div>
                            <code style={{ fontSize: "12px", color: "#0D9488", fontWeight: 700 }}>{p.id}</code>
                            <div style={{ fontSize: "11.5px", color: "#475569" }}>{t(p.desc, p.bnDesc)}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "20px" }}>
              <button
                type="button"
                onClick={() => setEditingPermissionsEmp(null)}
                style={{ padding: "9px 18px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontWeight: 600, cursor: "pointer" }}
              >
                {t("Cancel", "বাতিল")}
              </button>
              <button
                type="button"
                disabled={permSaving}
                onClick={handleSavePermissions}
                style={{ padding: "9px 20px", borderRadius: "8px", border: "none", background: "#0D9488", color: "#ffffff", fontWeight: 700, cursor: "pointer" }}
              >
                {permSaving ? t("Saving...", "সংরক্ষণ হচ্ছে...") : t("Save Permissions", "পারমিশন সংরক্ষণ করুন")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
