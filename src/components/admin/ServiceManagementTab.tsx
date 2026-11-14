import React, { useEffect, useMemo, useState } from "react";
import type { AuthUser } from "../../services/authApi";
import {
  getAdminCategories,
  getAdminServices,
  createAdminCategory,
  updateAdminCategory,
  updateAdminCategoryStatus,
  createAdminService,
  updateAdminService,
  updateAdminServiceStatus,
  type AdminCategory,
  type AdminService,
  type CreateCategoryPayload,
  type CreateServicePayload,
} from "../../services/adminServiceApi";
import { ImageUploadField } from "./ImageUploadField";

interface ServiceManagementTabProps {
  currentUser: AuthUser;
  lang: "en" | "bn";
}

type SubTab = "services" | "categories";

export const ServiceManagementTab: React.FC<ServiceManagementTabProps> = ({ currentUser: _currentUser, lang }) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  const [activeSubTab, setActiveSubTab] = useState<SubTab>("services");

  // Data state
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Filters state - Services
  const [serviceSearch, setServiceSearch] = useState("");
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState("all");
  const [serviceStatusFilter, setServiceStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Filters state - Categories
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryStatusFilter, setCategoryStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Modals state - Categories
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CreateCategoryPayload>({
    name: "",
    bnName: "",
    description: "",
    icon: "",
    imageUrl: "",
    displayOrder: 1,
  });

  // Category Deactivation Confirmation
  const [categoryToDeactivate, setCategoryToDeactivate] = useState<AdminCategory | null>(null);
  const [categoryDeactivating, setCategoryDeactivating] = useState(false);
  const [deactivateCategoryError, setDeactivateCategoryError] = useState<string | null>(null);

  // Modals state - Services
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState<AdminService | null>(null);
  const [serviceModalError, setServiceModalError] = useState<string | null>(null);
  const [serviceSaving, setServiceSaving] = useState(false);
  const [serviceForm, setServiceForm] = useState<{
    categoryId: string;
    title: string;
    bnTitle: string;
    description: string;
    bnDescription: string;
    price: number | "";
    pricingUnit: string;
    bnPricingUnit: string;
    duration: string;
    bnDuration: string;
    tag: string;
    includesText: string;
    imageUrl: string;
    isActive: boolean;
  }>({
    categoryId: "",
    title: "",
    bnTitle: "",
    description: "",
    bnDescription: "",
    price: "",
    pricingUnit: "per shift",
    bnPricingUnit: "প্রতি শিফট",
    duration: "12-hour shift",
    bnDuration: "১২ ঘণ্টার শিফট",
    tag: "",
    includesText: "",
    imageUrl: "",
    isActive: true,
  });

  // Service Deactivation Confirmation
  const [serviceToDeactivate, setServiceToDeactivate] = useState<AdminService | null>(null);
  const [serviceDeactivating, setServiceDeactivating] = useState(false);

  // Auto-dismiss success notifications
  useEffect(() => {
    if (successBanner) {
      const timer = setTimeout(() => setSuccessBanner(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successBanner]);

  // Load initial data
  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, srvs] = await Promise.all([getAdminCategories(), getAdminServices()]);
      setCategories(cats);
      setServices(srvs);
    } catch (err: any) {
      setError(err.message || t("Failed to load service management data.", "সেবা ব্যবস্থাপনা তথ্য লোড করা যায়নি।"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Category map for quick lookup
  const categoryMap = useMemo(() => {
    const map = new Map<string, AdminCategory>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  // Count active services per category
  const activeServiceCountPerCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of services) {
      if (s.isActive) {
        counts.set(s.categoryId, (counts.get(s.categoryId) || 0) + 1);
      }
    }
    return counts;
  }, [services]);

  // Total services per category
  const totalServiceCountPerCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of services) {
      counts.set(s.categoryId, (counts.get(s.categoryId) || 0) + 1);
    }
    return counts;
  }, [services]);

  // Filtered Categories
  const filteredCategories = useMemo(() => {
    return categories.filter((c) => {
      const matchesSearch =
        !categorySearch ||
        c.name.toLowerCase().includes(categorySearch.toLowerCase()) ||
        c.bnName.toLowerCase().includes(categorySearch.toLowerCase()) ||
        (c.description && c.description.toLowerCase().includes(categorySearch.toLowerCase()));

      const matchesStatus =
        categoryStatusFilter === "all"
          ? true
          : categoryStatusFilter === "active"
            ? c.isActive
            : !c.isActive;

      return matchesSearch && matchesStatus;
    });
  }, [categories, categorySearch, categoryStatusFilter]);

  // Filtered Services
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchesSearch =
        !serviceSearch ||
        s.title.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        s.bnTitle.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        (s.tag && s.tag.toLowerCase().includes(serviceSearch.toLowerCase()));

      const matchesCategory =
        serviceCategoryFilter === "all" || s.categoryId === serviceCategoryFilter;

      const matchesStatus =
        serviceStatusFilter === "all"
          ? true
          : serviceStatusFilter === "active"
            ? s.isActive
            : !s.isActive;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [services, serviceSearch, serviceCategoryFilter, serviceStatusFilter]);

  // =========================================================================
  // Category Form Handlers
  // =========================================================================
  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryModalError(null);
    setCategoryForm({
      name: "",
      bnName: "",
      description: "",
      icon: "plus",
      imageUrl: "",
      displayOrder: categories.length + 1,
    });
    setShowCategoryModal(true);
  };

  const openEditCategory = (cat: AdminCategory) => {
    setEditingCategory(cat);
    setCategoryModalError(null);
    setCategoryForm({
      name: cat.name,
      bnName: cat.bnName,
      description: cat.description || "",
      icon: cat.icon || "plus",
      imageUrl: cat.imageUrl || "",
      displayOrder: cat.displayOrder,
    });
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim() || categoryForm.name.trim().length < 2) {
      setCategoryModalError(t("Category English name must be at least 2 characters.", "ক্যাটাগরির ইংরেজি নাম ন্যূনতম ২ অক্ষরের হতে হবে।"));
      return;
    }
    if (!categoryForm.bnName.trim() || categoryForm.bnName.trim().length < 2) {
      setCategoryModalError(t("Category Bengali name must be at least 2 characters.", "ক্যাটাগরির বাংলা নাম ন্যূনতম ২ অক্ষরের হতে হবে।"));
      return;
    }

    setCategorySaving(true);
    setCategoryModalError(null);

    try {
      if (editingCategory) {
        const updated = await updateAdminCategory(editingCategory.id, {
          name: categoryForm.name.trim(),
          bnName: categoryForm.bnName.trim(),
          description: categoryForm.description?.trim() || undefined,
          icon: categoryForm.icon?.trim() || undefined,
          imageUrl: categoryForm.imageUrl?.trim() || undefined,
          displayOrder: Number(categoryForm.displayOrder) || 0,
        });
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setSuccessBanner(t(`Category "${updated.name}" updated successfully.`, `ক্যাটাগরি "${updated.name}" সফলভাবে আপডেট করা হয়েছে।`));
      } else {
        const created = await createAdminCategory({
          name: categoryForm.name.trim(),
          bnName: categoryForm.bnName.trim(),
          description: categoryForm.description?.trim() || undefined,
          icon: categoryForm.icon?.trim() || undefined,
          imageUrl: categoryForm.imageUrl?.trim() || undefined,
          displayOrder: Number(categoryForm.displayOrder) || 1,
        });
        setCategories((prev) => [...prev, created]);
        setSuccessBanner(t(`Category "${created.name}" created successfully.`, `নতুন ক্যাটাগরি "${created.name}" সফলভাবে যুক্ত হয়েছে।`));
      }
      setShowCategoryModal(false);
    } catch (err: any) {
      setCategoryModalError(err.message || t("Failed to save category.", "ক্যাটাগরি সংরক্ষণ ব্যর্থ হয়েছে।"));
    } finally {
      setCategorySaving(false);
    }
  };

  const handleToggleCategoryStatus = async (cat: AdminCategory) => {
    if (cat.isActive) {
      // Prompt confirmation before deactivating
      setDeactivateCategoryError(null);
      setCategoryToDeactivate(cat);
    } else {
      // Reactivate directly
      try {
        const updated = await updateAdminCategoryStatus(cat.id, true);
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setSuccessBanner(t(`Category "${cat.name}" activated successfully.`, `ক্যাটাগরি "${cat.name}" সক্রিয় করা হয়েছে।`));
      } catch (err: any) {
        setError(err.message || t("Failed to activate category.", "ক্যাটাগরি সক্রিয় করতে ব্যর্থ হয়েছে।"));
      }
    }
  };

  const confirmDeactivateCategory = async () => {
    if (!categoryToDeactivate) return;
    setCategoryDeactivating(true);
    setDeactivateCategoryError(null);
    try {
      const updated = await updateAdminCategoryStatus(categoryToDeactivate.id, false);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setSuccessBanner(t(`Category "${categoryToDeactivate.name}" deactivated.`, `ক্যাটাগরি "${categoryToDeactivate.name}" নিষ্ক্রিয় করা হয়েছে।`));
      setCategoryToDeactivate(null);
    } catch (err: any) {
      setDeactivateCategoryError(err.message || t("Cannot deactivate category.", "ক্যাটাগরি নিষ্ক্রিয় করা সম্ভব হয়নি।"));
    } finally {
      setCategoryDeactivating(false);
    }
  };

  // =========================================================================
  // Service Form Handlers
  // =========================================================================
  const openCreateService = () => {
    setEditingService(null);
    setServiceModalError(null);
    const activeCats = categories.filter((c) => c.isActive);
    setServiceForm({
      categoryId: activeCats.length > 0 ? activeCats[0].id : "",
      title: "",
      bnTitle: "",
      description: "",
      bnDescription: "",
      price: "",
      pricingUnit: "per shift",
      bnPricingUnit: "প্রতি শিফট",
      duration: "12-hour shift",
      bnDuration: "১২ ঘণ্টার শিফট",
      tag: "",
      includesText: "",
      imageUrl: "",
      isActive: true,
    });
    setShowServiceModal(true);
  };

  const openEditService = (srv: AdminService) => {
    setEditingService(srv);
    setServiceModalError(null);
    setServiceForm({
      categoryId: srv.categoryId,
      title: srv.title,
      bnTitle: srv.bnTitle,
      description: srv.description,
      bnDescription: srv.bnDescription,
      price: srv.price,
      pricingUnit: srv.pricingUnit,
      bnPricingUnit: srv.bnPricingUnit,
      duration: srv.duration,
      bnDuration: srv.bnDuration,
      tag: srv.tag || "",
      includesText: Array.isArray(srv.includes) ? srv.includes.join("\n") : "",
      imageUrl: srv.imageUrl || "",
      isActive: srv.isActive,
    });
    setShowServiceModal(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.title.trim() || serviceForm.title.trim().length < 2) {
      setServiceModalError(t("Service English title must be at least 2 characters.", "সেবার ইংরেজি নাম ন্যূনতম ২ অক্ষরের হতে হবে।"));
      return;
    }
    if (!serviceForm.bnTitle.trim() || serviceForm.bnTitle.trim().length < 2) {
      setServiceModalError(t("Service Bengali title must be at least 2 characters.", "সেবার বাংলা নাম ন্যূনতম ২ অক্ষরের হতে হবে।"));
      return;
    }
    if (!serviceForm.categoryId) {
      setServiceModalError(t("Please select a service category.", "অনুগ্রহ করে একটি সেবা ক্যাটাগরি নির্বাচন করুন।"));
      return;
    }

    const selectedCat = categoryMap.get(serviceForm.categoryId);
    if (!editingService && (!selectedCat || !selectedCat.isActive)) {
      setServiceModalError(t("Cannot create an active service under an inactive category.", "নিষ্ক্রিয় ক্যাটাগরির অধীনে সক্রিয় সেবা তৈরি করা সম্ভব নয়।"));
      return;
    }

    if (serviceForm.price === "" || isNaN(Number(serviceForm.price)) || Number(serviceForm.price) < 0) {
      setServiceModalError(t("Price must be a valid non-negative number.", "মূল্য অবশ্যই একটি ধনাত্মক বা শূন্য সংখ্যা হতে হবে।"));
      return;
    }
    if (!serviceForm.pricingUnit.trim()) {
      setServiceModalError(t("Pricing unit is required (e.g. per shift).", "মূল্য ইউনিট আবশ্যক (যেমন: প্রতি শিফট)।"));
      return;
    }
    if (!serviceForm.bnPricingUnit.trim()) {
      setServiceModalError(t("Bengali pricing unit is required.", "বাংলা মূল্য ইউনিট আবশ্যক।"));
      return;
    }
    if (!serviceForm.duration.trim()) {
      setServiceModalError(t("Duration is required.", "সময়কাল আবশ্যক।"));
      return;
    }
    if (!serviceForm.bnDuration.trim()) {
      setServiceModalError(t("Bengali duration is required.", "বাংলা সময়কাল আবশ্যক।"));
      return;
    }
    if (!serviceForm.description.trim() || serviceForm.description.trim().length < 5) {
      setServiceModalError(t("English description must be at least 5 characters.", "ইংরেজি বিবরণী ন্যূনতম ৫ অক্ষরের হতে হবে।"));
      return;
    }
    if (!serviceForm.bnDescription.trim() || serviceForm.bnDescription.trim().length < 5) {
      setServiceModalError(t("Bengali description must be at least 5 characters.", "বাংলা বিবরণী ন্যূনতম ৫ অক্ষরের হতে হবে।"));
      return;
    }

    const parsedIncludes = serviceForm.includesText
      .split("\n")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    setServiceSaving(true);
    setServiceModalError(null);

    try {
      if (editingService) {
        const updated = await updateAdminService(editingService.id, {
          categoryId: serviceForm.categoryId,
          title: serviceForm.title.trim(),
          bnTitle: serviceForm.bnTitle.trim(),
          description: serviceForm.description.trim(),
          bnDescription: serviceForm.bnDescription.trim(),
          price: Number(serviceForm.price),
          pricingUnit: serviceForm.pricingUnit.trim(),
          bnPricingUnit: serviceForm.bnPricingUnit.trim(),
          duration: serviceForm.duration.trim(),
          bnDuration: serviceForm.bnDuration.trim(),
          tag: serviceForm.tag.trim() || null,
          includes: parsedIncludes,
          imageUrl: serviceForm.imageUrl.trim() || null,
          isActive: serviceForm.isActive,
        });

        setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setSuccessBanner(
          t(
            `Service "${updated.title}" and price (৳${updated.price.toLocaleString()}) updated successfully.`,
            `সেবা "${updated.title}" ও মূল্য (৳${updated.price.toLocaleString()}) সফলভাবে আপডেট হয়েছে।`,
          ),
        );
      } else {
        const payload: CreateServicePayload = {
          categoryId: serviceForm.categoryId,
          title: serviceForm.title.trim(),
          bnTitle: serviceForm.bnTitle.trim(),
          description: serviceForm.description.trim(),
          bnDescription: serviceForm.bnDescription.trim(),
          price: Number(serviceForm.price),
          pricingUnit: serviceForm.pricingUnit.trim(),
          bnPricingUnit: serviceForm.bnPricingUnit.trim(),
          duration: serviceForm.duration.trim(),
          bnDuration: serviceForm.bnDuration.trim(),
          tag: serviceForm.tag.trim() || null,
          includes: parsedIncludes,
          imageUrl: serviceForm.imageUrl.trim() || null,
          isActive: serviceForm.isActive,
        };
        const created = await createAdminService(payload);
        setServices((prev) => [...prev, created]);
        setSuccessBanner(t(`Service "${created.title}" created successfully.`, `নতুন সেবা "${created.title}" সফলভাবে তৈরি হয়েছে।`));
      }
      setShowServiceModal(false);
    } catch (err: any) {
      setServiceModalError(err.message || t("Failed to save service.", "সেবা সংরক্ষণ ব্যর্থ হয়েছে।"));
    } finally {
      setServiceSaving(false);
    }
  };

  const handleToggleServiceStatus = async (srv: AdminService) => {
    if (srv.isActive) {
      setServiceToDeactivate(srv);
    } else {
      // Check if parent category is active
      const parentCat = categoryMap.get(srv.categoryId);
      if (parentCat && !parentCat.isActive) {
        setError(
          t(
            `Cannot activate service because its category "${parentCat.name}" is deactivated. Please activate the category first.`,
            `ক্যাটাগরি "${parentCat.name}" নিষ্ক্রিয় থাকায় সেবাটি সক্রিয় করা যাচ্ছে না। প্রথমে ক্যাটাগরি সক্রিয় করুন।`,
          ),
        );
        return;
      }
      try {
        const updated = await updateAdminServiceStatus(srv.id, true);
        setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        setSuccessBanner(t(`Service "${srv.title}" activated successfully.`, `সেবা "${srv.title}" সক্রিয় করা হয়েছে।`));
      } catch (err: any) {
        setError(err.message || t("Failed to activate service.", "সেবা সক্রিয় করতে ব্যর্থ হয়েছে।"));
      }
    }
  };

  const confirmDeactivateService = async () => {
    if (!serviceToDeactivate) return;
    setServiceDeactivating(true);
    try {
      const updated = await updateAdminServiceStatus(serviceToDeactivate.id, false);
      setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSuccessBanner(t(`Service "${serviceToDeactivate.title}" deactivated.`, `সেবা "${serviceToDeactivate.title}" নিষ্ক্রিয় করা হয়েছে।`));
      setServiceToDeactivate(null);
    } catch (err: any) {
      setError(err.message || t("Failed to deactivate service.", "সেবা নিষ্ক্রিয় করা যায়নি।"));
    } finally {
      setServiceDeactivating(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", width: "100%", maxWidth: "100%", boxSizing: "border-box", overflowX: "hidden" }}>
      {/* Header & Sub-Tab Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h1 style={{ fontSize: "24px", fontWeight: 800, margin: 0, color: "#042F2E" }}>
            {t("Service Management & Admin Pricing", "সেবা ও মূল্য তালিকা ব্যবস্থাপনা")}
          </h1>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "14px" }}>
            {t(
              "Configure clinical service packages, category taxonomy, and admin-controlled hourly & shift pricing.",
              "ক্লিনিক্যাল সেবা প্যাকেজ, ক্যাটাগরি এবং শিফট ও ভিজিট রেট সম্পূর্ণ নিয়ন্ত্রণ করুন।",
            )}
          </p>
        </div>

        {/* Sub-Tabs Switcher */}
        <div
          style={{
            display: "flex",
            background: "#f1f5f9",
            padding: "4px",
            borderRadius: "10px",
            border: "1px solid #e2e8f0",
          }}
        >
          <button
            onClick={() => setActiveSubTab("services")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 18px",
              borderRadius: "8px",
              border: "none",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              background: activeSubTab === "services" ? "#0D9488" : "transparent",
              color: activeSubTab === "services" ? "#ffffff" : "#475569",
              transition: "all 0.15s ease",
              boxShadow: activeSubTab === "services" ? "0 2px 4px rgba(13,148,136,0.2)" : "none",
            }}
          >
            <span>🏷️</span>
            <span>{t("Services & Pricing", "সেবা ও মূল্য")}</span>
            <span
              style={{
                fontSize: "11px",
                padding: "2px 7px",
                borderRadius: "12px",
                background: activeSubTab === "services" ? "rgba(255,255,255,0.25)" : "#e2e8f0",
                color: activeSubTab === "services" ? "#ffffff" : "#64748b",
              }}
            >
              {services.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab("categories")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 18px",
              borderRadius: "8px",
              border: "none",
              fontSize: "13px",
              fontWeight: 700,
              cursor: "pointer",
              background: activeSubTab === "categories" ? "#0D9488" : "transparent",
              color: activeSubTab === "categories" ? "#ffffff" : "#475569",
              transition: "all 0.15s ease",
              boxShadow: activeSubTab === "categories" ? "0 2px 4px rgba(13,148,136,0.2)" : "none",
            }}
          >
            <span>📁</span>
            <span>{t("Categories", "ক্যাটাগরি")}</span>
            <span
              style={{
                fontSize: "11px",
                padding: "2px 7px",
                borderRadius: "12px",
                background: activeSubTab === "categories" ? "rgba(255,255,255,0.25)" : "#e2e8f0",
                color: activeSubTab === "categories" ? "#ffffff" : "#64748b",
              }}
            >
              {categories.length}
            </span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div
          style={{
            background: "#DCFCE7",
            border: "1px solid #BBF7D0",
            color: "#166534",
            padding: "12px 16px",
            borderRadius: "8px",
            fontSize: "14px",
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span>✅</span>
            <span>{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner(null)}
            style={{
              background: "transparent",
              border: "none",
              color: "#166534",
              fontWeight: 800,
              cursor: "pointer",
              fontSize: "16px",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Error Notification Banner */}
      {error && (
        <div
          style={{
            background: "#FEE2E2",
            border: "1px solid #FECACA",
            color: "#991B1B",
            padding: "12px 16px",
            borderRadius: "8px",
            fontSize: "14px",
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span>⚠️</span>
            <span>{error}</span>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={loadData}
              style={{
                background: "#991B1B",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "4px 10px",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {t("Retry", "পুনরায় চেষ্টা")}
            </button>
            <button
              onClick={() => setError(null)}
              style={{
                background: "transparent",
                border: "none",
                color: "#991B1B",
                fontWeight: 800,
                cursor: "pointer",
                fontSize: "16px",
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 1: SERVICES & PRICING */}
      {/* ===================================================================== */}
      {activeSubTab === "services" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Action Toolbar & Filters */}
          <div
            className="admin-toolbar-row"
            style={{
              background: "#ffffff",
              padding: "16px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div className="admin-toolbar-filters" style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", flex: 1 }}>
              {/* Search */}
              <div className="admin-search-box">
                <input
                  type="text"
                  placeholder={t("Search service title or tag...", "সেবার নাম বা ট্যাগ খুঁজুন...")}
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px 9px 34px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                <span style={{ position: "absolute", left: "10px", top: "10px", color: "#94a3b8", fontSize: "14px" }}>
                  🔍
                </span>
              </div>

              {/* Category Filter */}
              <select
                value={serviceCategoryFilter}
                onChange={(e) => setServiceCategoryFilter(e.target.value)}
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  background: "#ffffff",
                  color: "#334155",
                  fontWeight: 500,
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="all">{t("All Categories", "সকল ক্যাটাগরি")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({bn ? c.bnName : c.name})
                  </option>
                ))}
              </select>

              {/* Status Filter */}
              <div className="admin-status-filter-group" style={{ display: "flex", gap: "4px" }}>
                {(["all", "active", "inactive"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setServiceStatusFilter(st)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      background: serviceStatusFilter === st ? "#0D9488" : "#ffffff",
                      color: serviceStatusFilter === st ? "#ffffff" : "#475569",
                      transition: "all 0.1s ease",
                    }}
                  >
                    {st === "all" ? t("All", "সকল") : st === "active" ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Buttons: Add Service & Refresh */}
            <div className="admin-toolbar-actions" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <button
                onClick={loadData}
                disabled={loading}
                title={t("Refresh list", "রিফ্রেশ করুন")}
                style={{
                  padding: "9px 14px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                🔄 {t("Refresh", "রিফ্রেশ")}
              </button>

              <button
                onClick={openCreateService}
                style={{
                  background: "#0D9488",
                  color: "#ffffff",
                  border: "none",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                }}
              >
                <span>➕</span>
                <span>{t("Add New Service", "নতুন সেবা যুক্ত করুন")}</span>
              </button>
            </div>
          </div>

          {/* Services Table Card */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              overflow: "hidden",
            }}
          >
            {loading ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
                <p style={{ margin: 0, fontWeight: 600 }}>{t("Loading service catalog and pricing...", "সেবা তালিকা ও মূল্য লোড হচ্ছে...")}</p>
              </div>
            ) : filteredServices.length === 0 ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "32px", marginBottom: "8px" }}>📋</div>
                <h3 style={{ margin: "0 0 6px", color: "#042F2E", fontSize: "16px" }}>
                  {t("No services found", "কোন সেবা পাওয়া যায়নি")}
                </h3>
                <p style={{ margin: "0 0 16px", fontSize: "13px" }}>
                  {serviceSearch || serviceCategoryFilter !== "all" || serviceStatusFilter !== "all"
                    ? t("Try adjusting your search query or filter selection.", "অনুসন্ধান ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।")
                    : t("Start by creating your first healthcare service offering.", "আপনার প্রথম স্বাস্থ্যসেবা প্যাকেজ তৈরি করুন।")}
                </p>
                <button
                  onClick={openCreateService}
                  style={{
                    background: "#0D9488",
                    color: "#ffffff",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("+ Create Service", "+ নতুন সেবা তৈরি")}
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table View (> 640px) */}
                <div className="admin-table-desktop">
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Service Title", "সেবার নাম")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Category", "ক্যাটাগরি")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Price (BDT ৳)", "নির্ধারিত মূল্য")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Shift / Duration", "শিফট / সময়কাল")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Status", "স্ট্যাটাস")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700, textAlign: "right" }}>{t("Actions", "অ্যাকশন")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredServices.map((srv) => {
                        const cat = categoryMap.get(srv.categoryId);
                        return (
                          <tr
                            key={srv.id}
                            style={{
                              borderBottom: "1px solid #f1f5f9",
                              transition: "background 0.1s",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                          >
                            {/* Title & Bengali with Thumbnail */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                {srv.imageUrl ? (
                                  <img
                                    src={srv.imageUrl}
                                    alt={srv.title}
                                    style={{
                                      width: "40px",
                                      height: "40px",
                                      borderRadius: "8px",
                                      objectFit: "cover",
                                      border: "1px solid #e2e8f0",
                                      flexShrink: 0,
                                    }}
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = "none";
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: "40px",
                                      height: "40px",
                                      borderRadius: "8px",
                                      background: "#f1f5f9",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "18px",
                                      border: "1px solid #e2e8f0",
                                      flexShrink: 0,
                                    }}
                                  >
                                    🏷️
                                  </div>
                                )}
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "14px" }}>{srv.title}</div>
                                  <div style={{ color: "#64748b", fontSize: "12px", marginTop: "2px" }}>{srv.bnTitle}</div>
                                  {srv.tag && (
                                    <span
                                      style={{
                                        display: "inline-block",
                                        marginTop: "4px",
                                        background: "#e0f2fe",
                                        color: "#0369a1",
                                        padding: "2px 8px",
                                        borderRadius: "10px",
                                        fontSize: "11px",
                                        fontWeight: 600,
                                      }}
                                    >
                                      {srv.tag}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Category Badge */}
                            <td style={{ padding: "14px 16px" }}>
                              {cat ? (
                                <div>
                                  <span
                                    style={{
                                      display: "inline-block",
                                      background: cat.isActive ? "#f0fdf4" : "#f1f5f9",
                                      color: cat.isActive ? "#15803d" : "#64748b",
                                      border: `1px solid ${cat.isActive ? "#bbf7d0" : "#e2e8f0"}`,
                                      padding: "3px 9px",
                                      borderRadius: "12px",
                                      fontSize: "12px",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {cat.name}
                                  </span>
                                  {!cat.isActive && (
                                    <div style={{ fontSize: "11px", color: "#dc2626", marginTop: "2px" }}>
                                      ⚠️ {t("Category Inactive", "ক্যাটাগরি নিষ্ক্রিয়")}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: "#94a3b8" }}>—</span>
                              )}
                            </td>

                            {/* Price & Unit */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ color: "#042F2E", fontWeight: 800, fontSize: "15px" }}>
                                ৳{srv.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                              <div style={{ color: "#64748b", fontSize: "12px" }}>
                                / {bn ? srv.bnPricingUnit : srv.pricingUnit}
                              </div>
                            </td>

                            {/* Duration */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ fontWeight: 600, color: "#334155" }}>{srv.duration}</div>
                              <div style={{ color: "#64748b", fontSize: "12px" }}>{srv.bnDuration}</div>
                            </td>

                            {/* Status */}
                            <td style={{ padding: "14px 16px" }}>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "4px 10px",
                                  borderRadius: "12px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  background: srv.isActive ? "#DCFCE7" : "#F1F5F9",
                                  color: srv.isActive ? "#166534" : "#64748b",
                                  border: `1px solid ${srv.isActive ? "#BBF7D0" : "#E2E8F0"}`,
                                }}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    background: srv.isActive ? "#16a34a" : "#94a3b8",
                                  }}
                                />
                                {srv.isActive ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                              </span>
                            </td>

                            {/* Actions */}
                            <td style={{ padding: "14px 16px", textAlign: "right" }}>
                              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                                <button
                                  onClick={() => openEditService(srv)}
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0D9488",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    transition: "all 0.1s",
                                  }}
                                  title={t("Edit service information and pricing", "সেবার তথ্য ও মূল্য সম্পাদনা করুন")}
                                >
                                  ✏️ {t("Edit & Price", "সম্পাদনা ও মূল্য")}
                                </button>

                                <button
                                  onClick={() => handleToggleServiceStatus(srv)}
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    border: srv.isActive ? "1px solid #fecaca" : "1px solid #bbf7d0",
                                    background: srv.isActive ? "#fef2f2" : "#f0fdf4",
                                    color: srv.isActive ? "#dc2626" : "#15803d",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  {srv.isActive ? t("Deactivate", "নিষ্ক্রিয় করুন") : t("Activate", "সক্রিয় করুন")}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View (<= 640px) */}
                <div className="admin-cards-mobile">
                  {filteredServices.map((srv) => {
                    const cat = categoryMap.get(srv.categoryId);
                    return (
                      <div
                        key={`card-${srv.id}`}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "12px",
                          padding: "14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "12px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        {/* Header: Image + Title/BN + Status Badge */}
                        <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                          {srv.imageUrl ? (
                            <img
                              src={srv.imageUrl}
                              alt={srv.title}
                              style={{
                                width: "48px",
                                height: "48px",
                                borderRadius: "8px",
                                objectFit: "cover",
                                border: "1px solid #e2e8f0",
                                flexShrink: 0,
                              }}
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: "48px",
                                height: "48px",
                                borderRadius: "8px",
                                background: "#f1f5f9",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "20px",
                                border: "1px solid #e2e8f0",
                                flexShrink: 0,
                              }}
                            >
                              🏷️
                            </div>
                          )}

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                              <div>
                                <h4 style={{ margin: 0, fontWeight: 700, color: "#0f172a", fontSize: "14px", lineHeight: "1.3" }}>
                                  {srv.title}
                                </h4>
                                <div style={{ color: "#64748b", fontSize: "12px", marginTop: "2px" }}>
                                  {srv.bnTitle}
                                </div>
                              </div>
                              {/* Status Badge */}
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  padding: "3px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  background: srv.isActive ? "#DCFCE7" : "#F1F5F9",
                                  color: srv.isActive ? "#166534" : "#64748b",
                                  border: `1px solid ${srv.isActive ? "#BBF7D0" : "#E2E8F0"}`,
                                  flexShrink: 0,
                                }}
                              >
                                <span
                                  style={{
                                    width: "5px",
                                    height: "5px",
                                    borderRadius: "50%",
                                    background: srv.isActive ? "#16a34a" : "#94a3b8",
                                  }}
                                />
                                {srv.isActive ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                              </span>
                            </div>

                            {/* Tag */}
                            {srv.tag && (
                              <span
                                style={{
                                  display: "inline-block",
                                  marginTop: "6px",
                                  background: "#e0f2fe",
                                  color: "#0369a1",
                                  padding: "2px 8px",
                                  borderRadius: "10px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                }}
                              >
                                {srv.tag}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Details Grid: Category, Duration, Price */}
                        <div
                          style={{
                            background: "#f8fafc",
                            borderRadius: "8px",
                            padding: "10px 12px",
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "8px",
                            fontSize: "12px",
                          }}
                        >
                          {/* Category */}
                          <div>
                            <span style={{ color: "#64748b", display: "block", fontSize: "11px", marginBottom: "2px" }}>
                              {t("Category", "ক্যাটাগরি")}
                            </span>
                            {cat ? (
                              <span
                                style={{
                                  fontWeight: 600,
                                  color: cat.isActive ? "#15803d" : "#64748b",
                                }}
                              >
                                {cat.name}
                                {!cat.isActive && " (Inactive)"}
                              </span>
                            ) : (
                              <span style={{ color: "#94a3b8" }}>—</span>
                            )}
                          </div>

                          {/* Duration */}
                          <div>
                            <span style={{ color: "#64748b", display: "block", fontSize: "11px", marginBottom: "2px" }}>
                              {t("Duration", "সময়কাল")}
                            </span>
                            <span style={{ fontWeight: 600, color: "#334155" }}>
                              {srv.duration}
                            </span>
                          </div>

                          {/* Price & Unit */}
                          <div style={{ gridColumn: "1 / -1", paddingTop: "6px", borderTop: "1px dashed #e2e8f0" }}>
                            <span style={{ color: "#64748b", fontSize: "11px", marginRight: "6px" }}>
                              {t("Price", "মূল্য")}:
                            </span>
                            <span style={{ color: "#042F2E", fontWeight: 800, fontSize: "15px" }}>
                              ৳{srv.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span style={{ color: "#64748b", fontSize: "12px", marginLeft: "4px" }}>
                              / {bn ? srv.bnPricingUnit : srv.pricingUnit}
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div style={{ display: "flex", gap: "8px", paddingTop: "2px" }}>
                          <button
                            onClick={() => openEditService(srv)}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              background: "#ffffff",
                              color: "#0D9488",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              textAlign: "center",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "4px",
                            }}
                            title={t("Edit service information and pricing", "সেবার তথ্য ও মূল্য সম্পাদনা করুন")}
                          >
                            ✏️ {t("Edit & Price", "সম্পাদনা ও মূল্য")}
                          </button>

                          <button
                            onClick={() => handleToggleServiceStatus(srv)}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: srv.isActive ? "1px solid #fecaca" : "1px solid #bbf7d0",
                              background: srv.isActive ? "#fef2f2" : "#f0fdf4",
                              color: srv.isActive ? "#dc2626" : "#15803d",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              textAlign: "center",
                            }}
                          >
                            {srv.isActive ? t("Deactivate", "নিষ্ক্রিয় করুন") : t("Activate", "সক্রিয় করুন")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: CATEGORIES */}
      {/* ===================================================================== */}
      {activeSubTab === "categories" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {/* Action Toolbar & Filters */}
          <div
            className="admin-toolbar-row"
            style={{
              background: "#ffffff",
              padding: "16px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div className="admin-toolbar-filters" style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", flex: 1 }}>
              {/* Search */}
              <div className="admin-search-box">
                <input
                  type="text"
                  placeholder={t("Search categories...", "ক্যাটাগরি খুঁজুন...")}
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px 9px 34px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                <span style={{ position: "absolute", left: "10px", top: "10px", color: "#94a3b8", fontSize: "14px" }}>
                  🔍
                </span>
              </div>

              {/* Status Filter */}
              <div className="admin-status-filter-group" style={{ display: "flex", gap: "4px" }}>
                {(["all", "active", "inactive"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setCategoryStatusFilter(st)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      background: categoryStatusFilter === st ? "#0D9488" : "#ffffff",
                      color: categoryStatusFilter === st ? "#ffffff" : "#475569",
                      transition: "all 0.1s ease",
                    }}
                  >
                    {st === "all" ? t("All", "সকল") : st === "active" ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Buttons: Add Category & Refresh */}
            <div className="admin-toolbar-actions" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <button
                onClick={loadData}
                disabled={loading}
                title={t("Refresh list", "রিফ্রেশ করুন")}
                style={{
                  padding: "9px 14px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                🔄 {t("Refresh", "রিফ্রেশ")}
              </button>

              <button
                onClick={openCreateCategory}
                style={{
                  background: "#0D9488",
                  color: "#ffffff",
                  border: "none",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                }}
              >
                <span>➕</span>
                <span>{t("Add New Category", "নতুন ক্যাটাগরি যুক্ত করুন")}</span>
              </button>
            </div>
          </div>

          {/* Categories Grid / Table */}
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              overflow: "hidden",
            }}
          >
            {loading ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
                <p style={{ margin: 0, fontWeight: 600 }}>{t("Loading categories...", "ক্যাটাগরি তালিকা লোড হচ্ছে...")}</p>
              </div>
            ) : filteredCategories.length === 0 ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "32px", marginBottom: "8px" }}>📁</div>
                <h3 style={{ margin: "0 0 6px", color: "#042F2E", fontSize: "16px" }}>
                  {t("No categories found", "কোন ক্যাটাগরি পাওয়া যায়নি")}
                </h3>
                <p style={{ margin: "0 0 16px", fontSize: "13px" }}>
                  {categorySearch || categoryStatusFilter !== "all"
                    ? t("Try adjusting your search query or filter selection.", "অনুসন্ধান ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।")
                    : t("Start by creating your first service category.", "আপনার প্রথম সেবা ক্যাটাগরি তৈরি করুন।")}
                </p>
                <button
                  onClick={openCreateCategory}
                  style={{
                    background: "#0D9488",
                    color: "#ffffff",
                    border: "none",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("+ Create Category", "+ নতুন ক্যাটাগরি তৈরি")}
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table View (> 640px) */}
                <div className="admin-table-desktop">
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", color: "#475569" }}>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Category Name", "ক্যাটাগরির নাম")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Description", "বিবরণ")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Display Order", "ক্রম")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Services Count", "সেবার সংখ্যা")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700 }}>{t("Status", "স্ট্যাটাস")}</th>
                        <th style={{ padding: "12px 16px", fontWeight: 700, textAlign: "right" }}>{t("Actions", "অ্যাকশন")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCategories.map((cat) => {
                        const activeCount = activeServiceCountPerCategory.get(cat.id) || 0;
                        const totalCount = totalServiceCountPerCategory.get(cat.id) || 0;
                        return (
                          <tr
                            key={cat.id}
                            style={{
                              borderBottom: "1px solid #f1f5f9",
                              transition: "background 0.1s",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "#f8fafc")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                          >
                            {/* Name & Bengali */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                {cat.imageUrl ? (
                                  <img
                                    src={cat.imageUrl}
                                    alt={cat.name}
                                    style={{
                                      width: "36px",
                                      height: "36px",
                                      borderRadius: "8px",
                                      objectFit: "cover",
                                      border: "1px solid #cbd5e1",
                                      flexShrink: 0,
                                    }}
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = "none";
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: "36px",
                                      height: "36px",
                                      borderRadius: "8px",
                                      background: "#f0fdf4",
                                      color: "#15803d",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: 800,
                                      fontSize: "16px",
                                      border: "1px solid #bbf7d0",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {cat.icon === "plus" ? "➕" : cat.icon === "heart" ? "❤️" : "📁"}
                                  </div>
                                )}
                                <div>
                                  <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "14px" }}>{cat.name}</div>
                                  <div style={{ color: "#64748b", fontSize: "12px", marginTop: "1px" }}>{cat.bnName}</div>
                                </div>
                              </div>
                            </td>

                            {/* Description */}
                            <td style={{ padding: "14px 16px", color: "#475569", maxWidth: "280px" }}>
                              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {cat.description || t("No description provided", "কোন বিবরণ নেই")}
                              </div>
                            </td>

                            {/* Display Order */}
                            <td style={{ padding: "14px 16px" }}>
                              <span
                                style={{
                                  background: "#f1f5f9",
                                  color: "#475569",
                                  padding: "3px 8px",
                                  borderRadius: "6px",
                                  fontWeight: 700,
                                  fontSize: "12px",
                                }}
                              >
                                #{cat.displayOrder}
                              </span>
                            </td>

                            {/* Services Count */}
                            <td style={{ padding: "14px 16px" }}>
                              <div style={{ fontWeight: 700, color: "#334155" }}>
                                {activeCount} {t("active", "সক্রিয়")}
                              </div>
                              <div style={{ color: "#64748b", fontSize: "11px" }}>
                                ({totalCount} {t("total packages", "মোট প্যাকেজ")})
                              </div>
                            </td>

                            {/* Status */}
                            <td style={{ padding: "14px 16px" }}>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  padding: "4px 10px",
                                  borderRadius: "12px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  background: cat.isActive ? "#DCFCE7" : "#F1F5F9",
                                  color: cat.isActive ? "#166534" : "#64748b",
                                  border: `1px solid ${cat.isActive ? "#BBF7D0" : "#E2E8F0"}`,
                                }}
                              >
                                <span
                                  style={{
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    background: cat.isActive ? "#16a34a" : "#94a3b8",
                                  }}
                                />
                                {cat.isActive ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                              </span>
                            </td>

                            {/* Actions */}
                            <td style={{ padding: "14px 16px", textAlign: "right" }}>
                              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                                <button
                                  onClick={() => openEditCategory(cat)}
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    color: "#0D9488",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                  title={t("Edit category", "ক্যাটাগরি সম্পাদনা করুন")}
                                >
                                  ✏️ {t("Edit", "সম্পাদনা")}
                                </button>

                                <button
                                  onClick={() => handleToggleCategoryStatus(cat)}
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    border: cat.isActive ? "1px solid #fecaca" : "1px solid #bbf7d0",
                                    background: cat.isActive ? "#fef2f2" : "#f0fdf4",
                                    color: cat.isActive ? "#dc2626" : "#15803d",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                  }}
                                >
                                  {cat.isActive ? t("Deactivate", "নিষ্ক্রিয় করুন") : t("Activate", "সক্রিয় করুন")}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View (<= 640px) */}
                <div className="admin-cards-mobile">
                  {filteredCategories.map((cat) => {
                    const activeCount = activeServiceCountPerCategory.get(cat.id) || 0;
                    const totalCount = totalServiceCountPerCategory.get(cat.id) || 0;
                    return (
                      <div
                        key={`cat-card-${cat.id}`}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "12px",
                          padding: "14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "12px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        {/* Header: Icon/Image + Name/BN + Status Badge */}
                        <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                          {cat.imageUrl ? (
                            <img
                              src={cat.imageUrl}
                              alt={cat.name}
                              style={{
                                width: "44px",
                                height: "44px",
                                borderRadius: "8px",
                                objectFit: "cover",
                                border: "1px solid #cbd5e1",
                                flexShrink: 0,
                              }}
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: "44px",
                                height: "44px",
                                borderRadius: "8px",
                                background: "#f0fdf4",
                                color: "#15803d",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: 800,
                                fontSize: "18px",
                                border: "1px solid #bbf7d0",
                                flexShrink: 0,
                              }}
                            >
                              {cat.icon === "plus" ? "➕" : cat.icon === "heart" ? "❤️" : "📁"}
                            </div>
                          )}

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                              <div>
                                <h4 style={{ margin: 0, fontWeight: 700, color: "#0f172a", fontSize: "14px", lineHeight: "1.3" }}>
                                  {cat.name}
                                </h4>
                                <div style={{ color: "#64748b", fontSize: "12px", marginTop: "2px" }}>
                                  {cat.bnName}
                                </div>
                              </div>
                              {/* Status Badge */}
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  padding: "3px 8px",
                                  borderRadius: "12px",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  background: cat.isActive ? "#DCFCE7" : "#F1F5F9",
                                  color: cat.isActive ? "#166534" : "#64748b",
                                  border: `1px solid ${cat.isActive ? "#BBF7D0" : "#E2E8F0"}`,
                                  flexShrink: 0,
                                }}
                              >
                                <span
                                  style={{
                                    width: "5px",
                                    height: "5px",
                                    borderRadius: "50%",
                                    background: cat.isActive ? "#16a34a" : "#94a3b8",
                                  }}
                                />
                                {cat.isActive ? t("Active", "সক্রিয়") : t("Inactive", "নিষ্ক্রিয়")}
                              </span>
                            </div>

                            {cat.description && (
                              <p style={{ margin: "6px 0 0", color: "#475569", fontSize: "12px", lineHeight: "1.4" }}>
                                {cat.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Details: Display Order & Services Count */}
                        <div
                          style={{
                            background: "#f8fafc",
                            borderRadius: "8px",
                            padding: "10px 12px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            fontSize: "12px",
                          }}
                        >
                          <div>
                            <span style={{ color: "#64748b", marginRight: "6px" }}>{t("Display Order", "ক্রম")}:</span>
                            <span
                              style={{
                                background: "#f1f5f9",
                                color: "#475569",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontWeight: 700,
                                fontSize: "11px",
                              }}
                            >
                              #{cat.displayOrder}
                            </span>
                          </div>

                          <div>
                            <span style={{ fontWeight: 700, color: "#334155" }}>
                              {activeCount} {t("active", "সক্রিয়")}
                            </span>{" "}
                            <span style={{ color: "#64748b", fontSize: "11px" }}>
                              ({totalCount} {t("total", "মোট")})
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div style={{ display: "flex", gap: "8px", paddingTop: "2px" }}>
                          <button
                            onClick={() => openEditCategory(cat)}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              background: "#ffffff",
                              color: "#0D9488",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              textAlign: "center",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "4px",
                            }}
                            title={t("Edit category", "ক্যাটাগরি সম্পাদনা করুন")}
                          >
                            ✏️ {t("Edit", "সম্পাদনা")}
                          </button>

                          <button
                            onClick={() => handleToggleCategoryStatus(cat)}
                            style={{
                              flex: 1,
                              padding: "8px 12px",
                              borderRadius: "6px",
                              border: cat.isActive ? "1px solid #fecaca" : "1px solid #bbf7d0",
                              background: cat.isActive ? "#fef2f2" : "#f0fdf4",
                              color: cat.isActive ? "#dc2626" : "#15803d",
                              fontSize: "12px",
                              fontWeight: 700,
                              cursor: "pointer",
                              textAlign: "center",
                            }}
                          >
                            {cat.isActive ? t("Deactivate", "নিষ্ক্রিয় করুন") : t("Activate", "সক্রিয় করুন")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREATE / EDIT CATEGORY */}
      {/* ===================================================================== */}
      {showCategoryModal && (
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
            if (e.target === e.currentTarget && !categorySaving) setShowCategoryModal(false);
          }}
        >
          <div
            className="admin-responsive-modal"
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "540px",
              width: "100%",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "20px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#f8fafc",
                flexShrink: 0,
              }}
            >
              <div>
                <h3 style={{ margin: 0, color: "#042F2E", fontSize: "18px", fontWeight: 800 }}>
                  {editingCategory ? t("Edit Service Category", "ক্যাটাগরি সম্পাদনা করুন") : t("Create New Category", "নতুন ক্যাটাগরি তৈরি করুন")}
                </h3>
                <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "13px" }}>
                  {t("Define clinical service classification and taxonomy.", "ক্লিনিক্যাল সেবার গ্রুপ ও শ্রেণিবিন্যাস নির্ধারণ করুন।")}
                </p>
              </div>
              <button
                onClick={() => !categorySaving && setShowCategoryModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "20px",
                  color: "#64748b",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="admin-modal-body-scroll" style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
              {categoryModalError && (
                <div
                  style={{
                    background: "#FEE2E2",
                    border: "1px solid #FECACA",
                    color: "#991B1B",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "16px",
                  }}
                >
                  ⚠️ {categoryModalError}
                </div>
              )}

              <div className="service-form-grid-2" style={{ marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("English Name", "ইংরেজি নাম")} <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Home Nursing"
                    value={categoryForm.name}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Bengali Name", "বাংলা নাম")} <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: হোম নার্সিং"
                    value={categoryForm.bnName}
                    onChange={(e) => setCategoryForm({ ...categoryForm, bnName: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                  {t("Description", "বিবরণ")}
                </label>
                <textarea
                  rows={3}
                  placeholder="Professional nursing and home care services..."
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    resize: "vertical",
                  }}
                />
              </div>

              <div className="service-form-grid-2" style={{ marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Icon Key", "আইকন কি")}
                  </label>
                  <input
                    type="text"
                    placeholder="plus, heart, shield..."
                    value={categoryForm.icon}
                    onChange={(e) => setCategoryForm({ ...categoryForm, icon: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Display Order", "প্রদর্শন ক্রম")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={categoryForm.displayOrder}
                    onChange={(e) => setCategoryForm({ ...categoryForm, displayOrder: parseInt(e.target.value) || 0 })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "20px" }}>
                <ImageUploadField
                  label={t("Category Image", "ক্যাটাগরি ছবি")}
                  value={categoryForm.imageUrl}
                  onChange={(newUrl) => setCategoryForm({ ...categoryForm, imageUrl: newUrl || "" })}
                  type="categories"
                  entityId={editingCategory?.id}
                  lang={lang}
                  disabled={categorySaving}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  disabled={categorySaving}
                  onClick={() => setShowCategoryModal(false)}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#475569",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("Cancel", "বাতিল")}
                </button>

                <button
                  type="submit"
                  disabled={categorySaving}
                  style={{
                    padding: "9px 22px",
                    borderRadius: "8px",
                    border: "none",
                    background: "#0D9488",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: categorySaving ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                  }}
                >
                  {categorySaving ? t("Saving...", "সংরক্ষণ হচ্ছে...") : editingCategory ? t("Update Category", "ক্যাটাগরি আপডেট") : t("Create Category", "ক্যাটাগরি তৈরি")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: DEACTIVATE CATEGORY CONFIRMATION */}
      {/* ===================================================================== */}
      {categoryToDeactivate && (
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
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "460px",
              width: "100%",
              boxSizing: "border-box",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              padding: "24px",
            }}
          >
            <div style={{ fontSize: "36px", textAlign: "center", marginBottom: "12px" }}>⚠️</div>
            <h3 style={{ margin: "0 0 8px", color: "#991B1B", textAlign: "center", fontSize: "18px", fontWeight: 800 }}>
              {t("Deactivate Category?", "ক্যাটাগরি নিষ্ক্রিয় করবেন?")}
            </h3>
            <p style={{ margin: "0 0 16px", color: "#475569", fontSize: "13px", textAlign: "center", lineHeight: "1.5" }}>
              {t(
                `Are you sure you want to deactivate "${categoryToDeactivate.name}"? Deactivating it will hide it from the public catalog. Categories with active services cannot be deactivated.`,
                `আপনি কি নিশ্চিত যে "${categoryToDeactivate.name}" নিষ্ক্রিয় করতে চান? এটি পাবলিক তালিকা থেকে আড়াল হয়ে যাবে। সক্রিয় সেবা থাকা অবস্থায় ক্যাটাগরি নিষ্ক্রিয় করা যাবে না।`,
              )}
            </p>

            {deactivateCategoryError && (
              <div
                style={{
                  background: "#FEE2E2",
                  border: "1px solid #FECACA",
                  color: "#991B1B",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  marginBottom: "16px",
                }}
              >
                ⚠️ {deactivateCategoryError}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
              <button
                disabled={categoryDeactivating}
                onClick={() => setCategoryToDeactivate(null)}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Cancel", "বাতিল")}
              </button>

              <button
                disabled={categoryDeactivating}
                onClick={confirmDeactivateCategory}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#dc2626",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: categoryDeactivating ? "not-allowed" : "pointer",
                }}
              >
                {categoryDeactivating ? t("Deactivating...", "নিষ্ক্রিয় হচ্ছে...") : t("Yes, Deactivate", "হ্যাঁ, নিষ্ক্রিয় করুন")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREATE / EDIT SERVICE & PRICING */}
      {/* ===================================================================== */}
      {showServiceModal && (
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
            if (e.target === e.currentTarget && !serviceSaving) setShowServiceModal(false);
          }}
        >
          <div
            className="admin-responsive-modal"
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "680px",
              width: "100%",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              overflow: "hidden",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: "20px 24px",
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#f8fafc",
                position: "sticky",
                top: 0,
                zIndex: 2,
                flexShrink: 0,
              }}
            >
              <div>
                <h3 style={{ margin: 0, color: "#042F2E", fontSize: "18px", fontWeight: 800 }}>
                  {editingService ? t("Edit Service & Pricing", "সেবা ও মূল্য সম্পাদনা করুন") : t("Create New Clinical Service", "নতুন ক্লিনিক্যাল সেবা তৈরি করুন")}
                </h3>
                <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "13px" }}>
                  {t("Admin-controlled pricing snapshots, clinical inclusions and duration.", "অ্যাডমিন নিয়ন্ত্রিত মূল্য, সেবার বিবরণ ও শিফট নির্ধারণ করুন।")}
                </p>
              </div>
              <button
                onClick={() => !serviceSaving && setShowServiceModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: "20px",
                  color: "#64748b",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveService} className="admin-modal-body-scroll" style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
              {serviceModalError && (
                <div
                  style={{
                    background: "#FEE2E2",
                    border: "1px solid #FECACA",
                    color: "#991B1B",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600,
                    marginBottom: "18px",
                  }}
                >
                  ⚠️ {serviceModalError}
                </div>
              )}

              {/* Category & Tag */}
              <div className="service-form-grid-2" style={{ marginBottom: "14px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Service Category", "সেবা ক্যাটাগরি")} <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <select
                    required
                    value={serviceForm.categoryId}
                    onChange={(e) => setServiceForm({ ...serviceForm, categoryId: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      background: "#ffffff",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="">{t("-- Select Category --", "-- ক্যাটাগরি নির্বাচন করুন --")}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({bn ? c.bnName : c.name}) {!c.isActive ? `[${t("Inactive", "নিষ্ক্রিয়")}]` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Service Tag", "সেবা ট্যাগ / ব্যাজ")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Nursing Care, Critical Care"
                    value={serviceForm.tag}
                    onChange={(e) => setServiceForm({ ...serviceForm, tag: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Title & Bengali Title */}
              <div className="service-form-grid-2" style={{ marginBottom: "18px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("English Title", "ইংরেজি নাম")} <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Professional Home Nursing"
                    value={serviceForm.title}
                    onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                    {t("Bengali Title", "বাংলা নাম")} <span style={{ color: "#dc2626" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: পেশাদার হোম নার্সিং"
                    value={serviceForm.bnTitle}
                    onChange={(e) => setServiceForm({ ...serviceForm, bnTitle: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* PRICING & UNIT HIGHLIGHT BOX */}
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "12px",
                  padding: "16px",
                  marginBottom: "18px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <div style={{ fontWeight: 800, color: "#166534", fontSize: "14px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <span>💰</span>
                    <span>{t("Admin Pricing & Billing Unit", "অ্যাডমিন মূল্য ও বিলিং ইউনিট")}</span>
                  </div>
                  {editingService && (
                    <span style={{ fontSize: "12px", color: "#15803d", fontWeight: 600 }}>
                      {t("Current Price", "বর্তমান মূল্য")}: ৳{editingService.price.toLocaleString()}
                    </span>
                  )}
                </div>

                <div className="service-form-grid-3">
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#166534", marginBottom: "4px" }}>
                      {t("Price in BDT (৳)", "মূল্য (টাকা ৳)")} <span style={{ color: "#dc2626" }}>*</span>
                    </label>
                    <div style={{ position: "relative" }}>
                      <span style={{ position: "absolute", left: "10px", top: "9px", fontWeight: 800, color: "#15803d" }}>
                        ৳
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        required
                        placeholder="1200"
                        value={serviceForm.price}
                        onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value === "" ? "" : parseFloat(e.target.value) })}
                        style={{
                          width: "100%",
                          padding: "8px 12px 8px 28px",
                          borderRadius: "6px",
                          border: "1px solid #86efac",
                          fontSize: "14px",
                          fontWeight: 700,
                          background: "#ffffff",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#166534", marginBottom: "4px" }}>
                      {t("Unit (EN)", "ইউনিট (ইংরেজি)")} <span style={{ color: "#dc2626" }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="per shift, per visit"
                      value={serviceForm.pricingUnit}
                      onChange={(e) => setServiceForm({ ...serviceForm, pricingUnit: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid #86efac",
                        fontSize: "13px",
                        background: "#ffffff",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#166534", marginBottom: "4px" }}>
                      {t("Unit (BN)", "ইউনিট (বাংলা)")} <span style={{ color: "#dc2626" }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="প্রতি শিফট, প্রতি ভিজিট"
                      value={serviceForm.bnPricingUnit}
                      onChange={(e) => setServiceForm({ ...serviceForm, bnPricingUnit: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid #86efac",
                        fontSize: "13px",
                        background: "#ffffff",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>

                <div className="service-form-grid-2" style={{ marginTop: "12px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#166534", marginBottom: "4px" }}>
                      {t("Duration (EN)", "সময়কাল (ইংরেজি)")} <span style={{ color: "#dc2626" }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="12-hour shift, 2 hours"
                      value={serviceForm.duration}
                      onChange={(e) => setServiceForm({ ...serviceForm, duration: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid #86efac",
                        fontSize: "13px",
                        background: "#ffffff",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#166534", marginBottom: "4px" }}>
                      {t("Duration (BN)", "সময়কাল (বাংলা)")} <span style={{ color: "#dc2626" }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="১২ ঘণ্টার শিফট, ২ ঘণ্টা"
                      value={serviceForm.bnDuration}
                      onChange={(e) => setServiceForm({ ...serviceForm, bnDuration: e.target.value })}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid #86efac",
                        fontSize: "13px",
                        background: "#ffffff",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Descriptions */}
              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                  {t("English Description", "ইংরেজি বিবরণী")} <span style={{ color: "#dc2626" }}>*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Expert nursing, medication support, and medical care in comfort of home."
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    resize: "vertical",
                  }}
                />
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                  {t("Bengali Description", "বাংলা বিবরণী")} <span style={{ color: "#dc2626" }}>*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="নিজের বাড়িতেই পেশাদার নার্সিং, ওষুধ ব্যবস্থাপনা ও চিকিৎসাসেবা।"
                  value={serviceForm.bnDescription}
                  onChange={(e) => setServiceForm({ ...serviceForm, bnDescription: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    resize: "vertical",
                  }}
                />
              </div>

              {/* Includes List */}
              <div style={{ marginBottom: "14px" }}>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>
                  {t("Included Features / Tasks (One item per line)", "সেবায় অন্তর্ভুক্ত বৈশিষ্ট্যসমূহ (প্রতি লাইনে একটি)")}
                </label>
                <textarea
                  rows={3}
                  placeholder={`Vital signs monitoring\nMedication administration\nWound dressing`}
                  value={serviceForm.includesText}
                  onChange={(e) => setServiceForm({ ...serviceForm, includesText: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    resize: "vertical",
                  }}
                />
              </div>

              {/* Image Upload Component */}
              <div style={{ marginBottom: "20px" }}>
                <ImageUploadField
                  label={t("Service Image", "সার্ভিস ছবি")}
                  value={serviceForm.imageUrl}
                  onChange={(newUrl) => setServiceForm({ ...serviceForm, imageUrl: newUrl || "" })}
                  type="services"
                  entityId={editingService?.id}
                  lang={lang}
                  disabled={serviceSaving}
                />
              </div>

              {/* Status Checkbox */}
              <div style={{ marginBottom: "20px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontWeight: 600, color: "#334155" }}>
                  <input
                    type="checkbox"
                    checked={serviceForm.isActive}
                    onChange={(e) => setServiceForm({ ...serviceForm, isActive: e.target.checked })}
                    style={{ width: "18px", height: "18px", accentColor: "#0D9488", cursor: "pointer" }}
                  />
                  <span>{t("Active and available for booking", "সক্রিয় ও বুকিংয়ের জন্য উন্মুক্ত")}</span>
                </label>
              </div>

              {/* Form Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  disabled={serviceSaving}
                  onClick={() => setShowServiceModal(false)}
                  style={{
                    padding: "9px 18px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#475569",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("Cancel", "বাতিল")}
                </button>

                <button
                  type="submit"
                  disabled={serviceSaving}
                  style={{
                    padding: "9px 24px",
                    borderRadius: "8px",
                    border: "none",
                    background: "#0D9488",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: serviceSaving ? "not-allowed" : "pointer",
                    boxShadow: "0 2px 4px rgba(13,148,136,0.2)",
                  }}
                >
                  {serviceSaving
                    ? t("Saving...", "সংরক্ষণ হচ্ছে...")
                    : editingService
                      ? t("Save Price & Info", "মূল্য ও তথ্য সংরক্ষণ")
                      : t("Create Service", "সেবা তৈরি")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: DEACTIVATE SERVICE CONFIRMATION */}
      {/* ===================================================================== */}
      {serviceToDeactivate && (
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
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "460px",
              width: "100%",
              boxSizing: "border-box",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
              padding: "24px",
            }}
          >
            <div style={{ fontSize: "36px", textAlign: "center", marginBottom: "12px" }}>⚠️</div>
            <h3 style={{ margin: "0 0 8px", color: "#991B1B", textAlign: "center", fontSize: "18px", fontWeight: 800 }}>
              {t("Deactivate Service?", "সেবা নিষ্ক্রিয় করবেন?")}
            </h3>
            <p style={{ margin: "0 0 20px", color: "#475569", fontSize: "13px", textAlign: "center", lineHeight: "1.5" }}>
              {t(
                `Are you sure you want to deactivate "${serviceToDeactivate.title}"? Deactivating it will immediately remove it from public booking. Existing past bookings will preserve their historical price snapshot.`,
                `আপনি কি নিশ্চিত যে "${serviceToDeactivate.title}" নিষ্ক্রিয় করতে চান? এটি সাথে সাথে পাবলিক বুকিং থেকে আড়াল হয়ে যাবে। পূর্বের বুকিংসমূহের হিস্টোরিক্যাল মূল্য সংরক্ষিত থাকবে।`,
              )}
            </p>

            <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
              <button
                disabled={serviceDeactivating}
                onClick={() => setServiceToDeactivate(null)}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("Cancel", "বাতিল")}
              </button>

              <button
                disabled={serviceDeactivating}
                onClick={confirmDeactivateService}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#dc2626",
                  color: "#ffffff",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: serviceDeactivating ? "not-allowed" : "pointer",
                }}
              >
                {serviceDeactivating ? t("Deactivating...", "নিষ্ক্রিয় হচ্ছে...") : t("Yes, Deactivate", "হ্যাঁ, নিষ্ক্রিয় করুন")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
