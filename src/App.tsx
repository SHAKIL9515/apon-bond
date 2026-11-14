import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuthenticatedAvatar } from "./hooks/useAuthenticatedAvatar";
import heroPhoto from "./assets/images/home-care.jpg";
import nursePhoto from "./assets/images/nursing.jpg";
import patientPhoto from "./assets/images/patient-care.jpg";
import elderlyPhoto from "./assets/images/elderly-care.jpg";
import babyPhoto from "./assets/images/mother-baby.jpg";
import {
  fetchCategories,
  fetchServices,
  fetchServiceById,
  type Category,
  type Service,
} from "./services/serviceApi";
import {
  cancelPatientBooking,
  getMyBookings,
  submitBooking,
  trackBooking,
  type Booking,
  type TrackedBooking,
} from "./services/bookingApi";
import { getMe, loginUser, logoutUser, registerUser, type AuthUser } from "./services/authApi";
import { AdminPortal } from "./components/admin/AdminPortal";
import { NursePortal } from "./components/nurse/NursePortal";
import { PatientPortal } from "./components/patient/PatientPortal";
import { NurseDirectory } from "./components/nurse/NurseDirectory";
import { IdentityVerificationModal } from "./components/verification/IdentityVerificationModal";
import {
  getCareRecipients,
  RELATIONSHIP_LABELS,
  type CareRecipient,
} from "./services/clientApi";

type IconName =
  | "heart"
  | "arrow"
  | "phone"
  | "whatsapp"
  | "check"
  | "shield"
  | "clock"
  | "pin"
  | "user"
  | "menu"
  | "close"
  | "plus"
  | "file"
  | "info"
  | "mail"
  | "sun"
  | "moon"
  | "search";
function Icon({
  name,
  size = 20,
  className = "",
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    search: (
      <>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    moon: <path d="M20.8 13a9 9 0 0 1-9.8-9.8A9 9 0 1 0 20.8 13Z" />,
    heart: (
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
    ),
    arrow: (
      <>
        <path d="M4 12h16M14 6l6 6-6 6" />
      </>
    ),
    phone: <path d="m7 3 3 5-2.4 2.4a15 15 0 0 0 6 6L16 14l5 3-1 4C10 22 2 14 3 4l4-1Z" />,
    whatsapp: (
      <>
        <path d="M21 11.5a9 9 0 0 1-13.4 7.9L3 21l1.6-4.6A9 9 0 1 1 21 11.5Z" />
        <path d="m8 7 2 3-1 1c.8 1.7 2 2.9 3.7 3.7l1.3-1.2 3 1.5c-1 4-8.5.2-10-5C6.5 8.5 7 7.5 8 7Z" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    shield: (
      <>
        <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    plus: <path d="M12 4v16M4 12h16" />,
    file: (
      <>
        <path d="M14 3H5v18h14V8l-5-5Z" />
        <path d="M14 3v5h5M8 12h8M8 16h6" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7v.1" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 6 9 7 9-7" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Logo({ headerWordmark = false }: { headerWordmark?: boolean }) {
  return (
    <a href="#home" className="logo" aria-label="Apon Bond home">
      <span className="logo-mark">
        <Icon name="heart" size={35} />
        <span>+</span>
      </span>
      <span className={headerWordmark ? "header-logo-wordmark" : undefined}>
        Apon<span className="logo-blue">Bond</span>
        <small>HOME CARE. HEARTFELT.</small>
      </span>
    </a>
  );
}

const images = {
  hero: heroPhoto,
  nurse: nursePhoto,
  patient: patientPhoto,
  elderly: elderlyPhoto,
  baby: babyPhoto,
};

const imageMap: Record<string, string> = {
  "/images/home-care.jpg": heroPhoto,
  "/images/nursing.jpg": nursePhoto,
  "/images/patient-care.jpg": patientPhoto,
  "/images/elderly-care.jpg": elderlyPhoto,
  "/images/mother-baby.jpg": babyPhoto,
};

function resolveImage(path: string): string {
  if (!path) return images.hero;
  return imageMap[path] || path;
}

function formatPrice(amount: number, isBn?: boolean): string {
  if (typeof amount !== "number" || isNaN(amount)) return "0";
  const formatted = amount.toLocaleString("en-US");
  if (!isBn) return formatted;
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return formatted.replace(/\d/g, (d) => bnDigits[Number(d)]);
}

function formatPricingUnit(service: Service, isBn?: boolean): string {
  const primary = isBn ? service.bnPricingUnit : service.pricingUnit;
  const alternate = isBn ? service.pricingUnit : service.bnPricingUnit;
  const unit = (primary && primary.trim()) || (alternate && alternate.trim()) || "";
  if (!unit) return "";
  const cleaned = unit.replace(/^\/+/, "").trim();
  return cleaned ? `/ ${cleaned}` : "";
}
type ModalState =
  | { type: "booking"; service?: Service }
  | {
      type: "details";
      serviceId: string;
      service?: Service | null;
      loading?: boolean;
      error?: string | null;
    }
  | { type: "account"; mode: "signin" | "signup"; nurse?: boolean }
  | { type: "info"; title: string; content: string }
  | { type: "dashboard" }
  | { type: "tracking"; initialRef?: string }
  | { type: "unauthorized"; message?: string };

function Modal({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "modal-wide" : ""}`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <div className="modal-inner">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog">
          <Icon name="close" />
        </button>
        <span className="eyebrow">APON BOND · CARE AT HOME</span>
        <h2 id="modal-title">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState("All");
  const [showAll, setShowAll] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<"verifying" | "authenticated" | "unauthenticated">(() => {
    try {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
      return token ? "verifying" : "unauthenticated";
    } catch {
      return "unauthenticated";
    }
  });
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
      if (!token) return null;
      const saved = localStorage.getItem("apon-bond-user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const { blobUrl: navAvatarBlobUrl } = useAuthenticatedAvatar(currentUser?.profilePictureUrl);

  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [myBookingsLoading, setMyBookingsLoading] = useState(false);
  const [myBookingsError, setMyBookingsError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [activePortal, setActivePortal] = useState<"admin" | "employee" | "nurse" | "patient" | null>(null);
  const [showNurseDirectory, setShowNurseDirectory] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [verifyIdQuery, setVerifyIdQuery] = useState("");

  // Care recipient selection state for booking modal
  const [activeRecipients, setActiveRecipients] = useState<CareRecipient[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>("");
  const [bookingPatientName, setBookingPatientName] = useState<string>("");
  const [bookingPatientPhone, setBookingPatientPhone] = useState<string>("");
  const [bookingArea, setBookingArea] = useState<string>("");

  // Helper to detect current target route from URL pathname or hash
  function getRouteFromLocation(): "admin" | "employee" | "nurse" | "patient" | "nurses" | "verify" | null {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();

    if (path === "/admin" || hash === "#/admin") return "admin";
    if (path === "/employee" || hash === "#/employee" || hash === "#/staff") return "employee";
    if (path === "/nurse" || hash === "#/nurse") return "nurse";
    if (
      path === "/patient" ||
      path.startsWith("/patient/") ||
      hash === "#/patient" ||
      hash.startsWith("#/patient/") ||
      hash === "#/dashboard"
    ) {
      return "patient";
    }
    if (path === "/nurses" || hash === "#/nurses") return "nurses";
    if (path === "/verify" || hash === "#/verify") return "verify";
    return null;
  }

  // Helper to determine initial tab for PatientPortal
  function getPatientInitialTab(): "bookings" | "care-recipients" | "profile" {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (path.includes("/recipients") || hash.includes("/recipients")) return "care-recipients";
    if (path.includes("/profile") || hash.includes("/profile")) return "profile";
    return "bookings";
  }

  // Open the public Identity Verification modal (/verify)
  function openVerification(id?: string) {
    if (id) setVerifyIdQuery(id);
    setShowVerificationModal(true);
  }

  // Close the public Identity Verification modal
  function closeVerification() {
    setShowVerificationModal(false);
    setVerifyIdQuery("");
    if (window.location.pathname === "/verify" || window.location.search.includes("id=")) {
      window.history.pushState(null, "", "/");
    }
  }

  // Open the public Nurse Directory (/nurses)
  function openNurseDirectory() {
    setActivePortal(null);
    setModal(null);
    setShowNurseDirectory(true);
    window.history.pushState(null, "", "/nurses");
  }

  // Close the public Nurse Directory and return to base site
  function closeNurseDirectory() {
    setShowNurseDirectory(false);
    const target = getRouteFromLocation();
    if (target === "nurses" || window.location.pathname === "/nurses" || window.location.hash === "#/nurses") {
      window.history.pushState(null, "", "/");
    }
  }

  // Centralized Role-Based Dashboard Dispatcher
  function openRoleDashboard(userToRoute?: AuthUser | null) {
    const user = userToRoute || currentUser;
    if (!user) {
      open({ type: "account", mode: "signin" });
      return;
    }

    setModal(null);
    setShowNurseDirectory(false);
    if (user.role === "ADMIN") {
      setActivePortal("admin");
      window.history.replaceState(null, "", "/admin");
    } else if (user.role === "EMPLOYEE") {
      setActivePortal("employee");
      window.history.replaceState(null, "", "/employee");
    } else if (user.role === "NURSE") {
      setActivePortal("nurse");
      window.history.replaceState(null, "", "/nurse");
    } else {
      // Default: PATIENT
      setActivePortal("patient");
      window.history.replaceState(null, "", "/patient");
    }
  }

  // Graceful close of any active full-page portal
  function closePortal() {
    setActivePortal(null);
    setShowNurseDirectory(false);
    const target = getRouteFromLocation();
    if (target || window.location.hash.startsWith("#/")) {
      window.history.replaceState(null, "", "/");
    }
  }

  // Graceful session sign-out handler
  function handleLogout() {
    setCurrentUser(null);
    setSessionStatus("unauthenticated");
    logoutUser();
    setModal(null);
    setActivePortal(null);
    setShowNurseDirectory(false);
    const target = getRouteFromLocation();
    if (target || window.location.hash.startsWith("#/")) {
      window.history.replaceState(null, "", "/");
    }
  }

  // Patient booking cancellation state
  const [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("Schedule changed");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = useState<string | null>(null);

  async function handleConfirmCancel() {
    if (!cancellingBooking) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      const response = await cancelPatientBooking(cancellingBooking.id, cancelReason);
      setMyBookings((prev) =>
        prev.map((b) => (b.id === cancellingBooking.id ? { ...b, status: "CANCELLED" } : b)),
      );
      setCancelSuccess(
        response.message ||
          (lang === "bn"
            ? `বুকিং ${cancellingBooking.referenceCode} সফলভাবে বাতিল করা হয়েছে।`
            : `Booking ${cancellingBooking.referenceCode} has been cancelled successfully.`),
      );
      setCancellingBooking(null);
    } catch (err: any) {
      setCancelError(
        err.message ||
          (lang === "bn"
            ? "বুকিং বাতিল করা সম্ভব হয়নি। পুনরায় চেষ্টা করুন।"
            : "Failed to cancel care booking. Please try again."),
      );
    } finally {
      setCancelLoading(false);
    }
  }

  // Guest booking tracking state
  const [trackRefInput, setTrackRefInput] = useState("");
  const [trackedBooking, setTrackedBooking] = useState<TrackedBooking | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [copiedTrackRef, setCopiedTrackRef] = useState(false);

  async function handleTrackBooking(e?: React.FormEvent, directCode?: string) {
    if (e) e.preventDefault();
    const cleanRef = (directCode || trackRefInput).trim().toUpperCase();
    if (!cleanRef) {
      setTrackError(t("Please enter a valid reference code.", "অনুগ্রহ করে একটি সঠিক রেফারেন্স কোড দিন।"));
      return;
    }
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await trackBooking(cleanRef);
      setTrackedBooking(res);
      setTrackRefInput(cleanRef);
    } catch (err: any) {
      setTrackedBooking(null);
      setTrackError(
        err.message ||
          t(
            "Booking reference not found. Please verify the code and try again.",
            "বুকিং রেফারেন্স পাওয়া যায়নি। কোডটি পরীক্ষা করে পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setTrackLoading(false);
    }
  }

  function loadMyBookings() {
    setMyBookingsLoading(true);
    setMyBookingsError(null);
    getMyBookings()
      .then((data) => {
        setMyBookings(data);
      })
      .catch((err: any) => {
        setMyBookingsError(
          err.message ||
            (lang === "bn"
              ? "আপনার বুকিং ইতিহাস লোড করা যায়নি। পুনরায় চেষ্টা করুন।"
              : "Unable to load your booking history. Please try again."),
        );
      })
      .finally(() => {
        setMyBookingsLoading(false);
      });
  }

  const carousel = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  function loadCategories() {
    setCategoriesLoading(true);
    setCategoriesError(null);
    fetchCategories()
      .then((cats) => {
        setCategories(cats);
      })
      .catch((err: any) => {
        setCategoriesError(
          err.message ||
            (lang === "bn"
              ? "সেবার বিভাগ লোড করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।"
              : "Failed to load care categories. Please try again."),
        );
      })
      .finally(() => {
        setCategoriesLoading(false);
      });
  }

  function loadServices() {
    setServicesLoading(true);
    setServicesError(null);
    fetchServices()
      .then((srvs) => {
        setServices(srvs);
      })
      .catch((err: any) => {
        setServicesError(
          err.message ||
            (lang === "bn"
              ? "সেবার তালিকা লোড করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।"
              : "Failed to load care services. Please try again."),
        );
      })
      .finally(() => {
        setServicesLoading(false);
      });
  }

  useEffect(() => {
    loadCategories();
    loadServices();
  }, []);

  // Validate existing session on application reload through /api/auth/me instead of blindly trusting localStorage
  useEffect(() => {
    let mounted = true;
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("apon-bond-token") : null;
    if (!token) {
      if (currentUser) {
        setCurrentUser(null);
        logoutUser();
      }
      setSessionStatus("unauthenticated");
      return;
    }

    setSessionStatus("verifying");
    getMe()
      .then((user) => {
        if (mounted) {
          setCurrentUser(user);
          setSessionStatus("authenticated");
          try {
            localStorage.setItem("apon-bond-user", JSON.stringify(user));
          } catch {}
        }
      })
      .catch(() => {
        // If token expired, invalid, or user was deleted, clear session gracefully
        if (mounted) {
          setCurrentUser(null);
          setSessionStatus("unauthenticated");
          logoutUser();
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Role-based Direct URL & Route Synchronization
  useEffect(() => {
    const handleRouteSync = () => {
      const targetRoute = getRouteFromLocation();
      if (!targetRoute) {
        setShowNurseDirectory(false);
        if (window.location.pathname === "/" && !window.location.hash.startsWith("#/")) {
          setActivePortal(null);
        }
        return;
      }

      if (targetRoute === "nurses") {
        setModal(null);
        setActivePortal(null);
        setShowNurseDirectory(true);
        return;
      }

      const searchParams = new URLSearchParams(window.location.search);
      const urlId = searchParams.get("id") || searchParams.get("verify");
      if (urlId || targetRoute === "verify") {
        setModal(null);
        openVerification(urlId || undefined);
        return;
      }

      setShowNurseDirectory(false);

      if (!currentUser) {
        if (sessionStatus === "unauthenticated") {
          open({
            type: "account",
            mode: "signin",
          });
        }
        return;
      }

      if (targetRoute === "admin") {
        if (currentUser.role === "ADMIN") {
          setModal(null);
          setActivePortal("admin");
        } else if (currentUser.role === "EMPLOYEE") {
          setModal(null);
          setActivePortal("employee");
          window.history.replaceState(null, "", "/employee");
        } else {
          setActivePortal(null);
          open({
            type: "unauthorized",
            message: t(
              "Access Denied: Administrative privileges are required to access this portal.",
              "অননুমোদিত প্রবেশ: এই পোর্টাল ব্যবহারের জন্য প্রশাসনিক অনুমতি প্রয়োজন।",
            ),
          });
        }
      } else if (targetRoute === "employee") {
        if (currentUser.role === "EMPLOYEE" || currentUser.role === "ADMIN") {
          setModal(null);
          setActivePortal("employee");
        } else {
          setActivePortal(null);
          open({
            type: "unauthorized",
            message: t(
              "Access Denied: Staff or administrative privileges are required to access this portal.",
              "অননুমোদিত প্রবেশ: কর্মী বা প্রশাসনিক অনুমতি প্রয়োজন।",
            ),
          });
        }
      } else if (targetRoute === "nurse") {
        if (currentUser.role === "NURSE" || currentUser.role === "ADMIN") {
          setModal(null);
          setActivePortal("nurse");
        } else {
          setActivePortal(null);
          open({
            type: "unauthorized",
            message: t(
              "Access Denied: Nurse credentials are required to view the clinical care schedule.",
              "অননুমোদিত প্রবেশ: নার্স ক্লিনিক্যাল শিডিউল দেখার জন্য নার্স অ্যাকাউন্ট প্রয়োজন।",
            ),
          });
        }
      } else if (targetRoute === "patient") {
        setModal(null);
        setActivePortal("patient");
      }
    };

    handleRouteSync();
    window.addEventListener("popstate", handleRouteSync);
    window.addEventListener("hashchange", handleRouteSync);
    return () => {
      window.removeEventListener("popstate", handleRouteSync);
      window.removeEventListener("hashchange", handleRouteSync);
    };
  }, [currentUser, sessionStatus]);

  // Guard: If any user triggers modal.type === "dashboard", route to full-page portal immediately
  useEffect(() => {
    if (modal?.type === "dashboard" && currentUser) {
      setModal(null);
      openRoleDashboard(currentUser);
    }
  }, [modal, currentUser]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0b1424" : "#F0F9FF");
    try {
      localStorage.setItem("apon-bond-theme", theme);
    } catch {
      // Theme switching still works when browser storage is unavailable.
    }
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const interval = window.setInterval(() => {
      const el = carousel.current;
      if (!el || paused.current || reduced.matches || document.hidden) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 5;
      el.scrollTo({
        left: atEnd ? 0 : el.scrollLeft + (el.firstElementChild?.clientWidth ?? 280) + 22,
        behavior: "smooth",
      });
    }, 5500);
    return () => clearInterval(interval);
  }, []);

  const detailsRequestIdRef = useRef(0);

  function handleFetchDetailsService(serviceId: string, initialService?: Service) {
    const requestId = ++detailsRequestIdRef.current;
    setModal({
      type: "details",
      serviceId,
      service: initialService || null,
      loading: true,
      error: null,
    });

    fetchServiceById(serviceId)
      .then((srv) => {
        if (detailsRequestIdRef.current !== requestId) return;
        if (!srv || srv.isActive === false) {
          setModal({
            type: "details",
            serviceId,
            service: null,
            loading: false,
            error:
              lang === "bn"
                ? "এই সেবাটি পাওয়া যায়নি বা বর্তমানে অনুপলব্ধ রয়েছে।"
                : "This service was not found or is currently unavailable.",
          });
          return;
        }
        setModal({
          type: "details",
          serviceId,
          service: srv,
          loading: false,
          error: null,
        });
      })
      .catch((err: any) => {
        if (detailsRequestIdRef.current !== requestId) return;
        setModal({
          type: "details",
          serviceId,
          service: null,
          loading: false,
          error:
            err.message ||
            (lang === "bn"
              ? "সেবার বিবরণ লোড করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।"
              : "Failed to load service details. Please try again."),
        });
      });
  }

  function open(value: ModalState) {
    setSubmitted(false);
    setBookingError(null);
    setAuthError(null);
    setConfirmedBooking(null);
    setCancellingBooking(null);
    setCancelError(null);
    setCancelSuccess(null);
    if (value.type === "tracking") {
      setTrackError(null);
      if (value.initialRef) {
        setTrackRefInput(value.initialRef);
        handleTrackBooking(undefined, value.initialRef);
      }
    }
    if (value.type === "booking") {
      setSelectedRecipientId("");
      setBookingPatientName(currentUser ? currentUser.fullName : "");
      setBookingPatientPhone(currentUser ? currentUser.phone : "");
      setBookingArea("");
      if (currentUser && currentUser.role === "PATIENT") {
        getCareRecipients(false)
          .then((recs) => setActiveRecipients(recs))
          .catch(() => setActiveRecipients([]));
      } else {
        setActiveRecipients([]);
      }
    }
    if (value.type === "details") {
      setMenu(false);
      handleFetchDetailsService(value.serviceId, value.service || undefined);
      return;
    }
    setModal(value);
    setMenu(false);
    if (value.type === "dashboard") {
      loadMyBookings();
    }
  }

  async function handleBookingSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBookingLoading(true);
    setBookingError(null);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const selectedServiceVal = (formData.get("service") as string)?.trim() || "";

    const modalBookingService = modal && modal.type === "booking" ? modal.service : undefined;
    const selectedServiceObj =
      services.find((s) => s.id === selectedServiceVal) ||
      (modalBookingService && modalBookingService.id === selectedServiceVal ? modalBookingService : undefined) ||
      services.find((s) => s.title === selectedServiceVal);

    const serviceId = selectedServiceObj?.id || (selectedServiceVal ? selectedServiceVal : null);
    const serviceTitle = selectedServiceObj?.title || selectedServiceVal;

    const preferredDate = (formData.get("date") as string)?.trim() || "";
    const area = bookingArea.trim() || (formData.get("area") as string)?.trim() || "";

    const careRecipientId =
      currentUser && currentUser.role === "PATIENT" && selectedRecipientId
        ? selectedRecipientId
        : null;

    const patientName = bookingPatientName.trim() || (formData.get("name") as string)?.trim() || "";
    const patientPhone = bookingPatientPhone.trim() || (formData.get("phone") as string)?.trim() || "";

    try {
      // Identity is derived from session; body userId is never sent as trusted ownership claim
      const response = await submitBooking({
        careRecipientId,
        patientName: patientName || undefined,
        patientPhone: patientPhone || undefined,
        serviceId,
        serviceTitle,
        preferredDate,
        area,
      });
      setConfirmedBooking(response.booking);
      if (currentUser) {
        setMyBookings((prev) => [response.booking, ...prev]);
      }
      setSubmitted(true);
    } catch (err: any) {
      setBookingError(
        err.message ||
          t(
            "Failed to submit care request. Please verify your phone number and details.",
            "সেবার অনুরোধ পাঠানো যায়নি। আপনার ফোন নম্বর ও তথ্য পুনরায় যাচাই করুন।",
          ),
      );
    } finally {
      setBookingLoading(false);
    }
  }

  async function handleAuthSubmit(
    e: React.FormEvent<HTMLFormElement>,
    mode: "signin" | "signup",
    isNurse?: boolean,
  ) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    const form = e.currentTarget;
    const formData = new FormData(form);

    try {
      if (mode === "signup") {
        const phone = (formData.get("phone") as string)?.trim() || "";
        const email = (formData.get("email") as string)?.trim() || undefined;
        const password = (formData.get("password") as string)?.trim() || "";
        const fullName = (formData.get("name") as string)?.trim() || "";

        // Client-side dynamic validation
        const bdRegex = /^(?:\+?880|0)1[3-9]\d{8}$/;
        if (!bdRegex.test(phone.replace(/[\s-]/g, ""))) {
          setAuthError(
            t(
              "Enter a valid Bangladesh mobile number (e.g. 01712345678).",
              "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (যেমন: 01712345678)।",
            ),
          );
          return;
        }

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setAuthError(
            t(
              "Enter a valid email address (e.g. user@gmail.com).",
              "সঠিক ইমেল ঠিকানা লিখুন (যেমন: user@gmail.com)।",
            ),
          );
          return;
        }

        const result = await registerUser({
          fullName: fullName || (isNurse ? "Healthcare Professional" : "Care Recipient"),
          phone,
          email,
          password,
          role: isNurse ? "NURSE" : "PATIENT",
        });
        setCurrentUser(result.user);
        setSessionStatus("authenticated");
        try {
          localStorage.setItem("apon-bond-user", JSON.stringify(result.user));
          localStorage.setItem("apon-bond-token", result.token);
        } catch {}

        if (isNurse) {
          setModal(null);
          openRoleDashboard(result.user);
        } else {
          setSubmitted(true);
        }
      } else {
        const identifier =
          ((formData.get("identifier") as string) || (formData.get("phone") as string))?.trim() || "";
        const password = (formData.get("password") as string)?.trim() || "";

        if (!identifier) {
          setAuthError(
            t(
              "Phone number or email address is required.",
              "ফোন নম্বর বা ইমেল ঠিকানা আবশ্যক।",
            ),
          );
          return;
        }

        // Dynamic validation: email vs phone
        if (identifier.includes("@")) {
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(identifier)) {
            setAuthError(
              t(
                "Enter a valid email address (e.g. user@gmail.com).",
                "সঠিক ইমেল ঠিকানা লিখুন (যেমন: user@gmail.com)।",
              ),
            );
            return;
          }
        } else {
          const bdRegex = /^(?:\+?880|0)1[3-9]\d{8}$/;
          if (!bdRegex.test(identifier.replace(/[\s-]/g, ""))) {
            setAuthError(
              t(
                "Enter a valid Bangladesh mobile number (e.g. 01712345678) or email.",
                "সঠিক বাংলাদেশি মোবাইল নম্বর (যেমন: 01712345678) বা ইমেল লিখুন।",
              ),
            );
            return;
          }
        }

        const result = await loginUser({ identifier, password });
        setCurrentUser(result.user);
        setSessionStatus("authenticated");
        try {
          localStorage.setItem("apon-bond-user", JSON.stringify(result.user));
          localStorage.setItem("apon-bond-token", result.token);
        } catch {}

        // Immediate Role-Based Dashboard Dispatch
        openRoleDashboard(result.user);
      }
    } catch (err: any) {
      setAuthError(
        err.message ||
          t(
            "Authentication failed. Please verify your credentials.",
            "প্রবেশ ব্যর্থ হয়েছে। সঠিক তথ্য প্রদান করুন।",
          ),
      );
    } finally {
      setAuthLoading(false);
    }
  }
  function chooseCategory(category: string) {
    setFilter(category);
    setShowAll(true);
    document.getElementById("services")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function slide(direction: number) {
    const el = carousel.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 5;
    el.scrollTo({
      left:
        direction > 0 && atEnd
          ? 0
          : direction < 0 && el.scrollLeft < 5
            ? el.scrollWidth
            : el.scrollLeft + direction * ((el.firstElementChild?.clientWidth ?? 280) + 22),
      behavior: "smooth",
    });
  }
  const info = (title: string, content: string) => open({ type: "info", title, content });
  const nav = [
    { label: t("Home", "হোম"), href: "#home" },
    { label: t("About", "আমাদের সম্পর্কে"), href: "#about" },
    {
      label: t("Track Booking", "বুকিং ট্র্যাকিং"),
      action: () => {
        setTrackRefInput("");
        setTrackedBooking(null);
        setTrackError(null);
        open({ type: "tracking" });
      },
    },
    ...(currentUser
      ? [
          {
            label:
              currentUser.role === "ADMIN"
                ? t("Admin Portal", "অ্যাডমিন পোর্টাল")
                : currentUser.role === "EMPLOYEE"
                  ? t("Staff Portal", "কর্মী পোর্টাল")
                  : currentUser.role === "NURSE"
                    ? t("Nurse Portal", "নার্স পোর্টাল")
                    : t("Client Portal", "ক্লায়েন্ট পোর্টাল"),
            action: () => openRoleDashboard(currentUser),
          },
        ]
      : []),
    {
      label: t("Offers", "অফার"),
      action: () =>
        info(
          t("Care made more accessible", "সবার জন্য সহজ সেবা"),
          t(
            "Explore our service cards for indicative starting prices. Final pricing depends on your care needs, location, and shift. No promotional offers are currently listed in this preview.",
            "সেবার প্রাথমিক মূল্য কার্ডে দেখুন। চূড়ান্ত মূল্য নির্ভর করবে সেবার ধরন, স্থান ও শিফটের ওপর। এই প্রিভিউতে বর্তমানে কোনো বিশেষ অফার নেই।",
          ),
        ),
    },
    {
      label: t("Nurse", "নার্স"),
      action: () => openNurseDirectory(),
    },
    {
      label: t("Verify ID", "আইডি যাচাই"),
      action: () => openVerification(),
    },
    { label: t("Service Category", "সেবার বিভাগ"), href: "#categories" },
    { label: t("Package Price", "প্যাকেজ মূল্য"), href: "#services" },
    { label: t("Contact", "যোগাযোগ"), href: "#contact" },
  ];
  const filteredServices =
    filter === "All"
      ? services.slice(0, showAll ? services.length : 3)
      : services.filter((s) => s.category === filter);
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header id="home">
        <div className="utility-bar">
          <div className="container utility-inner">
            <span>
              <Icon name="heart" size={14} />
              {t("A little care. A world of difference.", "একটু যত্নে, অনেকটা ভালো থাকা।")}
            </span>
            <div className="utility-actions">
              <button
                className="theme-switch"
                role="switch"
                aria-checked={theme === "dark"}
                aria-label={t("Dark mode", "ডার্ক মোড")}
                title={
                  theme === "light"
                    ? t("Switch to dark mode", "ডার্ক মোড চালু করুন")
                    : t("Switch to light mode", "লাইট মোড চালু করুন")
                }
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              >
                <span className={theme === "light" ? "theme-option selected" : "theme-option"}>
                  <Icon name="sun" size={16} />
                </span>
                <span className={theme === "dark" ? "theme-option selected" : "theme-option"}>
                  <Icon name="moon" size={16} />
                </span>
              </button>
              <div className="language-switch" aria-label="Choose language">
                <button aria-pressed={!bn} onClick={() => setLang("en")}>
                  EN
                </button>
                <span>/</span>
                <button aria-pressed={bn} onClick={() => setLang("bn")}>
                  বাংলা
                </button>
              </div>
              <span className="utility-divider" />
              <button
                className="login-link"
                onClick={() => {
                  setTrackRefInput("");
                  setTrackedBooking(null);
                  setTrackError(null);
                  open({ type: "tracking" });
                }}
                title={t("Track your healthcare booking", "বুকিং ট্র্যাক করুন")}
                style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
              >
                <Icon name="search" size={13} />
                <span>{t("Track Booking", "বুকিং ট্র্যাকিং")}</span>
              </button>
              <span className="utility-divider" />
              {currentUser ? (
                <div className="header-user-group">
                  <button
                    className="header-portal-btn"
                    onClick={() => openRoleDashboard(currentUser)}
                    style={{
                      background:
                        currentUser.role === "ADMIN"
                          ? "#0D9488"
                          : currentUser.role === "EMPLOYEE"
                            ? "#0284C7"
                            : currentUser.role === "NURSE"
                              ? "#16A34A"
                              : "#4F46E5",
                    }}
                    title={
                      currentUser.role === "ADMIN"
                        ? t("Open Admin Management Portal", "অ্যাডমিন পোর্টাল খুলুন")
                        : currentUser.role === "EMPLOYEE"
                          ? t("Open Staff Operations Portal", "কর্মী পোর্টাল খুলুন")
                          : currentUser.role === "NURSE"
                            ? t("Open Nurse Portal", "নার্স পোর্টাল খুলুন")
                            : t("Open Client Portal", "ক্লায়েন্ট পোর্টাল খুলুন")
                    }
                  >
                    <span>
                      {navAvatarBlobUrl ? (
                        <img
                          src={navAvatarBlobUrl}
                          alt=""
                          style={{ width: "16px", height: "16px", borderRadius: "50%", objectFit: "cover", verticalAlign: "middle" }}
                        />
                      ) : currentUser.role === "ADMIN" ? (
                        "🛡️"
                      ) : currentUser.role === "EMPLOYEE" ? (
                        "💼"
                      ) : currentUser.role === "NURSE" ? (
                        "🩺"
                      ) : (
                        "👤"
                      )}
                    </span>
                    <span>
                      {currentUser.role === "ADMIN"
                        ? t("Admin Portal", "অ্যাডমিন")
                        : currentUser.role === "EMPLOYEE"
                          ? t("Staff Portal", "কর্মী পোর্টাল")
                          : currentUser.role === "NURSE"
                            ? t("Nurse Portal", "নার্স পোর্টাল")
                            : t("Client Portal", "ক্লায়েন্ট পোর্টাল")}
                    </span>
                  </button>
                  <button
                    className="header-user-btn"
                    onClick={() => openRoleDashboard(currentUser)}
                    title={
                      currentUser.role === "ADMIN"
                        ? t("Open Admin Management Dashboard", "অ্যাডমিন ম্যানেজমেন্ট পোর্টাল খুলুন")
                        : currentUser.role === "EMPLOYEE"
                          ? t("Open Staff Operations Dashboard", "কর্মী পোর্টাল খুলুন")
                          : currentUser.role === "NURSE"
                            ? t("Open Nurse Care Dashboard", "নার্স ড্যাশবোর্ড দেখুন")
                            : t("Open Client Portal", "ক্লায়েন্ট পোর্টাল দেখুন")
                    }
                  >
                    <Icon name="user" size={14} />
                    <span className="header-user-name">{currentUser.fullName.split(" ")[0]}</span>
                    <span
                      className="header-role-badge"
                      style={{
                        background:
                          currentUser.role === "ADMIN"
                            ? "#ccfbf1"
                            : currentUser.role === "EMPLOYEE"
                              ? "#e0f2fe"
                              : currentUser.role === "NURSE"
                                ? "#dcfce7"
                                : "#e0e7ff",
                        color:
                          currentUser.role === "ADMIN"
                            ? "#0f766e"
                            : currentUser.role === "EMPLOYEE"
                              ? "#0369a1"
                              : currentUser.role === "NURSE"
                                ? "#15803d"
                                : "#4338ca",
                      }}
                    >
                      {currentUser.role === "PATIENT" ? "CLIENT" : currentUser.role}
                    </span>
                  </button>
                  <button
                    className="header-signout-btn"
                    onClick={() => {
                      if (
                        confirm(
                          t(
                            `Signed in as ${currentUser.fullName} (${currentUser.role === "PATIENT" ? "Client" : currentUser.role}). Sign out?`,
                            `${currentUser.fullName} (${currentUser.role === "PATIENT" ? "ক্লায়েন্ট" : currentUser.role}) হিসেবে লগইন আছেন। লগআউট করতে চান?`,
                          ),
                        )
                      ) {
                        handleLogout();
                      }
                    }}
                    title={t("Sign out", "লগআউট")}
                  >
                    {t("Sign out", "লগআউট")}
                  </button>
                </div>
              ) : (
                <button
                  className="login-link"
                  onClick={() => open({ type: "account", mode: "signin" })}
                  title={t("Login / Register", "লগইন / রেজিস্টার")}
                >
                  <Icon name="user" size={14} />
                  <span>{t("Login / Register", "লগইন / রেজিস্টার")}</span>
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="container navigation">
          <Logo headerWordmark />
          <nav className="desktop-nav" aria-label="Main navigation">
            {nav.map((item, i) =>
              item.href ? (
                <a key={i} href={item.href} className={i === 0 ? "active" : ""}>
                  {item.label}
                </a>
              ) : (
                <button key={i} onClick={item.action}>
                  {item.label}
                </button>
              ),
            )}
          </nav>
          <div className="header-contact">
            <button
              className="button whatsapp-button"
              aria-label="Contact on WhatsApp"
              onClick={() =>
                info(
                  "WhatsApp",
                  t(
                    "Chat with our care team on WhatsApp. A verified company WhatsApp number is needed to enable this contact link before launch.",
                    "হোয়াটসঅ্যাপে আমাদের কেয়ার টিমের সঙ্গে কথা বলুন। এই লিঙ্ক চালু করতে প্রতিষ্ঠানের যাচাইকৃত নম্বর প্রয়োজন।",
                  ),
                )
              }
            >
              <Icon name="whatsapp" size={19} />
              <span>WhatsApp</span>
            </button>
          </div>
          <button
            className="icon-button mobile-toggle"
            aria-label={menu ? "Close menu" : "Open menu"}
            aria-expanded={menu}
            aria-controls="mobile-nav"
            onClick={() => setMenu(!menu)}
          >
            <Icon name={menu ? "close" : "menu"} size={25} />
          </button>
        </div>
        {menu && (
          <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation">
            {nav.map((item, i) =>
              item.href ? (
                <a key={i} href={item.href} onClick={() => setMenu(false)}>
                  {item.label}
                </a>
              ) : (
                <button key={i} onClick={item.action}>
                  {item.label}
                </button>
              ),
            )}
            <button onClick={() => open({ type: "booking" })}>
              {t("Book a Service", "সেবা বুক করুন")}
              <Icon name="arrow" size={16} />
            </button>
          </nav>
        )}
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero-grid">
            <div className="hero-visual">
              <div className="hero-photo-wrap">
                <img
                  className="hero-photo"
                  src={images.hero}
                  alt="A female care professional sharing a warm moment with an elderly patient"
                  fetchPriority="high"
                />
                <div className="photo-label">
                  <span className="live-dot" />
                  {t("Compassion in every moment", "প্রতিটি মুহূর্তে আন্তরিকতা")}
                </div>
              </div>
              <div className="care-badge">
                <span className="badge-icon">
                  <Icon name="shield" size={26} />
                </span>
                <div>
                  <strong>{t("Professional care.", "পেশাদার সেবা।")}</strong>
                  <span>{t("A personal touch.", "আপনজনের ছোঁয়া।")}</span>
                </div>
                <span className="badge-check">
                  <Icon name="check" size={12} />
                </span>
              </div>
              <span className="visual-cross cross-one">+</span>
              <span className="visual-cross cross-two">+</span>
              <div className="dot-pattern" />
            </div>
            <div className="hero-content">
              <span className="eyebrow">
                <span className="small-line" />
                {t("YOUR FAMILY. OUR PRIORITY.", "আপনার পরিবার। আমাদের অগ্রাধিকার।")}
              </span>
              <h1 id="hero-title">
                {t("Care That Feels", "যে যত্নে পাবেন")}
                <br />
                {t("Like", "পরিবারের")}{" "}
                <span>
                  {t("Family.", "ভালোবাসা।")}
                  <svg
                    className="headline-underline"
                    viewBox="0 0 200 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 9Q95-4 197 5"
                      stroke="#7dd3fc"
                      strokeWidth="5"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <h2>
                {t(
                  "Professional Home Nursing & Caregiving Services for Your Loved Ones.",
                  "আপনার প্রিয়জনের জন্য পেশাদার হোম নার্সিং ও কেয়ারগিভিং সেবা।",
                )}
              </h2>
              <p>
                {t(
                  "Because home is where healing begins. We bring skilled hands and caring hearts to your doorstep, so your family feels safe, supported, and truly at home.",
                  "কারণ সুস্থতার শুরু নিজের ঘর থেকেই। দক্ষ হাত ও মমতাময় মন নিয়ে আমরা আপনার পাশে—যেন আপনার পরিবার থাকে নিরাপদ, নিশ্চিন্ত ও আপনজনের যত্নে।",
                )}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
                <button
                  className="button button-primary hero-cta"
                  onClick={() => open({ type: "booking" })}
                >
                  {t("Book a Service", "সেবা বুক করুন")}
                  <Icon name="arrow" size={19} />
                </button>
                <button
                  className="button button-outline"
                  onClick={() => {
                    setTrackRefInput("");
                    setTrackedBooking(null);
                    setTrackError(null);
                    open({ type: "tracking" });
                  }}
                  style={{
                    minHeight: "48px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    fontWeight: 700,
                    fontSize: "14px",
                    padding: "0 20px",
                    borderRadius: "8px",
                    background: "var(--surface)",
                    borderColor: "var(--accent)",
                    color: "var(--accent)",
                  }}
                  title={t("Track your healthcare booking", "বুকিং ট্র্যাক করুন")}
                >
                  <Icon name="search" size={16} />
                  <span>{t("Track Booking", "বুকিং ট্র্যাকিং")}</span>
                </button>
              </div>
              <div className="hero-assurances">
                <span>
                  <Icon name="shield" size={16} />
                  {t("Qualified caregivers", "দক্ষ কেয়ারগিভার")}
                </span>
                <span>
                  <Icon name="clock" size={16} />
                  {t("Care around the clock", "দিনরাত যত্ন")}
                </span>
              </div>
              <div className="nurse-invite">
                <span className="nurse-icon">
                  <Icon name="plus" size={21} />
                </span>
                <div>
                  <strong>{t("Become a Nurse", "নার্স হিসেবে যোগ দিন")}</strong>
                  <p>{t("Turn your compassion into a calling.", "মমতাকে পেশায় রূপ দিন।")}</p>
                </div>
                <div className="nurse-actions">
                  <button onClick={() => open({ type: "account", mode: "signin", nurse: true })}>
                    {t("Sign In", "সাইন ইন")}
                  </button>
                  <span>/</span>
                  <button onClick={() => open({ type: "account", mode: "signup", nurse: true })}>
                    {t("Sign Up", "সাইন আপ")}
                    <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="categories"
          className="categories section-space"
          aria-labelledby="categories-title"
        >
          <div className="container">
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  {t("CARE FOR EVERY CHAPTER", "জীবনের প্রতিটি অধ্যায়ে যত্ন")}
                </span>
                <h2 id="categories-title">
                  {t("The right care, right at home.", "সঠিক যত্ন, নিজের ঘরেই।")}
                </h2>
                <p>
                  {t(
                    "Thoughtfully designed services for every member of your family.",
                    "আপনার পরিবারের প্রতিটি সদস্যের জন্য যত্নের সেবা।",
                  )}
                </p>
              </div>
              <div className="carousel-arrows">
                <button
                  className="icon-button"
                  aria-label="Previous care categories"
                  onClick={() => slide(-1)}
                >
                  <Icon name="arrow" className="rotate-arrow" />
                </button>
                <button
                  className="icon-button next-arrow"
                  aria-label="Next care categories"
                  onClick={() => slide(1)}
                >
                  <Icon name="arrow" />
                </button>
              </div>
            </div>
            {categoriesLoading ? (
              <div className="category-carousel" ref={carousel} aria-label="Loading care categories">
                {[1, 2, 3, 4].map((i) => (
                  <div className="category-card animate-pulse" aria-hidden="true" key={`cat-skel-${i}`}>
                    <div className="category-image" style={{ background: "var(--tint-strong, #e2e8f0)" }} />
                    <div className="category-copy">
                      <div
                        style={{
                          height: "14px",
                          width: "70%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                          marginBottom: "12px",
                        }}
                      />
                      <div
                        style={{
                          height: "10px",
                          width: "40%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : categoriesError ? (
              <div
                style={{
                  padding: "32px 24px",
                  background: "var(--glass, #ffffff)",
                  border: "1px solid var(--border, #e2e8f0)",
                  borderRadius: "12px",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "12px",
                  margin: "16px 0",
                }}
              >
                <div style={{ color: "#ef4444", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Icon name="info" size={20} />
                  <span style={{ fontWeight: 600, fontSize: "14px" }}>{categoriesError}</span>
                </div>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={loadCategories}
                  style={{ minHeight: "36px", padding: "6px 16px", fontSize: "13px" }}
                >
                  {t("Retry Loading Categories", "পুনরায় চেষ্টা করুন")}
                </button>
              </div>
            ) : categories.length === 0 ? (
              <div
                style={{
                  padding: "32px 24px",
                  background: "var(--glass, #ffffff)",
                  border: "1px dashed var(--border, #cbd5e1)",
                  borderRadius: "12px",
                  textAlign: "center",
                  color: "var(--text-subtle, #64748b)",
                  fontSize: "14px",
                  margin: "16px 0",
                }}
              >
                <p>{t("No care categories are available at this time.", "এই মুহূর্তে কোনো সেবার বিভাগ উপলব্ধ নেই।")}</p>
              </div>
            ) : (
              <div
                className="category-carousel"
                ref={carousel}
                onMouseEnter={() => {
                  paused.current = true;
                }}
                onMouseLeave={() => {
                  paused.current = false;
                }}
                onTouchStart={() => {
                  paused.current = true;
                }}
                onTouchEnd={() => {
                  paused.current = false;
                }}
                onFocusCapture={() => {
                  paused.current = true;
                }}
                onBlurCapture={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) paused.current = false;
                }}
                aria-label="Care categories"
              >
                {categories.map((category) => (
                  <button
                    className="category-card"
                    key={category.id || category.name}
                    onClick={() => chooseCategory(category.name)}
                  >
                    <div className="category-image">
                      <img src={resolveImage(category.image)} alt="" loading="lazy" />
                      <span className="category-icon">
                        <Icon name={(category.icon as IconName) || "heart"} size={20} />
                      </span>
                    </div>
                    <div className="category-copy">
                      <h3>{bn ? category.bn || category.bnName : category.name}</h3>
                      <span>
                        {t("View Services", "সেবাগুলো দেখুন")}
                        <Icon name="arrow" size={16} />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section id="services" className="services section-space" aria-labelledby="services-title">
          <div className="container">
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  {t("EXPERT HANDS. CARING HEARTS.", "দক্ষ হাতে। মমতার সাথে।")}
                </span>
                <h2 id="services-title">{t("Our Services", "আমাদের সেবা")}</h2>
                <p>
                  {t(
                    "Professional support. Personal attention. Peace of mind.",
                    "পেশাদার সহায়তা। ব্যক্তিগত যত্ন। মনের প্রশান্তি।",
                  )}
                </p>
              </div>
              <button
                className="text-button all-services"
                onClick={() => {
                  setFilter("All");
                  setShowAll(!showAll || filter !== "All");
                }}
              >
                {showAll && filter === "All"
                  ? t("Show featured services", "নির্বাচিত সেবা দেখুন")
                  : t("Explore all services", "সব সেবা দেখুন")}
                <Icon name="arrow" size={18} />
              </button>
            </div>
            {filter !== "All" && (
              <div className="active-filter">
                <span>{bn ? categories.find((c) => c.name === filter)?.bn : filter}</span>
                <button onClick={() => setFilter("All")} aria-label="Clear category filter">
                  <Icon name="close" size={15} />
                </button>
              </div>
            )}
            <div className="services-grid">
              {servicesLoading ? (
                [1, 2, 3].map((i) => (
                  <article className="service-card animate-pulse" aria-hidden="true" key={`srv-skel-${i}`}>
                    <div className="service-image" style={{ background: "var(--tint-strong, #e2e8f0)" }} />
                    <div className="service-body">
                      <div
                        style={{
                          height: "12px",
                          width: "35%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                          marginBottom: "10px",
                        }}
                      />
                      <div
                        style={{
                          height: "18px",
                          width: "75%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                          marginBottom: "10px",
                        }}
                      />
                      <div
                        style={{
                          height: "12px",
                          width: "90%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                          marginBottom: "16px",
                        }}
                      />
                      <div
                        style={{
                          height: "24px",
                          width: "50%",
                          background: "var(--border, #cbd5e1)",
                          borderRadius: "4px",
                          marginBottom: "16px",
                        }}
                      />
                      <div style={{ display: "flex", gap: "10px" }}>
                        <div
                          style={{
                            height: "36px",
                            flex: 1,
                            background: "var(--border, #cbd5e1)",
                            borderRadius: "6px",
                          }}
                        />
                        <div
                          style={{
                            height: "36px",
                            flex: 1,
                            background: "var(--border, #cbd5e1)",
                            borderRadius: "6px",
                          }}
                        />
                      </div>
                    </div>
                  </article>
                ))
              ) : servicesError ? (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "40px 24px",
                    background: "var(--glass, #ffffff)",
                    border: "1px solid var(--border, #e2e8f0)",
                    borderRadius: "12px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <div style={{ color: "#ef4444", display: "flex", alignItems: "center", gap: "8px" }}>
                    <Icon name="info" size={22} />
                    <span style={{ fontWeight: 600, fontSize: "15px" }}>{servicesError}</span>
                  </div>
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={loadServices}
                    style={{ minHeight: "38px", padding: "8px 20px", fontSize: "13px" }}
                  >
                    {t("Retry Loading Services", "সেবা পুনরায় লোড করুন")}
                    <Icon name="arrow" size={16} />
                  </button>
                </div>
              ) : services.length === 0 ? (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "40px 24px",
                    background: "var(--glass, #ffffff)",
                    border: "1px dashed var(--border, #cbd5e1)",
                    borderRadius: "12px",
                    textAlign: "center",
                    color: "var(--text-subtle, #64748b)",
                    fontSize: "15px",
                  }}
                >
                  <div style={{ margin: "0 auto 12px", opacity: 0.6 }}>
                    <Icon name="info" size={24} />
                  </div>
                  <p style={{ fontWeight: 600, color: "var(--text-main, #0f172a)", marginBottom: "4px" }}>
                    {t("No Care Services Available", "কোনো সেবা উপলব্ধ নেই")}
                  </p>
                  <p style={{ fontSize: "13px" }}>
                    {t(
                      "Please check back shortly as our team updates our care offerings.",
                      "আমাদের টিম সেবা হালনাগাদ করছে, অনুগ্রহ করে একটু পরে আবার দেখুন।",
                    )}
                  </p>
                </div>
              ) : filteredServices.length === 0 ? (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "40px 24px",
                    background: "var(--glass, #ffffff)",
                    border: "1px dashed var(--border, #cbd5e1)",
                    borderRadius: "12px",
                    textAlign: "center",
                    color: "var(--text-subtle, #64748b)",
                    fontSize: "15px",
                  }}
                >
                  <div style={{ margin: "0 auto 12px", opacity: 0.6 }}>
                    <Icon name="search" size={24} />
                  </div>
                  <p style={{ fontWeight: 600, color: "var(--text-main, #0f172a)", marginBottom: "6px" }}>
                    {t("No services found in this category", "এই বিভাগে কোনো সেবা পাওয়া যায়নি")}
                  </p>
                  <p style={{ fontSize: "13px", marginBottom: "16px" }}>
                    {t(
                      "Try selecting another category or view all available healthcare services.",
                      "অন্য একটি বিভাগ বেছে নিন অথবা সব সেবা দেখুন।",
                    )}
                  </p>
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => setFilter("All")}
                    style={{ minHeight: "36px", padding: "6px 16px", fontSize: "13px" }}
                  >
                    {t("Show All Services", "সব সেবা দেখুন")}
                  </button>
                </div>
              ) : (
                filteredServices.map((service) => (
                  <article className="service-card" key={service.id || service.title}>
                    <div className="service-image">
                      <img src={resolveImage(service.image)} alt={service.title} loading="lazy" />
                      {service.tag && (
                        <span className="service-tag">
                          <span />
                          {service.tag === "Most popular"
                            ? t("Most popular", "সবচেয়ে জনপ্রিয়")
                            : t("Family favourite", "পরিবারের পছন্দ")}
                        </span>
                      )}
                    </div>
                    <div className="service-body">
                      <span className="service-category">
                        {bn
                          ? categories.find((c) => c.name === service.category)?.bn || service.category
                          : service.category}
                      </span>
                      <h3>{bn ? service.bn || service.bnTitle : service.title}</h3>
                      <p>{bn ? service.bnDescription : service.description}</p>
                      <div className="service-price">
                        <div>
                          <small>{t("Starting from", "শুরু মাত্র")}</small>
                          <strong>
                            ৳{formatPrice(service.price, bn)}
                            {formatPricingUnit(service, bn) && (
                              <span> {formatPricingUnit(service, bn)}</span>
                            )}
                          </strong>
                        </div>
                        <span className="duration">
                          <Icon name="clock" size={15} />
                          {bn ? service.bnDuration : service.duration}
                        </span>
                      </div>
                      <div className="card-actions">
                        <button
                          className="button button-outline"
                          onClick={() => open({ type: "details", serviceId: service.id, service })}
                        >
                          {t("View Details", "বিস্তারিত দেখুন")}
                        </button>
                        <button
                          className="button button-primary"
                          onClick={() => open({ type: "booking", service })}
                        >
                          {t("Book Now", "বুক করুন")}
                          <Icon name="arrow" size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
            <p className="service-note">
              <Icon name="info" size={14} />
              {t(
                "Every family is different. We’ll help you find the care that fits yours.",
                "প্রতিটি পরিবার আলাদা। আপনার জন্য সঠিক সেবা খুঁজে নিতে আমরা আছি।",
              )}
            </p>
          </div>
        </section>

        <section id="about" className="company-section" aria-labelledby="company-title">
          <div className="container company-grid">
            <div>
              <span className="eyebrow">
                {t("A LITTLE CLOSER. A LOT MORE CARE.", "আরও কাছে। আরও বেশি যত্ন।")}
              </span>
              <h2 id="company-title">
                {t("Here for you. Here for your family.", "আপনার পাশে। আপনার পরিবারের পাশে।")}
              </h2>
              <div className="company-links">
                {(
                  [
                    {
                      icon: "pin",
                      title: t("Office Location", "অফিসের ঠিকানা"),
                      content: t(
                        "Dhaka, Bangladesh. The full office address will be added after verification.",
                        "ঢাকা, বাংলাদেশ। যাচাইয়ের পর সম্পূর্ণ অফিসের ঠিকানা যোগ করা হবে।",
                      ),
                    },
                    {
                      icon: "info",
                      title: t("Company Details", "প্রতিষ্ঠানের বিবরণ"),
                      content: t(
                        "Apon Bond is a home nursing and caregiving service concept for families in Bangladesh. Our mission is to make professional, compassionate support feel as personal as family.",
                        "আপন বন্ড বাংলাদেশের পরিবারের জন্য হোম নার্সিং ও কেয়ারগিভিং সেবার একটি ধারণা। আমাদের লক্ষ্য পেশাদার ও আন্তরিক সেবা আপনজনের মতো পৌঁছে দেওয়া।",
                      ),
                    },
                    {
                      icon: "file",
                      title: t("Terms & Conditions", "শর্তাবলি"),
                      content: t(
                        "Preview terms: service availability, caregiver matching, rates, and shift duration must be confirmed before any booking. Final legal terms will be provided before launch. This website is not an emergency medical service.",
                        "প্রিভিউ শর্তাবলি: বুকিংয়ের আগে সেবার প্রাপ্যতা, কেয়ারগিভার, মূল্য ও শিফট নিশ্চিত করতে হবে। প্রকাশের আগে চূড়ান্ত আইনি শর্ত যুক্ত করা হবে। এটি জরুরি চিকিৎসাসেবা নয়।",
                      ),
                    },
                    {
                      icon: "shield",
                      title: t("Other Information", "অন্যান্য তথ্য"),
                      content: t(
                        "Care is tailored to individual needs. For a medical emergency, call Bangladesh’s national emergency number 999 or visit your nearest hospital. Images and prices in this design are illustrative.",
                        "প্রয়োজন অনুযায়ী সেবা নির্ধারিত হবে। চিকিৎসা জরুরি অবস্থায় ৯৯৯ নম্বরে কল করুন বা নিকটস্থ হাসপাতালে যান। এই ডিজাইনের ছবি ও মূল্য নমুনা হিসেবে ব্যবহৃত।",
                      ),
                    },
                  ] as { icon: IconName; title: string; content: string }[]
                ).map((item) => (
                  <button key={item.icon} onClick={() => info(item.title, item.content)}>
                    <Icon name={item.icon} size={17} />
                    {item.title}
                    <Icon name="arrow" size={14} />
                  </button>
                ))}
              </div>
            </div>
            <div className="company-book">
              <span className="company-heart">
                <Icon name="heart" size={32} />
              </span>
              <div>
                <h3>
                  {t("Better care begins with a conversation.", "একটি কথোপকথনেই ভালো যত্নের শুরু।")}
                </h3>
                <p>
                  {t(
                    "Let’s find the right support for your loved one.",
                    "আপনার প্রিয়জনের জন্য সঠিক সেবাটি খুঁজে নিই।",
                  )}
                </p>
              </div>
              <button className="button button-primary" onClick={() => open({ type: "booking" })}>
                {t("Book Now", "বুক করুন")}
                <Icon name="arrow" size={18} />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer id="contact">
        <div className="container footer-main">
          <div className="footer-brand">
            <Logo />
            <p>
              {t("Care that feels like family.", "যে যত্নে পাবেন পরিবারের ভালোবাসা।")}
              <br />
              {t("Right where you belong.", "আপনার নিজের ঘরেই।")}
            </p>
          </div>
          <div className="footer-contact">
            <h3>{t("Find us", "আমাদের ঠিকানা")}</h3>
            <span>
              <Icon name="pin" size={17} />
              {t("Dhaka, Bangladesh", "ঢাকা, বাংলাদেশ")}
            </span>
            <small>{t("Full office address coming soon", "সম্পূর্ণ ঠিকানা শীঘ্রই আসছে")}</small>
          </div>
          <div className="footer-contact">
            <h3>{t("Let’s connect", "যোগাযোগ করুন")}</h3>
            <button
              onClick={() =>
                info(
                  t("Contact Apon Bond", "আপন বন্ডের সাথে যোগাযোগ"),
                  t(
                    "Contact details are placeholders in this design. A verified phone number and WhatsApp contact must be added before launch.",
                    "এই ডিজাইনের যোগাযোগের তথ্য নমুনা। প্রকাশের আগে যাচাইকৃত ফোন ও হোয়াটসঅ্যাপ নম্বর যোগ করতে হবে।",
                  ),
                )
              }
            >
              <Icon name="phone" size={16} />
              +880 1XXX-XXXXXX
            </button>
            <button
              onClick={() =>
                info(
                  "WhatsApp",
                  t(
                    "The WhatsApp chat link will be enabled when a verified company number is provided.",
                    "প্রতিষ্ঠানের যাচাইকৃত নম্বর দেওয়া হলে হোয়াটসঅ্যাপ চ্যাট লিঙ্ক চালু হবে।",
                  ),
                )
              }
            >
              <Icon name="whatsapp" size={17} />
              {t("Chat on WhatsApp", "হোয়াটসঅ্যাপে কথা বলুন")}
              <Icon name="arrow" size={13} />
            </button>
          </div>
          <div className="footer-signoff">
            <span className="footer-heart">
              <Icon name="heart" size={21} />
            </span>
            <p>
              {t("With care,", "ভালোবাসায়,")}
              <br />
              <strong>{t("always.", "সবসময়।")}</strong>
            </p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()}{" "}
            {t("Apon Bond. All rights reserved.", "আপন বন্ড। সর্বস্বত্ব সংরক্ষিত।")}
          </span>
          <div>
            <button
              onClick={() =>
                info(
                  t("Privacy Policy", "গোপনীয়তা নীতি"),
                  t(
                    "This UI preview does not send or store form submissions. A complete privacy policy describing data use, retention, and your rights must be published before enabling live bookings or accounts.",
                    "এই UI প্রিভিউ কোনো ফর্মের তথ্য পাঠায় বা সংরক্ষণ করে না। সরাসরি বুকিং বা অ্যাকাউন্ট চালুর আগে তথ্য ব্যবহার, সংরক্ষণ ও অধিকার সম্পর্কিত সম্পূর্ণ নীতি প্রকাশ করা হবে।",
                  ),
                )
              }
            >
              {t("Privacy Policy", "গোপনীয়তা নীতি")}
            </button>
            <span className="footer-dot">·</span>
            <button
              onClick={() =>
                info(
                  t("Terms & Conditions", "শর্তাবলি"),
                  t(
                    "This is a design preview, not a live care-booking service. Prices are illustrative. Final service terms and cancellation policies must be confirmed before launch.",
                    "এটি ডিজাইন প্রিভিউ, সরাসরি বুকিং সেবা নয়। মূল্য নমুনা হিসেবে দেখানো হয়েছে। প্রকাশের আগে চূড়ান্ত সেবার শর্ত ও বাতিল নীতি নিশ্চিত করতে হবে।",
                  ),
                )
              }
            >
              {t("Terms & Conditions", "শর্তাবলি")}
            </button>
            <span className="made-in">
              {t("Made with care in Bangladesh", "বাংলাদেশে মমতায় তৈরি")}
            </span>
          </div>
        </div>
      </footer>

      {modal && (
        <Modal
          wide={modal.type === "dashboard" || modal.type === "tracking"}
          title={
            modal.type === "tracking"
              ? t("Track Care Booking", "বুকিং ট্র্যাকিং")
              : modal.type === "dashboard"
                ? currentUser?.role === "NURSE"
                  ? t("Nurse Care Dashboard", "নার্স কেয়ার ড্যাশবোর্ড")
                  : t("Patient Care Dashboard", "পেশেন্ট কেয়ার ড্যাশবোর্ড")
                : modal.type === "unauthorized"
                  ? t("Access Restricted", "প্রবেশ সংরক্ষিত")
                  : modal.type === "booking"
                    ? t("Let’s find your care.", "আপনার সঠিক সেবা খুঁজে নিই।")
                  : modal.type === "details"
                    ? modal.service
                      ? bn
                        ? modal.service.bn || modal.service.bnTitle
                        : modal.service.title
                      : t("Service Details", "সেবার বিস্তারিত")
                    : modal.type === "account"
                      ? modal.mode === "signin"
                        ? t("Welcome back.", "আবার স্বাগতম।")
                        : modal.nurse
                          ? t("Become a Nurse", "নার্স হিসেবে যোগ দিন")
                          : t("Join the Apon Bond family.", "আপন বন্ড পরিবারে যোগ দিন।")
                      : modal.title
          }
          onClose={() => {
            detailsRequestIdRef.current++;
            setModal(null);
            setCancellingBooking(null);
            setCancelError(null);
            setCancelSuccess(null);
            if (window.location.hash.startsWith("#/")) {
              window.history.replaceState(null, "", window.location.pathname);
            }
          }}
        >
          {modal.type === "unauthorized" && (
            <div style={{ textAlign: "center", padding: "24px 16px" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  background: "#fef2f2",
                  color: "#dc2626",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "24px",
                  margin: "0 auto 16px",
                }}
              >
                🛡️
              </div>
              <h3 style={{ margin: "0 0 8px", fontSize: "18px", color: "var(--text)" }}>
                {t("Access Restricted", "প্রবেশ সংরক্ষিত")}
              </h3>
              <p style={{ margin: "0 auto 20px", fontSize: "13px", color: "var(--muted)", maxWidth: "380px" }}>
                {modal.message ||
                  t(
                    "You do not have permission to view the requested dashboard.",
                    "অনুরোধকৃত ড্যাশবোর্ড দেখার অনুমতি আপনার অ্যাকাউন্টে নেই।",
                  )}
              </p>
              <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
                {currentUser && (
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => openRoleDashboard(currentUser)}
                  >
                    {currentUser.role === "ADMIN"
                      ? t("Go to Admin Portal", "অ্যাডমিন পোর্টালে যান")
                      : currentUser.role === "EMPLOYEE"
                        ? t("Go to Staff Portal", "কর্মী পোর্টালে যান")
                        : currentUser.role === "NURSE"
                          ? t("Go to Nurse Portal", "নার্স পোর্টালে যান")
                          : t("Go to Client Portal", "ক্লায়েন্ট পোর্টালে যান")}
                  </button>
                )}
                <button
                  className="button button-outline"
                  type="button"
                  onClick={() => {
                    setModal(null);
                    if (window.location.hash.startsWith("#/") || window.location.pathname !== "/") {
                      window.history.replaceState(null, "", "/");
                    }
                  }}
                >
                  {t("Close", "বন্ধ")}
                </button>
              </div>
            </div>
          )}

          {modal.type === "dashboard" && currentUser && (
            <div className="patient-dashboard" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Profile Card */}
              <div
                style={{
                  background: "var(--tint)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <div
                    style={{
                      width: "48px",
                      height: "48px",
                      borderRadius: "50%",
                      background: "var(--accent)",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "20px",
                      fontWeight: 700,
                      boxShadow: "0 4px 12px rgba(2, 132, 199, 0.25)",
                      overflow: "hidden",
                    }}
                  >
                    {navAvatarBlobUrl ? (
                      <img
                        src={navAvatarBlobUrl}
                        alt=""
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : currentUser.fullName ? (
                      currentUser.fullName.charAt(0).toUpperCase()
                    ) : (
                      "U"
                    )}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <h3 style={{ margin: 0, fontSize: "17px", color: "var(--text)" }}>
                        {currentUser.fullName}
                      </h3>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: "10px",
                          background: currentUser.role === "NURSE" ? "#ccfbf1" : "var(--tint-strong)",
                          color: currentUser.role === "NURSE" ? "#0f766e" : "var(--accent)",
                          textTransform: "uppercase",
                        }}
                      >
                        {currentUser.role === "NURSE"
                          ? t("Nurse", "নার্স")
                          : currentUser.role === "ADMIN"
                            ? t("Admin", "অ্যাডমিন")
                            : t("Client", "ক্লায়েন্ট")}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
                      <span>📱 {currentUser.phone}</span>
                      {currentUser.email && <span style={{ marginLeft: "10px" }}>✉️ {currentUser.email}</span>}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: "11px", color: "var(--muted)", textAlign: "right" }}>
                  <span>{t("Member since", "নিবন্ধন")}: </span>
                  <strong>
                    {currentUser.createdAt ? new Date(currentUser.createdAt).toLocaleDateString() : t("Active", "সক্রিয়")}
                  </strong>
                </div>
              </div>

              {/* Bookings Section Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <h4 style={{ margin: 0, fontSize: "16px", color: "var(--text)" }}>
                    {currentUser.role === "NURSE"
                      ? t("Assigned Patient Care Schedule", "বরাদ্দকৃত রোগীর সেবার তালিকা")
                      : t("My Care Requests", "আমার সেবার অনুরোধসমূহ")}
                  </h4>
                  <span
                    style={{
                      background: "var(--tint-strong)",
                      color: "var(--accent)",
                      fontSize: "12px",
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: "12px",
                    }}
                  >
                    {myBookings.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => loadMyBookings()}
                  disabled={myBookingsLoading}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "1px solid var(--border)",
                    borderRadius: "6px",
                    padding: "4px 10px",
                    fontSize: "12px",
                    color: "var(--muted)",
                    cursor: myBookingsLoading ? "not-allowed" : "pointer",
                  }}
                  title={t("Refresh list", "তালিকা রিফ্রেশ করুন")}
                >
                  <Icon name="clock" size={13} />
                  <span>{myBookingsLoading ? t("Refreshing...", "রিফ্রেশ...") : t("Refresh", "রিফ্রেশ")}</span>
                </button>
              </div>

              {/* Success Notification */}
              {cancelSuccess && (
                <div
                  style={{
                    background: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    color: "#166534",
                    borderRadius: "10px",
                    padding: "10px 14px",
                    fontSize: "13px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>✅</span>
                    <span>{cancelSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCancelSuccess(null)}
                    style={{ background: "transparent", border: "none", color: "#166534", cursor: "pointer", fontSize: "14px" }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Cancellation Confirmation Dialog Panel */}
              {cancellingBooking && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: "12px",
                    padding: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                    boxShadow: "0 4px 12px rgba(220, 38, 38, 0.08)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <h4 style={{ margin: "0 0 4px", color: "#991b1b", fontSize: "15px", fontWeight: 700 }}>
                        {t("Cancel Care Request", "সেবার অনুরোধ বাতিল")}
                      </h4>
                      <p style={{ margin: 0, fontSize: "12px", color: "#7f1d1d" }}>
                        {t(
                          `Are you sure you want to cancel the request for "${cancellingBooking.serviceTitle}" (${cancellingBooking.referenceCode})?`,
                          `আপনি কি নিশ্চিত যে "${cancellingBooking.serviceTitle}" (${cancellingBooking.referenceCode}) এর অনুরোধটি বাতিল করতে চান?`,
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCancellingBooking(null)}
                      disabled={cancelLoading}
                      style={{
                        background: "transparent",
                        border: "none",
                        fontSize: "16px",
                        color: "#991b1b",
                        cursor: "pointer",
                        padding: "2px 6px",
                      }}
                      title={t("Close", "বন্ধ করুন")}
                    >
                      ✕
                    </button>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#7f1d1d", marginBottom: "4px" }}>
                      {t("Reason for cancellation (optional):", "বাতিলের কারণ (ঐচ্ছিক):")}
                    </label>
                    <select
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      disabled={cancelLoading}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid #fca5a5",
                        background: "#fff",
                        fontSize: "13px",
                        color: "#1f2937",
                      }}
                    >
                      <option value="Schedule changed">{t("Schedule changed", "সময়সূচি পরিবর্তিত হয়েছে")}</option>
                      <option value="Service no longer needed">{t("Service no longer needed", "সেবার আর প্রয়োজন নেই")}</option>
                      <option value="Booked alternative healthcare">{t("Booked alternative healthcare", "বিকল্প সেবা নিয়েছি")}</option>
                      <option value="Personal emergency">{t("Personal emergency", "ব্যক্তিগত জরুরি পরিস্থিতি")}</option>
                      <option value="Other">{t("Other", "অন্যান্য")}</option>
                    </select>
                  </div>

                  {cancelError && (
                    <div style={{ background: "#fee2e2", padding: "8px 12px", borderRadius: "6px", fontSize: "12px", color: "#991b1b" }}>
                      ⚠️ {cancelError}
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => setCancellingBooking(null)}
                      disabled={cancelLoading}
                      style={{ fontSize: "12px", padding: "6px 14px" }}
                    >
                      {t("Keep Booking", "বুকিং রাখুন")}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCancel}
                      disabled={cancelLoading}
                      style={{
                        background: "#dc2626",
                        color: "#fff",
                        border: "none",
                        borderRadius: "8px",
                        fontSize: "12px",
                        fontWeight: 600,
                        padding: "6px 16px",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        cursor: cancelLoading ? "not-allowed" : "pointer",
                      }}
                    >
                      {cancelLoading ? (
                        <>
                          <span
                            style={{
                              width: "12px",
                              height: "12px",
                              border: "2px solid #fff",
                              borderTopColor: "transparent",
                              borderRadius: "50%",
                              animation: "spin 0.8s linear infinite",
                              display: "inline-block",
                            }}
                          />
                          <span>{t("Cancelling...", "বাতিল করা হচ্ছে...")}</span>
                        </>
                      ) : (
                        <span>{t("Confirm Cancellation", "বাতিল নিশ্চিত করুন")}</span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Loading State */}
              {myBookingsLoading && (
                <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--muted)" }}>
                  <div
                    style={{
                      width: "28px",
                      height: "28px",
                      border: "3px solid var(--border)",
                      borderTopColor: "var(--accent)",
                      borderRadius: "50%",
                      animation: "spin 0.8s linear infinite",
                      margin: "0 auto 12px",
                    }}
                  />
                  <p style={{ margin: 0, fontSize: "13px" }}>
                    {t("Loading your care requests...", "আপনার সেবার অনুরোধ লোড হচ্ছে...")}
                  </p>
                </div>
              )}

              {/* Error State */}
              {!myBookingsLoading && myBookingsError && (
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "10px",
                    background: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#991b1b",
                    textAlign: "center",
                  }}
                >
                  <p style={{ margin: "0 0 10px", fontSize: "13px" }}>{myBookingsError}</p>
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={() => loadMyBookings()}
                    style={{ fontSize: "12px", padding: "6px 14px", margin: "0 auto" }}
                  >
                    {t("Try Again", "পুনরায় চেষ্টা করুন")}
                  </button>
                </div>
              )}

              {/* Empty State */}
              {!myBookingsLoading && !myBookingsError && myBookings.length === 0 && (
                <div
                  style={{
                    textAlign: "center",
                    padding: "32px 16px",
                    background: "var(--tint)",
                    borderRadius: "12px",
                    border: "1px dashed var(--border)",
                  }}
                >
                  <div
                    style={{
                      width: "44px",
                      height: "44px",
                      borderRadius: "50%",
                      background: "var(--tint-strong)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 10px",
                      color: "var(--accent)",
                    }}
                  >
                    <Icon name="heart" size={22} />
                  </div>
                  <h4 style={{ margin: "0 0 6px", fontSize: "15px", color: "var(--text)" }}>
                    {currentUser.role === "NURSE"
                      ? t("No assigned patients yet", "এখনো কোনো রোগী বরাদ্দ করা হয়নি")
                      : t("No care requests yet", "এখনো কোনো সেবার অনুরোধ নেই")}
                  </h4>
                  <p style={{ margin: "0 auto 16px", fontSize: "13px", color: "var(--muted)", maxWidth: "360px" }}>
                    {currentUser.role === "NURSE"
                      ? t(
                          "When an administrator or care coordinator assigns patient home nursing visits to you, they will appear here on your care schedule.",
                          "অ্যাডমিনিস্ট্রেটর বা কেয়ার সমন্বয়কারী যখন আপনার জন্য রোগী বরাদ্দ করবেন, তা এখানে আপনার শিডিউলে দেখা যাবে।",
                        )
                      : t(
                          "When you book home nursing, elderly care, or medical care, your request status and appointment details will appear here.",
                          "হোম নার্সিং, প্রবীণ সেবা বা স্বাস্থ্যসেবা বুক করলে আপনার অনুরোধের বর্তমান অবস্থা ও বিবরণ এখানে দেখতে পাবেন।",
                        )}
                  </p>
                  {currentUser.role !== "NURSE" && (
                    <button
                      className="button button-primary"
                      type="button"
                      onClick={() => open({ type: "booking" })}
                      style={{ padding: "8px 18px", fontSize: "13px" }}
                    >
                      {t("Book a Healthcare Service", "স্বাস্থ্যসেবা বুক করুন")}
                      <Icon name="arrow" size={14} />
                    </button>
                  )}
                </div>
              )}

              {/* Populated Bookings List */}
              {!myBookingsLoading && !myBookingsError && myBookings.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    maxHeight: "340px",
                    overflowY: "auto",
                    paddingRight: "4px",
                  }}
                >
                  {myBookings.map((b) => (
                    <div
                      key={b.id}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: "10px",
                        padding: "14px 16px",
                        background: "var(--surface)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                        <div>
                          <strong style={{ fontSize: "15px", color: "var(--text)", display: "block" }}>
                            {b.serviceTitle}
                          </strong>
                          <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                            {t("Patient", "রোগী")}: {b.patientName} · {b.patientPhone}
                          </span>
                        </div>
                        <span
                          style={{
                            padding: "3px 8px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.5px",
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

                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: "12px",
                          color: "var(--muted)",
                          paddingTop: "6px",
                          borderTop: "1px solid var(--border)",
                          gap: "8px",
                        }}
                      >
                        <div>
                          <span>📅 {b.preferredDate}</span>
                          <span style={{ marginLeft: "12px" }}>📍 {b.area}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span>{t("Ref", "রেফ")}:</span>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                navigator.clipboard.writeText(b.referenceCode);
                                setCopiedRef(b.referenceCode);
                                setTimeout(() => setCopiedRef(null), 2000);
                              } catch {}
                            }}
                            title={t("Click to copy reference code", "রেফারেন্স কোড কপি করতে ক্লিক করুন")}
                            style={{
                              background: "var(--tint-strong)",
                              border: "1px solid var(--accent)",
                              padding: "2px 8px",
                              borderRadius: "6px",
                              color: "var(--accent)",
                              fontSize: "11px",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                            }}
                          >
                            <span>{b.referenceCode}</span>
                            <span style={{ fontSize: "10px" }}>
                              {copiedRef === b.referenceCode ? "✓" : "📋"}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Care Team Assignment Details if present */}
                      {(b.assignedNurseName || b.assignedEmployeeName) && (
                        <div
                          style={{
                            background: "var(--tint)",
                            padding: "6px 10px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            color: "var(--text)",
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "12px",
                          }}
                        >
                          {b.assignedNurseName && (
                            <span>
                              <strong>👩‍⚕️ {t("Nurse", "নার্স")}:</strong> {b.assignedNurseName}
                            </span>
                          )}
                          {b.assignedEmployeeName && (
                            <span>
                              <strong>👤 {t("Care Coordinator", "কেয়ার সমন্বয়কারী")}:</strong> {b.assignedEmployeeName}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Coordinator Care Notes / Instructions */}
                      {b.careNotes && (
                        <div
                          style={{
                            background: "#f0fdf4",
                            border: "1px solid #bbf7d0",
                            borderRadius: "6px",
                            padding: "6px 10px",
                            fontSize: "11px",
                            color: "#166534",
                          }}
                        >
                          <strong>📝 {t("Care Instructions", "সেবা নির্দেশনা")}:</strong> {b.careNotes}
                        </div>
                      )}

                      {/* Status / Action Footer */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingTop: "6px",
                          borderTop: "1px dashed var(--border)",
                          fontSize: "12px",
                        }}
                      >
                        {b.status === "PENDING" && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              width: "100%",
                            }}
                          >
                            <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                              ⏳ {t("Awaiting employee review", "পর্যালোচনার অপেক্ষায় রয়েছে")}
                            </span>
                            {currentUser.role === "NURSE" && b.patientPhone && (
                              <a
                                href={`tel:${b.patientPhone}`}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  background: "#0f766e",
                                  color: "#fff",
                                  borderRadius: "6px",
                                  padding: "3px 10px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  textDecoration: "none",
                                }}
                              >
                                📞 {t("Call Patient", "রোগীকে কল করুন")}
                              </a>
                            )}
                            {currentUser.role !== "NURSE" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancellingBooking(b);
                                  setCancelReason("Schedule changed");
                                  setCancelError(null);
                                  setCancelSuccess(null);
                                }}
                                disabled={cancelLoading}
                                style={{
                                  background: "transparent",
                                  border: "1px solid #f87171",
                                  color: "#dc2626",
                                  padding: "3px 10px",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  cursor: cancelLoading ? "not-allowed" : "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  transition: "all 0.15s ease",
                                }}
                                title={t("Cancel this booking request", "এই অনুরোধটি বাতিল করুন")}
                              >
                                <span>✕</span>
                                <span>{t("Cancel Request", "বাতিল করুন")}</span>
                              </button>
                            )}
                          </div>
                        )}

                        {b.status === "CONFIRMED" && (
                          <div style={{ fontSize: "11px", color: "#15803d", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span>✅</span>
                            <span>
                              {t(
                                "Confirmed · For changes call 24/7 care desk: 01711-000000",
                                "নিশ্চিত হয়েছে · পরিবর্তনের জন্য 24/7 কেয়ার ডেস্কে কল করুন: 01711-000000",
                              )}
                            </span>
                          </div>
                        )}

                        {b.status === "COMPLETED" && (
                          <div style={{ fontSize: "11px", color: "#0369a1", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span>🏆</span>
                            <span>{t("Service care completed successfully.", "সেবা সফলভাবে সম্পন্ন হয়েছে।")}</span>
                          </div>
                        )}

                        {b.status === "CANCELLED" && (
                          <div style={{ fontSize: "11px", color: "#b91c1c", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span>🚫</span>
                            <span>{t("This care request has been cancelled.", "এই সেবার অনুরোধটি বাতিল করা হয়েছে।")}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "10px", marginTop: "8px", paddingTop: "12px", borderTop: "1px solid var(--border)" }}>
                <button
                  className="button button-primary"
                  type="button"
                  style={{ flex: 1 }}
                  onClick={() => open({ type: "booking" })}
                >
                  {t("Book New Care", "নতুন সেবা বুক করুন")}
                  <Icon name="arrow" size={15} />
                </button>
                <button
                  className="button button-outline"
                  type="button"
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          `Signed in as ${currentUser?.fullName}. Sign out?`,
                          `${currentUser?.fullName} হিসেবে লগইন আছেন। লগআউট করতে চান?`,
                        ),
                      )
                    ) {
                      handleLogout();
                    }
                  }}
                  style={{ color: "var(--muted)", borderColor: "var(--border)" }}
                >
                  {t("Sign Out", "লগআউট")}
                </button>
              </div>
            </div>
          )}
          {modal.type === "tracking" && (
            <div className="tracking-modal" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Reference Search Form */}
              <form
                onSubmit={handleTrackBooking}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                  background: "var(--tint)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  padding: "16px",
                }}
              >
                <label style={{ fontSize: "13px", fontWeight: 700, color: "var(--text)" }}>
                  {t("Enter Booking Reference Code", "বুকিং রেফারেন্স কোড দিন")}
                </label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    value={trackRefInput}
                    onChange={(e) => {
                      setTrackRefInput(e.target.value.toUpperCase());
                      if (trackError) setTrackError(null);
                    }}
                    placeholder={t("e.g. AB-2026-3149", "যেমন: AB-2026-3149")}
                    style={{
                      flex: 1,
                      minWidth: "180px",
                      padding: "10px 14px",
                      fontSize: "15px",
                      fontWeight: 700,
                      letterSpacing: "1px",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      textTransform: "uppercase",
                    }}
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={trackLoading || !trackRefInput.trim()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 20px",
                      borderRadius: "8px",
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {trackLoading ? (
                      <span>{t("Searching...", "অনুসন্ধান হচ্ছে...")}</span>
                    ) : (
                      <>
                        <Icon name="search" size={16} />
                        <span>{t("Track Request", "ট্র্যাক করুন")}</span>
                      </>
                    )}
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: "11.5px", color: "var(--muted)" }}>
                  💡 {t(
                    "Enter the unique reference code provided when your care request was submitted (e.g. AB-2026-3149).",
                    "বুকিং নিশ্চিতকরণের সময় প্রাপ্ত রেফারেন্স কোডটি দিন (যেমন: AB-2026-3149)।",
                  )}
                </p>
              </form>

              {/* Error Alert */}
              {trackError && (
                <div
                  style={{
                    background: "rgba(239, 68, 68, 0.08)",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                    color: "#dc2626",
                    borderRadius: "8px",
                    padding: "12px 16px",
                    fontSize: "13px",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <Icon name="info" size={18} />
                  <span>{trackError}</span>
                </div>
              )}

              {/* Tracked Booking Results */}
              {trackedBooking && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "12px",
                    padding: "18px",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.04)",
                  }}
                >
                  {/* Reference & Status Header */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "10px",
                      paddingBottom: "14px",
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 700 }}>
                        {t("Booking Reference", "বুকিং রেফারেন্স")}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
                        <span style={{ fontSize: "18px", fontWeight: 800, color: "var(--accent)", letterSpacing: "0.5px" }}>
                          {trackedBooking.referenceCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(trackedBooking.referenceCode);
                            setCopiedTrackRef(true);
                            setTimeout(() => setCopiedTrackRef(false), 2000);
                          }}
                          style={{
                            background: copiedTrackRef ? "#dcfce7" : "var(--tint)",
                            color: copiedTrackRef ? "#15803d" : "var(--accent)",
                            border: "1px solid var(--border)",
                            borderRadius: "6px",
                            padding: "3px 8px",
                            fontSize: "11px",
                            fontWeight: 600,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                          title={t("Copy reference code", "রেফারেন্স কোড কপি করুন")}
                        >
                          <span>{copiedTrackRef ? "✓ " + t("Copied", "কপি হয়েছে") : "📋 " + t("Copy", "কপি")}</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      {(() => {
                        const s = trackedBooking.status;
                        const config = {
                          PENDING: { bg: "#fef3c7", color: "#b45309", label: t("Reviewing Request", "পর্যালোচনা চলছে"), icon: "⏳" },
                          CONFIRMED: { bg: "#dcfce7", color: "#15803d", label: t("Care Confirmed", "সেবা নিশ্চিত"), icon: "✅" },
                          COMPLETED: { bg: "#ede9fe", color: "#6d28d9", label: t("Service Completed", "সম্পন্ন হয়েছে"), icon: "🏆" },
                          CANCELLED: { bg: "#fee2e2", color: "#b91c1c", label: t("Request Cancelled", "অনুরোধ বাতিল"), icon: "❌" },
                        }[s] || { bg: "#f1f5f9", color: "#475569", label: s, icon: "📋" };

                        return (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "6px 14px",
                              borderRadius: "20px",
                              background: config.bg,
                              color: config.color,
                              fontWeight: 700,
                              fontSize: "12px",
                            }}
                          >
                            <span>{config.icon}</span>
                            <span>{config.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* 3-Step Care Stage Timeline */}
                  <div style={{ padding: "6px 0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", position: "relative", marginBottom: "6px" }}>
                      <div
                        style={{
                          position: "absolute",
                          top: "12px",
                          left: "15%",
                          right: "15%",
                          height: "3px",
                          background: "var(--border)",
                          zIndex: 0,
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width:
                              trackedBooking.status === "COMPLETED"
                                ? "100%"
                                : trackedBooking.status === "CONFIRMED"
                                  ? "50%"
                                  : "0%",
                            background: "#0D9488",
                            transition: "width 0.4s ease",
                          }}
                        />
                      </div>

                      {[
                        {
                          step: "1",
                          label: t("Submitted", "জমা দেওয়া হয়েছে"),
                          done: true,
                        },
                        {
                          step: "2",
                          label: t("Caregiver Assigned", "কেয়ারগিভার নির্ধারিত"),
                          done: trackedBooking.status === "CONFIRMED" || trackedBooking.status === "COMPLETED",
                        },
                        {
                          step: "3",
                          label: t("Care Delivered", "সেবা সম্পন্ন"),
                          done: trackedBooking.status === "COMPLETED",
                        },
                      ].map((st, i) => (
                        <div
                          key={i}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: "5px",
                            position: "relative",
                            zIndex: 1,
                          }}
                        >
                          <div
                            style={{
                              width: "24px",
                              height: "24px",
                              borderRadius: "50%",
                              background: st.done ? "#0D9488" : "var(--surface)",
                              border: `2px solid ${st.done ? "#0D9488" : "var(--border)"}`,
                              color: st.done ? "#ffffff" : "var(--muted)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "11px",
                              fontWeight: 700,
                            }}
                          >
                            {st.done ? "✓" : st.step}
                          </div>
                          <span
                            style={{
                              fontSize: "11px",
                              color: st.done ? "var(--text)" : "var(--muted)",
                              fontWeight: st.done ? 600 : 400,
                              textAlign: "center",
                            }}
                          >
                            {st.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Booking Details Grid */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                      gap: "12px",
                      background: "var(--tint)",
                      padding: "14px",
                      borderRadius: "10px",
                      fontSize: "13px",
                    }}
                  >
                    <div>
                      <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                        {t("Patient Name", "রোগীর নাম")}
                      </span>
                      <strong style={{ color: "var(--text)" }}>{trackedBooking.patientName}</strong>
                    </div>

                    <div>
                      <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                        {t("Service Package", "সেবার ধরন")}
                      </span>
                      <strong style={{ color: "var(--text)" }}>{trackedBooking.serviceTitle}</strong>
                    </div>

                    <div>
                      <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                        {t("Preferred Date", "সেবার তারিখ")}
                      </span>
                      <strong style={{ color: "var(--text)" }}>
                        {new Date(trackedBooking.preferredDate).toLocaleDateString(bn ? "bn-BD" : "en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </strong>
                    </div>

                    <div>
                      <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                        {t("Service Area", "সেবা এলাকা")}
                      </span>
                      <strong style={{ color: "var(--text)" }}>{trackedBooking.area}</strong>
                    </div>

                    <div style={{ gridColumn: "1 / -1" }}>
                      <span style={{ fontSize: "11px", color: "var(--muted)", display: "block" }}>
                        {t("Assigned Nurse / Caregiver", "বরাদ্দকৃত নার্স / পরিচর্যাকারী")}
                      </span>
                      <strong style={{ color: trackedBooking.assignedNurseName ? "#0f766e" : "var(--muted)" }}>
                        {trackedBooking.assignedNurseName
                          ? `👩‍⚕️ ${trackedBooking.assignedNurseName}`
                          : t(
                              "Our Dhaka clinical operations desk is assigning a certified caregiver.",
                              "আমাদের ঢাকা ক্লিনিক্যাল টিম উপযুক্ত সনদপ্রাপ্ত নার্স বরাদ্দ করছে।",
                            )}
                      </strong>
                    </div>
                  </div>

                  {/* Reassurance Note */}
                  <div style={{ fontSize: "11.5px", color: "var(--muted)", textAlign: "center", lineHeight: "1.5" }}>
                    {t(
                      "Need to reschedule or have queries? Contact our 24/7 care desk or chat with us on WhatsApp.",
                      "সময়সূচী পরিবর্তন বা যেকোনো জিজ্ঞাসায় আমাদের ২৪/৭ কেয়ার ডেস্কে কল করুন বা হোয়াটসঅ্যাপে বার্তা দিন।",
                    )}
                  </div>

                  {/* Actions */}
                  <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
                    <button
                      type="button"
                      className="button button-outline"
                      style={{ flex: 1 }}
                      onClick={() => {
                        setTrackRefInput("");
                        setTrackedBooking(null);
                      }}
                    >
                      {t("Track Another", "অন্য বুকিং খুঁজুন")}
                    </button>
                    <button
                      type="button"
                      className="button button-primary"
                      style={{ flex: 1 }}
                      onClick={() => setModal(null)}
                    >
                      {t("Done", "সম্পন্ন")}
                      <Icon name="check" size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {modal.type === "info" && (
            <>
              <p className="modal-description">{modal.content}</p>
              <button className="button button-primary modal-full" onClick={() => setModal(null)}>
                {t("Got it", "বুঝেছি")}
                <Icon name="check" size={17} />
              </button>
            </>
          )}
          {modal.type === "details" && (
            <>
              {modal.loading ? (
                <div style={{ padding: "12px 0" }} aria-label="Loading service details">
                  <div
                    className="animate-pulse"
                    style={{
                      height: "190px",
                      borderRadius: "9px",
                      background: "var(--tint-strong, #e2e8f0)",
                      marginTop: "16px",
                      marginBottom: "16px",
                    }}
                  />
                  <div
                    className="animate-pulse"
                    style={{
                      height: "14px",
                      width: "35%",
                      background: "var(--border, #cbd5e1)",
                      borderRadius: "4px",
                      marginBottom: "14px",
                    }}
                  />
                  <div
                    className="animate-pulse"
                    style={{
                      height: "12px",
                      width: "95%",
                      background: "var(--border, #cbd5e1)",
                      borderRadius: "4px",
                      marginBottom: "8px",
                    }}
                  />
                  <div
                    className="animate-pulse"
                    style={{
                      height: "12px",
                      width: "80%",
                      background: "var(--border, #cbd5e1)",
                      borderRadius: "4px",
                      marginBottom: "24px",
                    }}
                  />
                  <div
                    className="animate-pulse"
                    style={{
                      height: "28px",
                      width: "55%",
                      background: "var(--border, #cbd5e1)",
                      borderRadius: "4px",
                      marginBottom: "20px",
                    }}
                  />
                  <div
                    className="animate-pulse"
                    style={{
                      height: "44px",
                      width: "100%",
                      background: "var(--border, #cbd5e1)",
                      borderRadius: "8px",
                    }}
                  />
                </div>
              ) : modal.error ? (
                <div
                  style={{
                    padding: "32px 16px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <div style={{ color: "#ef4444", display: "flex", alignItems: "center", gap: "8px" }}>
                    <Icon name="info" size={24} />
                    <span style={{ fontWeight: 600, fontSize: "15px" }}>{modal.error}</span>
                  </div>
                  <p style={{ fontSize: "13px", color: "var(--text-subtle, #64748b)" }}>
                    {t(
                      "This service could not be loaded or may currently be inactive.",
                      "সেবাটি লোড করা যায়নি অথবা সেবাটি বর্তমানে নিষ্ক্রিয় রয়েছে।",
                    )}
                  </p>
                  <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                    <button
                      type="button"
                      className="button button-primary"
                      onClick={() => handleFetchDetailsService(modal.serviceId)}
                      style={{ minHeight: "36px", padding: "8px 20px", fontSize: "13px" }}
                    >
                      {t("Try Again", "পুনরায় চেষ্টা করুন")}
                    </button>
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => setModal(null)}
                      style={{ minHeight: "36px", padding: "8px 16px", fontSize: "13px" }}
                    >
                      {t("Close", "বন্ধ করুন")}
                    </button>
                  </div>
                </div>
              ) : modal.service ? (
                <>
                  <img
                    className="detail-image"
                    src={resolveImage(modal.service.image)}
                    alt={modal.service.title}
                  />

                  {/* Category & Tag badges */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      flexWrap: "wrap",
                      marginTop: "14px",
                      marginBottom: "6px",
                    }}
                  >
                    {modal.service.category && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "3px 10px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 600,
                          background: "var(--tint-strong, rgba(14, 165, 233, 0.1))",
                          color: "var(--accent, #0284c7)",
                        }}
                      >
                        {bn
                          ? categories.find(
                              (c) =>
                                c.name === modal.service?.category ||
                                c.id === modal.service?.categoryId,
                            )?.bn ||
                            categories.find(
                              (c) =>
                                c.name === modal.service?.category ||
                                c.id === modal.service?.categoryId,
                            )?.bnName ||
                            modal.service.category
                          : categories.find(
                              (c) =>
                                c.name === modal.service?.category ||
                                c.id === modal.service?.categoryId,
                            )?.name || modal.service.category}
                      </span>
                    )}
                    {modal.service.tag && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "3px 10px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: 600,
                          background: "rgba(16, 185, 129, 0.1)",
                          color: "#059669",
                        }}
                      >
                        {modal.service.tag === "Most popular"
                          ? t("Most popular", "সবচেয়ে জনপ্রিয়")
                          : modal.service.tag === "Family favourite"
                            ? t("Family favourite", "পরিবারের পছন্দ")
                            : modal.service.tag}
                      </span>
                    )}
                  </div>

                  <p className="modal-description" style={{ marginTop: "8px", lineHeight: "1.6" }}>
                    {bn
                      ? modal.service.bnDescription || modal.service.description
                      : modal.service.description}
                  </p>

                  {modal.service.includes && modal.service.includes.length > 0 && (
                    <>
                      <h3 style={{ marginTop: "16px", marginBottom: "8px" }}>
                        {t("Care includes", "সেবার অন্তর্ভুক্ত")}
                      </h3>
                      <ul
                        className="included-list"
                        style={{
                          maxHeight: "180px",
                          overflowY: "auto",
                          paddingRight: "4px",
                          marginBlock: "8px 18px",
                        }}
                      >
                        {modal.service.includes.map((item) => (
                          <li key={item}>
                            <Icon name="check" size={17} />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}

                  <div className="detail-price">
                    <div>
                      <strong>
                        ৳{formatPrice(modal.service.price, bn)}
                        {formatPricingUnit(modal.service, bn) && (
                          <span
                            style={{
                              fontSize: "12px",
                              fontWeight: 400,
                              color: "var(--muted)",
                              marginLeft: "4px",
                            }}
                          >
                            {formatPricingUnit(modal.service, bn)}
                          </span>
                        )}
                      </strong>
                    </div>
                    {(modal.service.bnDuration || modal.service.duration) && (
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "5px",
                          color: "var(--muted)",
                          fontSize: "11px",
                        }}
                      >
                        <Icon name="clock" size={15} />
                        {bn
                          ? modal.service.bnDuration || modal.service.duration
                          : modal.service.duration}
                      </span>
                    )}
                  </div>

                  <p className="preview-note">
                    {t(
                      "Indicative price. Final care plan and cost are confirmed before booking.",
                      "নমুনা মূল্য। বুকিংয়ের আগে সেবার পরিকল্পনা ও চূড়ান্ত মূল্য নিশ্চিত করতে হবে।",
                    )}
                  </p>

                  <button
                    className="button button-primary modal-full"
                    onClick={() => open({ type: "booking", service: modal.service! })}
                    style={{ marginTop: "16px" }}
                  >
                    {t("Book this service", "এই সেবাটি বুক করুন")}
                    <Icon name="arrow" size={17} />
                  </button>
                </>
              ) : null}
            </>
          )}
          {(modal.type === "booking" || modal.type === "account") &&
            (submitted ? (
              <div className="preview-success" role="status">
                <span className="success-icon">
                  <Icon name="check" size={27} />
                </span>
                <h3>
                  {modal.type === "booking"
                    ? t("Care Request Confirmed", "সেবার অনুরোধ নিশ্চিত হয়েছে")
                    : modal.mode === "signin"
                      ? t("Signed In Successfully", "সফলভাবে লগইন হয়েছে")
                      : t("Account Created Successfully", "অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে")}
                </h3>
                <p>
                  {modal.type === "booking"
                    ? t(
                        "Your request has been received and scheduled in our care coordination system.",
                        "আপনার অনুরোধটি গৃহীত হয়েছে এবং আমাদের সমন্বয় ব্যবস্থায় নিবন্ধিত হয়েছে।",
                      )
                    : modal.mode === "signin"
                      ? t(
                          `Welcome back, ${currentUser?.fullName || "User"}.`,
                          `আবারও স্বাগতম, ${currentUser?.fullName || "ব্যবহারকারী"}।`,
                        )
                      : t(
                          `Welcome to Apon Bond, ${currentUser?.fullName || "User"}. Your ${modal.nurse ? "Nurse" : "Client"} account is ready.`,
                          `আপন বন্ডে স্বাগতম, ${currentUser?.fullName || "ব্যবহারকারী"}। আপনার ${modal.nurse ? "নার্স" : "ক্লায়েন্ট"} অ্যাকাউন্ট প্রস্তুত।`,
                        )}
                </p>

                {modal.type === "booking" && confirmedBooking && (
                  <div
                    style={{
                      background: "var(--tint-strong)",
                      border: "1px dashed var(--accent)",
                      borderRadius: "10px",
                      padding: "16px 20px",
                      margin: "16px 0",
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "10px",
                        color: "var(--muted)",
                        textTransform: "uppercase",
                        letterSpacing: "1.2px",
                        marginBottom: "6px",
                      }}
                    >
                      {t("Booking Reference Code", "বুকিং রেফারেন্স কোড")}
                    </div>
                    <div
                      style={{
                        fontSize: "22px",
                        fontWeight: "750",
                        color: "var(--accent)",
                        letterSpacing: "2px",
                      }}
                    >
                      {confirmedBooking.referenceCode}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: "var(--muted)",
                        marginTop: "8px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "2px",
                      }}
                    >
                      <span>
                        <strong>{t("Patient:", "রোগী:")}</strong> {confirmedBooking.patientName} (
                        {confirmedBooking.patientPhone})
                      </span>
                      <span>
                        <strong>{t("Service:", "সেবা:")}</strong> {confirmedBooking.serviceTitle}
                      </span>
                      <span>
                        <strong>{t("Area & Date:", "এলাকা ও তারিখ:")}</strong>{" "}
                        {confirmedBooking.area} · {confirmedBooking.preferredDate}
                      </span>
                    </div>
                  </div>
                )}

                <div className="preview-note" style={{ textAlign: "left", margin: "16px 0" }}>
                  <Icon name="shield" size={15} />
                  <span>
                    {modal.type === "booking"
                      ? t(
                          "Your booking has been securely saved in our database. Our healthcare team will contact you shortly.",
                          "আপনার বুকিং ডাটাবেজে নিরাপদে সংরক্ষিত হয়েছে। আমাদের হেলথকেয়ার টিম শীঘ্রই যোগাযোগ করবে।",
                        )
                      : modal.mode === "signup"
                        ? t(
                            "Your account has been securely created in our database. You can now log in anytime using your phone or email.",
                            "আপনার অ্যাকাউন্ট ডাটাবেজে নিরাপদে তৈরি হয়েছে। এখন যেকোনো সময় ফোন বা ইমেল দিয়ে লগইন করতে পারবেন।",
                          )
                        : t(
                            "Signed in securely. Your session and account data are preserved.",
                            "নিরাপদে সাইন ইন সম্পন্ন হয়েছে। আপনার সেশন ও অ্যাকাউন্টের তথ্য সংরক্ষিত আছে।",
                          )}
                  </span>
                </div>

                <div style={{ display: "flex", gap: "10px", width: "100%", flexWrap: "wrap" }}>
                  {currentUser && (
                    <button
                      className="button button-outline"
                      type="button"
                      style={{ flex: 1, minWidth: "140px" }}
                      onClick={() => openRoleDashboard(currentUser)}
                    >
                      {currentUser.role === "ADMIN"
                        ? t("Open Admin Portal", "অ্যাডমিন পোর্টাল খুলুন")
                        : currentUser.role === "EMPLOYEE"
                          ? t("Open Staff Portal", "কর্মী পোর্টাল খুলুন")
                          : currentUser.role === "NURSE"
                            ? t("Open Nurse Portal", "নার্স পোর্টাল খুলুন")
                            : t("Open Client Portal", "ক্লায়েন্ট পোর্টাল খুলুন")}
                    </button>
                  )}
                  {!currentUser && modal.type === "booking" && confirmedBooking && (
                    <button
                      className="button button-outline"
                      type="button"
                      style={{ flex: 1, minWidth: "140px" }}
                      onClick={() => {
                        const code = confirmedBooking.referenceCode;
                        open({ type: "tracking", initialRef: code });
                      }}
                    >
                      {t("Track Request", "ট্র্যাক করুন")}
                    </button>
                  )}
                  <button
                    className="button button-primary"
                    type="button"
                    style={{ flex: 1, minWidth: "120px" }}
                    onClick={() => {
                      setModal(null);
                      if (window.location.hash.startsWith("#/")) {
                        window.history.replaceState(null, "", window.location.pathname);
                      }
                    }}
                  >
                    {t("Done", "সম্পন্ন")}
                    <Icon name="check" size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  if (modal.type === "booking") {
                    handleBookingSubmit(e);
                  } else if (modal.type === "account") {
                    handleAuthSubmit(e, modal.mode, modal.nurse);
                  }
                }}
              >
                <p className="modal-description">
                  {modal.type === "booking"
                    ? t(
                        "Tell us a little about the support your family needs.",
                        "আপনার পরিবারের প্রয়োজনীয় সেবা সম্পর্কে একটু জানান।",
                      )
                    : modal.mode === "signin"
                      ? t(
                          "Sign in to access your Client, Nurse, Staff, or Admin portal.",
                          "আপনার ক্লায়েন্ট, নার্স, কর্মী বা অ্যাডমিন পোর্টালে প্রবেশ করুন।",
                        )
                      : modal.nurse
                        ? t(
                            "Bring your skills and compassion to families who need you.",
                            "আপনার দক্ষতা ও মমতা পৌঁছে দিন প্রয়োজনের পরিবারে।",
                          )
                        : t(
                            "A little closer to the care your family deserves.",
                            "আপনার পরিবারের প্রাপ্য যত্নের আরও কাছে।",
                          )}
                </p>

                {(bookingError || authError) && (
                  <div
                    style={{
                      background: "rgba(239, 68, 68, 0.08)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      color: "#ef4444",
                      borderRadius: "7px",
                      padding: "10px 14px",
                      fontSize: "12px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "15px",
                    }}
                  >
                    <Icon name="info" size={16} />
                    <span>{bookingError || authError}</span>
                  </div>
                )}

                {modal.type === "booking" && currentUser && currentUser.role === "PATIENT" && (
                  <div
                    style={{
                      marginBottom: "14px",
                      background: "var(--tint-subtle, #f8fafc)",
                      padding: "12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-subtle, #e2e8f0)",
                    }}
                  >
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "var(--text-main)", marginBottom: "6px" }}>
                      {t("Who is receiving care?", "সেবা কে গ্রহণ করবেন?")}
                    </label>
                    <select
                      value={selectedRecipientId}
                      onChange={(e) => {
                        const recId = e.target.value;
                        setSelectedRecipientId(recId);
                        const found = activeRecipients.find((r) => r.id === recId);
                        if (found) {
                          setBookingPatientName(found.fullName);
                          setBookingPatientPhone(found.primaryPhone || currentUser.phone || "");
                          if (found.address) setBookingArea(found.address);
                        } else {
                          setBookingPatientName(currentUser.fullName || "");
                          setBookingPatientPhone(currentUser.phone || "");
                          setBookingArea("");
                        }
                      }}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                        fontSize: "13px",
                        background: "#ffffff",
                      }}
                    >
                      <option value="">
                        {activeRecipients.length > 0
                          ? t("-- Select a Care Recipient (or specify below) --", "-- সেবাগ্রহীতা নির্বাচন করুন (অথবা নিচে লিখুন) --")
                          : t("Self / Someone else (Enter details below)", "নিজে / অন্য কেউ (নিচে বিবরণ লিখুন)")}
                      </option>
                      {activeRecipients.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.fullName} ({bn ? RELATIONSHIP_LABELS[r.relationship]?.bn : RELATIONSHIP_LABELS[r.relationship]?.en})
                        </option>
                      ))}
                      {activeRecipients.length > 0 && (
                        <option value="">
                          {t("+ Someone else (Enter name & phone below)", "+ অন্য কেউ (নিচে নাম ও ফোন লিখুন)")}
                        </option>
                      )}
                    </select>
                    {selectedRecipientId ? (
                      <div style={{ marginTop: "6px", fontSize: "11px", color: "#166534", fontWeight: 600 }}>
                        ✓ {t("Care recipient profile linked to this booking.", "এই বুকিংয়ের সাথে সেবাগ্রহীতার প্রোফাইল যুক্ত হবে।")}
                      </div>
                    ) : null}
                  </div>
                )}

                {(modal.type === "booking" || modal.mode === "signup") && (
                  <label>
                    {t("Full name", "পূর্ণ নাম")}
                    <input
                      name="name"
                      autoComplete="name"
                      placeholder={t("Your full name", "আপনার পূর্ণ নাম")}
                      value={modal.type === "booking" ? bookingPatientName : undefined}
                      onChange={modal.type === "booking" ? (e) => setBookingPatientName(e.target.value) : undefined}
                      required={modal.type === "booking" ? !selectedRecipientId : true}
                    />
                  </label>
                )}
                {modal.type === "account" && modal.mode === "signin" ? (
                  <label>
                    {t("Phone number or email address", "ফোন নম্বর বা ইমেল ঠিকানা")}
                    <input
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      placeholder={t("01XXXXXXXXX or user@gmail.com", "01XXXXXXXXX বা user@gmail.com")}
                      required
                    />
                  </label>
                ) : (
                  <>
                    <label>
                      {t("Phone number", "ফোন নম্বর")}
                      <input
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="01XXXXXXXXX"
                        pattern="(?:\\+?880|0)1[3-9][0-9]{8}"
                        title="Enter a valid Bangladesh mobile number, such as 01712345678"
                        value={modal.type === "booking" ? bookingPatientPhone : undefined}
                        onChange={modal.type === "booking" ? (e) => setBookingPatientPhone(e.target.value) : undefined}
                        required={modal.type === "booking" ? !selectedRecipientId : true}
                      />
                    </label>
                    {modal.type === "account" && modal.mode === "signup" && (
                      <label>
                        {t("Email address (optional)", "ইমেল ঠিকানা (ঐচ্ছিক)")}
                        <input
                          name="email"
                          type="email"
                          autoComplete="email"
                          placeholder={t("user@gmail.com", "user@gmail.com")}
                        />
                      </label>
                    )}
                  </>
                )}
                {modal.type === "booking" ? (
                  <>
                    <label>
                      {t("Service needed", "প্রয়োজনীয় সেবা")}
                      <select
                        key={modal.service?.id || "booking-service-select"}
                        name="service"
                        defaultValue={modal.service?.id ?? ""}
                        required
                      >
                        <option value="" disabled>
                          {t("Choose a service", "একটি সেবা বেছে নিন")}
                        </option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {bn ? s.bn || s.bnTitle : s.title}
                          </option>
                        ))}
                        {modal.service && !services.some((s) => s.id === modal.service!.id) && (
                          <option key={modal.service.id} value={modal.service.id}>
                            {bn ? modal.service.bn || modal.service.bnTitle : modal.service.title}
                          </option>
                        )}
                      </select>
                    </label>
                    <div className="form-row">
                      <label>
                        {t("Preferred date", "পছন্দের তারিখ")}
                        <input
                          name="date"
                          type="date"
                          min={new Date().toLocaleDateString("en-CA")}
                          required
                        />
                      </label>
                      <label>
                        {t("Your area", "আপনার এলাকা")}
                        <input
                          name="area"
                          placeholder={t("e.g. Dhanmondi", "যেমন: ধানমন্ডি")}
                          value={modal.type === "booking" ? bookingArea : undefined}
                          onChange={modal.type === "booking" ? (e) => setBookingArea(e.target.value) : undefined}
                          required
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <label>
                    {t("Password", "পাসওয়ার্ড")}
                    <input
                      name="password"
                      type="password"
                      autoComplete={modal.mode === "signin" ? "current-password" : "new-password"}
                      minLength={8}
                      placeholder={t("At least 8 characters", "কমপক্ষে ৮ অক্ষর")}
                      required
                    />
                  </label>
                )}

                <button
                  className="button button-primary modal-full"
                  type="submit"
                  disabled={bookingLoading || authLoading}
                >
                  {modal.type === "booking"
                    ? bookingLoading
                      ? t("Confirming Request...", "অনুরোধ নিশ্চিত করা হচ্ছে...")
                      : t("Confirm Care Request", "সেবার অনুরোধ নিশ্চিত করুন")
                    : modal.mode === "signin"
                      ? authLoading
                        ? t("Signing In...", "সাইন ইন হচ্ছে...")
                        : t("Sign In", "সাইন ইন করুন")
                      : authLoading
                        ? t("Creating Account...", "অ্যাকাউন্ট তৈরি হচ্ছে...")
                        : modal.nurse
                          ? t("Register as Nurse", "নার্স হিসেবে নিবন্ধন করুন")
                          : t("Create Client Account", "ক্লায়েন্ট অ্যাকাউন্ট তৈরি করুন")}
                  <Icon name="arrow" size={17} />
                </button>

                {modal.type === "account" && (
                  <p className="account-switch">
                    {modal.mode === "signin"
                      ? t("New to Apon Bond?", "আপন বন্ডে নতুন?")
                      : t("Already have an account?", "আগেই অ্যাকাউন্ট আছে?")}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        open({ ...modal, mode: modal.mode === "signin" ? "signup" : "signin" });
                      }}
                    >
                      {modal.mode === "signin" ? t("Sign Up", "সাইন আপ") : t("Sign In", "সাইন ইন")}
                    </button>
                  </p>
                )}
              </form>
            ))}
        </Modal>
      )}

      {activePortal && (activePortal === "admin" || activePortal === "employee") && currentUser && (currentUser.role === "ADMIN" || currentUser.role === "EMPLOYEE") && (
        <AdminPortal
          key={currentUser.id}
          currentUser={currentUser}
          onClose={closePortal}
          lang={lang}
          onUserUpdate={(updated) => setCurrentUser(updated)}
        />
      )}

      {activePortal === "nurse" && currentUser && (currentUser.role === "NURSE" || currentUser.role === "ADMIN") && (
        <NursePortal
          key={currentUser.id}
          currentUser={currentUser}
          onClose={closePortal}
          onLogout={handleLogout}
          lang={lang}
        />
      )}

      {activePortal === "patient" && currentUser && (
        <PatientPortal
          key={currentUser.id}
          currentUser={currentUser}
          onClose={closePortal}
          onLogout={handleLogout}
          onBookNewCare={() => {
            closePortal();
            open({ type: "booking" });
          }}
          lang={lang}
          initialTab={getPatientInitialTab()}
          onUserUpdate={(updated) => setCurrentUser(updated)}
        />
      )}

      {showNurseDirectory && (
        <NurseDirectory
          onClose={closeNurseDirectory}
          lang={lang}
          onToggleLang={() => setLang(lang === "en" ? "bn" : "en")}
          onVerifyId={(uid) => openVerification(uid)}
        />
      )}

      {showVerificationModal && (
        <IdentityVerificationModal
          initialId={verifyIdQuery}
          onClose={closeVerification}
          lang={lang}
        />
      )}
    </>
  );
}
