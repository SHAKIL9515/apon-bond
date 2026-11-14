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
import {
  getAdminNurseApplications,
  updateNurseApplicationStatus,
  type AdminNurseApplication,
  type NurseDocument,
  type NurseEducation,
  type NurseExperience,
  calculateAgeFromDob,
} from "../../services/nurseApi";
import { api } from "../../services/api";
import { ServiceManagementTab } from "./ServiceManagementTab";
import { StaffProfileModal } from "./StaffProfileModal";
import { useAuthenticatedAvatar } from "../../hooks/useAuthenticatedAvatar";
import { AuthenticatedAvatar } from "../common/AuthenticatedAvatar";
import { EmployeeDeactivationTab } from "../employee/EmployeeDeactivationTab";
import { RequestDeactivationModal, type PreselectedTarget } from "../employee/RequestDeactivationModal";
import { AdminDeactivationReviewTab } from "./AdminDeactivationReviewTab";

interface AdminPortalProps {
  currentUser: AuthUser;
  onClose: () => void;
  lang: "en" | "bn";
  onUserUpdate?: (updatedUser: AuthUser) => void;
}

type TabType = "overview" | "nurse-applications" | "services" | "employees" | "permissions" | "bookings" | "users" | "messages" | "activity" | "deactivation-requests";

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
      { id: "patients:request_deactivate", desc: "Submit account deactivation requests for patients", bnDesc: "রোগীর অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ জমা দিন" },
    ],
  },
  nurses: {
    label: "Nursing & Caregiver Roster",
    bnLabel: "নার্স ও পরিচর্যাকারী তালিকা",
    permissions: [
      { id: "nurses:read", desc: "View active nurses and credentials", bnDesc: "সকল সক্রিয় নার্স ও যোগ্যতার তালিকা দেখুন" },
      { id: "nurses:write", desc: "Manage nurse profiles and shift allocations", bnDesc: "নার্স প্রোফাইল ও শিফট বণ্টন পরিচালনা করুন" },
      { id: "nurses:request_deactivate", desc: "Submit account deactivation requests for nurses", bnDesc: "নার্সের অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ জমা দিন" },
    ],
  },
};

export const AdminPortal: React.FC<AdminPortalProps> = ({ currentUser, onClose, lang, onUserUpdate }) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [userState, setUserState] = useState<AuthUser>(currentUser);
  const [showStaffProfileModal, setShowStaffProfileModal] = useState(false);
  const { blobUrl: staffAvatarBlobUrl } = useAuthenticatedAvatar(userState.profilePictureUrl);

  const handleUserUpdated = (updatedUser: AuthUser) => {
    setUserState(updatedUser);
    onUserUpdate?.(updatedUser);
    try {
      localStorage.setItem("apon-bond-user", JSON.stringify(updatedUser));
    } catch {}
  };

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

  // Nurse Applications state
  const [nurseApps, setNurseApps] = useState<AdminNurseApplication[]>([]);
  const [nurseAppsLoading, setNurseAppsLoading] = useState(false);
  const [nurseAppsError, setNurseAppsError] = useState<string | null>(null);
  const [nurseAppFilter, setNurseAppFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [nurseAppSearch, setNurseAppSearch] = useState("");
  const [selectedApp, setSelectedApp] = useState<AdminNurseApplication | null>(null);
  const [appModalTab, setAppModalTab] = useState<"profile" | "qualifications" | "experience" | "documents" | "history">("profile");
  const [reviewActionLoading, setReviewActionLoading] = useState(false);
  const [reviewActionError, setReviewActionError] = useState<string | null>(null);
  const [showDecisionModal, setShowDecisionModal] = useState<"APPROVE" | "RESUBMIT" | "REJECT" | null>(null);
  const [decisionNotes, setDecisionNotes] = useState("");

  // Document preview & download state
  const [previewDoc, setPreviewDoc] = useState<{ doc: NurseDocument; url: string; isPdf: boolean } | null>(null);
  const [docLoadingId, setDocLoadingId] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  // Deactivation requests state (Employee Portal)
  const [deactivationTarget, setDeactivationTarget] = useState<PreselectedTarget | null>(null);
  const [showDeactivationModal, setShowDeactivationModal] = useState(false);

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
      case "nurse-applications":
        return hasPermission("nurses:read") || hasPermission("nurses:write");
      case "bookings":
        return hasPermission("bookings:read") || hasPermission("bookings:write");
      case "users":
        return hasPermission("patients:read") || hasPermission("nurses:read");
      case "messages":
        return hasPermission("messages:read") || hasPermission("messages:write");
      case "deactivation-requests":
        return true;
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
  const canWriteNurses = isAdmin || hasPermission("nurses:write");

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

  const loadNurseApplications = async (statusFilter?: "ALL" | "PENDING" | "APPROVED" | "REJECTED") => {
    if (!isAdmin && !hasPermission("nurses:read") && !hasPermission("nurses:write")) return;
    setNurseAppsLoading(true);
    setNurseAppsError(null);
    try {
      const filter = statusFilter !== undefined ? statusFilter : nurseAppFilter;
      const data = await getAdminNurseApplications(filter);
      setNurseApps(data);
      if (selectedApp) {
        const fresh = data.find((a) => a.id === selectedApp.id);
        if (fresh) setSelectedApp(fresh);
      }
    } catch (err: any) {
      setNurseAppsError(err.message || t("Failed to load nurse applications.", "নার্স আবেদন তালিকা লোড করতে ব্যর্থ হয়েছে।"));
    } finally {
      setNurseAppsLoading(false);
    }
  };

  const handleNurseFilterChange = (status: "ALL" | "PENDING" | "APPROVED" | "REJECTED") => {
    setNurseAppFilter(status);
    loadNurseApplications(status);
  };

  const handlePreviewDocument = async (doc: NurseDocument) => {
    try {
      setDocLoadingId(doc.id);
      setDocError(null);
      const isPdf = doc.mimeType === "application/pdf" || doc.originalFilename.toLowerCase().endsWith(".pdf");
      const blob = await api.getBlob(`/api/nurse/documents/${doc.id}`);
      const objectUrl = URL.createObjectURL(blob);
      setPreviewDoc({ doc, url: objectUrl, isPdf });
    } catch (err: any) {
      setDocError(err.message || t("Failed to load document preview. Ensure you have authorized access.", "ডকুমেন্ট প্রিভিউ লোড করা সম্ভব হয়নি।"));
    } finally {
      setDocLoadingId(null);
    }
  };

  const handleDownloadDocument = async (doc: NurseDocument) => {
    try {
      setDocLoadingId(doc.id);
      setDocError(null);
      const blob = await api.getBlob(`/api/nurse/documents/${doc.id}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.originalFilename || `document_${doc.id}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      alert(err.message || t("Failed to download document.", "ডকুমেন্ট ডাউনলোড করতে ব্যর্থ হয়েছে।"));
    } finally {
      setDocLoadingId(null);
    }
  };

  const handleCloseDocPreview = () => {
    if (previewDoc?.url) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
    setDocError(null);
  };

  const handleExecuteDecision = async () => {
    if (!selectedApp || !showDecisionModal) return;
    if (!canWriteNurses) {
      setReviewActionError(t("You do not have write permission (nurses:write) to review applications.", "আপনার আবেদন অনুমোদন বা বাতিলের অনুমতি নেই।"));
      return;
    }

    const trimmedNotes = decisionNotes.trim();
    if ((showDecisionModal === "RESUBMIT" || showDecisionModal === "REJECT") && (!trimmedNotes || trimmedNotes.length < 5)) {
      setReviewActionError(t("Please provide a detailed reason / feedback (minimum 5 characters).", "অনুগ্রহ করে অন্তত ৫ অক্ষরের সুস্পষ্ট কারণ বা নির্দেশনা লিখুন।"));
      return;
    }

    setReviewActionLoading(true);
    setReviewActionError(null);

    try {
      let finalStatus: "APPROVED" | "REJECTED";
      let formattedNotes = trimmedNotes;

      if (showDecisionModal === "APPROVE") {
        finalStatus = "APPROVED";
        formattedNotes = trimmedNotes || "Approved by clinical board administrator.";
      } else if (showDecisionModal === "RESUBMIT") {
        finalStatus = "REJECTED";
        formattedNotes = `[REVISION REQUESTED] ${trimmedNotes}`;
      } else {
        finalStatus = "REJECTED";
        formattedNotes = `[APPLICATION REJECTED] ${trimmedNotes}`;
      }

      const updated = await updateNurseApplicationStatus(selectedApp.id, finalStatus, formattedNotes);
      setSelectedApp((prev) => (prev ? { ...prev, ...updated, status: finalStatus, adminNotes: formattedNotes } : null));
      setShowDecisionModal(null);
      setDecisionNotes("");
      await loadNurseApplications();
      if (isAdmin) loadLogs();
    } catch (err: any) {
      setReviewActionError(err.message || t("Failed to update application decision.", "সিদ্ধান্ত সংরক্ষণ করতে ব্যর্থ হয়েছে।"));
    } finally {
      setReviewActionLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  useEffect(() => {
    // Only load operational data permitted for current role
    loadStats();

    if (isAdmin) {
      getPermissionCatalogue().then(setCatalogue).catch(() => {});
      loadEmployees();
      loadLogs();
    }

    if (isAdmin || hasPermission("nurses:read") || hasPermission("nurses:write")) {
      loadNurseApplications();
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
      (u.email && u.email.toLowerCase().includes(userSearch.toLowerCase())) ||
      (u.uniqueId && u.uniqueId.toLowerCase().includes(userSearch.toLowerCase()))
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

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          {/* Admin / Employee Unique ID Badge */}
          {currentUser.uniqueId && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.25)",
                padding: "5px 12px",
                borderRadius: "20px",
                fontSize: "12px",
                color: "#FFFFFF",
              }}
            >
              <span>🛡️ {isAdmin ? t("Admin ID:", "অ্যাডমিন আইডি:") : t("Staff ID:", "কর্মী আইডি:")}</span>
              <span style={{ fontWeight: 800, fontFamily: "monospace", letterSpacing: "0.05em", color: "#67E8F9" }}>
                {currentUser.uniqueId}
              </span>
            </div>
          )}

          <div
            onClick={() => {
              if (userState.role === "EMPLOYEE") {
                setShowStaffProfileModal(true);
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: userState.role === "EMPLOYEE" ? "4px 14px 4px 6px" : "6px 14px",
              borderRadius: "24px",
              background: "rgba(255,255,255,0.14)",
              fontSize: "13px",
              cursor: userState.role === "EMPLOYEE" ? "pointer" : "default",
              transition: "all 0.2s ease",
            }}
            title={
              userState.role === "EMPLOYEE"
                ? t("Click to manage profile photo", "প্রোফাইল ছবি পরিবর্তন করতে ক্লিক করুন")
                : undefined
            }
          >
            {/* Avatar thumbnail or initials */}
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                overflow: "hidden",
                border: "2px solid rgba(255,255,255,0.7)",
                background: "#0D9488",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "12px",
                fontWeight: 800,
                color: "#ffffff",
                flexShrink: 0,
                boxShadow: "0 2px 4px rgba(0,0,0,0.15)",
              }}
            >
              {staffAvatarBlobUrl ? (
                <img
                  src={staffAvatarBlobUrl}
                  alt={userState.fullName}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <span>
                  {userState.fullName
                    ? userState.fullName
                        .split(" ")
                        .filter(Boolean)
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()
                    : "ST"}
                </span>
              )}
            </div>

            <span style={{ fontWeight: 600 }}>{userState.fullName}</span>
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
              {userState.role}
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
              ...(isAdmin || hasPermission("nurses:read") || hasPermission("nurses:write")
                ? [{ id: "nurse-applications" as TabType, label: t("Nurse Applications", "নার্স আবেদন পর্যালোচনা"), icon: "📋" }]
                : []),
              ...(isAdmin ? [{ id: "services" as TabType, label: t("Service Management", "সেবা ও মূল্য ব্যবস্থাপনা"), icon: "💼" }] : []),
              ...(isAdmin ? [{ id: "employees" as TabType, label: t("Employee Directory", "কর্মী ব্যবস্থাপনা"), icon: "👥" }] : []),
              ...(isAdmin ? [{ id: "permissions" as TabType, label: t("Custom Permissions", "অনুমতি তালিকা"), icon: "🛡️" }] : []),
              ...(isAdmin || hasPermission("bookings:read") || hasPermission("bookings:write")
                ? [{ id: "bookings" as TabType, label: t("Care Bookings", "সেবা বুকিং সমূহ"), icon: "📅" }]
                : []),
              ...(isAdmin || hasPermission("patients:read") || hasPermission("nurses:read")
                ? [{ id: "users" as TabType, label: t("Patients & Nurses", "রোগী ও নার্স তালিকা"), icon: "🩺" }]
                : []),
              {
                id: "deactivation-requests" as TabType,
                label: isAdmin
                  ? t("Deactivation Review", "নিষ্ক্রিয়করণ পর্যালোচনা")
                  : t("Deactivation Requests", "নিষ্ক্রিয়করণ অনুরোধ"),
                icon: "⚠️",
              },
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
                          {!isAdmin && userState.role === "EMPLOYEE" && (
                            <button
                              onClick={() => setShowStaffProfileModal(true)}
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
                              📷 {t("My Profile & Photo", "আমার প্রোফাইল ও ছবি")}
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

              {/* TAB: NURSE APPLICATIONS */}
              {(isAdmin || hasPermission("nurses:read") || hasPermission("nurses:write")) && activeTab === "nurse-applications" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  {/* Header Title & Refresh */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                    <div>
                      <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
                        {t("Nurse Application Review Desk", "নার্স আবেদন পর্যালোচনা ডেস্ক")}
                      </h1>
                      <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748B" }}>
                        {t(
                          "Verify BNMC licenses, academic qualifications, clinical experience, and review submitted credentials.",
                          "নার্সদের বিএমএমসি লাইসেন্স, শিক্ষাগত যোগ্যতা, ক্লিনিক্যাল অভিজ্ঞতা ও সনদ যাচাই করে অনুমোদন দিন।",
                        )}
                      </p>
                    </div>

                    <button
                      onClick={() => loadNurseApplications()}
                      disabled={nurseAppsLoading}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        background: "#0D9488",
                        color: "#ffffff",
                        border: "none",
                        padding: "9px 18px",
                        borderRadius: "8px",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: nurseAppsLoading ? "not-allowed" : "pointer",
                        opacity: nurseAppsLoading ? 0.7 : 1,
                        boxShadow: "0 1px 3px rgba(13,148,136,0.3)",
                      }}
                    >
                      <span>🔄</span>
                      <span>{nurseAppsLoading ? t("Refreshing...", "লোড হচ্ছে...") : t("Refresh Applications", "রিফ্রেশ করুন")}</span>
                    </button>
                  </div>

                  {/* Summary Metric Cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px" }}>
                    {[
                      {
                        title: t("Total Applicants", "মোট আবেদনকারী"),
                        count: nurseApps.length,
                        bg: "#F0FDFA",
                        border: "#99F6E4",
                        text: "#0F766E",
                        icon: "📋",
                      },
                      {
                        title: t("Pending Review", "পর্যালোচনার অপেক্ষায়"),
                        count: nurseApps.filter((a) => a.status === "PENDING").length,
                        bg: "#FFFBEB",
                        border: "#FDE68A",
                        text: "#B45309",
                        icon: "⏳",
                      },
                      {
                        title: t("Approved & Active", "অনুমোদিত ও সক্রিয়"),
                        count: nurseApps.filter((a) => a.status === "APPROVED").length,
                        bg: "#ECFDF5",
                        border: "#A7F3D0",
                        text: "#047857",
                        icon: "✓",
                      },
                      {
                        title: t("Revisions & Rejected", "সংশোধন ও বাতিল"),
                        count: nurseApps.filter((a) => a.status === "REJECTED").length,
                        bg: "#FEF2F2",
                        border: "#FECACA",
                        text: "#B91C1C",
                        icon: "⚠️",
                      },
                    ].map((m, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: m.bg,
                          border: `1px solid ${m.border}`,
                          borderRadius: "12px",
                          padding: "16px",
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                        }}
                      >
                        <div
                          style={{
                            width: "44px",
                            height: "44px",
                            borderRadius: "10px",
                            background: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "20px",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                          }}
                        >
                          {m.icon}
                        </div>
                        <div>
                          <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
                            {m.title}
                          </div>
                          <div style={{ fontSize: "24px", fontWeight: 800, color: m.text }}>
                            {m.count}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Filter & Search Toolbar */}
                  <div
                    style={{
                      background: "#ffffff",
                      border: "1px solid #E2E8F0",
                      borderRadius: "12px",
                      padding: "14px 18px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "12px",
                    }}
                  >
                    {/* Status Filter Pills */}
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {[
                        { id: "ALL" as const, label: t("All Applications", "সকল আবেদন") },
                        { id: "PENDING" as const, label: t("Pending", "পেন্ডিং") },
                        { id: "APPROVED" as const, label: t("Approved", "অনুমোদিত") },
                        { id: "REJECTED" as const, label: t("Revision / Rejected", "সংশোধন / বাতিল") },
                      ].map((f) => {
                        const active = nurseAppFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            onClick={() => handleNurseFilterChange(f.id)}
                            style={{
                              padding: "6px 14px",
                              borderRadius: "20px",
                              fontSize: "12.5px",
                              fontWeight: active ? 800 : 600,
                              background: active ? "#0D9488" : "#F1F5F9",
                              color: active ? "#ffffff" : "#475569",
                              border: "none",
                              cursor: "pointer",
                              transition: "all 0.15s",
                            }}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Search Input */}
                    <div style={{ position: "relative", minWidth: "260px" }}>
                      <input
                        type="text"
                        placeholder={t("Search by name, phone, BNMC...", "নাম, ফোন, বা BNMC দিয়ে খুঁজুন...")}
                        value={nurseAppSearch}
                        onChange={(e) => setNurseAppSearch(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "8px 12px 8px 34px",
                          borderRadius: "8px",
                          border: "1px solid #CBD5E1",
                          fontSize: "13px",
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                      <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }}>
                        🔍
                      </span>
                    </div>
                  </div>

                  {/* Error Banner */}
                  {nurseAppsError && (
                    <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", padding: "12px 16px", borderRadius: "8px", fontSize: "13px" }}>
                      ⚠️ {nurseAppsError}
                    </div>
                  )}

                  {/* Applications Data Table */}
                  <div
                    style={{
                      background: "#ffffff",
                      border: "1px solid #E2E8F0",
                      borderRadius: "12px",
                      overflow: "hidden",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                    }}
                  >
                    {nurseAppsLoading ? (
                      <div style={{ padding: "48px 20px", textAlign: "center", color: "#64748B" }}>
                        <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
                        <div style={{ fontSize: "14px", fontWeight: 600 }}>{t("Loading nurse applications...", "আবেদন তালিকা লোড হচ্ছে...")}</div>
                      </div>
                    ) : (() => {
                      const filteredList = nurseApps.filter((app) => {
                        if (!nurseAppSearch.trim()) return true;
                        const term = nurseAppSearch.toLowerCase();
                        return (
                          (app.uniqueId && app.uniqueId.toLowerCase().includes(term)) ||
                          (app.fullName && app.fullName.toLowerCase().includes(term)) ||
                          (app.phone && app.phone.includes(term)) ||
                          (app.email && app.email.toLowerCase().includes(term)) ||
                          (app.bnmcRegistrationNumber && app.bnmcRegistrationNumber.toLowerCase().includes(term)) ||
                          (app.bnmcRegistrationCategory && app.bnmcRegistrationCategory.toLowerCase().includes(term))
                        );
                      });

                      if (filteredList.length === 0) {
                        return (
                          <div style={{ padding: "48px 20px", textAlign: "center", color: "#64748B" }}>
                            <div style={{ fontSize: "32px", marginBottom: "8px" }}>📋</div>
                            <div style={{ fontSize: "15px", fontWeight: 700, color: "#1E293B" }}>
                              {t("No nurse applications found", "কোন নার্স আবেদন পাওয়া যায়নি")}
                            </div>
                            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#94A3B8" }}>
                              {nurseAppSearch
                                ? t("Try adjusting your search criteria.", "অন্য তথ্য দিয়ে অনুসন্ধান করার চেষ্টা করুন।")
                                : t("New nurse applications will appear here when submitted.", "নতুন নার্স আবেদন জমা হলে এখানে তালিকাভুক্ত হবে।")}
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div style={{ overflowX: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                            <thead>
                              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", color: "#475569", fontWeight: 700 }}>
                                <th style={{ padding: "12px 16px" }}>{t("Applicant", "আবেদনকারী")}</th>
                                <th style={{ padding: "12px 16px" }}>{t("Age / Gender", "বয়স / লিঙ্গ")}</th>
                                <th style={{ padding: "12px 16px" }}>{t("BNMC License", "BNMC লাইসেন্স")}</th>
                                <th style={{ padding: "12px 16px" }}>{t("Education", "শিক্ষা")}</th>
                                <th style={{ padding: "12px 16px" }}>{t("Submitted", "জমা দেওয়ার তারিখ")}</th>
                                <th style={{ padding: "12px 16px" }}>{t("Status", "স্ট্যাটাস")}</th>
                                <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Action", "অ্যাকশন")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredList.map((app) => {
                                const computedAge = app.dateOfBirth ? calculateAgeFromDob(app.dateOfBirth) : app.age;
                                const isRevReq = app.status === "REJECTED" && (app.adminNotes || "").includes("[REVISION REQUESTED]");
                                const isFinalRej = app.status === "REJECTED" && (app.adminNotes || "").includes("[APPLICATION REJECTED]");

                                return (
                                  <tr
                                    key={app.id}
                                    style={{
                                      borderBottom: "1px solid #F1F5F9",
                                      transition: "background 0.15s",
                                    }}
                                    onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "#F8FAFC")}
                                    onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "transparent")}
                                  >
                                    {/* Applicant Details */}
                                    <td style={{ padding: "12px 16px" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                        <AuthenticatedAvatar url={app.photoUrl} name={app.fullName || "Nurse"} size={38} />
                                        <div>
                                          <div style={{ fontWeight: 700, color: "#0F172A", display: "flex", alignItems: "center", gap: "6px" }}>
                                            <span>{app.fullName || t("Unnamed Applicant", "নাম প্রকাশে অনিচ্ছুক")}</span>
                                            {app.uniqueId && (
                                              <span
                                                style={{
                                                  fontSize: "11px",
                                                  fontWeight: 700,
                                                  fontFamily: "monospace",
                                                  color: "#0F766E",
                                                  background: "#CCFBF1",
                                                  padding: "1px 6px",
                                                  borderRadius: "4px",
                                                }}
                                              >
                                                {app.uniqueId}
                                              </span>
                                            )}
                                          </div>
                                          <div style={{ fontSize: "11.5px", color: "#64748B" }}>
                                            📞 {app.phone}
                                          </div>
                                        </div>
                                      </div>
                                    </td>

                                    {/* Age & Gender */}
                                    <td style={{ padding: "12px 16px", color: "#334155" }}>
                                      <div>{computedAge ? `${computedAge} yrs` : "N/A"}</div>
                                      <div style={{ fontSize: "11px", color: "#64748B", textTransform: "capitalize" }}>
                                        {app.gender || "-"}
                                        {app.bloodGroup ? ` • ${app.bloodGroup}` : ""}
                                      </div>
                                    </td>

                                    {/* BNMC Info */}
                                    <td style={{ padding: "12px 16px" }}>
                                      {app.bnmcRegistrationNumber ? (
                                        <div>
                                          <span style={{ fontWeight: 700, color: "#0F766E", background: "#F0FDFA", border: "1px solid #99F6E4", padding: "2px 6px", borderRadius: "4px", fontSize: "11px" }}>
                                            {app.bnmcRegistrationNumber}
                                          </span>
                                          <div style={{ fontSize: "11px", color: "#64748B", marginTop: "2px" }}>
                                            {app.bnmcRegistrationCategory || t("Registered Nurse", "নিবন্ধিত নার্স")}
                                          </div>
                                        </div>
                                      ) : (
                                        <span style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>
                                          {t("Not provided", "প্রদান করা হয়নি")}
                                        </span>
                                      )}
                                    </td>

                                    {/* Education */}
                                    <td style={{ padding: "12px 16px", color: "#334155" }}>
                                      <div style={{ fontWeight: 600, maxWidth: "180px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                        {app.education || (app.educations && app.educations[0]?.degreeName) || "-"}
                                      </div>
                                      <div style={{ fontSize: "11px", color: "#64748B" }}>
                                        {app.educations && app.educations.length > 1 ? `+${app.educations.length - 1} other degree(s)` : ""}
                                      </div>
                                    </td>

                                    {/* Submission Date */}
                                    <td style={{ padding: "12px 16px", color: "#64748B", fontSize: "12px" }}>
                                      {app.createdAt ? new Date(app.createdAt).toLocaleDateString() : "-"}
                                    </td>

                                    {/* Status Badge */}
                                    <td style={{ padding: "12px 16px" }}>
                                      {app.status === "APPROVED" && (
                                        <span style={{ background: "#ECFDF5", color: "#065F46", border: "1px solid #A7F3D0", padding: "3px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 800 }}>
                                          ✓ {t("Approved", "অনুমোদিত")}
                                        </span>
                                      )}
                                      {app.status === "PENDING" && (
                                        <span style={{ background: "#FFFBEB", color: "#92400E", border: "1px solid #FDE68A", padding: "3px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 800 }}>
                                          ⏳ {t("Pending Review", "পর্যালোচনা অপেক্ষায়")}
                                        </span>
                                      )}
                                      {app.status === "REJECTED" && isRevReq && (
                                        <span style={{ background: "#FFF7ED", color: "#C2410C", border: "1px solid #FFEDD5", padding: "3px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 800 }}>
                                          ⚠️ {t("Revision Req.", "সংশোধন অনুরোধ")}
                                        </span>
                                      )}
                                      {app.status === "REJECTED" && (isFinalRej || !isRevReq) && (
                                        <span style={{ background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", padding: "3px 8px", borderRadius: "12px", fontSize: "11px", fontWeight: 800 }}>
                                          ✕ {t("Rejected", "বাতিল")}
                                        </span>
                                      )}
                                    </td>

                                    {/* Action Button */}
                                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                                      <button
                                        onClick={() => {
                                          setSelectedApp(app);
                                          setAppModalTab("profile");
                                          setReviewActionError(null);
                                        }}
                                        style={{
                                          background: "#0D9488",
                                          color: "#ffffff",
                                          border: "none",
                                          padding: "6px 14px",
                                          borderRadius: "6px",
                                          fontSize: "12px",
                                          fontWeight: 700,
                                          cursor: "pointer",
                                          boxShadow: "0 1px 2px rgba(13,148,136,0.25)",
                                        }}
                                      >
                                        {t("Review Application →", "পর্যালোচনা করুন →")}
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* TAB: SERVICE MANAGEMENT & PRICING */}
              {isAdmin && activeTab === "services" && (
                <ServiceManagementTab currentUser={currentUser} lang={lang} />
              )}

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
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <AuthenticatedAvatar url={emp.profilePictureUrl} name={emp.fullName} size={36} />
                              <div>
                                <div style={{ fontWeight: 700, color: "#0f172a" }}>{emp.fullName}</div>
                                <div style={{ fontSize: "11px", color: "#64748b" }}>ID: {emp.id}</div>
                              </div>
                            </div>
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
                        <th style={{ padding: "12px 16px" }}>{t("Apon Bond ID", "আপন বন্ড আইডি")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Full Name", "নাম")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Phone Number", "মোবাইল")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Email Address", "ইমেল")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Role", "ভূমিকা")}</th>
                        <th style={{ padding: "12px 16px" }}>{t("Joined Date", "যোগদানের তারিখ")}</th>
                        <th style={{ padding: "12px 16px", textAlign: "right" }}>{t("Actions", "পদক্ষেপ")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 16px", fontFamily: "monospace", fontWeight: 700, color: "#0F766E" }}>
                            {u.uniqueId ? (
                              <span style={{ background: "#CCFBF1", padding: "2px 8px", borderRadius: "6px", fontSize: "12px" }}>
                                {u.uniqueId}
                              </span>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>-</span>
                            )}
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <AuthenticatedAvatar url={u.profilePictureUrl} name={u.fullName} size={36} />
                              <span style={{ fontWeight: 700, color: "#0f172a" }}>{u.fullName}</span>
                            </div>
                          </td>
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
                          <td style={{ padding: "12px 16px", textAlign: "right" }}>
                            {!isAdmin && ((u.role === "PATIENT" && hasPermission("patients:request_deactivate")) || (u.role === "NURSE" && hasPermission("nurses:request_deactivate"))) ? (
                              <button
                                onClick={() => {
                                  setDeactivationTarget({
                                    id: u.id,
                                    name: u.fullName,
                                    role: u.role as "PATIENT" | "NURSE",
                                    phone: u.phone,
                                    uniqueId: u.uniqueId,
                                  });
                                  setShowDeactivationModal(true);
                                }}
                                style={{
                                  background: "#FEF2F2",
                                  border: "1px solid #FECACA",
                                  color: "#DC2626",
                                  padding: "4px 10px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  transition: "all 0.15s",
                                }}
                                title={t("Request Account Deactivation", "অ্যাকাউন্ট নিষ্ক্রিয়করণের অনুরোধ")}
                              >
                                ⚠️ {t("Request Deactivation", "নিষ্ক্রিয়করণ অনুরোধ")}
                              </button>
                            ) : (
                              <span style={{ color: "#CBD5E1", fontSize: "12px" }}>—</span>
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

          {/* TAB: ACCOUNT DEACTIVATION REQUESTS (ADMIN REVIEW OR EMPLOYEE SUBMISSION) */}
          {activeTab === "deactivation-requests" && (
            isAdmin ? (
              <AdminDeactivationReviewTab
                lang={lang}
                onAccountDeactivated={() => {
                  loadStats();
                  loadUsers();
                  loadLogs();
                }}
              />
            ) : (
              <EmployeeDeactivationTab
                lang={lang}
                hasPatientPermission={hasPermission("patients:request_deactivate")}
                hasNursePermission={hasPermission("nurses:request_deactivate")}
                availablePatients={patients}
                availableNurses={nurses}
              />
            )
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

      {/* ============================================================== */}
      {/* NURSE APPLICATION DETAILS & REVIEW MODAL                       */}
      {/* ============================================================== */}
      {selectedApp && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "95%",
              maxWidth: "980px",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.2)",
              overflow: "hidden",
            }}
          >
            {/* Modal Sticky Header */}
            <div
              style={{
                padding: "18px 24px",
                background: "linear-gradient(135deg, #042F2E 0%, #064E3B 100%)",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <AuthenticatedAvatar
                  url={selectedApp.photoUrl}
                  name={selectedApp.fullName || "Nurse"}
                  size={48}
                  style={{ border: "2px solid #5EEAD4" }}
                />
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#ffffff" }}>
                      {selectedApp.fullName || t("Nurse Applicant", "নার্স আবেদনকারী")}
                    </h2>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "10px",
                        fontSize: "11px",
                        fontWeight: 800,
                        background:
                          selectedApp.status === "APPROVED"
                            ? "#10B981"
                            : selectedApp.status === "REJECTED"
                            ? "#EF4444"
                            : "#F59E0B",
                        color: selectedApp.status === "APPROVED" ? "#042F2E" : "#ffffff",
                      }}
                    >
                      {selectedApp.status === "APPROVED" && "✓ APPROVED"}
                      {selectedApp.status === "PENDING" && "⏳ PENDING REVIEW"}
                      {selectedApp.status === "REJECTED" && (
                        (selectedApp.adminNotes || "").includes("[REVISION REQUESTED]") ? "⚠️ REVISION REQUESTED" : "✕ REJECTED"
                      )}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#CCFBF1", marginTop: "4px" }}>
                    📞 {selectedApp.phone} {selectedApp.email ? `• ✉️ ${selectedApp.email}` : ""}
                    {selectedApp.createdAt ? ` • 📅 ${t("Submitted: ", "জমা: ")}${new Date(selectedApp.createdAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedApp(null)}
                style={{
                  background: "rgba(255,255,255,0.15)",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "18px",
                  fontWeight: 700,
                  width: "34px",
                  height: "34px",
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

            {/* Modal Internal Navigation Tabs */}
            <div
              style={{
                display: "flex",
                gap: "4px",
                padding: "8px 24px 0",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                overflowX: "auto",
              }}
            >
              {[
                { id: "profile" as const, label: t("Personal & Contact", "ব্যক্তিগত ও যোগাযোগ") },
                { id: "qualifications" as const, label: t("Education & BNMC", "শিক্ষা ও লাইসেন্স") },
                { id: "experience" as const, label: t("Experience & Skills", "অভিজ্ঞতা ও দক্ষতা") },
                { id: "documents" as const, label: `${t("Documents", "নথিপত্র")} (${selectedApp.documents?.length || 0})` },
                { id: "history" as const, label: t("Review History", "পর্যালোচনা হিস্ট্রি") },
              ].map((tab) => {
                const active = appModalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setAppModalTab(tab.id)}
                    style={{
                      padding: "10px 16px",
                      border: "none",
                      background: "transparent",
                      borderBottom: active ? "3px solid #0D9488" : "3px solid transparent",
                      color: active ? "#0D9488" : "#64748B",
                      fontWeight: active ? 800 : 600,
                      fontSize: "13px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Modal Content Scroll Area */}
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", background: "#ffffff" }}>
              {/* TAB 1: PERSONAL & CONTACT */}
              {appModalTab === "profile" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "14px" }}>
                    {/* Basic Demographics */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F766E", textTransform: "uppercase", marginBottom: "12px" }}>
                        👤 {t("Demographics & Identity", "ব্যক্তিগত পরিচিতি")}
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", fontSize: "13px" }}>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Father's Name", "পিতার নাম")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.fatherName || "-"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Mother's Name", "মাতার নাম")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.motherName || "-"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Date of Birth", "জন্ম তারিখ")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.dateOfBirth || "-"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Age", "বয়স")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>
                            {selectedApp.dateOfBirth ? `${calculateAgeFromDob(selectedApp.dateOfBirth)} yrs` : `${selectedApp.age} yrs`}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Gender", "লিঙ্গ")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B", textTransform: "capitalize" }}>{selectedApp.gender || "-"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Blood Group", "রক্তের গ্রুপ")}</div>
                          <div style={{ fontWeight: 600, color: "#B91C1C" }}>{selectedApp.bloodGroup || "-"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Nationality", "জাতীয়তা")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.nationality || "Bangladeshi"}</div>
                        </div>
                        <div>
                          <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Secondary Phone", "বিকল্প ফোন")}</div>
                          <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.secondaryPhone || "-"}</div>
                        </div>
                      </div>
                    </div>

                    {/* Emergency Contact */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#B45309", textTransform: "uppercase", marginBottom: "12px" }}>
                        🚨 {t("Emergency Contact", "জরুরি যোগাযোগ")}
                      </div>
                      {selectedApp.emergencyContact ? (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", fontSize: "13px" }}>
                          <div>
                            <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Contact Person", "যোগাযোগের ব্যক্তি")}</div>
                            <div style={{ fontWeight: 700, color: "#1E293B" }}>{selectedApp.emergencyContact.contactPersonName || "-"}</div>
                          </div>
                          <div>
                            <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Relationship", "সম্পর্ক")}</div>
                            <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.emergencyContact.relationship || "-"}</div>
                          </div>
                          <div>
                            <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Primary Emergency Phone", "প্রধান জরুরি ফোন")}</div>
                            <div style={{ fontWeight: 700, color: "#0F766E" }}>{selectedApp.emergencyContact.primaryEmergencyPhone || "-"}</div>
                          </div>
                          <div>
                            <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Secondary Phone", "বিকল্প ফোন")}</div>
                            <div style={{ fontWeight: 600, color: "#1E293B" }}>{selectedApp.emergencyContact.secondaryEmergencyPhone || "-"}</div>
                          </div>
                        </div>
                      ) : (
                        <div style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>
                          {t("No emergency contact details provided.", "কোন জরুরি যোগাযোগের তথ্য নেই।")}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Address Section */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "14px" }}>
                    {/* Present Address */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "10px" }}>
                        📍 {t("Present Address", "বর্তমান ঠিকানা")}
                      </div>
                      {selectedApp.presentAddress ? (
                        <div style={{ fontSize: "13px", color: "#334155", lineHeight: "1.6" }}>
                          <div><strong>{t("House/Road: ", "বাড়ি/রোড: ")}</strong>{selectedApp.presentAddress.houseRoad || "-"}</div>
                          <div><strong>{t("Village/Area: ", "গ্রাম/এলাকা: ")}</strong>{selectedApp.presentAddress.villageArea || "-"}</div>
                          <div><strong>{t("Post Office: ", "ডাকঘর: ")}</strong>{selectedApp.presentAddress.postOffice || "-"} (Post Code: {selectedApp.presentAddress.postCode || "-"})</div>
                          <div><strong>{t("District & Division: ", "জেলা ও বিভাগ: ")}</strong>{selectedApp.presentAddress.district || "-"}, {selectedApp.presentAddress.division || "-"}</div>
                        </div>
                      ) : (
                        <div style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>{t("Not provided", "প্রদান করা হয়নি")}</div>
                      )}
                    </div>

                    {/* Permanent Address */}
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "10px" }}>
                        🏡 {t("Permanent Address", "স্থায়ী ঠিকানা")}
                      </div>
                      {selectedApp.permanentAddress ? (
                        <div style={{ fontSize: "13px", color: "#334155", lineHeight: "1.6" }}>
                          <div><strong>{t("House/Road: ", "বাড়ি/রোড: ")}</strong>{selectedApp.permanentAddress.houseRoad || "-"}</div>
                          <div><strong>{t("Village/Area: ", "গ্রাম/এলাকা: ")}</strong>{selectedApp.permanentAddress.villageArea || "-"}</div>
                          <div><strong>{t("Post Office: ", "ডাকঘর: ")}</strong>{selectedApp.permanentAddress.postOffice || "-"} (Post Code: {selectedApp.permanentAddress.postCode || "-"})</div>
                          <div><strong>{t("District & Division: ", "জেলা ও বিভাগ: ")}</strong>{selectedApp.permanentAddress.district || "-"}, {selectedApp.permanentAddress.division || "-"}</div>
                        </div>
                      ) : (
                        <div style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>{t("Not provided", "প্রদান করা হয়নি")}</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: EDUCATION & BNMC */}
              {appModalTab === "qualifications" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {/* BNMC Licensing Banner */}
                  <div style={{ background: "#F0FDFA", border: "1px solid #99F6E4", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F766E", textTransform: "uppercase", marginBottom: "10px" }}>
                      🛡️ {t("BNMC Nursing Council Registration", "বাংলাদেশ নার্সিং ও মিডওয়াইফারি কাউন্সিল লাইসেন্স")}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", fontSize: "13px" }}>
                      <div>
                        <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Registration Number", "রেজিস্ট্রেশন নম্বর")}</div>
                        <div style={{ fontWeight: 800, color: "#0D9488", fontSize: "15px" }}>
                          {selectedApp.bnmcRegistrationNumber || t("Not Provided", "প্রদান করা হয়নি")}
                        </div>
                      </div>
                      <div>
                        <div style={{ color: "#64748B", fontSize: "11px" }}>{t("Registration Category", "রেজিস্ট্রেশন ক্যাটাগরি")}</div>
                        <div style={{ fontWeight: 600, color: "#1E293B" }}>
                          {selectedApp.bnmcRegistrationCategory || "-"}
                        </div>
                      </div>
                      <div>
                        <div style={{ color: "#64748B", fontSize: "11px" }}>{t("License Expiry Date", "লাইসেন্স মেয়াদ উত্তীর্ণের তারিখ")}</div>
                        <div style={{ fontWeight: 600, color: "#1E293B" }}>
                          {selectedApp.licenseExpiryDate || "-"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Educational Qualifications List */}
                  <div style={{ background: "#ffffff", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", textTransform: "uppercase", marginBottom: "12px" }}>
                      🎓 {t("Educational Qualifications", "শিক্ষাগত যোগ্যতা ও ডিগ্রি")}
                    </div>
                    {selectedApp.educations && selectedApp.educations.length > 0 ? (
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                        <thead>
                          <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", color: "#64748B", fontWeight: 700 }}>
                            <th style={{ padding: "8px 12px", textAlign: "left" }}>{t("Degree", "ডিগ্রি")}</th>
                            <th style={{ padding: "8px 12px", textAlign: "left" }}>{t("Institute", "প্রতিষ্ঠান")}</th>
                            <th style={{ padding: "8px 12px", textAlign: "center" }}>{t("Passing Year", "পাসের সাল")}</th>
                            <th style={{ padding: "8px 12px", textAlign: "center" }}>{t("Grade/Result", "ফলাফল")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedApp.educations.map((edu, idx) => (
                            <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                              <td style={{ padding: "10px 12px", fontWeight: 700, color: "#0F172A" }}>
                                {edu.degreeName}
                                {edu.isHighest && (
                                  <span style={{ marginLeft: "8px", background: "#DCFCE7", color: "#15803D", fontSize: "10px", padding: "2px 6px", borderRadius: "10px" }}>
                                    Highest
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: "10px 12px", color: "#334155" }}>{edu.instituteName}</td>
                              <td style={{ padding: "10px 12px", textAlign: "center", color: "#64748B" }}>{edu.passingYear}</td>
                              <td style={{ padding: "10px 12px", textAlign: "center", color: "#0D9488", fontWeight: 600 }}>{edu.resultGrade || "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div style={{ color: "#64748B", fontSize: "13px" }}>
                        <strong>{t("Primary Education Summary: ", "মূল শিক্ষা: ")}</strong>
                        {selectedApp.education || t("None entered", "তথ্য নেই")}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: EXPERIENCE & SKILLS */}
              {appModalTab === "experience" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {/* Work Experience */}
                  <div style={{ background: "#ffffff", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", textTransform: "uppercase", marginBottom: "12px" }}>
                      🏥 {t("Clinical Work Experience", "ক্লিনিক্যাল চাকরির অভিজ্ঞতা")}
                    </div>
                    {selectedApp.experiences && selectedApp.experiences.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        {selectedApp.experiences.map((exp, idx) => (
                          <div key={idx} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "8px", padding: "12px 14px", fontSize: "13px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap" }}>
                              <div>
                                <strong style={{ color: "#0F172A", fontSize: "14px" }}>{exp.designation}</strong>
                                <div style={{ color: "#0D9488", fontWeight: 600 }}>
                                  {exp.organizationName} {exp.department ? `(${exp.department})` : ""}
                                </div>
                              </div>
                              <span style={{ fontSize: "11.5px", color: "#64748B", background: "#E2E8F0", padding: "2px 8px", borderRadius: "10px" }}>
                                {exp.startDate ? String(exp.startDate).slice(0, 10) : "-"} {t("to", "থেকে")}{" "}
                                {exp.isCurrent ? t("Present (Active)", "বর্তমান") : (exp.endDate ? String(exp.endDate).slice(0, 10) : "-")}
                              </span>
                            </div>
                            {exp.responsibilities && (
                              <div style={{ marginTop: "6px", color: "#475569", fontSize: "12.5px" }}>
                                {exp.responsibilities}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ color: "#64748B", fontSize: "13px" }}>
                        <strong>{t("Experience Summary: ", "অভিজ্ঞতা: ")}</strong>
                        {selectedApp.experience || t("None entered", "তথ্য নেই")}
                      </div>
                    )}
                  </div>

                  {/* Skills & Trainings */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "14px" }}>
                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#0F766E", textTransform: "uppercase", marginBottom: "10px" }}>
                        💉 {t("Clinical Skills", "ক্লিনিক্যাল দক্ষতা")}
                      </div>
                      {selectedApp.clinicalSkills && selectedApp.clinicalSkills.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                          {selectedApp.clinicalSkills.map((sk, idx) => (
                            <span key={idx} style={{ background: "#CCFBF1", color: "#0F766E", border: "1px solid #99F6E4", padding: "3px 8px", borderRadius: "12px", fontSize: "11.5px", fontWeight: 600 }}>
                              {sk}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>{t("No skills listed", "কোন দক্ষতা তালিকাভুক্ত নেই")}</div>
                      )}
                    </div>

                    <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "#0369A1", textTransform: "uppercase", marginBottom: "10px" }}>
                        📜 {t("Specialized Trainings", "বিশেষায়িত প্রশিক্ষণ")}
                      </div>
                      {selectedApp.specializedTrainings && selectedApp.specializedTrainings.length > 0 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                          {selectedApp.specializedTrainings.map((tr, idx) => (
                            <span key={idx} style={{ background: "#E0F2FE", color: "#0369A1", border: "1px solid #BAE6FD", padding: "3px 8px", borderRadius: "12px", fontSize: "11.5px", fontWeight: 600 }}>
                              {tr}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div style={{ color: "#94A3B8", fontStyle: "italic", fontSize: "12px" }}>{t("No trainings listed", "কোন প্রশিক্ষণ নেই")}</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: VERIFIED DOCUMENTS */}
              {appModalTab === "documents" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div style={{ fontSize: "13px", color: "#64748B" }}>
                    🔒 {t(
                      "These documents are securely stored in private disk storage. Previews and downloads are authenticated with administrative permissions.",
                      "এই নথিপত্রগুলো এনক্রিপ্টেড প্রাইভেট স্টোরেজে সংরক্ষিত। অনুমোদন যাচাই করে ডাউনলোড ও প্রিভিউ দেখানো হচ্ছে।",
                    )}
                  </div>

                  {docError && (
                    <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", padding: "10px 14px", borderRadius: "8px", fontSize: "13px" }}>
                      ⚠️ {docError}
                    </div>
                  )}

                  {selectedApp.documents && selectedApp.documents.length > 0 ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
                      {selectedApp.documents.map((doc) => {
                        const isPdf = doc.mimeType === "application/pdf" || doc.originalFilename.toLowerCase().endsWith(".pdf");
                        const isImg = doc.mimeType.startsWith("image/") || /\.(jpg|jpeg|png)$/i.test(doc.originalFilename);
                        const sizeKb = (doc.fileSizeBytes / 1024).toFixed(1);
                        const isLoadingThis = docLoadingId === doc.id;

                        const categoryLabels: Record<string, string> = {
                          PROFILE_PHOTO: t("Profile Photo", "প্রোফাইল ছবি"),
                          NID_FRONT: t("NID Front Side", "জাতীয় পরিচয়পত্র (সামনে)"),
                          NID_BACK: t("NID Back Side", "জাতীয় পরিচয়পত্র (পেছনে)"),
                          NURSING_REGISTRATION: t("BNMC Certificate", "নার্সিং কাউন্সিল সনদ"),
                          EDUCATIONAL_CERTIFICATE: t("Educational Certificate", "শিক্ষাগত সনদপত্র"),
                          TRAINING_CERTIFICATE: t("Training Certificate", "প্রশিক্ষণ সনদ"),
                          EXPERIENCE_CERTIFICATE: t("Experience Certificate", "অভিজ্ঞতা সনদ"),
                          OTHER_DOCUMENT: t("Other Supporting Document", "অন্যান্য সনদ"),
                        };

                        return (
                          <div
                            key={doc.id}
                            style={{
                              background: "#F8FAFC",
                              border: "1px solid #E2E8F0",
                              borderRadius: "10px",
                              padding: "14px",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              gap: "10px",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                              <div
                                style={{
                                  width: "36px",
                                  height: "36px",
                                  borderRadius: "8px",
                                  background: isPdf ? "#FEE2E2" : "#E0F2FE",
                                  color: isPdf ? "#DC2626" : "#0284C7",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: "18px",
                                  flexShrink: 0,
                                }}
                              >
                                {isPdf ? "📄" : "🖼️"}
                              </div>
                              <div style={{ overflow: "hidden" }}>
                                <div style={{ fontSize: "11px", fontWeight: 700, color: "#0F766E", textTransform: "uppercase" }}>
                                  {categoryLabels[doc.documentCategory] || doc.documentCategory}
                                </div>
                                <div
                                  style={{
                                    fontWeight: 600,
                                    fontSize: "13px",
                                    color: "#1E293B",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                  title={doc.originalFilename}
                                >
                                  {doc.originalFilename}
                                </div>
                                <div style={{ fontSize: "11px", color: "#64748B", marginTop: "2px" }}>
                                  {sizeKb} KB • {doc.mimeType}
                                </div>
                              </div>
                            </div>

                            {/* Document Actions */}
                            <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                              <button
                                onClick={() => handlePreviewDocument(doc)}
                                disabled={isLoadingThis}
                                style={{
                                  flex: 1,
                                  background: "#0D9488",
                                  color: "#ffffff",
                                  border: "none",
                                  padding: "7px 12px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: isLoadingThis ? "not-allowed" : "pointer",
                                  opacity: isLoadingThis ? 0.7 : 1,
                                }}
                              >
                                {isLoadingThis ? "⏳ ..." : `👁️ ${t("Preview", "দেখুন")}`}
                              </button>
                              <button
                                onClick={() => handleDownloadDocument(doc)}
                                disabled={isLoadingThis}
                                style={{
                                  background: "#ffffff",
                                  color: "#334155",
                                  border: "1px solid #CBD5E1",
                                  padding: "7px 12px",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  cursor: isLoadingThis ? "not-allowed" : "pointer",
                                }}
                                title={t("Download document", "ডাউনলোড করুন")}
                              >
                                ⬇️
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ padding: "32px", textAlign: "center", color: "#94A3B8", fontStyle: "italic", background: "#F8FAFC", borderRadius: "10px" }}>
                      {t("No document certificates have been uploaded yet.", "এখনও কোন সনদ বা নথিপত্র আপলোড করা হয়নি।")}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: REVIEW HISTORY & LOGS */}
              {appModalTab === "history" && (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {/* Current Active Decision */}
                  <div
                    style={{
                      background:
                        selectedApp.status === "APPROVED"
                          ? "#F0FDF4"
                          : selectedApp.status === "REJECTED"
                          ? "#FEF2F2"
                          : "#FFFBEB",
                      border: `1px solid ${
                        selectedApp.status === "APPROVED"
                          ? "#BBF7D0"
                          : selectedApp.status === "REJECTED"
                          ? "#FECACA"
                          : "#FDE68A"
                      }`,
                      borderRadius: "10px",
                      padding: "16px",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 800,
                        color:
                          selectedApp.status === "APPROVED"
                            ? "#15803D"
                            : selectedApp.status === "REJECTED"
                            ? "#991B1B"
                            : "#B45309",
                        textTransform: "uppercase",
                        marginBottom: "6px",
                      }}
                    >
                      {selectedApp.status === "APPROVED" && `✓ ${t("Approved Status Active", "অনুমোদিত ও সক্রিয়")}`}
                      {selectedApp.status === "PENDING" && `⏳ ${t("Awaiting Initial Review", "পর্যালোচনার অপেক্ষায়")}`}
                      {selectedApp.status === "REJECTED" && (
                        (selectedApp.adminNotes || "").includes("[REVISION REQUESTED]")
                          ? `⚠️ ${t("Revision Requested from Applicant", "সংশোধনের নির্দেশ পাঠানো হয়েছে")}`
                          : `✕ ${t("Application Formally Rejected", "আবেদন বাতিল করা হয়েছে")}`
                      )}
                    </div>
                    {selectedApp.adminNotes && (
                      <div style={{ fontSize: "13px", color: "#1E293B", marginTop: "6px" }}>
                        <strong>{t("Latest Review Notes: ", "সর্বশেষ পর্যালোচনা মন্তব্য: ")}</strong>
                        <div style={{ background: "#ffffff", padding: "10px 14px", borderRadius: "8px", border: "1px solid #E2E8F0", marginTop: "4px" }}>
                          {selectedApp.adminNotes}
                        </div>
                      </div>
                    )}
                    {selectedApp.reviewedAt && (
                      <div style={{ fontSize: "11.5px", color: "#64748B", marginTop: "8px" }}>
                        {t("Decision Date: ", "সিদ্ধান্তের তারিখ: ")}
                        {new Date(selectedApp.reviewedAt).toLocaleString()}
                      </div>
                    )}
                  </div>

                  {/* Historical Activity Logs for this Nurse Application */}
                  <div style={{ background: "#ffffff", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "16px" }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", textTransform: "uppercase", marginBottom: "12px" }}>
                      📝 {t("Application Audit Trail", "আবেদনের পূর্ণাঙ্গ ইতিহাস")}
                    </div>
                    {(() => {
                      const appLogs = logs.filter(
                        (l) => l.targetType === "NURSE_APPLICATION" && l.targetId === selectedApp.id,
                      );
                      if (appLogs.length === 0) {
                        return (
                          <div style={{ color: "#94A3B8", fontSize: "12.5px", fontStyle: "italic" }}>
                            {t("No historical review actions recorded yet.", "পূর্বে কোন রিভিউ ইতিহাস নেই।")}
                          </div>
                        );
                      }
                      return (
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                          {appLogs.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                background: "#F8FAFC",
                                border: "1px solid #E2E8F0",
                                borderRadius: "8px",
                                padding: "10px 14px",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: "8px",
                              }}
                            >
                              <div>
                                <span
                                  style={{
                                    fontSize: "11px",
                                    fontWeight: 800,
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    background:
                                      item.action === "NURSE_APPLICATION_APPROVED"
                                        ? "#DCFCE7"
                                        : item.action === "NURSE_APPLICATION_RESUBMITTED"
                                        ? "#E0F2FE"
                                        : "#FEE2E2",
                                    color:
                                      item.action === "NURSE_APPLICATION_APPROVED"
                                        ? "#15803D"
                                        : item.action === "NURSE_APPLICATION_RESUBMITTED"
                                        ? "#0369A1"
                                        : "#991B1B",
                                  }}
                                >
                                  {item.action}
                                </span>
                                <span style={{ marginLeft: "8px", fontSize: "12.5px", fontWeight: 600, color: "#0F172A" }}>
                                  {item.actorName}
                                </span>
                                {item.details?.adminNotes && (
                                  <div style={{ fontSize: "12px", color: "#475569", marginTop: "4px" }}>
                                    "{item.details.adminNotes}"
                                  </div>
                                )}
                              </div>
                              <span style={{ fontSize: "11px", color: "#94A3B8" }}>
                                {new Date(item.createdAt).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Bottom Decision / Action Bar */}
            <div
              style={{
                padding: "14px 24px",
                borderTop: "1px solid #E2E8F0",
                background: "#F8FAFC",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "12px",
              }}
            >
              <div>
                {!canWriteNurses ? (
                  <span style={{ fontSize: "12px", color: "#64748B", fontWeight: 600 }}>
                    🔒 {t("Read-only access. Decision actions require nurses:write permission.", "শুধুমাত্র দর্শনযোগ্য।")}
                  </span>
                ) : (
                  <span style={{ fontSize: "12px", color: "#64748B" }}>
                    {t("Select an action below to update application status.", "সিদ্ধান্ত নিতে নিচের বোতাম ব্যবহার করুন।")}
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => setSelectedApp(null)}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    background: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("Close", "বন্ধ")}
                </button>

                {canWriteNurses && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDecisionModal("RESUBMIT");
                        setDecisionNotes("");
                        setReviewActionError(null);
                      }}
                      style={{
                        padding: "9px 18px",
                        borderRadius: "8px",
                        border: "1px solid #FCD34D",
                        background: "#FFFBEB",
                        color: "#92400E",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      ⚠️ {t("Request Resubmission", "সংশোধনের নির্দেশ")}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDecisionModal("REJECT");
                        setDecisionNotes("");
                        setReviewActionError(null);
                      }}
                      style={{
                        padding: "9px 18px",
                        borderRadius: "8px",
                        border: "1px solid #FECACA",
                        background: "#FEF2F2",
                        color: "#991B1B",
                        fontSize: "13px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      ✕ {t("Reject Application", "আবেদন বাতিল")}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDecisionModal("APPROVE");
                        setDecisionNotes("");
                        setReviewActionError(null);
                      }}
                      style={{
                        padding: "9px 22px",
                        borderRadius: "8px",
                        border: "none",
                        background: "#0D9488",
                        color: "#ffffff",
                        fontSize: "13px",
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: "0 2px 4px rgba(13,148,136,0.3)",
                      }}
                    >
                      ✓ {t("Approve Application", "আবেদন অনুমোদন")}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DECISION ACTION CONFIRMATION MODAL                            */}
      {/* ============================================================== */}
      {showDecisionModal && selectedApp && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100000,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "540px",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.25)",
              overflow: "hidden",
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "16px 20px",
                background:
                  showDecisionModal === "APPROVE"
                    ? "#064E3B"
                    : showDecisionModal === "RESUBMIT"
                    ? "#78350F"
                    : "#7F1D1D",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800 }}>
                {showDecisionModal === "APPROVE" && `✓ ${t("Approve Nurse Application", "নার্স আবেদন অনুমোদন করুন")}`}
                {showDecisionModal === "RESUBMIT" && `⚠️ ${t("Request Application Revision", "আবেদন সংশোধনের অনুরোধ পাঠান")}`}
                {showDecisionModal === "REJECT" && `✕ ${t("Reject Nurse Application", "নার্স আবেদন বাতিল করুন")}`}
              </h3>
              <button
                onClick={() => setShowDecisionModal(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#ffffff",
                  fontSize: "16px",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <p style={{ margin: 0, fontSize: "13px", color: "#334155", lineHeight: "1.5" }}>
                {showDecisionModal === "APPROVE" && (
                  <span>
                    {t(
                      "Are you sure you want to approve this application? The nurse will be activated on the public directory and can receive patient care bookings.",
                      "আপনি কি এই নার্স আবেদন অনুমোদন করতে চান? অনুমোদিত হলে নার্স সরাসরি পাবলিক ডিরেক্টরিতে তালিকাভুক্ত হবেন।",
                    )}
                  </span>
                )}
                {showDecisionModal === "RESUBMIT" && (
                  <span>
                    {t(
                      "The applicant will see your feedback in their Nurse Portal and can correct their details or documents and resubmit for review.",
                      "নার্স তার পোর্টালে আপনার মন্তব্য দেখতে পাবেন এবং প্রয়োজনীয় তথ্য সংশোধন করে পুনরায় আবেদন জমা দিতে পারবেন।",
                    )}
                  </span>
                )}
                {showDecisionModal === "REJECT" && (
                  <span>
                    {t(
                      "This will formally reject the application. Please provide a clear and respectful explanation for the candidate.",
                      "এই আবেদনটি চূড়ান্তভাবে বাতিল হবে। প্রার্থীর জন্য সুনির্দিষ্ট কারণ উল্লেখ করুন।",
                    )}
                  </span>
                )}
              </p>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#1E293B", marginBottom: "6px" }}>
                  {showDecisionModal === "APPROVE"
                    ? t("Admin Review Notes (Optional):", "অনুমোদন মন্তব্য (ঐচ্ছিক):")
                    : t("Reason / Feedback for Applicant (Mandatory):", "প্রার্থীর জন্য কারণ বা নির্দেশনা (বাধ্যতামূলক): *")}
                </label>
                <textarea
                  rows={4}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder={
                    showDecisionModal === "APPROVE"
                      ? t("e.g. BNMC credentials verified and approved for home healthcare...", "অনুমোদন সংক্রান্ত নোট...")
                      : showDecisionModal === "RESUBMIT"
                      ? t("e.g. Please re-upload a clear copy of your BNMC registration certificate and update permanent address...", "সংশোধনের বিবরণ...")
                      : t("e.g. Minimum clinical qualification criteria not met at this time...", "বাতিলের কারণ...")
                  }
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #CBD5E1",
                    fontSize: "13px",
                    fontFamily: "inherit",
                    boxSizing: "border-box",
                    outline: "none",
                  }}
                />
              </div>

              {reviewActionError && (
                <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", padding: "10px 12px", borderRadius: "8px", fontSize: "12.5px" }}>
                  ⚠️ {reviewActionError}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid #E2E8F0",
                background: "#F8FAFC",
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
              }}
            >
              <button
                type="button"
                onClick={() => setShowDecisionModal(null)}
                disabled={reviewActionLoading}
                style={{
                  padding: "8px 16px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  background: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Cancel", "বাতিল")}
              </button>

              <button
                type="button"
                onClick={handleExecuteDecision}
                disabled={reviewActionLoading}
                style={{
                  padding: "8px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background:
                    showDecisionModal === "APPROVE"
                      ? "#0D9488"
                      : showDecisionModal === "RESUBMIT"
                      ? "#D97706"
                      : "#DC2626",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 800,
                  cursor: reviewActionLoading ? "not-allowed" : "pointer",
                  opacity: reviewActionLoading ? 0.7 : 1,
                }}
              >
                {reviewActionLoading
                  ? t("Saving Decision...", "সংরক্ষণ হচ্ছে...")
                  : showDecisionModal === "APPROVE"
                  ? t("Confirm Approval ✓", "অনুমোদন নিশ্চিত করুন ✓")
                  : showDecisionModal === "RESUBMIT"
                  ? t("Send Revision Request ⚠️", "সংশোধনের নির্দেশ পাঠান ⚠️")
                  : t("Confirm Rejection ✕", "বাতিল নিশ্চিত করুন ✕")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DOCUMENT PREVIEW MODAL (IMAGE & PDF)                           */}
      {/* ============================================================== */}
      {previewDoc && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.85)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100001,
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "880px",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(0,0,0,0.35)",
              overflow: "hidden",
            }}
          >
            {/* Preview Header */}
            <div
              style={{
                padding: "14px 20px",
                background: "#0F172A",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <span style={{ fontSize: "11px", fontWeight: 700, color: "#38BDF8", textTransform: "uppercase" }}>
                  {previewDoc.doc.documentCategory}
                </span>
                <h4 style={{ margin: "2px 0 0", fontSize: "14px", fontWeight: 600, color: "#ffffff" }}>
                  {previewDoc.doc.originalFilename}
                </h4>
              </div>

              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={() => handleDownloadDocument(previewDoc.doc)}
                  style={{
                    background: "#0284C7",
                    color: "#ffffff",
                    border: "none",
                    padding: "6px 14px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ⬇️ {t("Download", "ডাউনলোড")}
                </button>
                <button
                  onClick={handleCloseDocPreview}
                  style={{
                    background: "rgba(255,255,255,0.2)",
                    border: "none",
                    color: "#ffffff",
                    fontSize: "16px",
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Preview Content Area */}
            <div
              style={{
                flex: 1,
                padding: "16px",
                background: "#0B0F19",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "auto",
              }}
            >
              {previewDoc.isPdf ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.doc.originalFilename}
                  style={{
                    width: "100%",
                    height: "600px",
                    border: "none",
                    borderRadius: "8px",
                    background: "#ffffff",
                  }}
                />
              ) : (
                <div style={{ textAlign: "center", maxHeight: "600px", overflow: "auto" }}>
                  <img
                    src={previewDoc.url}
                    alt={previewDoc.doc.originalFilename}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "580px",
                      objectFit: "contain",
                      borderRadius: "8px",
                      boxShadow: "0 4px 6px -1px rgba(0,0,0,0.3)",
                    }}
                  />
                </div>
              )}
            </div>

            {/* Preview Footer */}
            <div
              style={{
                padding: "10px 20px",
                background: "#0F172A",
                color: "#94A3B8",
                fontSize: "12px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>🔒 {t("Private, authenticated preview stream.", "সুরক্ষিত এনক্রিপ্টেড প্রিভিউ।")}</span>
              <button
                onClick={handleCloseDocPreview}
                style={{
                  background: "transparent",
                  border: "1px solid #475569",
                  color: "#ffffff",
                  padding: "5px 12px",
                  borderRadius: "6px",
                  fontSize: "12px",
                  cursor: "pointer",
                }}
              >
                {t("Close Preview", "প্রিভিউ বন্ধ")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Staff Profile & Photo Management Modal */}
      {showStaffProfileModal && userState.role === "EMPLOYEE" && (
        <StaffProfileModal
          isOpen={showStaffProfileModal}
          onClose={() => setShowStaffProfileModal(false)}
          currentUser={userState}
          onUserUpdated={handleUserUpdated}
          lang={lang}
        />
      )}

      {/* Employee Deactivation Request Modal (Launched from Directory action or Tab) */}
      {showDeactivationModal && (
        <RequestDeactivationModal
          isOpen={showDeactivationModal}
          onClose={() => {
            setShowDeactivationModal(false);
            setDeactivationTarget(null);
          }}
          onSuccess={() => {
            setActiveTab("deactivation-requests");
          }}
          lang={lang}
          hasPatientPermission={hasPermission("patients:request_deactivate")}
          hasNursePermission={hasPermission("nurses:request_deactivate")}
          preselectedTarget={deactivationTarget}
          availablePatients={patients}
          availableNurses={nurses}
        />
      )}
    </div>
  );
};
