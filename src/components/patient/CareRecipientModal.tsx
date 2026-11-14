import React, { useEffect, useState } from "react";
import {
  APPROVED_CARE_RELATIONSHIPS,
  calculateAgeFromDob,
  createCareRecipient,
  GENDER_LABELS,
  RELATIONSHIP_LABELS,
  updateCareRecipient,
  type CareRecipient,
  type CareRelationship,
  type CreateCareRecipientInput,
  type RecipientGender,
  type UpdateCareRecipientInput,
} from "../../services/clientApi";

interface CareRecipientModalProps {
  isOpen: boolean;
  mode: "add" | "edit";
  recipient?: CareRecipient | null;
  onClose: () => void;
  onSuccess: (recipient: CareRecipient) => void;
  lang: "en" | "bn";
}

const BD_PHONE_REGEX = /^(?:\+?880|0)1[3-9]\d{8}$/;

export const CareRecipientModal: React.FC<CareRecipientModalProps> = ({
  isOpen,
  mode,
  recipient,
  onClose,
  onSuccess,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState<CareRelationship>("MOTHER");
  const [gender, setGender] = useState<RecipientGender>("FEMALE");
  const [ageMode, setAgeMode] = useState<"dob" | "approx">("dob");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [approximateAge, setApproximateAge] = useState<string>("");
  const [primaryPhone, setPrimaryPhone] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Reset or initialize form data
  useEffect(() => {
    if (mode === "edit" && recipient) {
      setFullName(recipient.fullName || "");
      setRelationship(recipient.relationship || "MOTHER");
      setGender(recipient.gender || "FEMALE");
      if (recipient.dateOfBirth) {
        setAgeMode("dob");
        setDateOfBirth(recipient.dateOfBirth);
        setApproximateAge("");
      } else if (recipient.approximateAge !== null && recipient.approximateAge !== undefined) {
        setAgeMode("approx");
        setDateOfBirth("");
        setApproximateAge(String(recipient.approximateAge));
      } else {
        setAgeMode("dob");
        setDateOfBirth("");
        setApproximateAge("");
      }
      setPrimaryPhone(recipient.primaryPhone || "");
      setAddress(recipient.address || "");
      setEmergencyContactName(recipient.emergencyContactName || "");
      setEmergencyContactPhone(recipient.emergencyContactPhone || "");
      setSpecialInstructions(recipient.specialInstructions || "");
    } else {
      setFullName("");
      setRelationship("MOTHER");
      setGender("FEMALE");
      setAgeMode("dob");
      setDateOfBirth("");
      setApproximateAge("");
      setPrimaryPhone("");
      setAddress("");
      setEmergencyContactName("");
      setEmergencyContactPhone("");
      setSpecialInstructions("");
    }
    setError(null);
    setFieldErrors({});
  }, [mode, recipient, isOpen]);

  if (!isOpen) return null;

  // Calculate dynamic age from DOB if present
  const calculatedAge = calculateAgeFromDob(dateOfBirth);

  function validate(): boolean {
    const errs: Record<string, string> = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      errs.fullName = t(
        "Full name must be at least 2 characters.",
        "পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।",
      );
    }

    if (!address.trim() || address.trim().length < 2) {
      errs.address = t(
        "Address is required (at least 2 characters).",
        "ঠিকানা আবশ্যক (কমপক্ষে ২ অক্ষর)।",
      );
    }

    if (primaryPhone.trim() && !BD_PHONE_REGEX.test(primaryPhone.trim().replace(/[\s-]/g, ""))) {
      errs.primaryPhone = t(
        "Enter a valid Bangladesh mobile number (e.g. 01712345678).",
        "একটি সঠিক বাংলাদেশী মোবাইল নম্বর লিখুন (যেমন: 01712345678)।",
      );
    }

    if (
      emergencyContactPhone.trim() &&
      !BD_PHONE_REGEX.test(emergencyContactPhone.trim().replace(/[\s-]/g, ""))
    ) {
      errs.emergencyContactPhone = t(
        "Enter a valid Bangladesh mobile number (e.g. 01712345678).",
        "একটি সঠিক বাংলাদেশী মোবাইল নম্বর লিখুন (যেমন: 01712345678)।",
      );
    }

    if (ageMode === "approx" && approximateAge) {
      const ageNum = parseInt(approximateAge, 10);
      if (isNaN(ageNum) || ageNum < 0 || ageNum > 130) {
        errs.approximateAge = t(
          "Approximate age must be between 0 and 130.",
          "আনুমানিক বয়স ০ থেকে ১৩০ এর মধ্যে হতে হবে।",
        );
      }
    }

    if (ageMode === "dob" && dateOfBirth) {
      const bDate = new Date(dateOfBirth);
      if (isNaN(bDate.getTime()) || bDate > new Date() || bDate < new Date("1900-01-01")) {
        errs.dateOfBirth = t(
          "Enter a valid date of birth between 1900 and today.",
          "১৯০০ থেকে আজকের মধ্যে একটি সঠিক জন্মতারিখ নির্বাচন করুন।",
        );
      }
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setError(null);

    const cleanDob = ageMode === "dob" && dateOfBirth ? dateOfBirth.trim() : null;
    const cleanApproxAge =
      ageMode === "approx" && approximateAge && !cleanDob
        ? parseInt(approximateAge, 10)
        : null;

    try {
      if (mode === "add") {
        const payload: CreateCareRecipientInput = {
          fullName: fullName.trim(),
          relationship,
          gender,
          dateOfBirth: cleanDob,
          approximateAge: cleanApproxAge,
          primaryPhone: primaryPhone.trim() || null,
          address: address.trim(),
          emergencyContactName: emergencyContactName.trim() || null,
          emergencyContactPhone: emergencyContactPhone.trim() || null,
          specialInstructions: specialInstructions.trim() || null,
        };
        const created = await createCareRecipient(payload);
        onSuccess(created);
      } else if (mode === "edit" && recipient) {
        const payload: UpdateCareRecipientInput = {
          fullName: fullName.trim(),
          relationship,
          gender,
          dateOfBirth: cleanDob,
          approximateAge: cleanApproxAge,
          primaryPhone: primaryPhone.trim() || null,
          address: address.trim(),
          emergencyContactName: emergencyContactName.trim() || null,
          emergencyContactPhone: emergencyContactPhone.trim() || null,
          specialInstructions: specialInstructions.trim() || null,
        };
        const updated = await updateCareRecipient(recipient.id, payload);
        onSuccess(updated);
      }
      onClose();
    } catch (err: any) {
      setError(
        err.message ||
          t(
            "An error occurred while saving the care recipient profile.",
            "সেবাগ্রহীতার তথ্য সংরক্ষণে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।",
          ),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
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
        overflowY: "auto",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: "14px",
          width: "100%",
          maxWidth: "640px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid #e2e8f0",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "92vh",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#FAFAFA",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                background: "#EEF2FF",
                color: "#4F46E5",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              {mode === "add" ? "+" : "✏️"}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
                {mode === "add"
                  ? t("Add Care Recipient", "নতুন সেবাগ্রহীতা যোগ করুন")
                  : t("Edit Care Recipient", "সেবাগ্রহীতার তথ্য সম্পাদনা")}
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                {t(
                  "Manage family members or patients under your client account",
                  "আপনার অ্যাকাউন্টের অধীনে পরিবারের সদস্য বা রোগীর তথ্য পরিচালনা করুন",
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            style={{
              background: "transparent",
              border: "none",
              fontSize: "20px",
              color: "#94a3b8",
              cursor: "pointer",
              padding: "4px 8px",
              borderRadius: "4px",
            }}
          >
            ✕
          </button>
        </div>

        {/* Modal Scrollable Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: "auto", flex: 1, padding: "20px 24px" }}>
          {error && (
            <div
              style={{
                marginBottom: "16px",
                padding: "10px 14px",
                borderRadius: "8px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: "13px",
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Full Name & Relationship */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Full Name", "পূর্ণ নাম")} <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t("e.g. Amena Begum", "যেমন: আমেনা বেগম")}
                  required
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: fieldErrors.fullName ? "1px solid #ef4444" : "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                {fieldErrors.fullName && (
                  <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                    {fieldErrors.fullName}
                  </span>
                )}
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Relationship to Client", "ক্লায়েন্টের সাথে সম্পর্ক")} <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value as CareRelationship)}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    background: "#ffffff",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                >
                  {APPROVED_CARE_RELATIONSHIPS.map((rel) => (
                    <option key={rel} value={rel}>
                      {bn ? RELATIONSHIP_LABELS[rel].bn : RELATIONSHIP_LABELS[rel].en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Gender & Age Options */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Gender", "লিঙ্গ")} <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as RecipientGender)}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    background: "#ffffff",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                >
                  {(["MALE", "FEMALE", "OTHER"] as RecipientGender[]).map((g) => (
                    <option key={g} value={g}>
                      {bn ? GENDER_LABELS[g].bn : GENDER_LABELS[g].en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Primary Phone (Optional)", "প্রাথমিক ফোন নম্বর (ঐচ্ছিক)")}
                </label>
                <input
                  type="tel"
                  value={primaryPhone}
                  onChange={(e) => setPrimaryPhone(e.target.value)}
                  placeholder="01712345678"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: fieldErrors.primaryPhone ? "1px solid #ef4444" : "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                {fieldErrors.primaryPhone && (
                  <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                    {fieldErrors.primaryPhone}
                  </span>
                )}
              </div>
            </div>

            {/* Date of Birth vs Approximate Age */}
            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: "8px",
                padding: "14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b" }}>
                  {t("Age Specification (Choose one)", "বয়স নির্ধারণ (যেকোনো একটি)")}
                </span>
                <div style={{ display: "flex", gap: "12px", fontSize: "12px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="ageOption"
                      checked={ageMode === "dob"}
                      onChange={() => {
                        setAgeMode("dob");
                        setApproximateAge("");
                      }}
                    />
                    <span>{t("Date of Birth", "জন্মতারিখ")}</span>
                  </label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                    <input
                      type="radio"
                      name="ageOption"
                      checked={ageMode === "approx"}
                      onChange={() => {
                        setAgeMode("approx");
                        setDateOfBirth("");
                      }}
                    />
                    <span>{t("Approximate Age", "আনুমানিক বয়স")}</span>
                  </label>
                </div>
              </div>

              {ageMode === "dob" ? (
                <div>
                  <input
                    type="date"
                    value={dateOfBirth}
                    max={new Date().toISOString().slice(0, 10)}
                    min="1900-01-01"
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: fieldErrors.dateOfBirth ? "1px solid #ef4444" : "1px solid #cbd5e1",
                      fontSize: "13px",
                      background: "#ffffff",
                      boxSizing: "border-box",
                    }}
                  />
                  {calculatedAge !== null && (
                    <div style={{ marginTop: "6px", fontSize: "12px", color: "#166534", fontWeight: 600 }}>
                      ✓ {t(`Calculated Age: ${calculatedAge} years`, `বয়স: ${calculatedAge} বছর`)}
                    </div>
                  )}
                  {fieldErrors.dateOfBirth && (
                    <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                      {fieldErrors.dateOfBirth}
                    </span>
                  )}
                </div>
              ) : (
                <div>
                  <input
                    type="number"
                    min={0}
                    max={130}
                    value={approximateAge}
                    onChange={(e) => setApproximateAge(e.target.value)}
                    placeholder={t("e.g. 65", "যেমন: ৬৫")}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: fieldErrors.approximateAge ? "1px solid #ef4444" : "1px solid #cbd5e1",
                      fontSize: "13px",
                      background: "#ffffff",
                      boxSizing: "border-box",
                    }}
                  />
                  {fieldErrors.approximateAge && (
                    <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                      {fieldErrors.approximateAge}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Address */}
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                {t("Care Service Address / Residence", "সেবা গ্রহণের ঠিকানা / বাসস্থান")} <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t("House #, Road #, Area, City (e.g. House 12, Road 4, Dhanmondi, Dhaka)", "বাড়ি নং, রোড নং, এলাকা, শহর (যেমন: বাড়ি ১২, রোড ৪, ধানমন্ডি, ঢাকা)")}
                rows={2}
                required
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: fieldErrors.address ? "1px solid #ef4444" : "1px solid #cbd5e1",
                  fontSize: "13px",
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                }}
              />
              {fieldErrors.address && (
                <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                  {fieldErrors.address}
                </span>
              )}
            </div>

            {/* Emergency Contact Name & Phone */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Emergency Contact Name (Optional)", "জরুরী যোগাযোগের নাম (ঐচ্ছিক)")}
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder={t("Contact person name", "যোগাযোগের ব্যক্তির নাম")}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  {t("Emergency Contact Phone (Optional)", "জরুরী যোগাযোগের ফোন (ঐচ্ছিক)")}
                </label>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="01812345678"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "7px",
                    border: fieldErrors.emergencyContactPhone ? "1px solid #ef4444" : "1px solid #cbd5e1",
                    fontSize: "13px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
                {fieldErrors.emergencyContactPhone && (
                  <span style={{ fontSize: "11px", color: "#ef4444", marginTop: "3px", display: "block" }}>
                    {fieldErrors.emergencyContactPhone}
                  </span>
                )}
              </div>
            </div>

            {/* Special Instructions (Sensitive Clinical Care Notes) */}
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                <label style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
                  {t("Special Care Instructions & Health Notes (Optional)", "বিশেষ সেবা নির্দেশনা ও স্বাস্থ্য বিবরণ (ঐচ্ছিক)")}
                </label>
                <span
                  style={{
                    fontSize: "11px",
                    background: "#F1F5F9",
                    color: "#475569",
                    padding: "2px 8px",
                    borderRadius: "4px",
                  }}
                >
                  🔒 {t("Confidential & Protected", "গোপনীয় ও সুরক্ষিত")}
                </span>
              </div>
              <textarea
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder={t(
                  "Describe allergies, mobility requirements, diet constraints, or specialized medical nursing instructions...",
                  "অ্যালার্জি, চলাচলের সীমাবদ্ধতা, পথ্য বা নার্সিংয়ের বিশেষ নির্দেশনা লিখুন...",
                )}
                rows={3}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "7px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13px",
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                }}
              />
              <span style={{ fontSize: "11px", color: "#64748b", marginTop: "3px", display: "block" }}>
                {t(
                  "Shared strictly with assigned clinical nurses and care supervisors for safe service delivery.",
                  "নিরাপদ সেবা প্রদানের স্বার্থে শুধুমাত্র নির্ধারিত নার্স ও সুপারভাইজারের সাথে সংরক্ষিত রাখা হয়।",
                )}
              </span>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div
            style={{
              marginTop: "24px",
              paddingTop: "16px",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              justifyContent: "flex-end",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              style={{
                padding: "8px 16px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                background: "#ffffff",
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
              disabled={loading}
              style={{
                padding: "8px 22px",
                borderRadius: "6px",
                border: "none",
                background: "#4F46E5",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                cursor: loading ? "not-allowed" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
              }}
            >
              {loading && <span>⏳</span>}
              <span>
                {loading
                  ? mode === "add"
                    ? t("Adding...", "যোগ করা হচ্ছে...")
                    : t("Saving...", "সংরক্ষণ করা হচ্ছে...")
                  : mode === "add"
                  ? t("Add Recipient", "সেবাগ্রহীতা যোগ করুন")
                  : t("Save Changes", "পরিবর্তন সংরক্ষণ করুন")}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
