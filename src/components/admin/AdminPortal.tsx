import React, { useEffect, useState } from "react";
import type { AuthUser } from "../../services/authApi";
import {
  getAdminStats,
  getAdminBookings,
  updateAdminBookingStatus,
  updateAdminBookingCareRecord,
  getAdminBookingCareRecord,
  getAdminEmployees,
  createAdminEmployee,
  updateAdminEmployee,
  updateEmployeePermissions,
  updateEmployeeStatus,
  getAdminPatients,
  getAdminNurses,
  getActivityLogs,
  getPermissionCatalogue,
  getAdminMessages,
  type AdminStats,
  type AdminEmployee,
  type ActivityLogItem,
  type SimpleUser,
  type ContactMessageItem,
  type Permission,
  type BookingCareRecordResponse,
} from "../../services/adminApi";
import type { Booking } from "../../services/bookingApi";

interface AdminPortalProps {
  currentUser: AuthUser;
  onClose: () => void;
  lang: "en" | "bn";
}

type TabType = "overview" | "employees" | "permissions" | "bookings" | "users" | "messages" | "activity";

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  // Bookings / Service Request Queue state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const [bookingStatusFilter, setBookingStatusFilter] = useState("ALL");
  const [bookingSearch, setBookingSearch] = useState("");
  const [queueScope, setQueueScope] = useState<"all" | "my" | "unassigned">("all");
  const [bookingServiceFilter, setBookingServiceFilter] = useState("all");
  const [bookingDateFilter, setBookingDateFilter] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const [copiedRefMessage, setCopiedRefMessage] = useState<string | null>(null);

  // Care Record Modal state
  const [activeCareBooking, setActiveCareBooking] = useState<Booking | null>(null);
  const [careRecordData, setCareRecordData] = useState<BookingCareRecordResponse | null>(null);
  const [careRecordLoading, setCareRecordLoading] = useState(false);
  const [careRecordSaving, setCareRecordSaving] = useState(false);
  const [careNotesInput, setCareNotesInput] = useState("");
  const [selectedNurseAssign, setSelectedNurseAssign] = useState("");
  const [selectedEmpAssign, setSelectedEmpAssign] = useState("");

  // Users (Patients & Nurses) state
  const [patients, setPatients] = useState<SimpleUser[]>([]);
  const [nurses, setNurses] = useState<SimpleUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userTypeFilter, setUserTypeFilter] = useState<"patients" | "nurses">("patients");
  const [userSearch, setUserSearch] = useState("");

  // Customer Inquiries (Messages) state
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [messageSearch, setMessageSearch] = useState("");

  // Activity logs state
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const isAdmin = currentUser.role === "ADMIN";
  const userPermissions = new Set<string>(currentUser.permissions || []);

  const hasPermission = (permission: Permission): boolean => {
    if (isAdmin) return true;
    return userPermissions.has(permission);
  };

  const canAccessTab = (tab: TabType): boolean => {
    if (isAdmin) return true;
    switch (tab) {
      case "overview":
        return true;
      case "bookings":
        return hasPermission("bookings:read") || hasPermission("bookings:write");
      case "users":
        return hasPermission("patients:read") || hasPermission("nurses:read");
      case "messages":
        return hasPermission("messages:read") || hasPermission("messages:write");
      case "employees":
      case "permissions":
      case "activity":
        return false; // Strictly Admin only
      default:
        return false;
    }
  };

  const canWriteBookings = isAdmin || hasPermission("bookings:write");
  const canAssignNurses = isAdmin || hasPermission("nurses:write") || hasPermission("bookings:write");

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
    if (!isAdmin) return;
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

  const loadBookings = async (
    customScope?: "all" | "my" | "unassigned",
    customStatus?: string,
    customSearch?: string,
    customService?: string,
    customDate?: string,
  ) => {
    if (!isAdmin && !hasPermission("bookings:read") && !hasPermission("bookings:write")) return;
    setBookingsLoading(true);
    setBookingsError(null);
    try {
      const scope = customScope !== undefined ? customScope : queueScope;
      const st = customStatus !== undefined ? customStatus : bookingStatusFilter;
      const q = customSearch !== undefined ? customSearch : bookingSearch;
      const srv = customService !== undefined ? customService : bookingServiceFilter;
      const dt = customDate !== undefined ? customDate : bookingDateFilter;

      const filters: any = {};
      if (st && st !== "ALL") filters.status = st;
      if (q && q.trim()) filters.q = q.trim();
      if (srv && srv !== "all") filters.service = srv;
      if (dt) filters.date = dt;

      if (scope === "my") {
        filters.assignedToMe = true;
      } else if (scope === "unassigned") {
        filters.assignedEmployeeId = "unassigned";
      }

      const data = await getAdminBookings(filters);
      setBookings(data);
    } catch (err: any) {
      setBookingsError(err.message || "Failed to load bookings.");
    } finally {
      setBookingsLoading(false);
    }
  };

  const loadUsers = async () => {
    const canReadPatients = isAdmin || hasPermission("patients:read");
    const canReadNurses =
      isAdmin ||
      hasPermission("nurses:read") ||
      hasPermission("bookings:write") ||
      hasPermission("nurses:write");
    if (!canReadPatients && !canReadNurses) return;

    setUsersLoading(true);
    try {
      const [pData, nData] = await Promise.all([
        canReadPatients ? getAdminPatients().catch(() => []) : Promise.resolve([]),
        canReadNurses ? getAdminNurses().catch(() => []) : Promise.resolve([]),
      ]);
      setPatients(pData);
      setNurses(nData);
    } catch {
      // ignore
    } finally {
      setUsersLoading(false);
    }
  };

  const loadMessages = async () => {
    if (!isAdmin && !hasPermission("messages:read")) return;
    setMessagesLoading(true);
    setMessagesError(null);
    try {
      const data = await getAdminMessages();
      setMessages(data);
    } catch (err: any) {
      setMessagesError(err.message || "Failed to load customer messages.");
    } finally {
      setMessagesLoading(false);
    }
  };

  const loadLogs = async () => {
    if (!isAdmin) return;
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
    // Only load operational data permitted for current role
    loadStats();

    if (isAdmin) {
      getPermissionCatalogue().then(setCatalogue).catch(() => {});
      loadEmployees();
      loadLogs();
    }

    if (isAdmin || hasPermission("bookings:read") || hasPermission("bookings:write")) {
      loadBookings();
    }

    if (
      isAdmin ||
      hasPermission("patients:read") ||
      hasPermission("nurses:read") ||
      hasPermission("bookings:write") ||
      hasPermission("nurses:write")
    ) {
      loadUsers();
    }

    if (isAdmin || hasPermission("messages:read")) {
      loadMessages();
    }

    if (!isAdmin) {
      if (!hasPermission("patients:read") && hasPermission("nurses:read")) {
        setUserTypeFilter("nurses");
      } else {
        setUserTypeFilter("patients");
      }
    }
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

  // Filtered messages
  const filteredMessages = messages.filter((m) => {
    const q = messageSearch.toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      m.phone.includes(q) ||
      (m.message && m.message.toLowerCase().includes(q))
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

  const handleCopyRef = (refCode: string) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(refCode).then(() => {
        setCopiedRefMessage(refCode);
        setTimeout(() => setCopiedRefMessage(null), 2500);
      }).catch(() => {});
    }
  };

  const handleOpenCareRecord = async (b: Booking) => {
    setActiveCareBooking(b);
    setCareNotesInput(b.careNotes || "");
    setSelectedNurseAssign(b.assignedNurseId || "");
    setSelectedEmpAssign(b.assignedEmployeeId || "");
    setCareRecordLoading(true);
    try {
      const data = await getAdminBookingCareRecord(b.id);
      setCareRecordData(data);
      setActiveCareBooking(data.booking);
      setCareNotesInput(data.booking.careNotes || "");
      setSelectedNurseAssign(data.booking.assignedNurseId || "");
      setSelectedEmpAssign(data.booking.assignedEmployeeId || "");
    } catch (err: any) {
      console.error("Failed to load care record:", err);
    } finally {
      setCareRecordLoading(false);
    }
  };

  const handleCloseCareRecord = () => {
    setActiveCareBooking(null);
    setCareRecordData(null);
    setCareNotesInput("");
    setSelectedNurseAssign("");
    setSelectedEmpAssign("");
  };

  const handleSaveCareNotes = async () => {
    if (!activeCareBooking) return;
    setCareRecordSaving(true);
    try {
      const updated = await updateAdminBookingCareRecord(activeCareBooking.id, {
        careNotes: careNotesInput,
      });
      setActiveCareBooking(updated);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      const rec = await getAdminBookingCareRecord(activeCareBooking.id);
      setCareRecordData(rec);
      if (isAdmin) loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to update care notes.");
    } finally {
      setCareRecordSaving(false);
    }
  };

  const handleCareStatusChange = async (
    nextStatus: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
  ) => {
    if (!activeCareBooking) return;
    setCareRecordSaving(true);
    try {
      const updated = await updateAdminBookingCareRecord(activeCareBooking.id, {
        status: nextStatus,
      });
      setActiveCareBooking(updated);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      const rec = await getAdminBookingCareRecord(activeCareBooking.id);
      setCareRecordData(rec);
      loadStats();
      if (isAdmin) loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to update status.");
    } finally {
      setCareRecordSaving(false);
    }
  };

  const handleClaimToMe = async (bookingId?: string) => {
    const targetId = bookingId || activeCareBooking?.id;
    if (!targetId) return;
    setCareRecordSaving(true);
    try {
      const updated = await updateAdminBookingCareRecord(targetId, {
        assignedEmployeeId: currentUser.id,
        assignedEmployeeName: currentUser.fullName,
      });
      if (activeCareBooking && activeCareBooking.id === targetId) {
        setActiveCareBooking(updated);
        setSelectedEmpAssign(currentUser.id);
        const rec = await getAdminBookingCareRecord(targetId);
        setCareRecordData(rec);
      }
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      if (isAdmin) loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to claim request.");
    } finally {
      setCareRecordSaving(false);
    }
  };

  const handleAdminAssignEmployee = async (targetEmpId: string) => {
    if (!activeCareBooking) return;
    setCareRecordSaving(true);
    try {
      const targetEmp = employees.find((e) => e.id === targetEmpId);
      const isUnassign = targetEmpId === "unassigned" || !targetEmpId;
      const updated = await updateAdminBookingCareRecord(activeCareBooking.id, {
        assignedEmployeeId: isUnassign ? null : targetEmpId,
        assignedEmployeeName: isUnassign ? null : targetEmp?.fullName || targetEmpId,
      });
      setActiveCareBooking(updated);
      setSelectedEmpAssign(isUnassign ? "" : targetEmpId);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      const rec = await getAdminBookingCareRecord(activeCareBooking.id);
      setCareRecordData(rec);
      if (isAdmin) loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to assign staff.");
    } finally {
      setCareRecordSaving(false);
    }
  };

  const handleAssignNurse = async (targetNurseId: string) => {
    if (!activeCareBooking) return;
    setCareRecordSaving(true);
    try {
      const isUnassign = targetNurseId === "unassign" || !targetNurseId;
      const targetNurse = nurses.find((n) => n.id === targetNurseId);
      const updated = await updateAdminBookingCareRecord(activeCareBooking.id, {
        assignedNurseId: isUnassign ? null : targetNurseId,
        assignedNurseName: isUnassign ? null : targetNurse?.fullName || targetNurseId,
      });
      setActiveCareBooking(updated);
      setSelectedNurseAssign(isUnassign ? "" : targetNurseId);
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      const rec = await getAdminBookingCareRecord(activeCareBooking.id);
      setCareRecordData(rec);
      if (isAdmin) loadLogs();
    } catch (err: any) {
      alert(err.message || "Failed to assign nurse.");
    } finally {
      setCareRecordSaving(false);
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
              {isAdmin
                ? t("Apon Bond Healthcare · Management Portal", "আপন বন্ড হেলথকেয়ার · অ্যাডমিন পোর্টাল")
                : t("Apon Bond Healthcare · Staff Operations Portal", "আপন বন্ড হেলথকেয়ার · কর্মী পরিচালনা ডেস্ক")}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)" }}>
              {isAdmin
                ? t("Central Operations & Employee Permission System", "কেন্দ্রীয় পরিচালনা ও কর্মী অনুমতি নিয়ন্ত্রণ")
                : t("Staff Desk · Permission-Controlled Workspace", "কর্মী ডেস্ক · নির্দিষ্ট অনুমতি সাপেক্ষে")}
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
                background: isAdmin ? "#14B8A6" : "#0284C7",
                color: isAdmin ? "#042F2E" : "#ffffff",
                fontWeight: 800,
                textTransform: "uppercase",
              }}
            >
              {currentUser.role}
            </span>
          </div>

          {/* Mobile Navigation Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="admin-mobile-menu-btn"
            style={{
              background: "rgba(255,255,255,0.18)",
              border: "1px solid rgba(255,255,255,0.3)",
              color: "#ffffff",
              padding: "7px 12px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {mobileMenuOpen ? t("✕ Close Menu", "✕ মেনু বন্ধ") : t("☰ Navigation", "☰ মেনু")}
          </button>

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
          className={`admin-sidebar ${mobileMenuOpen ? "open" : ""}`}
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
            {isAdmin ? t("Admin Navigation", "অ্যাডমিন মেনু") : t("Staff Navigation", "কর্মী মেনু")}
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {[
              { id: "overview" as TabType, label: t("Dashboard Overview", "ড্যাশবোর্ড সারসংক্ষেপ"), icon: "📊" },
              ...(isAdmin ? [{ id: "employees" as TabType, label: t("Employee Directory", "কর্মী ব্যবস্থাপনা"), icon: "👥" }] : []),
              ...(isAdmin ? [{ id: "permissions" as TabType, label: t("Custom Permissions", "অনুমতি তালিকা"), icon: "🛡️" }] : []),
              ...(isAdmin || hasPermission("bookings:read") || hasPermission("bookings:write")
                ? [{ id: "bookings" as TabType, label: t("Care Bookings", "সেবা বুকিং সমূহ"), icon: "📅" }]
                : []),
              ...(isAdmin || hasPermission("patients:read") || hasPermission("nurses:read")
                ? [{ id: "users" as TabType, label: t("Patients & Nurses", "রোগী ও নার্স তালিকা"), icon: "🩺" }]
                : []),
              ...(isAdmin || hasPermission("messages:read") || hasPermission("messages:write")
                ? [{ id: "messages" as TabType, label: t("Customer Inquiries", "গ্রাহক বার্তা ও জিজ্ঞাসা"), icon: "✉️" }]
                : []),
              ...(isAdmin ? [{ id: "activity" as TabType, label: t("Audit Activity Logs", "কার্যক্রম নিরীক্ষা"), icon: "📝" }] : []),
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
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
            <div style={{ color: "#5EEAD4", fontWeight: 600 }}>
              {isAdmin ? "PostgreSQL Secure Storage" : `${currentUser.permissions?.length || 0} ${t("permissions active", "টি অনুমতি সক্রিয়")}`}
            </div>
          </div>
        </aside>

        {/* Content Body */}
        <main
          className="admin-main"
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "24px 32px",
            background: "var(--bg-main, #f8fafc)",
          }}
        >
          {!canAccessTab(activeTab) ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "60px 20px",
                textAlign: "center",
                background: "#ffffff",
                borderRadius: "16px",
                border: "1px solid #e2e8f0",
                maxWidth: "600px",
                margin: "40px auto",
                boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
              }}
            >
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "50%",
                  background: "#FEF2F2",
                  color: "#EF4444",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "32px",
                  marginBottom: "18px",
                }}
              >
                🛡️
              </div>
              <h2 style={{ fontSize: "20px", fontWeight: 800, color: "#0F172A", margin: "0 0 8px" }}>
                {t("Access Restricted · Permission Required", "অ্যাক্সেস সংরক্ষিত · অনুমতি প্রয়োজন")}
              </h2>
              <p style={{ fontSize: "14px", color: "#64748b", margin: "0 0 24px", lineHeight: "1.6", maxWidth: "460px" }}>
                {t(
                  `Your staff account does not possess the custom permission required to access the "${activeTab}" module. Please contact the Apon Bond Administrator to request operational authorization.`,
                  `আপনার কর্মী অ্যাকাউন্টে "${activeTab}" মডিউলটি দেখার জন্য প্রয়োজনীয় অনুমতি নেই। পরিচালনা অনুমতির জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।`,
                )}
              </p>
              <button
                onClick={() => setActiveTab("overview")}
                style={{
                  background: "#0D9488",
                  color: "#ffffff",
                  border: "none",
                  padding: "10px 22px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {t("← Return to Authorized Overview", "← সারসংক্ষেপে ফিরে যান")}
              </button>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" && (
                <div>
                  <div style={{ marginBottom: "20px" }}>
                    <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                      {isAdmin
                        ? t("Executive Dashboard Overview", "এক্সিকিউটিভ ড্যাশবোর্ড ওভারভিউ")
                        : t("Staff Operations Overview", "কর্মী পরিচালনা সারসংক্ষেপ")}
                    </h1>
                    <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                      {isAdmin
                        ? t("Real-time clinical booking metrics, staff readiness, and operational statistics.", "রিয়েল-টাইম ক্লিনিক্যাল বুকিং মেট্রিক্স, কর্মী প্রস্তুতি এবং পরিচালনা পরিসংখ্যান।")
                        : t("Operational summary of your assigned duties, booking metrics, and care roster.", "দায়িত্বপ্রাপ্ত সেবা, বুকিং মেট্রিক্স এবং সেবাদানকারী রোস্টার সারসংক্ষেপ।")}
                    </p>
                  </div>

                  {!isAdmin && (!currentUser.permissions || currentUser.permissions.length === 0) && (
                    <div
                      style={{
                        background: "#FFFBEB",
                        border: "1px solid #FCD34D",
                        borderRadius: "12px",
                        padding: "18px 22px",
                        marginBottom: "24px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "14px",
                      }}
                    >
                      <span style={{ fontSize: "24px" }}>ℹ️</span>
                      <div>
                        <div style={{ fontWeight: 700, color: "#92400E", fontSize: "15px" }}>
                          {t("Awaiting Operational Permission Assignment", "পরিচালনা অনুমতি বরাদ্দের অপেক্ষায়")}
                        </div>
                        <div style={{ fontSize: "13px", color: "#B45309", marginTop: "4px", lineHeight: "1.5" }}>
                          {t(
                            "Your staff account is currently active, but no custom permissions have been assigned yet. An administrator must grant you permissions (e.g. Care Bookings, Patient Profiles, Inquiries) before operational tabs become available.",
                            "আপনার কর্মী অ্যাকাউন্ট সক্রিয় রয়েছে, তবে এখনও কোন কাস্টম অনুমতি বরাদ্দ করা হয়নি। সংশ্লিষ্ট মডিউল ব্যবহারের জন্য অ্যাডমিনের অনুমোদন প্রয়োজন।",
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {!isAdmin && currentUser.permissions && currentUser.permissions.length > 0 && (
                    <div
                      style={{
                        background: "#F0FDFA",
                        border: "1px solid #99F6E4",
                        borderRadius: "12px",
                        padding: "14px 20px",
                        marginBottom: "24px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ fontSize: "18px" }}>🛡️</span>
                        <span style={{ fontSize: "13px", fontWeight: 700, color: "#0F766E" }}>
                          {t("Your Assigned Permissions:", "আপনার বরাদ্দকৃত অনুমতি:")}
                        </span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {currentUser.permissions.map((p) => (
                          <span
                            key={p}
                            style={{
                              fontSize: "11px",
                              fontWeight: 700,
                              background: "#CCFBF1",
                              color: "#0F766E",
                              padding: "3px 8px",
                              borderRadius: "6px",
                              border: "1px solid #99F6E4",
                            }}
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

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
                          { label: t("Total Care Bookings", "মোট বুকিং"), val: stats.counts.totalBookings, bg: "#E0F2FE", color: "#0369A1", icon: "📋", perm: "bookings:read" },
                          { label: t("Pending Reviews", "অপেক্ষমান বুকিং"), val: stats.counts.pendingBookings, bg: "#FEF3C7", color: "#B45309", icon: "⏳", perm: "bookings:read" },
                          { label: t("Confirmed Bookings", "নিশ্চিত সেবা"), val: stats.counts.confirmedBookings, bg: "#DCFCE7", color: "#15803D", icon: "✅", perm: "bookings:read" },
                          { label: t("Completed Services", "সম্পন্ন সেবা"), val: stats.counts.completedBookings, bg: "#EDE9FE", color: "#6D28D9", icon: "🏆", perm: "bookings:read" },
                          { label: t("Registered Patients", "মোট রোগী"), val: stats.counts.totalPatients, bg: "#F1F5F9", color: "#334155", icon: "🩺", perm: "patients:read" },
                          { label: t("Rostered Nurses", "নার্স কর্মী"), val: stats.counts.totalNurses, bg: "#CCFBF1", color: "#0F766E", icon: "👩‍⚕️", perm: "nurses:read" },
                          ...(isAdmin ? [{ label: t("Management Staff", "ম্যানেজমেন্ট স্টাফ"), val: stats.counts.totalEmployees, bg: "#FFE4E6", color: "#BE123C", icon: "💼" }] : []),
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
                            {isAdmin
                              ? t("Direct shortcuts to manage staff, view new bookings, or update rosters.", "সরাসরি বুকিং যাচাই ও স্টাফ অ্যাকাউন্ট পরিচালনা করুন।")
                              : t("Shortcuts to your permitted care management duties and inquiries.", "আপনার অনুমোদিত সেবা বুকিং ও যোগাযোগ কার্যক্রম পরিচালনা করুন।")}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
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
                          {(isAdmin || hasPermission("bookings:read")) && (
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
                          )}
                          {(isAdmin || hasPermission("messages:read")) && (
                            <button
                              onClick={() => setActiveTab("messages")}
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
                              {t("Customer Inquiries", "গ্রাহক বার্তা")}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Operational Reports & Schedule Summary */}
                      {stats.operationalSummary && (isAdmin || hasPermission("bookings:read")) && (
                        <div
                          style={{
                            background: "#ffffff",
                            borderRadius: "12px",
                            padding: "20px",
                            border: "1px solid #e2e8f0",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                            marginBottom: "24px",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
                            <div>
                              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: "8px" }}>
                                <span>📈</span>
                                <span>{t("Operational Care Schedule & Demand Analytics", "কার্যক্রম সময়সূচি ও সেবার চাহিদা বিশ্লেষণ")}</span>
                              </h3>
                              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                                {t("Live operational metrics and service delivery forecasts", "রিয়েল-টাইম সময়সূচি ও সেবার চাহিদা সারসংক্ষেপ")}
                              </p>
                            </div>
                            <span style={{ fontSize: "11px", fontWeight: 700, color: "#0D9488", background: "#CCFBF1", padding: "4px 10px", borderRadius: "12px" }}>
                              {t("Live Data", "সরাসরি ডাটা")}
                            </span>
                          </div>

                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px", marginBottom: "18px" }}>
                            <div style={{ background: "#F0FDFA", border: "1px solid #99F6E4", borderRadius: "10px", padding: "14px" }}>
                              <div style={{ fontSize: "12px", color: "#0F766E", fontWeight: 600 }}>{t("Today's Care Scheduled", "আজকের নির্ধারিত সেবা")}</div>
                              <div style={{ fontSize: "22px", fontWeight: 800, color: "#115E59", marginTop: "4px" }}>
                                {stats.operationalSummary.todayBookings} {t("requests", "টি")}
                              </div>
                            </div>
                            <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: "10px", padding: "14px" }}>
                              <div style={{ fontSize: "12px", color: "#1D4ED8", fontWeight: 600 }}>{t("Upcoming Scheduled Care", "আসন্ন নির্ধারিত সেবা")}</div>
                              <div style={{ fontSize: "22px", fontWeight: 800, color: "#1E40AF", marginTop: "4px" }}>
                                {stats.operationalSummary.upcomingBookings} {t("requests", "টি")}
                              </div>
                            </div>
                            {!isAdmin && (
                              <div style={{ background: "#FAF5FF", border: "1px solid #E9D5FF", borderRadius: "10px", padding: "14px" }}>
                                <div style={{ fontSize: "12px", color: "#6D28D9", fontWeight: 600 }}>{t("Assigned to Your Queue", "আপনার দায়িত্বে বরাদ্দ")}</div>
                                <div style={{ fontSize: "22px", fontWeight: 800, color: "#581C87", marginTop: "4px" }}>
                                  {stats.operationalSummary.myAssignedBookings || 0} {t("requests", "টি")}
                                </div>
                              </div>
                            )}
                          </div>

                          {stats.operationalSummary.serviceBreakdown.length > 0 && (
                            <div>
                              <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                                {t("Demand by Healthcare Service", "সেবা ভিত্তিক চাহিদা")}
                              </div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                                {stats.operationalSummary.serviceBreakdown.map((item, idx) => (
                                  <div
                                    key={idx}
                                    style={{
                                      background: "#F8FAFC",
                                      border: "1px solid #E2E8F0",
                                      borderRadius: "8px",
                                      padding: "6px 12px",
                                      fontSize: "12px",
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                    }}
                                  >
                                    <span style={{ color: "#1E293B", fontWeight: 500 }}>{item.serviceTitle}</span>
                                    <span
                                      style={{
                                        background: "#E2E8F0",
                                        color: "#0F172A",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        padding: "1px 6px",
                                        borderRadius: "6px",
                                      }}
                                    >
                                      {item.count}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Recent Bookings Snapshot */}
                      {(isAdmin || hasPermission("bookings:read")) && (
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
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 2: EMPLOYEES */}
              {isAdmin && activeTab === "employees" && (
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
                  <div className="admin-table-container">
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
                </div>
              )}
              </div>
            </div>
          )}

          {/* TAB 3: CUSTOM PERMISSIONS MATRIX */}
          {isAdmin && activeTab === "permissions" && (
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

          {/* TAB 4: BOOKINGS / SERVICE REQUEST QUEUE */}
          {activeTab === "bookings" && (
            <div>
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
                    {t("Service Request Queue & Care Management", "সেবা রিকোয়েস্ট কিউ ও বুকিং পরিচালনা")}
                  </h1>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                    {t(
                      "Review patient and guest bookings, assign staff & rostered nurses, and maintain operational care records.",
                      "রোগী ও অতিথি বুকিং যাচাই করুন, কর্মী ও নার্স বরাদ্দ দিন এবং কেয়ার রেকর্ড হালনাগাদ রাখুন।",
                    )}
                  </p>
                </div>
                <button
                  onClick={() => loadBookings()}
                  disabled={bookingsLoading}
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
                  <span>{bookingsLoading ? t("Refreshing...", "লোড হচ্ছে...") : t("Refresh Queue", "কিউ রিফ্রেশ")}</span>
                </button>
              </div>

              {/* Queue Scope Tabs */}
              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  marginBottom: "16px",
                  borderBottom: "1px solid #e2e8f0",
                  paddingBottom: "12px",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={() => {
                    setQueueScope("all");
                    loadBookings("all");
                  }}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 700,
                    border: "1px solid",
                    borderColor: queueScope === "all" ? "#0D9488" : "#cbd5e1",
                    background: queueScope === "all" ? "#0D9488" : "#ffffff",
                    color: queueScope === "all" ? "#ffffff" : "#475569",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span>📋</span>
                  <span>{t("All Requests Queue", "সকল রিকোয়েস্ট")}</span>
                </button>

                <button
                  onClick={() => {
                    setQueueScope("my");
                    loadBookings("my");
                  }}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 700,
                    border: "1px solid",
                    borderColor: queueScope === "my" ? "#0D9488" : "#cbd5e1",
                    background: queueScope === "my" ? "#0D9488" : "#ffffff",
                    color: queueScope === "my" ? "#ffffff" : "#475569",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span>👤</span>
                  <span>{t("Assigned to Me", "আমার দায়িত্বপ্রাপ্ত")}</span>
                </button>

                <button
                  onClick={() => {
                    setQueueScope("unassigned");
                    loadBookings("unassigned");
                  }}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 700,
                    border: "1px solid",
                    borderColor: queueScope === "unassigned" ? "#0D9488" : "#cbd5e1",
                    background: queueScope === "unassigned" ? "#0D9488" : "#ffffff",
                    color: queueScope === "unassigned" ? "#ffffff" : "#475569",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <span>⏳</span>
                  <span>{t("Unassigned Requests", "অনির্ধারিত রিকোয়েস্ট")}</span>
                </button>
              </div>

              {/* Booking Filters Toolbar */}
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginBottom: "16px",
                  flexWrap: "wrap",
                  alignItems: "center",
                  background: "#ffffff",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                }}
              >
                {/* Search Input */}
                <div style={{ display: "flex", gap: "6px", flex: "1 1 240px" }}>
                  <input
                    type="text"
                    placeholder={t(
                      "Search by Ref, Patient, Phone, Area...",
                      "রেফারেন্স, রোগী, ফোন বা এলাকা লিখে খুঁজুন...",
                    )}
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") loadBookings();
                    }}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      width: "100%",
                    }}
                  />
                  <button
                    onClick={() => loadBookings()}
                    style={{
                      padding: "8px 14px",
                      borderRadius: "8px",
                      border: "none",
                      background: "#0D9488",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {t("Search", "খুঁজুন")}
                  </button>
                </div>

                {/* Status Filter Buttons */}
                <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                  {["ALL", "PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"].map((st) => (
                    <button
                      key={st}
                      onClick={() => {
                        setBookingStatusFilter(st);
                        loadBookings(undefined, st);
                      }}
                      style={{
                        padding: "7px 10px",
                        borderRadius: "6px",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        border: "1px solid #cbd5e1",
                        background: bookingStatusFilter === st ? "#0D9488" : "#f8fafc",
                        color: bookingStatusFilter === st ? "#ffffff" : "#475569",
                        cursor: "pointer",
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {/* Service Filter Dropdown */}
                {Array.from(new Set(bookings.map((b) => b.serviceTitle).filter(Boolean))).length > 0 && (
                  <select
                    value={bookingServiceFilter}
                    onChange={(e) => {
                      setBookingServiceFilter(e.target.value);
                      loadBookings(undefined, undefined, undefined, e.target.value);
                    }}
                    style={{
                      padding: "7px 10px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "12px",
                      fontWeight: 600,
                      background: "#ffffff",
                    }}
                  >
                    <option value="all">{t("All Services", "সকল সেবা")}</option>
                    {Array.from(new Set(bookings.map((b) => b.serviceTitle).filter(Boolean))).map((srv) => (
                      <option key={srv} value={srv}>
                        {srv}
                      </option>
                    ))}
                  </select>
                )}

                {/* Preferred Date Filter */}
                <input
                  type="date"
                  value={bookingDateFilter}
                  onChange={(e) => {
                    setBookingDateFilter(e.target.value);
                    loadBookings(undefined, undefined, undefined, undefined, e.target.value);
                  }}
                  style={{
                    padding: "7px 10px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "12px",
                    background: "#ffffff",
                  }}
                  title={t("Filter by preferred date", "তারিখ অনুযায়ী ফিল্টার")}
                />

                {(bookingSearch || bookingStatusFilter !== "ALL" || bookingServiceFilter !== "all" || bookingDateFilter) && (
                  <button
                    onClick={() => {
                      setBookingSearch("");
                      setBookingStatusFilter("ALL");
                      setBookingServiceFilter("all");
                      setBookingDateFilter("");
                      loadBookings(undefined, "ALL", "", "all", "");
                    }}
                    style={{
                      padding: "7px 10px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      color: "#dc2626",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    ✕ {t("Clear", "ক্লিয়ার")}
                  </button>
                )}
              </div>

              {bookingsLoading && (
                <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                  {t("Loading service queue...", "সেবা রিকোয়েস্ট লোড হচ্ছে...")}
                </div>
              )}
              {bookingsError && (
                <div
                  style={{
                    padding: "16px",
                    background: "#FEF2F2",
                    color: "#B91C1C",
                    borderRadius: "8px",
                    marginBottom: "20px",
                  }}
                >
                  {bookingsError}
                </div>
              )}

              {/* Bookings Queue Table */}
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
                  <div style={{ padding: "48px 20px", textAlign: "center", color: "#94a3b8" }}>
                    <div style={{ fontSize: "32px", marginBottom: "8px" }}>📋</div>
                    <div style={{ fontWeight: 600 }}>{t("No care service requests found in this queue.", "এই কিউতে কোন সেবা রিকোয়েস্ট পাওয়া যায়নি।")}</div>
                    <div style={{ fontSize: "12px", marginTop: "4px" }}>
                      {t("Try adjusting your scope, status, or search filters.", "ফিল্টার বা সার্চ পরিবর্তন করে দেখুন।")}
                    </div>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                      <thead>
                        <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                          <th style={{ padding: "12px 14px" }}>{t("Ref Code", "রেফারেন্স")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Patient & Contact", "রোগী ও যোগাযোগ")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Service & Shift", "সেবা ও শিফট")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Date & Area", "তারিখ ও স্থান")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Assigned Staff", "দায়িত্বপ্রাপ্ত কর্মী")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Assigned Nurse", "নির্ধারিত নার্স")}</th>
                          <th style={{ padding: "12px 14px" }}>{t("Status", "অবস্থা")}</th>
                          <th style={{ padding: "12px 14px", textAlign: "right" }}>{t("Care Record", "কেয়ার রেকর্ড")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bookings.map((b) => (
                          <tr key={b.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                <span style={{ fontWeight: 800, color: "#0D9488", fontFamily: "monospace", fontSize: "12.5px" }}>
                                  {b.referenceCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyRef(b.referenceCode)}
                                  title={t("Copy Reference Code", "রেফারেন্স কপি করুন")}
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                    fontSize: "12px",
                                    padding: "2px 4px",
                                    color: "#64748b",
                                  }}
                                >
                                  📋
                                </button>
                              </div>
                              {copiedRefMessage === b.referenceCode && (
                                <span style={{ fontSize: "10.5px", color: "#16a34a", fontWeight: 700, display: "block", marginTop: "2px" }}>
                                  ✓ {t("Copied!", "কপি হয়েছে!")}
                                </span>
                              )}
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 700, color: "#0f172a" }}>{b.patientName}</div>
                              <a
                                href={`tel:${b.patientPhone}`}
                                style={{ fontSize: "11.5px", color: "#0D9488", textDecoration: "none", fontWeight: 600 }}
                              >
                                📞 {b.patientPhone}
                              </a>
                              <div style={{ marginTop: "2px" }}>
                                {b.userId ? (
                                  <span style={{ fontSize: "9.5px", color: "#0369a1", fontWeight: 700, background: "#E0F2FE", padding: "1px 6px", borderRadius: "4px" }}>
                                    {t("Registered Patient", "নিবন্ধিত রোগী")}
                                  </span>
                                ) : (
                                  <span style={{ fontSize: "9.5px", color: "#b45309", fontWeight: 700, background: "#FEF3C7", padding: "1px 6px", borderRadius: "4px" }}>
                                    {t("Guest User", "অতিথি")}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 600, color: "#1e293b" }}>{b.serviceTitle}</div>
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <div style={{ fontWeight: 600, color: "#1e293b" }}>{b.preferredDate}</div>
                              <div style={{ fontSize: "11.5px", color: "#64748b" }}>📍 {b.area}</div>
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              {b.assignedEmployeeName ? (
                                <span style={{ fontWeight: 600, color: "#334155" }}>
                                  👤 {b.assignedEmployeeName}
                                </span>
                              ) : (
                                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                  <span style={{ color: "#94a3b8", fontSize: "12px", fontStyle: "italic" }}>
                                    {t("Unassigned", "অনির্ধারিত")}
                                  </span>
                                  {!isAdmin && canWriteBookings && (
                                    <button
                                      type="button"
                                      onClick={() => handleClaimToMe(b.id)}
                                      style={{
                                        border: "1px solid #0D9488",
                                        background: "#F0FDFA",
                                        color: "#0D9488",
                                        borderRadius: "4px",
                                        padding: "2px 6px",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        cursor: "pointer",
                                      }}
                                      title={t("Claim this request to yourself", "এই রিকোয়েস্টের দায়িত্ব নিজে নিন")}
                                    >
                                      {t("Claim", "গ্রহণ করুন")}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              {b.assignedNurseName ? (
                                <span style={{ fontWeight: 600, color: "#0D9488" }}>
                                  👩‍⚕️ {b.assignedNurseName}
                                </span>
                              ) : (
                                <span style={{ color: "#94a3b8", fontSize: "12px" }}>
                                  {t("None", "নেই")}
                                </span>
                              )}
                            </td>

                            <td style={{ padding: "12px 14px", verticalAlign: "middle" }}>
                              <span
                                style={{
                                  padding: "4px 8px",
                                  borderRadius: "6px",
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

                            <td style={{ padding: "12px 14px", textAlign: "right", verticalAlign: "middle" }}>
                              <button
                                type="button"
                                onClick={() => handleOpenCareRecord(b)}
                                style={{
                                  background: "#0D9488",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "7px 12px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                }}
                              >
                                <span>📋</span>
                                <span>{t("Care Record", "কেয়ার রেকর্ড")}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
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
                  {(isAdmin || hasPermission("patients:read")) && (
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
                  )}
                  {(isAdmin || hasPermission("nurses:read")) && (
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
                  )}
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
                  <div className="admin-table-container">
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
                </div>
              )}
              </div>
            </div>
          )}

          {/* TAB 6: CUSTOMER INQUIRIES */}
          {activeTab === "messages" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                <div>
                  <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                    {t("Customer Care Inquiries & Messages", "গ্রাহক বার্তা ও যোগাযোগ জিজ্ঞাসা")}
                  </h1>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
                    {t("Inspect inquiries submitted via the website contact form and coordinate client support.", "ওয়েবসাইটে জমা দেওয়া গ্রাহকদের সাধারণ ও সেবা সম্পর্কিত বার্তা ও অনুরোধ দেখুন।")}
                  </p>
                </div>
                <button
                  onClick={loadMessages}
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
                  🔄 {t("Refresh Inquiries", "রিফ্রেশ")}
                </button>
              </div>

              {/* Message Search */}
              <div style={{ marginBottom: "20px" }}>
                <input
                  type="text"
                  placeholder={t("Search by customer name, phone, or message...", "নাম, মোবাইল বা বার্তার বিবরণ দিয়ে খুঁজুন...")}
                  value={messageSearch}
                  onChange={(e) => setMessageSearch(e.target.value)}
                  style={{
                    padding: "9px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    minWidth: "280px",
                    maxWidth: "400px",
                    width: "100%",
                  }}
                />
              </div>

              {messagesLoading && <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>{t("Loading customer inquiries...", "বার্তা লোড হচ্ছে...")}</div>}
              {messagesError && <div style={{ padding: "16px", background: "#FEF2F2", color: "#B91C1C", borderRadius: "8px", marginBottom: "20px" }}>{messagesError}</div>}

              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                }}
              >
                {filteredMessages.length === 0 ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8" }}>
                    {t("No inquiries found.", "কোন গ্রাহক বার্তা নেই।")}
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                      <thead>
                        <tr style={{ background: "#f8fafc", textAlign: "left", color: "#475569", borderBottom: "1px solid #e2e8f0" }}>
                          <th style={{ padding: "12px 16px" }}>{t("Sender", "প্রেরক")}</th>
                          <th style={{ padding: "12px 16px" }}>{t("Phone Number", "মোবাইল")}</th>
                          <th style={{ padding: "12px 16px" }}>{t("Inquiry Message", "বার্তা")}</th>
                          <th style={{ padding: "12px 16px" }}>{t("Submitted At", "তারিখ ও সময়")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMessages.map((m) => (
                          <tr key={m.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "12px 16px", fontWeight: 700, color: "#042F2E" }}>{m.name}</td>
                            <td style={{ padding: "12px 16px", fontWeight: 600 }}>{m.phone}</td>
                            <td style={{ padding: "12px 16px", color: "#334155", maxWidth: "420px" }}>
                              {m.message || t("No message text provided", "কোন অতিরিক্ত বার্তা দেওয়া হয়নি")}
                            </td>
                            <td style={{ padding: "12px 16px", color: "#64748b", whiteSpace: "nowrap" }}>
                              {new Date(m.createdAt).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: ACTIVITY AUDIT LOGS */}
          {isAdmin && activeTab === "activity" && (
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
                  <div className="admin-table-container">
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
                </div>
              )}
              </div>
            </div>
          )}
        </>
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

      {/* CARE RECORD & SERVICE REQUEST MODAL */}
      {activeCareBooking && (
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
            if (e.target === e.currentTarget) handleCloseCareRecord();
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              maxWidth: "760px",
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "18px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#f8fafc",
                borderTopLeftRadius: "14px",
                borderTopRightRadius: "14px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <h2 style={{ fontSize: "18px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                    {t("Assigned Care Record & Service Request", "দায়িত্বপ্রাপ্ত কেয়ার রেকর্ড ও সার্ভিস বিবরণ")}
                  </h2>
                  <code
                    style={{
                      background: "#CCFBF1",
                      color: "#0F766E",
                      fontWeight: 800,
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  >
                    {activeCareBooking.referenceCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyRef(activeCareBooking.referenceCode)}
                    style={{
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                      fontSize: "13px",
                      padding: "2px",
                    }}
                    title={t("Copy Reference Code", "রেফারেন্স কপি করুন")}
                  >
                    📋
                  </button>
                  {copiedRefMessage === activeCareBooking.referenceCode && (
                    <span style={{ fontSize: "11px", color: "#16a34a", fontWeight: 700 }}>
                      ✓ {t("Copied", "কপি হয়েছে")}
                    </span>
                  )}
                </div>
                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "12.5px" }}>
                  {t(
                    "Maintain patient progress, nurse & staff assignments, operational notes and full audit history.",
                    "রোগীর সেবা অগ্রগতি, দায়িত্বপ্রাপ্ত কর্মী, নার্স নির্ধারণ ও কার্যক্রমের বিস্তারিত লগ।",
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseCareRecord}
                style={{
                  border: "none",
                  background: "#e2e8f0",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  cursor: "pointer",
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#475569",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: "20px" }}>
              {/* Patient & Service Summary Card */}
              <div
                style={{
                  background: "#f8fafc",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  padding: "16px",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "12px",
                  fontSize: "13px",
                }}
              >
                <div>
                  <span style={{ color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
                    {t("Patient Name", "রোগীর নাম")}
                  </span>
                  <div style={{ fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>
                    {activeCareBooking.patientName}
                  </div>
                  <div>
                    {activeCareBooking.userId ? (
                      <span style={{ fontSize: "10px", color: "#0369a1", fontWeight: 700 }}>
                        ● {t("Registered Account", "নিবন্ধিত অ্যাকাউন্ট")}
                      </span>
                    ) : (
                      <span style={{ fontSize: "10px", color: "#b45309", fontWeight: 700 }}>
                        ● {t("Guest Patient", "অতিথি রোগী")}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span style={{ color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
                    {t("Phone Contact", "মোবাইল নম্বর")}
                  </span>
                  <div style={{ marginTop: "2px" }}>
                    <a
                      href={`tel:${activeCareBooking.patientPhone}`}
                      style={{ fontWeight: 700, color: "#0D9488", textDecoration: "none" }}
                    >
                      📞 {activeCareBooking.patientPhone}
                    </a>
                  </div>
                </div>

                <div>
                  <span style={{ color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
                    {t("Requested Service", "অনুরোধকৃত সেবা")}
                  </span>
                  <div style={{ fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>
                    {activeCareBooking.serviceTitle}
                  </div>
                </div>

                <div>
                  <span style={{ color: "#64748b", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>
                    {t("Preferred Date & Area", "তারিখ ও এলাকা")}
                  </span>
                  <div style={{ fontWeight: 700, color: "#0f172a", marginTop: "2px" }}>
                    📅 {activeCareBooking.preferredDate}
                  </div>
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    📍 {activeCareBooking.area}
                  </div>
                </div>
              </div>

              {/* Status Progression & Transitions */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  padding: "16px",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "12px", textTransform: "uppercase" }}>
                  {t("Service Request Lifecycle Status", "রিকোয়েস্ট লাইফসাইকেল স্ট্যাটাস")}
                </div>

                {/* Stepper Pipeline */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "16px",
                    flexWrap: "wrap",
                  }}
                >
                  {["PENDING", "CONFIRMED", "COMPLETED"].map((step, idx) => {
                    const isCurrent = activeCareBooking.status === step;
                    const isPassed =
                      (step === "PENDING" && (activeCareBooking.status === "CONFIRMED" || activeCareBooking.status === "COMPLETED")) ||
                      (step === "CONFIRMED" && activeCareBooking.status === "COMPLETED");

                    let bg = "#F1F5F9";
                    let col = "#64748b";
                    let borderCol = "#cbd5e1";

                    if (isCurrent) {
                      bg = step === "CONFIRMED" ? "#DCFCE7" : step === "COMPLETED" ? "#EDE9FE" : "#FEF3C7";
                      col = step === "CONFIRMED" ? "#15803D" : step === "COMPLETED" ? "#6D28D9" : "#B45309";
                      borderCol = col;
                    } else if (isPassed) {
                      bg = "#DCFCE7";
                      col = "#15803D";
                      borderCol = "#86EFAC";
                    }

                    return (
                      <React.Fragment key={step}>
                        <div
                          style={{
                            padding: "6px 14px",
                            borderRadius: "20px",
                            border: `1.5px solid ${borderCol}`,
                            background: bg,
                            color: col,
                            fontWeight: isCurrent ? 800 : 600,
                            fontSize: "12px",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <span>{isPassed ? "✓" : isCurrent ? "●" : idx + 1}</span>
                          <span>{step}</span>
                        </div>
                        {idx < 2 && <span style={{ color: "#94a3b8", fontWeight: 700 }}>➔</span>}
                      </React.Fragment>
                    );
                  })}

                  {activeCareBooking.status === "CANCELLED" && (
                    <div
                      style={{
                        padding: "6px 14px",
                        borderRadius: "20px",
                        border: "1.5px solid #EF4444",
                        background: "#FEE2E2",
                        color: "#991B1B",
                        fontWeight: 800,
                        fontSize: "12px",
                        marginLeft: "8px",
                      }}
                    >
                      ✕ CANCELLED
                    </div>
                  )}
                </div>

                {/* Transition Action Buttons */}
                {canWriteBookings ? (
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                    {activeCareBooking.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          disabled={careRecordSaving}
                          onClick={() => handleCareStatusChange("CONFIRMED")}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#16A34A",
                            color: "#ffffff",
                            fontWeight: 700,
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          ✓ {t("Confirm Booking", "বুকিং নিশ্চিত করুন")}
                        </button>
                        <button
                          type="button"
                          disabled={careRecordSaving}
                          onClick={() => {
                            if (confirm(t("Are you sure you want to cancel this booking?", "আপনি কি নিশ্চিত যে এই বুকিং বাতিল করতে চান?"))) {
                              handleCareStatusChange("CANCELLED");
                            }
                          }}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "1px solid #fca5a5",
                            background: "#ffffff",
                            color: "#DC2626",
                            fontWeight: 700,
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          ✕ {t("Cancel Request", "বুকিং বাতিল করুন")}
                        </button>
                      </>
                    )}

                    {activeCareBooking.status === "CONFIRMED" && (
                      <>
                        <button
                          type="button"
                          disabled={careRecordSaving}
                          onClick={() => handleCareStatusChange("COMPLETED")}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#7C3AED",
                            color: "#ffffff",
                            fontWeight: 700,
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          ✓ {t("Mark Completed", "সেবা সম্পন্ন চিহ্নিত করুন")}
                        </button>
                        <button
                          type="button"
                          disabled={careRecordSaving}
                          onClick={() => {
                            if (confirm(t("Are you sure you want to cancel this booking?", "আপনি কি নিশ্চিত যে এই বুকিং বাতিল করতে চান?"))) {
                              handleCareStatusChange("CANCELLED");
                            }
                          }}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "1px solid #fca5a5",
                            background: "#ffffff",
                            color: "#DC2626",
                            fontWeight: 700,
                            fontSize: "12.5px",
                            cursor: "pointer",
                          }}
                        >
                          ✕ {t("Cancel Request", "বুকিং বাতিল করুন")}
                        </button>
                      </>
                    )}

                    {(activeCareBooking.status === "COMPLETED" || activeCareBooking.status === "CANCELLED") && (
                      <div style={{ fontSize: "12px", color: "#64748b", fontStyle: "italic" }}>
                        ℹ️ {t("This request has reached its terminal lifecycle status.", "এই রিকোয়েস্টটি চূড়ান্ত পর্যায়ে পৌঁছেছে।")}
                        {isAdmin && (
                          <span style={{ marginLeft: "10px" }}>
                            <button
                              type="button"
                              onClick={() => handleCareStatusChange("CONFIRMED")}
                              style={{
                                padding: "4px 10px",
                                borderRadius: "6px",
                                border: "1px solid #cbd5e1",
                                background: "#ffffff",
                                color: "#0F766E",
                                fontSize: "11px",
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              Admin Override: Reopen as Confirmed
                            </button>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: "12px", color: "#64748b" }}>
                    🔒 {t("Status modification requires bookings:write permission.", "স্ট্যাটাস পরিবর্তনের জন্য bookings:write অনুমতি প্রয়োজন।")}
                  </div>
                )}
              </div>

              {/* Staff & Nurse Assignment Section */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "16px",
                }}
              >
                {/* Staff Coordinator Assignment */}
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    padding: "16px",
                  }}
                >
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "8px", textTransform: "uppercase" }}>
                    👤 {t("Staff Coordinator Assignment", "দায়িত্বপ্রাপ্ত কর্মী")}
                  </div>
                  <div style={{ fontSize: "13px", marginBottom: "12px" }}>
                    <span style={{ color: "#64748b" }}>{t("Currently assigned to: ", "বর্তমানে নির্ধারিত: ")}</span>
                    <strong style={{ color: "#0f172a" }}>
                      {activeCareBooking.assignedEmployeeName || t("Unassigned", "অনির্ধারিত")}
                    </strong>
                  </div>

                  {isAdmin ? (
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <select
                        value={selectedEmpAssign}
                        onChange={(e) => setSelectedEmpAssign(e.target.value)}
                        style={{
                          flex: 1,
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "12.5px",
                        }}
                      >
                        <option value="unassigned">{t("-- Unassigned --", "-- অনির্ধারিত --")}</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName} ({emp.phone})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={careRecordSaving}
                        onClick={() => handleAdminAssignEmployee(selectedEmpAssign)}
                        style={{
                          padding: "8px 14px",
                          borderRadius: "8px",
                          border: "none",
                          background: "#0D9488",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {t("Assign", "নির্ধারণ")}
                      </button>
                    </div>
                  ) : (
                    <div>
                      {activeCareBooking.assignedEmployeeId === currentUser.id ? (
                        <div style={{ color: "#16a34a", fontWeight: 700, fontSize: "12px" }}>
                          ✓ {t("You are the assigned coordinator for this request.", "আপনি এই রিকোয়েস্টের দায়িত্বপ্রাপ্ত কর্মী।")}
                        </div>
                      ) : !activeCareBooking.assignedEmployeeId && canWriteBookings ? (
                        <button
                          type="button"
                          disabled={careRecordSaving}
                          onClick={() => handleClaimToMe()}
                          style={{
                            padding: "8px 16px",
                            borderRadius: "8px",
                            border: "none",
                            background: "#0D9488",
                            color: "#ffffff",
                            fontSize: "12.5px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          🙋 {t("Claim Request to Me", "আমি দায়িত্ব গ্রহণ করছি")}
                        </button>
                      ) : (
                        <div style={{ fontSize: "12px", color: "#64748b" }}>
                          {activeCareBooking.assignedEmployeeId
                            ? t("Assigned to another staff member.", "অন্য কর্মীর উপর ন্যস্ত।")
                            : t("Unassigned request.", "অনির্ধারিত রিকোয়েস্ট।")}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Rostered Nurse Allocation */}
                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    padding: "16px",
                  }}
                >
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "8px", textTransform: "uppercase" }}>
                    👩‍⚕️ {t("Rostered Nurse Allocation", "নার্স বরাদ্দকরণ")}
                  </div>
                  <div style={{ fontSize: "13px", marginBottom: "12px" }}>
                    <span style={{ color: "#64748b" }}>{t("Currently assigned: ", "বর্তমানে নির্ধারিত: ")}</span>
                    <strong style={{ color: activeCareBooking.assignedNurseName ? "#0D9488" : "#0f172a" }}>
                      {activeCareBooking.assignedNurseName || t("None Assigned", "কোন নার্স নির্ধারিত নেই")}
                    </strong>
                  </div>

                  {canAssignNurses ? (
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <select
                        value={selectedNurseAssign}
                        onChange={(e) => setSelectedNurseAssign(e.target.value)}
                        style={{
                          flex: 1,
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid #cbd5e1",
                          fontSize: "12.5px",
                        }}
                      >
                        <option value="unassign">{t("-- None (Unassign) --", "-- কোন নার্স নেই --")}</option>
                        {nurses.map((nurse) => (
                          <option key={nurse.id} value={nurse.id}>
                            👩‍⚕️ {nurse.fullName} ({nurse.phone})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={careRecordSaving}
                        onClick={() => handleAssignNurse(selectedNurseAssign)}
                        style={{
                          padding: "8px 14px",
                          borderRadius: "8px",
                          border: "none",
                          background: "#0D9488",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {t("Assign Nurse", "বরাদ্দ দিন")}
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                      🔒 {t("Nurse allocation requires write permission.", "নার্স বরাদ্দের জন্য write অনুমতি প্রয়োজন।")}
                    </div>
                  )}
                </div>
              </div>

              {/* Operational Care Notes */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  padding: "16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>
                    📝 {t("Operational & Clinical Care Notes", "কেয়ার ও অপারেশনাল নোট")}
                  </div>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    {careNotesInput.length}/1000
                  </span>
                </div>

                <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#64748b" }}>
                  {t(
                    "Record clinical observations, vitals monitoring notes, caregiver shift handover notes, and patient special instructions.",
                    "রোগীর শারীরিক অবস্থা, ভাইটালস পর্যবেক্ষণ, পরিচর্যার শিফট হস্তান্তর ও জরুরি নির্দেশনা এখানে লিখে রাখুন।",
                  )}
                </p>

                <textarea
                  rows={4}
                  maxLength={1000}
                  disabled={!canWriteBookings}
                  value={careNotesInput}
                  onChange={(e) => setCareNotesInput(e.target.value)}
                  placeholder={
                    canWriteBookings
                      ? t(
                          "Enter clinical care notes, special instructions, caregiver progress...",
                          "কেয়ার নোট, বিশেষ নির্দেশনা বা রোগীর অবস্থা লিখুন...",
                        )
                      : t("Read-only. bookings:write permission required to add care notes.", "শুধুমাত্র দর্শনীয়।")
                  }
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    fontFamily: "inherit",
                    boxSizing: "border-box",
                    resize: "vertical",
                  }}
                />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px", flexWrap: "wrap", gap: "8px" }}>
                  <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                    {activeCareBooking.updatedBy && (
                      <span>
                        {t("Last updated by: ", "সর্বশেষ আপডেট: ")}
                        <strong style={{ color: "#0f172a" }}>{activeCareBooking.updatedBy}</strong>
                        {activeCareBooking.updatedAt && (
                          <span> ({new Date(activeCareBooking.updatedAt).toLocaleString()})</span>
                        )}
                      </span>
                    )}
                  </div>

                  {canWriteBookings && (
                    <button
                      type="button"
                      disabled={careRecordSaving}
                      onClick={handleSaveCareNotes}
                      style={{
                        padding: "8px 18px",
                        borderRadius: "8px",
                        border: "none",
                        background: "#0D9488",
                        color: "#ffffff",
                        fontSize: "12.5px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {careRecordSaving ? t("Saving Notes...", "সংরক্ষণ হচ্ছে...") : t("Save Care Notes", "নোট সংরক্ষণ করুন")}
                    </button>
                  )}
                </div>
              </div>

              {/* Activity Audit Trail */}
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  padding: "16px",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", marginBottom: "12px", textTransform: "uppercase" }}>
                  📜 {t("Audit History & Activity Log", "অডিট হিস্ট্রি ও কার্যক্রম লগ")}
                </div>

                {careRecordLoading ? (
                  <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontSize: "12px" }}>
                    {t("Loading audit trail...", "অডিট ট্রেইল লোড হচ্ছে...")}
                  </div>
                ) : careRecordData?.auditHistory && careRecordData.auditHistory.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {careRecordData.auditHistory.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          padding: "10px 12px",
                          borderRadius: "8px",
                          background: "#f8fafc",
                          border: "1px solid #f1f5f9",
                          fontSize: "12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "6px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontSize: "10.5px",
                              fontWeight: 800,
                              background: "#E2E8F0",
                              color: "#334155",
                            }}
                          >
                            {item.action}
                          </span>
                          <span style={{ fontWeight: 600, color: "#0f172a" }}>{item.actorName}</span>
                          {item.details && typeof item.details === "object" && (
                            <span style={{ color: "#64748b", fontSize: "11px" }}>
                              {item.details.status ? `(Status: ${item.details.status})` : ""}
                              {item.details.nurseName ? `(Nurse: ${item.details.nurseName})` : ""}
                              {item.details.employeeName ? `(Staff: ${item.details.employeeName})` : ""}
                            </span>
                          )}
                        </div>
                        <span style={{ color: "#94a3b8", fontSize: "11px" }}>
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: "#94a3b8", fontSize: "12px", fontStyle: "italic" }}>
                    {t("No activity logs recorded yet for this booking.", "এই বুকিংয়ের জন্য কোন হিস্ট্রি পাওয়া যায়নি।")}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "flex-end",
                background: "#f8fafc",
                borderBottomLeftRadius: "14px",
                borderBottomRightRadius: "14px",
              }}
            >
              <button
                type="button"
                onClick={handleCloseCareRecord}
                style={{
                  padding: "8px 20px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Close", "বন্ধ করুন")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
