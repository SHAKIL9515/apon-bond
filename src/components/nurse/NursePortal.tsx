import React, { useEffect, useState } from "react";
import type { AuthUser } from "../../services/authApi";
import { getMyBookings, type Booking } from "../../services/bookingApi";
import {
  calculateAgeFromDob,
  getMyNurseProfile,
  submitNurseProfile,
  uploadNurseDocument,
  deleteNurseDocument,
  type AddressInfo,
  type CompleteNurseProfileDTO,
  type EmergencyContact,
  type NurseDocument,
  type NurseDocumentCategory,
  type NurseEducation,
  type NurseExperience,
  type NurseProfile,
  type ReferenceInfo,
  type SocialLinks,
} from "../../services/nurseApi";
import { MAX_IMAGE_FILE_BYTES, MAX_DOCUMENT_FILE_BYTES } from "../../constants/upload.constants";

interface NursePortalProps {
  currentUser: AuthUser;
  onClose: () => void;
  onLogout: () => void;
  lang: "en" | "bn";
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DIVISIONS = ["Dhaka", "Chittagong", "Rajshahi", "Khulna", "Barisal", "Sylhet", "Rangpur", "Mymensingh"];
const RELATIONSHIPS = ["Father", "Mother", "Spouse", "Sibling", "Relative", "Other"];
const EDUCATION_LEVELS = [
  "Diploma in Nursing Science & Midwifery",
  "B.Sc. in Nursing",
  "Post Basic B.Sc. in Nursing",
  "M.Sc. in Nursing",
  "Master of Public Health (MPH)",
  "Other",
];
const BNMC_CATEGORIES = [
  "Registered Nurse",
  "Registered Midwife",
  "Community Skilled Birth Attendant (CSBA)",
  "Post-Basic Nurse",
  "Other",
];

const PREDEFINED_SKILLS = [
  "ICU / CCU Care",
  "Post-Operative Care",
  "Geriatric (Elderly) Care",
  "Pediatric Care",
  "Palliative & Hospice Care",
  "Medication Administration",
  "Wound Care & Dressing",
  "Cannulation & IV Infusion",
  "Vital Signs Monitoring",
  "Nebulization & Oxygen Therapy",
  "Tracheostomy Care",
  "Catheter Care",
  "NG Tube Feeding",
  "BLS / CPR Certified",
];

const DOCUMENT_SECTIONS: Array<{ category: NurseDocumentCategory; titleEn: string; titleBn: string; isMultiple?: boolean; imageOnly?: boolean }> = [
  { category: "PROFILE_PHOTO", titleEn: "Nurse Profile Photo (15 MB max, JPG/PNG only)", titleBn: "প্রোফাইল ছবি (সর্বোচ্চ ১৫ মেগাবাইট, জেপিজি/পিএনজি)", imageOnly: true },
  { category: "NID_FRONT", titleEn: "NID Front Side (JPG, PNG or PDF)", titleBn: "জাতীয় পরিচয়পত্র - সম্মুখভাগ (জেপিজি, পিএনজি বা পিডিএফ)" },
  { category: "NID_BACK", titleEn: "NID Back Side (JPG, PNG or PDF)", titleBn: "জাতীয় পরিচয়পত্র - পেছনের অংশ (জেপিজি, পিএনজি বা পিডিএফ)" },
  { category: "NURSING_REGISTRATION", titleEn: "BNMC Nursing Registration Certificate", titleBn: "বিএনএমসি নার্সিং রেজিস্ট্রেশন সনদ" },
  { category: "EDUCATIONAL_CERTIFICATE", titleEn: "Educational Qualification Certificates", titleBn: "শিক্ষাগত যোগ্যতার সনদসমূহ", isMultiple: true },
  { category: "TRAINING_CERTIFICATE", titleEn: "Specialized Training & Course Certificates", titleBn: "বিশেষ প্রশিক্ষণ ও কোর্স সনদ", isMultiple: true },
  { category: "EXPERIENCE_CERTIFICATE", titleEn: "Hospital & Work Experience Certificates", titleBn: "হাসপাতাল বা কর্ম অভিজ্ঞতার সনদ", isMultiple: true },
  { category: "OTHER_DOCUMENT", titleEn: "Other Supporting Documents", titleBn: "অন্যান্য সহায়ক নথিপত্র", isMultiple: true },
];

export const NursePortal: React.FC<NursePortalProps> = ({
  currentUser,
  onClose,
  onLogout,
  lang,
}) => {
  const bn = lang === "bn";
  const t = (en: string, bangla: string) => (bn ? bangla : en);

  // Tab navigation
  const [activeTab, setActiveTab] = useState<"profile" | "schedule">("profile");

  // Schedule state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CONFIRMED" | "PENDING" | "COMPLETED">("ALL");
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  // Profile & Application state
  const [profileLoading, setProfileLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [nurseProfile, setNurseProfile] = useState<NurseProfile | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [copiedUid, setCopiedUid] = useState<boolean>(false);

  function handleCopyUid(uid: string) {
    if (!uid) return;
    navigator.clipboard.writeText(uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  }

  // Field-level validation errors map
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Form Fields - Section 1: Personal
  const initialNameParts = (currentUser.fullName || "").trim().split(/\s+/);
  const [firstName, setFirstName] = useState<string>(initialNameParts[0] || "");
  const [lastName, setLastName] = useState<string>(initialNameParts.slice(1).join(" ") || "");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [fatherName, setFatherName] = useState<string>("");
  const [motherName, setMotherName] = useState<string>("");
  const [dateOfBirth, setDateOfBirth] = useState<string>("");
  const [gender, setGender] = useState<string>("Female");
  const [bloodGroup, setBloodGroup] = useState<string>("A+");
  const [nationality, setNationality] = useState<string>("Bangladeshi");
  const [secondaryPhone, setSecondaryPhone] = useState<string>("");

  // Form Fields - Section 2: Address
  const [presentAddress, setPresentAddress] = useState<AddressInfo>({
    houseRoad: "",
    villageArea: "",
    postOffice: "",
    postCode: "",
    district: "",
    division: "Dhaka",
  });
  const [permanentAddress, setPermanentAddress] = useState<AddressInfo>({
    houseRoad: "",
    villageArea: "",
    postOffice: "",
    postCode: "",
    district: "",
    division: "Dhaka",
  });
  const [isPermanentSameAsPresent, setIsPermanentSameAsPresent] = useState<boolean>(false);

  // Form Fields - Section 3: Emergency Contact
  const [emergencyContact, setEmergencyContact] = useState<EmergencyContact>({
    contactPersonName: "",
    relationship: "Father",
    primaryEmergencyPhone: "",
    secondaryEmergencyPhone: "",
  });

  // Form Fields - Section 4: Education & BNMC
  const [highestQualification, setHighestQualification] = useState<string>("B.Sc. in Nursing");
  const [instituteName, setInstituteName] = useState<string>("");
  const [passingYear, setPassingYear] = useState<string>("2022");
  const [bnmcRegistrationNumber, setBnmcRegistrationNumber] = useState<string>("");
  const [bnmcRegistrationCategory, setBnmcRegistrationCategory] = useState<string>("Registered Nurse");
  const [licenseExpiryDate, setLicenseExpiryDate] = useState<string>("");
  const [additionalEducations, setAdditionalEducations] = useState<NurseEducation[]>([]);

  // Form Fields - Section 5: Experience & Clinical Skills
  const [totalExperience, setTotalExperience] = useState<string>("2 Years");
  const [experiences, setExperiences] = useState<NurseExperience[]>([]);
  const [clinicalSkills, setClinicalSkills] = useState<string[]>([
    "Vital Signs Monitoring",
    "Medication Administration",
    "Wound Care & Dressing",
  ]);
  const [customSkillInput, setCustomSkillInput] = useState<string>("");
  const [specializedTrainings, setSpecializedTrainings] = useState<string[]>([]);
  const [customTrainingInput, setCustomTrainingInput] = useState<string>("");
  const [references, setReferences] = useState<ReferenceInfo[]>([
    { name: "", designation: "", organization: "", phone: "" },
  ]);

  // Form Fields - Section 6: Documents & Social Media
  const [uploadedDocuments, setUploadedDocuments] = useState<NurseDocument[]>([]);
  const [uploadingCategory, setUploadingCategory] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [socialLinks, setSocialLinks] = useState<SocialLinks>({
    facebook: "",
    linkedin: "",
    instagram: "",
    website: "",
    other: "",
  });

  // Form Fields - Section 7: Declarations
  const [declaration1, setDeclaration1] = useState(false);
  const [declaration2, setDeclaration2] = useState(false);
  const [declaration3, setDeclaration3] = useState(false);

  // Dynamic Age calculation
  const computedAge = calculateAgeFromDob(dateOfBirth) || (nurseProfile?.age ?? 25);

  // Reset form fields to clean blank defaults
  function resetFormToDefaults() {
    const nameParts = (currentUser?.fullName || "").trim().split(/\s+/);
    setFirstName(nameParts[0] || "");
    setLastName(nameParts.slice(1).join(" ") || "");
    setPhotoUrl("");
    setFatherName("");
    setMotherName("");
    setDateOfBirth("");
    setGender("Female");
    setBloodGroup("A+");
    setNationality("Bangladeshi");
    setSecondaryPhone("");
    setPresentAddress({
      houseRoad: "",
      villageArea: "",
      postOffice: "",
      postCode: "",
      district: "",
      division: "Dhaka",
    });
    setPermanentAddress({
      houseRoad: "",
      villageArea: "",
      postOffice: "",
      postCode: "",
      district: "",
      division: "Dhaka",
    });
    setIsPermanentSameAsPresent(false);
    setEmergencyContact({
      contactPersonName: "",
      relationship: "Father",
      primaryEmergencyPhone: "",
      secondaryEmergencyPhone: "",
    });
    setHighestQualification("B.Sc. in Nursing");
    setInstituteName("");
    setPassingYear("2022");
    setBnmcRegistrationNumber("");
    setBnmcRegistrationCategory("Registered Nurse");
    setLicenseExpiryDate("");
    setAdditionalEducations([]);
    setTotalExperience("2 Years");
    setExperiences([]);
    setClinicalSkills([
      "Vital Signs Monitoring",
      "Medication Administration",
      "Wound Care & Dressing",
    ]);
    setCustomSkillInput("");
    setSpecializedTrainings([]);
    setCustomTrainingInput("");
    setReferences([{ name: "", designation: "", organization: "", phone: "" }]);
    setSocialLinks({
      facebook: "",
      linkedin: "",
      instagram: "",
      website: "",
      other: "",
    });
    setUploadedDocuments([]);
    setDeclaration1(false);
    setDeclaration2(false);
    setDeclaration3(false);
    setCurrentStep(1);
    setIsEditing(false);
    setFieldErrors({});
    setProfileSuccess(null);
    setProfileError(null);
  }

  // Load Nurse Profile & Application Data
  function loadProfile(targetUserId?: string | React.MouseEvent) {
    const expectedId = typeof targetUserId === "string" ? targetUserId : currentUser?.id;
    setProfileLoading(true);
    setProfileError(null);
    resetFormToDefaults();

    getMyNurseProfile()
      .then((data) => {
        // Strict isolation guard: discard response if user has switched
        if (expectedId && currentUser?.id !== expectedId) {
          return;
        }

        setNurseProfile(data);
        if (data.status === "APPROVED") {
          setActiveTab("schedule");
        } else {
          setActiveTab("profile");
        }

        // Newly registered draft with no submitted data: keep clean reset defaults!
        if (data.status === "NOT_SUBMITTED") {
          return;
        }

        // Pre-fill form if data exists
        if (data.photoUrl) setPhotoUrl(data.photoUrl);
        if (data.fatherName) setFatherName(data.fatherName);
        if (data.motherName) setMotherName(data.motherName);
        if (data.dateOfBirth) setDateOfBirth(data.dateOfBirth.slice(0, 10));
        if (data.gender) setGender(data.gender);
        if (data.bloodGroup) setBloodGroup(data.bloodGroup);
        if (data.nationality) setNationality(data.nationality);
        if (data.secondaryPhone) setSecondaryPhone(data.secondaryPhone);

        if (data.presentAddress) setPresentAddress(data.presentAddress);
        if (data.permanentAddress) setPermanentAddress(data.permanentAddress);
        if (data.isPermanentSameAsPresent !== undefined) {
          setIsPermanentSameAsPresent(data.isPermanentSameAsPresent);
        }

        if (data.emergencyContact) setEmergencyContact(data.emergencyContact);

        if (data.education) {
          setHighestQualification(data.education);
        }
        if (data.bnmcRegistrationNumber) setBnmcRegistrationNumber(data.bnmcRegistrationNumber);
        if (data.bnmcRegistrationCategory) setBnmcRegistrationCategory(data.bnmcRegistrationCategory);
        if (data.licenseExpiryDate) setLicenseExpiryDate(data.licenseExpiryDate.slice(0, 10));

        if (data.educations && data.educations.length > 0) {
          setAdditionalEducations(data.educations);
        }

        if (data.experience) setTotalExperience(data.experience);
        if (data.experiences && data.experiences.length > 0) {
          setExperiences(data.experiences);
        }

        if (data.clinicalSkills && data.clinicalSkills.length > 0) {
          setClinicalSkills(data.clinicalSkills);
        }
        if (data.specializedTrainings && data.specializedTrainings.length > 0) {
          setSpecializedTrainings(data.specializedTrainings);
        }
        if (data.referencesInfo && data.referencesInfo.length > 0) {
          setReferences(data.referencesInfo);
        }

        if (data.socialLinks) setSocialLinks(data.socialLinks);
        if (data.documents && data.documents.length > 0) {
          setUploadedDocuments(data.documents);
        }
        if (data.declarationConfirmed && (data.status === "PENDING" || data.status === "APPROVED")) {
          setDeclaration1(true);
          setDeclaration2(true);
          setDeclaration3(true);
        } else {
          setDeclaration1(false);
          setDeclaration2(false);
          setDeclaration3(false);
        }
      })
      .catch((err: any) => {
        setProfileError(err.message || t("Failed to load profile.", "প্রোফাইল লোড করা যায়নি।"));
      })
      .finally(() => {
        setProfileLoading(false);
      });
  }

  // Load schedule
  function loadSchedule(targetUserId?: string | React.MouseEvent) {
    const expectedId = typeof targetUserId === "string" ? targetUserId : currentUser?.id;
    setScheduleLoading(true);
    setScheduleError(null);
    getMyBookings()
      .then((data) => {
        if (expectedId && currentUser?.id !== expectedId) {
          return;
        }
        setBookings(data);
      })
      .catch((err: any) => {
        setScheduleError(
          err.message ||
            t(
              "Unable to load clinical care schedule. Please try again.",
              "ক্লিনিক্যাল কেয়ার শিডিউল লোড করা যায়নি। পুনরায় চেষ্টা করুন।",
            ),
        );
      })
      .finally(() => {
        setScheduleLoading(false);
      });
  }

  useEffect(() => {
    const uid = currentUser?.id;
    if (!uid) return;
    loadProfile(uid);
    loadSchedule(uid);
  }, [currentUser?.id]);

  // Sync permanent address when "same as present" is checked
  useEffect(() => {
    if (isPermanentSameAsPresent) {
      setPermanentAddress({ ...presentAddress });
    }
  }, [isPermanentSameAsPresent, presentAddress]);

  // Handle document upload
  async function handleFileUpload(category: NurseDocumentCategory, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCategory(category);
    setUploadError(null);

    // Client-side format & size validation
    const isImage = file.type.startsWith("image/") || /\.(jpe?g|png)$/i.test(file.name);
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    if (category === "PROFILE_PHOTO") {
      if (!isImage) {
        setUploadError(t("Profile photo must be a JPG, JPEG, or PNG image.", "প্রোফাইল ছবি অবশ্যই জেপিজি বা পিএনজি ফরম্যাটের হতে হবে।"));
        setUploadingCategory(null);
        return;
      }
      if (file.size > MAX_IMAGE_FILE_BYTES) {
        setUploadError(t("Profile photo cannot exceed 15 MB. Maximum image size is 15 MB.", "প্রোফাইল ছবির আকার সর্বোচ্চ ১৫ মেগাবাইট হতে পারবে।"));
        setUploadingCategory(null);
        return;
      }
    } else {
      if (!isImage && !isPdf) {
        setUploadError(t("File must be a JPG, JPEG, PNG, or PDF document.", "ফাইলটি অবশ্যই জেপিজি, পিএনজি বা পিডিএফ হতে হবে।"));
        setUploadingCategory(null);
        return;
      }
      if (file.size > MAX_DOCUMENT_FILE_BYTES) {
        setUploadError(t("Document cannot exceed 5 MB. Maximum document size is 5 MB.", "নথির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।"));
        setUploadingCategory(null);
        return;
      }
    }

    try {
      const doc = await uploadNurseDocument(file, category);
      if (category === "PROFILE_PHOTO") {
        setPhotoUrl(doc.downloadUrl || `/api/nurse/documents/${doc.id}`);
        if (fieldErrors.photoUrl) setFieldErrors((prev) => ({ ...prev, photoUrl: "" }));
      }
      setUploadedDocuments((prev) => {
        // If single document category, replace existing
        const isMultiple = ["EDUCATIONAL_CERTIFICATE", "TRAINING_CERTIFICATE", "EXPERIENCE_CERTIFICATE", "OTHER_DOCUMENT"].includes(category);
        if (isMultiple) {
          return [doc, ...prev];
        } else {
          return [doc, ...prev.filter((d) => d.documentCategory !== category)];
        }
      });
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[`doc_${category}`];
        return next;
      });
    } catch (err: any) {
      setUploadError(err.message || t("Upload failed. Please try again.", "আপলোড ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।"));
    } finally {
      setUploadingCategory(null);
      e.target.value = "";
    }
  }

  // Handle document deletion
  async function handleFileDelete(documentId: string) {
    if (!confirm(t("Are you sure you want to remove this document?", "আপনি কি নিশ্চিত যে এই নথিটি মুছে ফেলতে চান?"))) {
      return;
    }
    try {
      await deleteNurseDocument(documentId);
      setUploadedDocuments((prev) => prev.filter((d) => d.id !== documentId));
    } catch (err: any) {
      alert(err.message || t("Failed to delete document.", "নথি মুছতে ব্যর্থ হয়েছে।"));
    }
  }

  // Toggle clinical skill
  function toggleSkill(skill: string) {
    if (clinicalSkills.includes(skill)) {
      setClinicalSkills(clinicalSkills.filter((s) => s !== skill));
    } else {
      setClinicalSkills([...clinicalSkills, skill]);
      if (fieldErrors.clinicalSkills) setFieldErrors((prev) => ({ ...prev, clinicalSkills: "" }));
    }
  }

  function addCustomSkill() {
    if (customSkillInput.trim() && !clinicalSkills.includes(customSkillInput.trim())) {
      setClinicalSkills([...clinicalSkills, customSkillInput.trim()]);
      setCustomSkillInput("");
      if (fieldErrors.clinicalSkills) setFieldErrors((prev) => ({ ...prev, clinicalSkills: "" }));
    }
  }

  function addCustomTraining() {
    if (customTrainingInput.trim() && !specializedTrainings.includes(customTrainingInput.trim())) {
      setSpecializedTrainings([...specializedTrainings, customTrainingInput.trim()]);
      setCustomTrainingInput("");
    }
  }

  // Strict step-by-step validation engine
  function validateStep(step: number): { valid: boolean; errors: Record<string, string>; firstFieldId?: string } {
    const errors: Record<string, string> = {};
    let firstFieldId: string | undefined;

    const setErr = (field: string, msg: string, id: string) => {
      errors[field] = msg;
      if (!firstFieldId) firstFieldId = id;
    };

    if (step === 1) {
      const hasPhoto = !!photoUrl && (photoUrl.startsWith("/api/nurse/documents/") || photoUrl.startsWith("data:image/") || uploadedDocuments.some((d) => d.documentCategory === "PROFILE_PHOTO"));
      if (!hasPhoto) {
        setErr("photoUrl", t("Profile photo is mandatory. Please upload a clear photo (JPG/PNG, max 15 MB).", "প্রোফাইল ছবি আপলোড করা বাধ্যতামূলক (জেপিজি/পিএনজি, সর্বোচ্চ ১৫ মেগাবাইট)।"), "field-photo");
      }
      if (!firstName.trim() || firstName.trim().length < 2) {
        setErr("firstName", t("First name is required (minimum 2 characters).", "প্রথম নাম আবশ্যক (কমপক্ষে ২ অক্ষর)।"), "field-firstName");
      }
      if (!lastName.trim() || lastName.trim().length < 1) {
        setErr("lastName", t("Last name is required.", "পদবী বা শেষ নাম আবশ্যক।"), "field-lastName");
      }
      if (!fatherName.trim() || fatherName.trim().length < 2) {
        setErr("fatherName", t("Father's name is required (minimum 2 characters).", "পিতার নাম আবশ্যক (কমপক্ষে ২ অক্ষর)।"), "field-fatherName");
      }
      if (!motherName.trim() || motherName.trim().length < 2) {
        setErr("motherName", t("Mother's name is required (minimum 2 characters).", "মাতার নাম আবশ্যক (কমপক্ষে ২ অক্ষর)।"), "field-motherName");
      }
      if (!dateOfBirth) {
        setErr("dateOfBirth", t("Date of Birth is required.", "জন্মতারিখ আবশ্যক।"), "field-dateOfBirth");
      } else {
        const dobDate = new Date(dateOfBirth);
        if (isNaN(dobDate.getTime())) {
          setErr("dateOfBirth", t("Invalid date format. Use YYYY-MM-DD.", "সঠিক তারিখ ফরম্যাট দিন।"), "field-dateOfBirth");
        } else {
          const ageVal = calculateAgeFromDob(dobDate);
          if (ageVal < 18 || ageVal > 80) {
            setErr("dateOfBirth", t("Applicant must be between 18 and 80 years old.", "বয়স ১৮ থেকে ৮০ বছরের মধ্যে হতে হবে।"), "field-dateOfBirth");
          }
        }
      }
      if (!gender) {
        setErr("gender", t("Gender is required.", "লিঙ্গ নির্বাচন করুন।"), "field-gender");
      }
      if (!bloodGroup) {
        setErr("bloodGroup", t("Blood group is required.", "রক্তের গ্রুপ নির্বাচন করুন।"), "field-bloodGroup");
      }
    } else if (step === 2) {
      if (!presentAddress.houseRoad?.trim()) setErr("presentHouseRoad", t("House / Road / Flat No. is required.", "বাড়ি/রোড আবশ্যক।"), "field-present-houseRoad");
      if (!presentAddress.villageArea?.trim()) setErr("presentVillageArea", t("Village / Area / Thana is required.", "গ্রাম/এলাকা আবশ্যক।"), "field-present-villageArea");
      if (!presentAddress.postOffice?.trim()) setErr("presentPostOffice", t("Post Office is required.", "ডাকঘর আবশ্যক।"), "field-present-postOffice");
      if (!presentAddress.postCode?.trim()) setErr("presentPostCode", t("Post Code is required.", "পোস্ট কোড আবশ্যক।"), "field-present-postCode");
      if (!presentAddress.district?.trim()) setErr("presentDistrict", t("District is required.", "জেলা আবশ্যক।"), "field-present-district");
      if (!presentAddress.division?.trim()) setErr("presentDivision", t("Division is required.", "বিভাগ আবশ্যক।"), "field-present-division");

      if (!isPermanentSameAsPresent) {
        if (!permanentAddress.houseRoad?.trim()) setErr("permanentHouseRoad", t("Permanent House / Road is required.", "স্থায়ী বাড়ি/রোড আবশ্যক।"), "field-permanent-houseRoad");
        if (!permanentAddress.villageArea?.trim()) setErr("permanentVillageArea", t("Permanent Village / Area is required.", "স্থায়ী গ্রাম/এলাকা আবশ্যক।"), "field-permanent-villageArea");
        if (!permanentAddress.postOffice?.trim()) setErr("permanentPostOffice", t("Permanent Post Office is required.", "স্থায়ী ডাকঘর আবশ্যক।"), "field-permanent-postOffice");
        if (!permanentAddress.postCode?.trim()) setErr("permanentPostCode", t("Permanent Post Code is required.", "স্থায়ী পোস্ট কোড আবশ্যক।"), "field-permanent-postCode");
        if (!permanentAddress.district?.trim()) setErr("permanentDistrict", t("Permanent District is required.", "স্থায়ী জেলা আবশ্যক।"), "field-permanent-district");
        if (!permanentAddress.division?.trim()) setErr("permanentDivision", t("Permanent Division is required.", "স্থায়ী বিভাগ আবশ্যক।"), "field-permanent-division");
      }
    } else if (step === 3) {
      if (!emergencyContact.contactPersonName?.trim() || emergencyContact.contactPersonName.trim().length < 2) {
        setErr("emergencyName", t("Contact person name is required (minimum 2 characters).", "জরুরি ব্যক্তির নাম আবশ্যক।"), "field-emergency-name");
      }
      if (!emergencyContact.relationship?.trim()) {
        setErr("emergencyRel", t("Relationship is required.", "সম্পর্ক আবশ্যক।"), "field-emergency-rel");
      }
      if (!emergencyContact.primaryEmergencyPhone?.trim()) {
        setErr("emergencyPhone", t("Primary emergency phone is required.", "জরুরি ফোন নম্বর আবশ্যক।"), "field-emergency-phone");
      } else {
        const cleanP = emergencyContact.primaryEmergencyPhone.trim().replace(/[\s-]/g, "");
        const phoneRegex = /(^01[3-9]\d{8}$)|(^\+8801[3-9]\d{8}$)/;
        if (!phoneRegex.test(cleanP)) {
          setErr("emergencyPhone", t("Invalid phone number. Enter a valid 11-digit Bangladesh phone (01XXXXXXXXX).", "সঠিক ১১ ডিজিটের ফোন নম্বর দিন (০১XXXXXXXXX)।"), "field-emergency-phone");
        }
      }
    } else if (step === 4) {
      if (!highestQualification?.trim()) {
        setErr("highestQualification", t("Highest qualification is required.", "সর্বোচ্চ ডিগ্রি আবশ্যক।"), "field-edu-highest");
      }
      if (!instituteName?.trim() || instituteName.trim().length < 3) {
        setErr("instituteName", t("Institute / Nursing College is required (minimum 3 characters).", "প্রতিষ্ঠান বা কলেজের নাম আবশ্যক।"), "field-edu-institute");
      }
      const y = parseInt(passingYear, 10);
      if (isNaN(y) || y < 1980 || y > 2030) {
        setErr("passingYear", t("Passing Year must be between 1980 and 2030.", "পাসের সাল সঠিক দিন (১৯৮০-২০৩০)।"), "field-edu-year");
      }
      if (!bnmcRegistrationNumber?.trim() || bnmcRegistrationNumber.trim().length < 2) {
        setErr("bnmcNumber", t("BNMC Registration Number is required (minimum 2 characters).", "বিএনএমসি রেজিস্ট্রেশন নম্বর আবশ্যক।"), "field-bnmc-number");
      }
      if (!bnmcRegistrationCategory?.trim()) {
        setErr("bnmcCategory", t("BNMC Registration Category is required.", "বিএনএমসি ক্যাটাগরি আবশ্যক।"), "field-bnmc-category");
      }
      if (!licenseExpiryDate) {
        setErr("licenseExpiry", t("License validity date is required.", "লাইসেন্সের মেয়াদ আবশ্যক।"), "field-license-expiry");
      }
    } else if (step === 5) {
      if (!totalExperience?.trim() || totalExperience.trim().length < 2) {
        setErr("totalExperience", t("Total clinical experience is required.", "মোট কাজের অভিজ্ঞতা আবশ্যক।"), "field-total-experience");
      }
      if (clinicalSkills.length === 0) {
        setErr("clinicalSkills", t("Please select at least one clinical procedure / skill.", "কমপক্ষে একটি ক্লিনিক্যাল দক্ষতা নির্বাচন করুন।"), "field-clinical-skills");
      }
      experiences.forEach((exp, idx) => {
        if (!exp.organizationName?.trim()) {
          setErr(`exp_org_${idx}`, t("Hospital/Clinic name is required.", "প্রতিষ্ঠানের নাম আবশ্যক।"), `field-exp-org-${idx}`);
        }
        if (!exp.designation?.trim()) {
          setErr(`exp_des_${idx}`, t("Designation is required.", "পদবী আবশ্যক।"), `field-exp-des-${idx}`);
        }
        if (!exp.startDate) {
          setErr(`exp_start_${idx}`, t("Start date is required.", "শুরুর তারিখ আবশ্যক।"), `field-exp-start-${idx}`);
        }
      });
    } else if (step === 6) {
      const hasPhoto = uploadedDocuments.some((d) => d.documentCategory === "PROFILE_PHOTO") || (!!photoUrl && photoUrl.startsWith("/api/nurse/documents/"));
      const hasNidFront = uploadedDocuments.some((d) => d.documentCategory === "NID_FRONT");
      const hasNidBack = uploadedDocuments.some((d) => d.documentCategory === "NID_BACK");
      const hasEduCert = uploadedDocuments.some((d) => d.documentCategory === "EDUCATIONAL_CERTIFICATE");
      const hasRegCert = uploadedDocuments.some((d) => d.documentCategory === "NURSING_REGISTRATION");

      if (!hasPhoto) setErr("doc_PROFILE_PHOTO", t("Profile Photo is mandatory (JPG/PNG, max 15 MB).", "প্রোফাইল ছবি বাধ্যতামূলক (সর্বোচ্চ ১৫ মেগাবাইট)।"), "doc-sec-PROFILE_PHOTO");
      if (!hasNidFront) setErr("doc_NID_FRONT", t("NID Front Side is mandatory (JPG/PNG/PDF, max 5 MB).", "জাতীয় পরিচয়পত্র সম্মুখভাগ বাধ্যতামূলক।"), "doc-sec-NID_FRONT");
      if (!hasNidBack) setErr("doc_NID_BACK", t("NID Back Side is mandatory (JPG/PNG/PDF, max 5 MB).", "জাতীয় পরিচয়পত্র পেছনের অংশ বাধ্যতামূলক।"), "doc-sec-NID_BACK");
      if (!hasEduCert) setErr("doc_EDUCATIONAL_CERTIFICATE", t("At least one Educational Certificate is mandatory.", "শিক্ষাগত সনদের কপি বাধ্যতামূলক।"), "doc-sec-EDUCATIONAL_CERTIFICATE");
      if (!hasRegCert) setErr("doc_NURSING_REGISTRATION", t("BNMC Registration Certificate is mandatory.", "বিএনএমসি নার্সিং রেজিস্ট্রেশন সনদ বাধ্যতামূলক।"), "doc-sec-NURSING_REGISTRATION");

      if (specializedTrainings.length > 0) {
        const hasTrainCert = uploadedDocuments.some((d) => d.documentCategory === "TRAINING_CERTIFICATE");
        if (!hasTrainCert) setErr("doc_TRAINING_CERTIFICATE", t("Training Certificate is mandatory since training courses were added.", "প্রশিক্ষণ সনদ আপলোড করা আবশ্যক।"), "doc-sec-TRAINING_CERTIFICATE");
      }

      const hasExperiences = experiences.length > 0;
      if (hasExperiences) {
        const hasExpCert = uploadedDocuments.some((d) => d.documentCategory === "EXPERIENCE_CERTIFICATE");
        if (!hasExpCert) setErr("doc_EXPERIENCE_CERTIFICATE", t("Experience Certificate is mandatory since clinical experience was added.", "ক্লিনিক্যাল অভিজ্ঞতার সনদ আপলোড করা আবশ্যক।"), "doc-sec-EXPERIENCE_CERTIFICATE");
      }
    } else if (step === 7) {
      if (!declaration1) setErr("declaration1", t("You must agree to information truthfulness.", "তথ্য সত্যতার অঙ্গীকারনামায় সম্মতি দিন।"), "field-dec-1");
      if (!declaration2) setErr("declaration2", t("You must authorize credential verification.", "সনদ যাচাইকরণের অনুমতি দিন।"), "field-dec-2");
      if (!declaration3) setErr("declaration3", t("You must agree to clinical standards and code of conduct.", "ক্লিনিক্যাল মানদণ্ড ও নীতিমালা মেনে চলতে সম্মতি দিন।"), "field-dec-3");
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      firstFieldId,
    };
  }

  function handleNextStep() {
    const res = validateStep(currentStep);
    if (!res.valid) {
      setFieldErrors(res.errors);
      if (res.firstFieldId) {
        setTimeout(() => {
          const el = document.getElementById(res.firstFieldId!);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.focus?.();
          }
        }, 60);
      }
      return;
    }
    setFieldErrors({});
    setCurrentStep((prev) => Math.min(prev + 1, 7));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handlePrevStep() {
    setFieldErrors({});
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleStepClick(targetStep: number) {
    if (targetStep <= currentStep) {
      setFieldErrors({});
      setCurrentStep(targetStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    for (let s = 1; s < targetStep; s++) {
      const res = validateStep(s);
      if (!res.valid) {
        setCurrentStep(s);
        setFieldErrors(res.errors);
        if (res.firstFieldId) {
          setTimeout(() => {
            const el = document.getElementById(res.firstFieldId!);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              el.focus?.();
            }
          }, 60);
        }
        return;
      }
    }
    setFieldErrors({});
    setCurrentStep(targetStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Submit complete profile
  async function handleSubmitApplication() {
    if (submitting) return;
    if (appStatus === "PENDING" && !isEditing) return;

    // Validate all 7 steps in sequence
    for (let s = 1; s <= 7; s++) {
      const result = validateStep(s);
      if (!result.valid) {
        setCurrentStep(s);
        setFieldErrors(result.errors);
        if (result.firstFieldId) {
          setTimeout(() => {
            const el = document.getElementById(result.firstFieldId!);
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              el.focus?.();
            }
          }, 80);
        }
        return;
      }
    }

    setSubmitting(true);
    setProfileError(null);
    setProfileSuccess(null);

    const primaryEdu: NurseEducation = {
      degreeName: highestQualification.trim(),
      instituteName: instituteName.trim(),
      passingYear: parseInt(passingYear, 10) || new Date().getFullYear(),
      isHighest: true,
    };
    const sanitizedAdditional = additionalEducations
      .filter((e) => e.degreeName?.trim() && e.instituteName?.trim())
      .map((e) => ({
        ...e,
        degreeName: e.degreeName.trim(),
        instituteName: e.instituteName.trim(),
        passingYear: parseInt(String(e.passingYear), 10) || new Date().getFullYear(),
      }));
    const allEducations = [primaryEdu, ...sanitizedAdditional];

    const sanitizedExperiences = experiences
      .filter((e) => e.organizationName?.trim() && e.designation?.trim())
      .map((e) => ({
        ...e,
        organizationName: e.organizationName.trim(),
        designation: e.designation.trim(),
        startDate: e.startDate ? String(e.startDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
        endDate: e.endDate ? String(e.endDate).slice(0, 10) : undefined,
      }));

    const payload: CompleteNurseProfileDTO = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      photoUrl: photoUrl || "/images/default-nurse.png",
      dateOfBirth: dateOfBirth || "1998-01-01",
      age: computedAge,
      gender,
      education: highestQualification || "Diploma in Nursing",
      experience: totalExperience || "1 Year",
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      bloodGroup,
      nationality: nationality.trim() || "Bangladeshi",
      secondaryPhone: secondaryPhone?.trim() || undefined,
      presentAddress,
      permanentAddress: isPermanentSameAsPresent ? { ...presentAddress } : permanentAddress,
      isPermanentSameAsPresent,
      emergencyContact,
      bnmcRegistrationNumber: bnmcRegistrationNumber.trim(),
      bnmcRegistrationCategory: bnmcRegistrationCategory.trim(),
      licenseExpiryDate: licenseExpiryDate ? String(licenseExpiryDate).slice(0, 10) : undefined,
      clinicalSkills,
      specializedTrainings,
      referencesInfo: references.filter((r) => r.name?.trim()),
      socialLinks,
      declarationConfirmed: true,
      submissionStep: 7,
      educations: allEducations,
      experiences: sanitizedExperiences,
    };

    try {
      const updated = await submitNurseProfile(payload);
      setNurseProfile(updated);
      setIsEditing(false);
      setFieldErrors({});
      setProfileSuccess(
        t(
          "Your nurse application and credentials have been submitted successfully! Our clinical board will review your profile shortly.",
          "আপনার নার্স আবেদন এবং সনদ সফলভাবে জমা হয়েছে! আমাদের ক্লিনিক্যাল বোর্ড শীঘ্রই তা পর্যালোচনা করবে।",
        ),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setProfileError(err.message || t("Failed to submit application. Please check your inputs.", "আবেদন জমা ব্যর্থ হয়েছে।"));
    } finally {
      setSubmitting(false);
    }
  }

  const appStatus = nurseProfile?.status || "NOT_SUBMITTED";
  const isFinalRejection = appStatus === "REJECTED" && (nurseProfile?.adminNotes || "").includes("[APPLICATION REJECTED]");
  const isRevisionRequested = appStatus === "REJECTED" && !isFinalRejection;
  const isLocked = (appStatus === "PENDING" && !isEditing) || isFinalRejection;
  const isApproved = appStatus === "APPROVED";

  const totalAssigned = bookings.length;
  const confirmedCount = bookings.filter((b) => b.status === "CONFIRMED").length;
  const pendingCount = bookings.filter((b) => b.status === "PENDING").length;
  const completedCount = bookings.filter((b) => b.status === "COMPLETED").length;

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      b.patientName.toLowerCase().includes(term) ||
      b.patientPhone.toLowerCase().includes(term) ||
      b.serviceTitle.toLowerCase().includes(term) ||
      b.area.toLowerCase().includes(term) ||
      b.referenceCode.toLowerCase().includes(term)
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
          background: "#042F2E",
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
              width: "36px",
              height: "36px",
              borderRadius: "8px",
              background: "#10B981",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "18px",
              color: "#042F2E",
            }}
          >
            🩺
          </div>
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, letterSpacing: "0.5px" }}>
              {t("Apon Bond Healthcare · Nurse Portal", "আপন বন্ড হেলথকেয়ার · নার্স পোর্টাল")}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)" }}>
              {t("Professional Nurse Profile & Clinical Care Desk", "প্রফেশনাল নার্স প্রোফাইল ও ক্লিনিক্যাল কেয়ার ডেস্ক")}
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "rgba(0,0,0,0.2)", padding: "4px", borderRadius: "10px" }}>
          <button
            onClick={() => setActiveTab("profile")}
            style={{
              background: activeTab === "profile" ? "#10B981" : "transparent",
              color: activeTab === "profile" ? "#042F2E" : "#ffffff",
              border: "none",
              padding: "6px 14px",
              borderRadius: "8px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              transition: "all 0.15s ease",
            }}
          >
            <span>👤</span>
            <span>{t("Profile & Application", "প্রোফাইল ও আবেদন")}</span>
            {appStatus === "APPROVED" && <span style={{ fontSize: "10px", background: "#042F2E", color: "#10B981", padding: "1px 6px", borderRadius: "10px" }}>✓</span>}
          </button>

          <button
            onClick={() => setActiveTab("schedule")}
            style={{
              background: activeTab === "schedule" ? "#10B981" : "transparent",
              color: activeTab === "schedule" ? "#042F2E" : "#ffffff",
              border: "none",
              padding: "6px 14px",
              borderRadius: "8px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              transition: "all 0.15s ease",
            }}
          >
            <span>📅</span>
            <span>{t("Care Schedule", "কেয়ার শিডিউল")}</span>
            {bookings.length > 0 && (
              <span style={{ fontSize: "10px", background: "#042F2E", color: "#10B981", padding: "1px 6px", borderRadius: "10px" }}>
                {bookings.length}
              </span>
            )}
          </button>
        </div>

        {/* User Info & Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          {/* Permanent Unique ID Badge with Copy */}
          {(currentUser.uniqueId || nurseProfile?.uniqueId) && (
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
              <span>🛡️ {t("Nurse ID:", "নার্স আইডি:")}</span>
              <span style={{ fontWeight: 800, fontFamily: "monospace", letterSpacing: "0.05em", color: "#A7F3D0" }}>
                {currentUser.uniqueId || nurseProfile?.uniqueId}
              </span>
              <button
                type="button"
                onClick={() => handleCopyUid(currentUser.uniqueId || nurseProfile?.uniqueId || "")}
                title={t("Copy Nurse ID", "নার্স আইডি কপি করুন")}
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
            <span style={{ fontWeight: 600 }}>{currentUser.fullName}</span>
            <span
              style={{
                fontSize: "10px",
                padding: "2px 8px",
                borderRadius: "10px",
                background: appStatus === "APPROVED" ? "#10B981" : "#F59E0B",
                color: "#042F2E",
                fontWeight: 800,
                textTransform: "uppercase",
              }}
            >
              {appStatus}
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

      {/* Main Content Area */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
        <div style={{ maxWidth: "1100px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>

          {/* ============================================================== */}
          {/* TAB 1: PROFILE & APPLICATION DESK                              */}
          {/* ============================================================== */}
          {activeTab === "profile" && profileLoading && (
            <div style={{ background: "#ffffff", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "60px 24px", textAlign: "center", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
              <div style={{ width: "36px", height: "36px", border: "3px solid #E2E8F0", borderTopColor: "#0D9488", borderRadius: "50%", margin: "0 auto 16px", animation: "spin 0.8s linear infinite" }} />
              <div style={{ fontWeight: 700, color: "#1E293B", fontSize: "15px" }}>
                {t("Loading clinical profile data...", "ক্লিনিক্যাল প্রোফাইল তথ্য লোড হচ্ছে...")}
              </div>
              <div style={{ color: "#64748B", fontSize: "12.5px", marginTop: "4px" }}>
                {t("Verifying credentials and private document access.", "সনদপত্র ও নথির নিরাপত্তা যাচাই করা হচ্ছে।")}
              </div>
            </div>
          )}

          {activeTab === "profile" && !profileLoading && (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>

              {/* Status Notifications */}
              {profileSuccess && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", padding: "16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "20px" }}>🎉</span>
                  <span>{profileSuccess}</span>
                </div>
              )}

              {profileError && (
                <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", padding: "16px", borderRadius: "10px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "20px" }}>⚠️</span>
                  <span>{profileError}</span>
                </div>
              )}

              {/* Application Status Banner */}
              {appStatus === "PENDING" && (
                <div style={{ background: "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)", border: "1px solid #FCD34D", borderRadius: "12px", padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "#F59E0B", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px" }}>
                      ⏳
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#92400E" }}>
                        {t("Nurse Application Under Review", "নার্স আবেদন পর্যালোচনার অধীনে রয়েছে")}
                      </h3>
                      <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#B45309" }}>
                        {t(
                          "Your credentials, educational background, and BNMC verification are currently being reviewed by our clinical supervisory board.",
                          "আপনার সনদপত্র, শিক্ষাগত যোগ্যতা ও বিএনএমসি নিবন্ধন আমাদের ক্লিনিক্যাল বোর্ড দ্বারা যাচাই করা হচ্ছে।",
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsEditing(!isEditing)}
                    style={{ background: "#D97706", color: "#ffffff", border: "none", padding: "8px 16px", borderRadius: "8px", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
                  >
                    {isEditing ? t("Lock Review View", "পর্যালোচনা লক করুন") : t("Edit Application", "আবেদন পরিবর্তন করুন")}
                  </button>
                </div>
              )}

              {appStatus === "APPROVED" && (
                <div style={{ background: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)", border: "1px solid #6EE7B7", borderRadius: "12px", padding: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "#10B981", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px" }}>
                      🛡️
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#065F46" }}>
                        {t("Verified Registered Nurse — Apon Bond Healthcare", "যাচাইকৃত রেজিস্টার্ড নার্স — আপন বন্ড হেলথকেয়ার")}
                      </h3>
                      <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#047857" }}>
                        {t("Your profile is active on the Public Nurse Directory and eligible for patient clinical assignments.", "আপনার প্রোফাইল অনুমোদিত এবং রোগীর সেবায় সক্রিয়।")}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab("schedule")}
                    style={{ background: "#059669", color: "#ffffff", border: "none", padding: "8px 16px", borderRadius: "8px", fontWeight: 700, fontSize: "12px", cursor: "pointer" }}
                  >
                    {t("View Clinical Schedule →", "কেয়ার শিডিউল দেখুন →")}
                  </button>
                </div>
              )}

              {isFinalRejection && (
                <div style={{ background: "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)", border: "1px solid #FCA5A5", borderRadius: "12px", padding: "20px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "#DC2626", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px", fontWeight: 800 }}>
                      ✕
                    </div>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#991B1B" }}>
                        {t("Application Rejected", "আবেদন প্রত্যাখ্যাত হয়েছে")}
                      </h3>
                      <p style={{ margin: "4px 0 10px", fontSize: "13px", color: "#B91C1C" }}>
                        {t(
                          "Our clinical review committee has reviewed your application and decided not to proceed at this time. If you believe this is in error, please contact clinical operations support.",
                          "আমাদের ক্লিনিক্যাল পর্যালোচনা কমিটি আপনার আবেদনটি পর্যালোচনা করে আপাতত সেবা কার্যক্রমের জন্য নির্বাচিত করেনি। আপনার কোনো জিজ্ঞাসা থাকলে অ্যাডমিন সহায়তায় যোগাযোগ করুন।",
                        )}
                      </p>
                      {nurseProfile?.adminNotes && (
                        <div style={{ background: "#ffffff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #FECACA", fontSize: "13px", color: "#7F1D1D", fontWeight: 600 }}>
                          📝 {t("Reviewer Decision Reason:", "প্রত্যাখ্যানের কারণ:")} {nurseProfile.adminNotes.replace("[APPLICATION REJECTED]", "").trim()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {isRevisionRequested && (
                <div style={{ background: "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)", border: "1px solid #FCD34D", borderRadius: "12px", padding: "20px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "#D97706", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px" }}>
                      ⚠️
                    </div>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#92400E" }}>
                        {t("Application Requires Revision", "আবেদনে সংশোধন প্রয়োজন")}
                      </h3>
                      <p style={{ margin: "4px 0 10px", fontSize: "13px", color: "#B45309" }}>
                        {t(
                          "Our clinical reviewers requested updates before approving your application. Please review the feedback below, correct the fields or documents, and resubmit.",
                          "আমাদের ক্লিনিক্যাল পর্যালোচক আপনার আবেদনে কিছু সংশোধনের অনুরোধ করেছেন। অনুগ্রহ করে নিচের মন্তব্য পর্যালোচনা করুন, ভুলগুলো সংশোধন করুন এবং পুনরায় জমা দিন।",
                        )}
                      </p>
                      {nurseProfile?.adminNotes && (
                        <div style={{ background: "#ffffff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #FDE68A", fontSize: "13px", color: "#78350F", fontWeight: 600 }}>
                          📝 {t("Reviewer Feedback:", "পর্যালোচকের মন্তব্য:")} {nurseProfile.adminNotes.replace("[REVISION REQUESTED]", "").trim()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 7-Step Navigation Indicator */}
              <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "12px", border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", overflowX: "auto", gap: "8px" }}>
                  {[
                    { step: 1, title: t("1. Personal", "১. ব্যক্তিগত") },
                    { step: 2, title: t("2. Address", "২. ঠিকানা") },
                    { step: 3, title: t("3. Emergency", "৩. জরুরি যোগাযোগ") },
                    { step: 4, title: t("4. Education & BNMC", "৪. শিক্ষা ও লাইসেন্স") },
                    { step: 5, title: t("5. Experience & Skills", "৫. অভিজ্ঞতা ও দক্ষতা") },
                    { step: 6, title: t("6. Documents", "৬. নথিপত্র") },
                    { step: 7, title: t("7. Review & Submit", "৭. পর্যালোচনা ও জমা") },
                  ].map((s) => {
                    const isActive = currentStep === s.step;
                    const isCompleted = currentStep > s.step;
                    return (
                      <button
                        key={s.step}
                        onClick={() => handleStepClick(s.step)}
                        style={{
                          background: isActive ? "#0D9488" : isCompleted ? "#E6FFFA" : "#F1F5F9",
                          color: isActive ? "#ffffff" : isCompleted ? "#0D9488" : "#64748b",
                          border: isActive ? "2px solid #0D9488" : isCompleted ? "1px solid #99F6E4" : "1px solid #E2E8F0",
                          padding: "8px 12px",
                          borderRadius: "8px",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {isCompleted ? "✓ " : ""}
                        {s.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ========================================================== */}
              {/* STEP 1: PERSONAL & IDENTITY INFORMATION                    */}
              {/* ========================================================== */}
              {currentStep === 1 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 1: Personal & Identity Information", "বিভাগ ১: ব্যক্তিগত ও পরিচয় সংক্রান্ত তথ্য")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("Provide authentic personal and civil identification details matching your national ID.", "জাতীয় পরিচয়পত্রের সাথে সামঞ্জস্যপূর্ণ সঠিক তথ্য প্রদান করুন।")}
                    </p>
                  </div>

                  {/* Profile Photo Uploader */}
                  <div
                    id="field-photo"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "20px",
                      flexWrap: "wrap",
                      background: fieldErrors.photoUrl ? "#fef2f2" : "#f8fafc",
                      padding: "16px",
                      borderRadius: "10px",
                      border: fieldErrors.photoUrl ? "1.5px solid #ef4444" : "1px dashed #cbd5e1",
                    }}
                  >
                    <div style={{ width: "90px", height: "90px", borderRadius: "50%", background: "#e2e8f0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", border: "3px solid #0D9488" }}>
                      {photoUrl ? (
                        <img src={photoUrl} alt="Nurse Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <span style={{ fontSize: "36px" }}>👩‍⚕️</span>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#0f172a", marginBottom: "4px" }}>
                        {t("Nurse Profile Photo", "নার্স প্রোফাইল ছবি")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 400, marginLeft: "6px" }}>
                          ({t("Max 15 MB, JPG/PNG only", "সর্বোচ্চ ১৫ মেগাবাইট, জেপিজি/পিএনজি")})
                        </span>
                      </label>
                      <p style={{ margin: "0 0 10px", fontSize: "12px", color: "#64748b" }}>
                        {t("Professional, clear headshot in formal clinical attire or standard uniform.", "পেশাদার, স্পষ্ট এবং ক্লিনিক্যাল পোশাক পরিহিত ছবি।")}
                      </p>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                        onChange={(e) => {
                          handleFileUpload("PROFILE_PHOTO", e);
                          if (fieldErrors.photoUrl) setFieldErrors((prev) => ({ ...prev, photoUrl: "" }));
                        }}
                        disabled={uploadingCategory === "PROFILE_PHOTO"}
                        style={{ fontSize: "12px" }}
                      />
                      {uploadingCategory === "PROFILE_PHOTO" && <span style={{ fontSize: "12px", color: "#0D9488", marginLeft: "10px" }}>⏳ {t("Uploading...", "আপলোড হচ্ছে...")}</span>}
                      {fieldErrors.photoUrl && (
                        <p style={{ color: "#ef4444", fontSize: "12px", margin: "6px 0 0", fontWeight: 600 }}>
                          ⚠️ {fieldErrors.photoUrl}
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("First Name", "প্রথম নাম")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-firstName"
                        type="text"
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value);
                          if (fieldErrors.firstName) setFieldErrors((prev) => ({ ...prev, firstName: "" }));
                        }}
                        placeholder={t("e.g. Most. Farhana", "যেমন: মোসাঃ ফারহানা")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.firstName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.firstName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.firstName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.firstName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Last Name", "শেষ নাম")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-lastName"
                        type="text"
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value);
                          if (fieldErrors.lastName) setFieldErrors((prev) => ({ ...prev, lastName: "" }));
                        }}
                        placeholder={t("e.g. Akter", "যেমন: আক্তার")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.lastName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.lastName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.lastName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.lastName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Father's Name", "পিতার নাম")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-fatherName"
                        type="text"
                        value={fatherName}
                        onChange={(e) => {
                          setFatherName(e.target.value);
                          if (fieldErrors.fatherName) setFieldErrors((prev) => ({ ...prev, fatherName: "" }));
                        }}
                        placeholder={t("e.g. Md. Rafiqul Islam", "যেমন: মোঃ রফিকুল ইসলাম")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.fatherName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.fatherName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.fatherName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.fatherName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Mother's Name", "মাতার নাম")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-motherName"
                        type="text"
                        value={motherName}
                        onChange={(e) => {
                          setMotherName(e.target.value);
                          if (fieldErrors.motherName) setFieldErrors((prev) => ({ ...prev, motherName: "" }));
                        }}
                        placeholder={t("e.g. Begum Rokeya", "যেমন: বেগম রোকেয়া")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.motherName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.motherName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.motherName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.motherName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Date of Birth", "জন্ম তারিখ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-dateOfBirth"
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => {
                          setDateOfBirth(e.target.value);
                          if (fieldErrors.dateOfBirth) setFieldErrors((prev) => ({ ...prev, dateOfBirth: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.dateOfBirth ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.dateOfBirth ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.dateOfBirth && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.dateOfBirth}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Calculated Age", "গণনাকৃত বয়স")}
                      </label>
                      <input
                        type="text"
                        value={dateOfBirth ? `${computedAge} ${t("Years", "বছর")}` : t("Enter DOB", "জন্মতারিখ দিন")}
                        disabled
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", fontWeight: 700, color: "#0D9488" }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Gender", "লিঙ্গ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <select
                        id="field-gender"
                        value={gender}
                        onChange={(e) => {
                          setGender(e.target.value);
                          if (fieldErrors.gender) setFieldErrors((prev) => ({ ...prev, gender: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.gender ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.gender ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      >
                        <option value="Female">{t("Female", "নারী")}</option>
                        <option value="Male">{t("Male", "পুরুষ")}</option>
                        <option value="Other">{t("Other", "অন্যান্য")}</option>
                      </select>
                      {fieldErrors.gender && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.gender}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Blood Group", "রক্তের গ্রুপ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <select
                        id="field-bloodGroup"
                        value={bloodGroup}
                        onChange={(e) => {
                          setBloodGroup(e.target.value);
                          if (fieldErrors.bloodGroup) setFieldErrors((prev) => ({ ...prev, bloodGroup: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.bloodGroup ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.bloodGroup ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      >
                        {BLOOD_GROUPS.map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                      {fieldErrors.bloodGroup && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.bloodGroup}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Nationality", "জাতীয়তা")}
                      </label>
                      <input
                        type="text"
                        value={nationality}
                        onChange={(e) => setNationality(e.target.value)}
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Primary Phone (From Account)", "প্রাথমিক ফোন নম্বর (অ্যাকাউন্ট থেকে)")}
                      </label>
                      <input
                        type="text"
                        value={currentUser.phone || ""}
                        disabled
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f1f5f9", color: "#64748b", fontWeight: 600 }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Secondary Phone Number (Optional)", "বিকল্প ফোন নম্বর (ঐচ্ছিক)")}
                      </label>
                      <input
                        type="tel"
                        value={secondaryPhone}
                        onChange={(e) => setSecondaryPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Address Information →", "পরবর্তী: ঠিকানা সংক্রান্ত তথ্য →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 2: ADDRESS INFORMATION                                */}
              {/* ========================================================== */}
              {currentStep === 2 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 2: Present & Permanent Address", "বিভাগ ২: বর্তমান ও স্থায়ী ঠিকানা")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("Enter both your current residential address and permanent home address.", "বর্তমান বসবাসের ঠিকানা এবং স্থায়ী ঠিকানা লিপিবদ্ধ করুন।")}
                    </p>
                  </div>

                  {/* Present Address */}
                  <div>
                    <h4 style={{ margin: "0 0 12px", fontSize: "15px", color: "#0D9488", fontWeight: 700 }}>
                      📍 {t("Present Address", "বর্তমান ঠিকানা")}
                    </h4>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("House / Road / Flat No.", "বাড়ি / রোড / ফ্ল্যাট নং")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <input
                          id="field-present-houseRoad"
                          type="text"
                          value={presentAddress.houseRoad}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, houseRoad: e.target.value });
                            if (fieldErrors.presentHouseRoad) setFieldErrors((prev) => ({ ...prev, presentHouseRoad: "" }));
                          }}
                          placeholder={t("House 12, Road 4", "বাড়ি ১২, রোড ৪")}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentHouseRoad ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentHouseRoad ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        {fieldErrors.presentHouseRoad && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentHouseRoad}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Village / Area / Thana", "গ্রাম / এলাকা / থানা")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <input
                          id="field-present-villageArea"
                          type="text"
                          value={presentAddress.villageArea}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, villageArea: e.target.value });
                            if (fieldErrors.presentVillageArea) setFieldErrors((prev) => ({ ...prev, presentVillageArea: "" }));
                          }}
                          placeholder={t("Dhanmondi", "ধানমন্ডি")}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentVillageArea ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentVillageArea ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        {fieldErrors.presentVillageArea && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentVillageArea}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Post Office", "ডাকঘর")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <input
                          id="field-present-postOffice"
                          type="text"
                          value={presentAddress.postOffice}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, postOffice: e.target.value });
                            if (fieldErrors.presentPostOffice) setFieldErrors((prev) => ({ ...prev, presentPostOffice: "" }));
                          }}
                          placeholder={t("Dhanmondi TSO", "ধানমন্ডি")}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentPostOffice ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentPostOffice ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        {fieldErrors.presentPostOffice && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentPostOffice}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Post Code", "পোস্ট কোড")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <input
                          id="field-present-postCode"
                          type="text"
                          value={presentAddress.postCode}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, postCode: e.target.value });
                            if (fieldErrors.presentPostCode) setFieldErrors((prev) => ({ ...prev, presentPostCode: "" }));
                          }}
                          placeholder="1205"
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentPostCode ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentPostCode ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        {fieldErrors.presentPostCode && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentPostCode}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("District", "জেলা")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <input
                          id="field-present-district"
                          type="text"
                          value={presentAddress.district}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, district: e.target.value });
                            if (fieldErrors.presentDistrict) setFieldErrors((prev) => ({ ...prev, presentDistrict: "" }));
                          }}
                          placeholder={t("Dhaka", "ঢাকা")}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentDistrict ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentDistrict ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        {fieldErrors.presentDistrict && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentDistrict}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Division", "বিভাগ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </label>
                        <select
                          id="field-present-division"
                          value={presentAddress.division}
                          onChange={(e) => {
                            setPresentAddress({ ...presentAddress, division: e.target.value });
                            if (fieldErrors.presentDivision) setFieldErrors((prev) => ({ ...prev, presentDivision: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.presentDivision ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            background: fieldErrors.presentDivision ? "#fef2f2" : "#ffffff",
                            fontSize: "13px",
                          }}
                        >
                          {DIVISIONS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        {fieldErrors.presentDivision && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.presentDivision}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Same as Present Checkbox */}
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "12px 16px", borderRadius: "8px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13px", fontWeight: 700, color: "#166534", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={isPermanentSameAsPresent}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsPermanentSameAsPresent(checked);
                          if (checked) {
                            setPermanentAddress({ ...presentAddress });
                            setFieldErrors((prev) => {
                              const updated = { ...prev };
                              delete updated.permanentHouseRoad;
                              delete updated.permanentVillageArea;
                              delete updated.permanentPostOffice;
                              delete updated.permanentPostCode;
                              delete updated.permanentDistrict;
                              delete updated.permanentDivision;
                              return updated;
                            });
                          }
                        }}
                        style={{ width: "18px", height: "18px", accentColor: "#0D9488" }}
                      />
                      <span>{t("Permanent Address is the same as Present Address.", "স্থায়ী ঠিকানা বর্তমান ঠিকানার অনুরূপ।")}</span>
                    </label>
                  </div>

                  {/* Permanent Address */}
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                      <h4 style={{ margin: 0, fontSize: "15px", color: "#0D9488", fontWeight: 700 }}>
                        🏡 {t("Permanent Address", "স্থায়ী ঠিকানা")}
                      </h4>
                      {isPermanentSameAsPresent && (
                        <span style={{ fontSize: "12px", background: "#dcfce7", color: "#15803d", padding: "2px 8px", borderRadius: "10px", fontWeight: 600 }}>
                          ✓ {t("Synchronized with Present Address", "বর্তমান ঠিকানার সাথে সিঙ্ক করা")}
                        </span>
                      )}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "14px" }}>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("House / Road / Village", "বাড়ি / রোড / গ্রাম")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <input
                          id="field-permanent-houseRoad"
                          type="text"
                          value={permanentAddress.houseRoad}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, houseRoad: e.target.value });
                            if (fieldErrors.permanentHouseRoad) setFieldErrors((prev) => ({ ...prev, permanentHouseRoad: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentHouseRoad ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentHouseRoad ? "#fef2f2" : "#fff",
                          }}
                        />
                        {fieldErrors.permanentHouseRoad && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentHouseRoad}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Area / Thana", "এলাকা / থানা")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <input
                          id="field-permanent-villageArea"
                          type="text"
                          value={permanentAddress.villageArea}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, villageArea: e.target.value });
                            if (fieldErrors.permanentVillageArea) setFieldErrors((prev) => ({ ...prev, permanentVillageArea: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentVillageArea ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentVillageArea ? "#fef2f2" : "#fff",
                          }}
                        />
                        {fieldErrors.permanentVillageArea && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentVillageArea}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Post Office", "ডাকঘর")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <input
                          id="field-permanent-postOffice"
                          type="text"
                          value={permanentAddress.postOffice}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, postOffice: e.target.value });
                            if (fieldErrors.permanentPostOffice) setFieldErrors((prev) => ({ ...prev, permanentPostOffice: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentPostOffice ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentPostOffice ? "#fef2f2" : "#fff",
                          }}
                        />
                        {fieldErrors.permanentPostOffice && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentPostOffice}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Post Code", "পোস্ট কোড")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <input
                          id="field-permanent-postCode"
                          type="text"
                          value={permanentAddress.postCode}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, postCode: e.target.value });
                            if (fieldErrors.permanentPostCode) setFieldErrors((prev) => ({ ...prev, permanentPostCode: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentPostCode ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentPostCode ? "#fef2f2" : "#fff",
                          }}
                        />
                        {fieldErrors.permanentPostCode && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentPostCode}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("District", "জেলা")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <input
                          id="field-permanent-district"
                          type="text"
                          value={permanentAddress.district}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, district: e.target.value });
                            if (fieldErrors.permanentDistrict) setFieldErrors((prev) => ({ ...prev, permanentDistrict: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentDistrict ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentDistrict ? "#fef2f2" : "#fff",
                          }}
                        />
                        {fieldErrors.permanentDistrict && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentDistrict}
                          </p>
                        )}
                      </div>
                      <div>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#475569", marginBottom: "4px" }}>
                          {t("Division", "বিভাগ")} {!isPermanentSameAsPresent && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                        </label>
                        <select
                          id="field-permanent-division"
                          value={permanentAddress.division}
                          disabled={isPermanentSameAsPresent}
                          onChange={(e) => {
                            setPermanentAddress({ ...permanentAddress, division: e.target.value });
                            if (fieldErrors.permanentDivision) setFieldErrors((prev) => ({ ...prev, permanentDivision: "" }));
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            border: fieldErrors.permanentDivision ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                            fontSize: "13px",
                            background: isPermanentSameAsPresent ? "#f1f5f9" : fieldErrors.permanentDivision ? "#fef2f2" : "#fff",
                          }}
                        >
                          {DIVISIONS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        {fieldErrors.permanentDivision && !isPermanentSameAsPresent && (
                          <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                            {fieldErrors.permanentDivision}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                    <button
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Personal", "← পূর্ববর্তী: ব্যক্তিগত")}
                    </button>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Emergency Contact →", "পরবর্তী: জরুরি যোগাযোগ →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 3: EMERGENCY CONTACT                                  */}
              {/* ========================================================== */}
              {currentStep === 3 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 3: Emergency Contact Details", "বিভাগ ৩: জরুরি যোগাযোগের তথ্য")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("Nominate a reliable next of kin or family contact reachable in clinical emergencies.", "জরুরি প্রয়োজনে যোগাযোগযোগ্য নিকটাত্মীয়ের তথ্য দিন।")}
                    </p>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Emergency Contact Person Name", "জরুরি যোগাযোগের ব্যক্তির নাম")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-emergency-name"
                        type="text"
                        value={emergencyContact.contactPersonName}
                        onChange={(e) => {
                          setEmergencyContact({ ...emergencyContact, contactPersonName: e.target.value });
                          if (fieldErrors.emergencyName) setFieldErrors((prev) => ({ ...prev, emergencyName: "" }));
                        }}
                        placeholder={t("e.g. Md. Kamal Hossain", "যেমন: মোঃ কামাল হোসেন")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.emergencyName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.emergencyName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.emergencyName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.emergencyName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Relationship with Nurse", "সম্পর্ক")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <select
                        id="field-emergency-rel"
                        value={emergencyContact.relationship}
                        onChange={(e) => {
                          setEmergencyContact({ ...emergencyContact, relationship: e.target.value });
                          if (fieldErrors.emergencyRel) setFieldErrors((prev) => ({ ...prev, emergencyRel: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.emergencyRel ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.emergencyRel ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      >
                        {RELATIONSHIPS.map((rel) => (
                          <option key={rel} value={rel}>{rel}</option>
                        ))}
                      </select>
                      {fieldErrors.emergencyRel && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.emergencyRel}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Primary Emergency Phone", "প্রাথমিক জরুরি ফোন নম্বর")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-emergency-phone"
                        type="tel"
                        value={emergencyContact.primaryEmergencyPhone}
                        onChange={(e) => {
                          setEmergencyContact({ ...emergencyContact, primaryEmergencyPhone: e.target.value });
                          if (fieldErrors.emergencyPhone) setFieldErrors((prev) => ({ ...prev, emergencyPhone: "" }));
                        }}
                        placeholder="01XXXXXXXXX"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.emergencyPhone ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.emergencyPhone ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.emergencyPhone && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.emergencyPhone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Alternative Emergency Phone (Optional)", "বিকল্প ফোন নম্বর (ঐচ্ছিক)")}
                      </label>
                      <input
                        type="tel"
                        value={emergencyContact.secondaryEmergencyPhone || ""}
                        onChange={(e) => setEmergencyContact({ ...emergencyContact, secondaryEmergencyPhone: e.target.value })}
                        placeholder="01XXXXXXXXX"
                        style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                    <button
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Address", "← পূর্ববর্তী: ঠিকানা")}
                    </button>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Education & BNMC →", "পরবর্তী: শিক্ষা ও লাইসেন্স →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 4: EDUCATIONAL QUALIFICATIONS & BNMC REGISTRATION     */}
              {/* ========================================================== */}
              {currentStep === 4 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 4: Educational Qualifications & BNMC License", "বিভাগ ৪: শিক্ষাগত যোগ্যতা ও বিএনএমসি নিবন্ধন")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("All nurses must hold verified council licensing and clinical degrees.", "সকল নার্সকে বাংলাদেশ নার্সিং কাউন্সিল কর্তৃক নিবন্ধিত হতে হবে।")}
                    </p>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "16px" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Highest Nursing Qualification", "সর্বোচ্চ নার্সিং ডিগ্রি")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <select
                        id="field-edu-highest"
                        value={highestQualification}
                        onChange={(e) => {
                          setHighestQualification(e.target.value);
                          if (fieldErrors.highestQualification) setFieldErrors((prev) => ({ ...prev, highestQualification: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.highestQualification ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.highestQualification ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      >
                        {EDUCATION_LEVELS.map((ed) => (
                          <option key={ed} value={ed}>{ed}</option>
                        ))}
                      </select>
                      {fieldErrors.highestQualification && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.highestQualification}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Institute / Nursing College", "প্রতিষ্ঠান / নার্সিং কলেজ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-edu-institute"
                        type="text"
                        value={instituteName}
                        onChange={(e) => {
                          setInstituteName(e.target.value);
                          if (fieldErrors.instituteName) setFieldErrors((prev) => ({ ...prev, instituteName: "" }));
                        }}
                        placeholder={t("e.g. Dhaka Medical College Nursing Unit", "যেমন: ঢাকা মেডিকেল নার্সিং কলেজ")}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.instituteName ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.instituteName ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.instituteName && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.instituteName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("Passing Year", "পাসের সাল")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-edu-year"
                        type="number"
                        min="1980"
                        max="2030"
                        value={passingYear}
                        onChange={(e) => {
                          setPassingYear(e.target.value);
                          if (fieldErrors.passingYear) setFieldErrors((prev) => ({ ...prev, passingYear: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.passingYear ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.passingYear ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.passingYear && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.passingYear}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("BNMC Registration Number", "বিএনএমসি রেজিস্ট্রেশন নম্বর")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-bnmc-number"
                        type="text"
                        value={bnmcRegistrationNumber}
                        onChange={(e) => {
                          setBnmcRegistrationNumber(e.target.value);
                          if (fieldErrors.bnmcNumber) setFieldErrors((prev) => ({ ...prev, bnmcNumber: "" }));
                        }}
                        placeholder="e.g. RN-145892"
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.bnmcNumber ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.bnmcNumber ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.bnmcNumber && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.bnmcNumber}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("BNMC Registration Category", "বিএনএমসি ক্যাটাগরি")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <select
                        id="field-bnmc-category"
                        value={bnmcRegistrationCategory}
                        onChange={(e) => {
                          setBnmcRegistrationCategory(e.target.value);
                          if (fieldErrors.bnmcCategory) setFieldErrors((prev) => ({ ...prev, bnmcCategory: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.bnmcCategory ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.bnmcCategory ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      >
                        {BNMC_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      {fieldErrors.bnmcCategory && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.bnmcCategory}
                        </p>
                      )}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                        {t("License Validity / Expiry Date", "লাইসেন্সের মেয়াদ উত্তীর্ণের তারিখ")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        id="field-license-expiry"
                        type="date"
                        value={licenseExpiryDate}
                        onChange={(e) => {
                          setLicenseExpiryDate(e.target.value);
                          if (fieldErrors.licenseExpiry) setFieldErrors((prev) => ({ ...prev, licenseExpiry: "" }));
                        }}
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          border: fieldErrors.licenseExpiry ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                          background: fieldErrors.licenseExpiry ? "#fef2f2" : "#ffffff",
                          fontSize: "13px",
                        }}
                      />
                      {fieldErrors.licenseExpiry && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                          {fieldErrors.licenseExpiry}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Secondary Degrees Dynamic List */}
                  <div style={{ marginTop: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                      <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#334155" }}>
                        🎓 {t("Additional Educational Degrees (Optional)", "অন্যান্য শিক্ষাগত ডিগ্রি (ঐচ্ছিক)")}
                      </h4>
                      <button
                        onClick={() =>
                          setAdditionalEducations([
                            ...additionalEducations,
                            { degreeName: "", instituteName: "", passingYear: 2020, resultGrade: "" },
                          ])
                        }
                        style={{ background: "#e0f2fe", color: "#0369a1", border: "1px solid #bae6fd", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                      >
                        + {t("Add Another Degree", "অন্য ডিগ্রি যোগ করুন")}
                      </button>
                    </div>

                    {additionalEducations.map((edu, idx) => (
                      <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 2fr 1fr 1fr auto", gap: "8px", alignItems: "center", background: "#f8fafc", padding: "10px", borderRadius: "8px", marginBottom: "8px" }}>
                        <input
                          type="text"
                          value={edu.degreeName}
                          onChange={(e) => {
                            const updated = [...additionalEducations];
                            updated[idx].degreeName = e.target.value;
                            setAdditionalEducations(updated);
                          }}
                          placeholder={t("Degree Name", "ডিগ্রির নাম")}
                          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                        />
                        <input
                          type="text"
                          value={edu.instituteName}
                          onChange={(e) => {
                            const updated = [...additionalEducations];
                            updated[idx].instituteName = e.target.value;
                            setAdditionalEducations(updated);
                          }}
                          placeholder={t("Institute", "প্রতিষ্ঠান")}
                          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                        />
                        <input
                          type="number"
                          value={edu.passingYear}
                          onChange={(e) => {
                            const updated = [...additionalEducations];
                            updated[idx].passingYear = parseInt(e.target.value, 10) || 2020;
                            setAdditionalEducations(updated);
                          }}
                          placeholder={t("Year", "সাল")}
                          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                        />
                        <input
                          type="text"
                          value={edu.resultGrade || ""}
                          onChange={(e) => {
                            const updated = [...additionalEducations];
                            updated[idx].resultGrade = e.target.value;
                            setAdditionalEducations(updated);
                          }}
                          placeholder={t("Grade / GPA", "গ্রেড")}
                          style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                        />
                        <button
                          onClick={() => setAdditionalEducations(additionalEducations.filter((_, i) => i !== idx))}
                          style={{ background: "#fee2e2", color: "#b91c1c", border: "none", padding: "8px 12px", borderRadius: "6px", cursor: "pointer", fontSize: "12px" }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                    <button
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Emergency", "← পূর্ববর্তী: জরুরি যোগাযোগ")}
                    </button>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Experience & Skills →", "পরবর্তী: অভিজ্ঞতা ও দক্ষতা →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 5: WORK EXPERIENCE & CLINICAL SKILLS                  */}
              {/* ========================================================== */}
              {currentStep === 5 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 5: Clinical Experience, Skills & References", "বিভাগ ৫: ক্লিনিক্যাল অভিজ্ঞতা, দক্ষতা ও রেফারেন্স")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("Highlight your nursing background, clinical procedures, and specializations.", "আপনার কাজের অভিজ্ঞতা এবং নার্সিং দক্ষতা উল্লেখ করুন।")}
                    </p>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      {t("Total Clinical Experience", "মোট ক্লিনিক্যাল কাজের অভিজ্ঞতা")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                    </label>
                    <input
                      id="field-total-experience"
                      type="text"
                      value={totalExperience}
                      onChange={(e) => {
                        setTotalExperience(e.target.value);
                        if (fieldErrors.totalExperience) setFieldErrors((prev) => ({ ...prev, totalExperience: "" }));
                      }}
                      placeholder={t("e.g. 3 Years (ICU & Post-Operative Ward)", "যেমন: ৩ বছর (আইসিইউ ও সার্জারি ওয়ার্ড)")}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: fieldErrors.totalExperience ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                        background: fieldErrors.totalExperience ? "#fef2f2" : "#ffffff",
                        fontSize: "13px",
                      }}
                    />
                    {fieldErrors.totalExperience && (
                      <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0", fontWeight: 600 }}>
                        {fieldErrors.totalExperience}
                      </p>
                    )}
                  </div>

                  {/* Past Employments List */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                      <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#334155" }}>
                        🏥 {t("Hospital / Clinic Employment History", "হাসপাতাল বা ক্লিনিকে কাজের বিবরণ")}
                      </h4>
                      <button
                        onClick={() =>
                          setExperiences([
                            ...experiences,
                            {
                              organizationName: "",
                              department: "",
                              designation: "Staff Nurse",
                              startDate: "2023-01-01",
                              isCurrent: true,
                              responsibilities: "",
                            },
                          ])
                        }
                        style={{ background: "#e0f2fe", color: "#0369a1", border: "1px solid #bae6fd", padding: "4px 10px", borderRadius: "6px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                      >
                        + {t("Add Experience", "অভিজ্ঞতা যোগ করুন")}
                      </button>
                    </div>

                    {experiences.map((exp, idx) => (
                      <div key={idx} style={{ background: "#f8fafc", padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "10px", display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
                          <div>
                            <input
                              id={`field-exp-org-${idx}`}
                              type="text"
                              value={exp.organizationName}
                              onChange={(e) => {
                                const updated = [...experiences];
                                updated[idx].organizationName = e.target.value;
                                setExperiences(updated);
                                if (fieldErrors[`exp_org_${idx}`]) {
                                  setFieldErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[`exp_org_${idx}`];
                                    return next;
                                  });
                                }
                              }}
                              placeholder={t("Hospital / Clinic Name", "হাসপাতালের নাম")}
                              style={{
                                width: "100%",
                                padding: "8px",
                                borderRadius: "6px",
                                border: fieldErrors[`exp_org_${idx}`] ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                background: fieldErrors[`exp_org_${idx}`] ? "#fef2f2" : "#ffffff",
                                fontSize: "12px",
                              }}
                            />
                            {fieldErrors[`exp_org_${idx}`] && (
                              <p style={{ color: "#ef4444", fontSize: "10px", margin: "2px 0 0", fontWeight: 600 }}>
                                {fieldErrors[`exp_org_${idx}`]}
                              </p>
                            )}
                          </div>

                          <div>
                            <input
                              type="text"
                              value={exp.department || ""}
                              onChange={(e) => {
                                const updated = [...experiences];
                                updated[idx].department = e.target.value;
                                setExperiences(updated);
                              }}
                              placeholder={t("Department / Ward (e.g. ICU, CCU)", "বিভাগ")}
                              style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                            />
                          </div>

                          <div>
                            <input
                              id={`field-exp-des-${idx}`}
                              type="text"
                              value={exp.designation}
                              onChange={(e) => {
                                const updated = [...experiences];
                                updated[idx].designation = e.target.value;
                                setExperiences(updated);
                                if (fieldErrors[`exp_des_${idx}`]) {
                                  setFieldErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[`exp_des_${idx}`];
                                    return next;
                                  });
                                }
                              }}
                              placeholder={t("Designation", "পদবী")}
                              style={{
                                width: "100%",
                                padding: "8px",
                                borderRadius: "6px",
                                border: fieldErrors[`exp_des_${idx}`] ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                background: fieldErrors[`exp_des_${idx}`] ? "#fef2f2" : "#ffffff",
                                fontSize: "12px",
                              }}
                            />
                            {fieldErrors[`exp_des_${idx}`] && (
                              <p style={{ color: "#ef4444", fontSize: "10px", margin: "2px 0 0", fontWeight: 600 }}>
                                {fieldErrors[`exp_des_${idx}`]}
                              </p>
                            )}
                          </div>

                          <div>
                            <input
                              id={`field-exp-start-${idx}`}
                              type="date"
                              value={exp.startDate}
                              onChange={(e) => {
                                const updated = [...experiences];
                                updated[idx].startDate = e.target.value;
                                setExperiences(updated);
                                if (fieldErrors[`exp_start_${idx}`]) {
                                  setFieldErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[`exp_start_${idx}`];
                                    return next;
                                  });
                                }
                              }}
                              style={{
                                width: "100%",
                                padding: "8px",
                                borderRadius: "6px",
                                border: fieldErrors[`exp_start_${idx}`] ? "1.5px solid #ef4444" : "1px solid #cbd5e1",
                                background: fieldErrors[`exp_start_${idx}`] ? "#fef2f2" : "#ffffff",
                                fontSize: "12px",
                              }}
                            />
                            {fieldErrors[`exp_start_${idx}`] && (
                              <p style={{ color: "#ef4444", fontSize: "10px", margin: "2px 0 0", fontWeight: 600 }}>
                                {fieldErrors[`exp_start_${idx}`]}
                              </p>
                            )}
                          </div>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "6px", color: "#475569" }}>
                            <input
                              type="checkbox"
                              checked={exp.isCurrent}
                              onChange={(e) => {
                                const updated = [...experiences];
                                updated[idx].isCurrent = e.target.checked;
                                setExperiences(updated);
                              }}
                            />
                            {t("Currently working here", "বর্তমানে এখানে কর্মরত")}
                          </label>
                          <button
                            onClick={() => setExperiences(experiences.filter((_, i) => i !== idx))}
                            style={{ background: "#fee2e2", color: "#b91c1c", border: "none", padding: "4px 10px", borderRadius: "4px", cursor: "pointer", fontSize: "12px" }}
                          >
                            {t("Remove", "মুছুন")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Clinical Skills Multi-Select Badges */}
                  <div id="field-clinical-skills">
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "8px" }}>
                      💉 {t("Clinical Procedures & Skills (Select all that apply)", "ক্লিনিক্যাল সেবা ও দক্ষতা")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                    </label>
                    {fieldErrors.clinicalSkills && (
                      <div style={{ background: "#fef2f2", border: "1px solid #fecaca", padding: "8px 12px", borderRadius: "8px", color: "#ef4444", fontSize: "12px", fontWeight: 600, marginBottom: "8px" }}>
                        ⚠️ {fieldErrors.clinicalSkills}
                      </div>
                    )}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "10px" }}>
                      {PREDEFINED_SKILLS.map((skill) => {
                        const selected = clinicalSkills.includes(skill);
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => toggleSkill(skill)}
                            style={{
                              background: selected ? "#0D9488" : "#f1f5f9",
                              color: selected ? "#ffffff" : "#334155",
                              border: selected ? "1px solid #0D9488" : "1px solid #cbd5e1",
                              padding: "6px 12px",
                              borderRadius: "20px",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            {selected ? "✓ " : "+ "}
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <input
                        type="text"
                        value={customSkillInput}
                        onChange={(e) => setCustomSkillInput(e.target.value)}
                        placeholder={t("Add custom clinical skill...", "অন্য কোনো বিশেষ দক্ষতা...")}
                        style={{ flex: 1, padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                      />
                      <button
                        type="button"
                        onClick={addCustomSkill}
                        style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "8px 16px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                      >
                        {t("Add", "যোগ")}
                      </button>
                    </div>
                  </div>

                  {/* Specialized Trainings & References */}
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                      📜 {t("Specialized Training & Certifications", "বিশেষ প্রশিক্ষণ")}
                    </label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" }}>
                      {specializedTrainings.map((st, i) => (
                        <span key={i} style={{ background: "#e0f2fe", color: "#0369a1", padding: "4px 10px", borderRadius: "16px", fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          {st}
                          <button
                            type="button"
                            onClick={() => setSpecializedTrainings(specializedTrainings.filter((_, idx) => idx !== i))}
                            style={{ background: "none", border: "none", cursor: "pointer", color: "#0284c7" }}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <input
                        type="text"
                        value={customTrainingInput}
                        onChange={(e) => setCustomTrainingInput(e.target.value)}
                        placeholder={t("e.g. Infection Prevention & Control (WHO)", "যেমন: ইনফেকশন প্রিভেনশন অ্যান্ড কন্ট্রোল")}
                        style={{ flex: 1, padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                      />
                      <button
                        type="button"
                        onClick={addCustomTraining}
                        style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "8px 16px", borderRadius: "8px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                      >
                        {t("Add", "যোগ")}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                    <button
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Education", "← পূর্ববর্তী: শিক্ষা")}
                    </button>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Documents & Certificates →", "পরবর্তী: নথিপত্র ও সনদ →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 6: CERTIFICATES, DOCUMENTS & SOCIAL MEDIA             */}
              {/* ========================================================== */}
              {currentStep === 6 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 6: Certificates, Identity Documents & Online Presence", "বিভাগ ৬: সনদপত্র, জাতীয় পরিচয়পত্র ও অনলাইন প্রোফাইল")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t(
                        "Upload high-resolution scans or photos of your credentials (JPG, JPEG, PNG, or PDF). Profile photos must be JPG/PNG up to 15 MB. All documents are stored in private, authenticated storage.",
                        "আপনার সনদের পরিষ্কার স্ক্যান বা ছবি আপলোড করুন (জেপিজি, পিএনজি বা পিডিএফ)। প্রোফাইল ছবি সর্বোচ্চ ১৫ মেগাবাইট এবং অন্যান্য নথি সর্বোচ্চ ৫ মেগাবাইট।",
                      )}
                    </p>
                  </div>

                  {uploadError && (
                    <div style={{ background: "#fee2e2", border: "1px solid #fca5a5", color: "#991b1b", padding: "12px 16px", borderRadius: "8px", fontSize: "13px" }}>
                      ⚠️ {uploadError}
                    </div>
                  )}

                  {/* Document Category Uploaders */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
                    {DOCUMENT_SECTIONS.map((sec) => {
                      const docsInCategory = uploadedDocuments.filter((d) => d.documentCategory === sec.category);
                      const isUploading = uploadingCategory === sec.category;
                      const isMandatory =
                        ["PROFILE_PHOTO", "NID_FRONT", "NID_BACK", "EDUCATIONAL_CERTIFICATE", "NURSING_REGISTRATION"].includes(sec.category) ||
                        (sec.category === "TRAINING_CERTIFICATE" && specializedTrainings.length > 0) ||
                        (sec.category === "EXPERIENCE_CERTIFICATE" && experiences.length > 0);
                      const errorKey = `doc_${sec.category}`;
                      const hasError = !!fieldErrors[errorKey];

                      return (
                        <div
                          key={sec.category}
                          id={`doc-sec-${sec.category}`}
                          style={{
                            background: hasError ? "#fef2f2" : "#f8fafc",
                            border: hasError ? "2px solid #ef4444" : "1px solid #e2e8f0",
                            borderRadius: "10px",
                            padding: "16px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                          }}
                        >
                          <div>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                              <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>
                                {bn ? sec.titleBn : sec.titleEn} {isMandatory && <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>}
                              </h4>
                              {sec.category === "TRAINING_CERTIFICATE" && specializedTrainings.length > 0 && (
                                <span style={{ fontSize: "10px", background: "#fef3c7", color: "#92400e", padding: "1px 6px", borderRadius: "4px", fontWeight: 600 }}>
                                  {t("Required (training added)", "প্রশিক্ষণ দেওয়ায় আবশ্যক")}
                                </span>
                              )}
                              {sec.category === "EXPERIENCE_CERTIFICATE" && experiences.length > 0 && (
                                <span style={{ fontSize: "10px", background: "#fef3c7", color: "#92400e", padding: "1px 6px", borderRadius: "4px", fontWeight: 600 }}>
                                  {t("Required (experience added)", "অভিজ্ঞতা দেওয়ায় আবশ্যক")}
                                </span>
                              )}
                            </div>
                            <span style={{ fontSize: "11px", color: "#64748b" }}>
                              {sec.imageOnly ? t("Accepted: JPG, PNG (Max 15 MB)", "গ্রহণযোগ্য: জেপিজি, পিএনজি (সর্বোচ্চ ১৫ মেগাবাইট)") : t("Accepted: JPG, PNG, PDF (Max 5 MB)", "গ্রহণযোগ্য: জেপিজি, পিএনজি, পিডিএফ (সর্বোচ্চ ৫ মেগাবাইট)")}
                            </span>
                            {hasError && (
                              <p style={{ color: "#ef4444", fontSize: "12px", margin: "4px 0 0", fontWeight: 600 }}>
                                ⚠️ {fieldErrors[errorKey]}
                              </p>
                            )}
                          </div>

                          {/* Upload Action */}
                          <div>
                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                background: isUploading ? "#94a3b8" : "#0D9488",
                                color: "#ffffff",
                                padding: "6px 14px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: 700,
                                cursor: isUploading ? "not-allowed" : "pointer",
                              }}
                            >
                              <span>{isUploading ? "⏳" : "📤"}</span>
                              <span>{isUploading ? t("Uploading...", "আপলোড হচ্ছে...") : t("Upload Document", "নথি আপলোড করুন")}</span>
                              <input
                                type="file"
                                accept={sec.imageOnly ? ".jpg,.jpeg,.png,image/jpeg,image/png" : ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"}
                                onChange={(e) => handleFileUpload(sec.category, e)}
                                disabled={isUploading}
                                style={{ display: "none" }}
                              />
                            </label>
                          </div>

                          {/* Uploaded Files Previews */}
                          {docsInCategory.length > 0 && (
                            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" }}>
                              {docsInCategory.map((doc) => {
                                const isPdfDoc = doc.mimeType === "application/pdf" || doc.originalFilename.toLowerCase().endsWith(".pdf");
                                return (
                                  <div
                                    key={doc.id}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      background: "#ffffff",
                                      padding: "8px 12px",
                                      borderRadius: "6px",
                                      border: "1px solid #cbd5e1",
                                      gap: "8px",
                                    }}
                                  >
                                    <div style={{ display: "flex", alignItems: "center", gap: "8px", overflow: "hidden" }}>
                                      {isPdfDoc ? (
                                        <div style={{ background: "#fee2e2", color: "#b91c1c", width: "28px", height: "28px", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: "10px" }}>
                                          PDF
                                        </div>
                                      ) : (
                                        <div style={{ width: "28px", height: "28px", borderRadius: "4px", overflow: "hidden", background: "#e2e8f0" }}>
                                          <img
                                            src={doc.downloadUrl || `/api/nurse/documents/${doc.id}`}
                                            alt={doc.originalFilename}
                                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                          />
                                        </div>
                                      )}
                                      <div style={{ overflow: "hidden" }}>
                                        <div style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b", textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "160px" }}>
                                          {doc.originalFilename}
                                        </div>
                                        <div style={{ fontSize: "10px", color: "#64748b" }}>
                                          {(doc.fileSizeBytes / 1024).toFixed(0)} KB
                                        </div>
                                      </div>
                                    </div>

                                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                      <a
                                        href={doc.downloadUrl || `/api/nurse/documents/${doc.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ fontSize: "11px", color: "#0284c7", textDecoration: "none", fontWeight: 600 }}
                                      >
                                        {t("View", "দেখুন")}
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => handleFileDelete(doc.id)}
                                        style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "13px" }}
                                        title={t("Remove document", "নথি মুছুন")}
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Social Media & Online Profiles */}
                  <div style={{ marginTop: "16px", borderTop: "1px solid #f1f5f9", paddingTop: "16px" }}>
                    <h4 style={{ margin: "0 0 12px", fontSize: "15px", color: "#0f172a", fontWeight: 700 }}>
                      🌐 {t("Social Media & Professional Links (Optional)", "সামাজিক যোগাযোগ ও প্রফেশনাল লিংক (ঐচ্ছিক)")}
                    </h4>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px" }}>
                      <input
                        type="url"
                        value={socialLinks.linkedin || ""}
                        onChange={(e) => setSocialLinks({ ...socialLinks, linkedin: e.target.value })}
                        placeholder="LinkedIn Profile URL"
                        style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                      <input
                        type="url"
                        value={socialLinks.facebook || ""}
                        onChange={(e) => setSocialLinks({ ...socialLinks, facebook: e.target.value })}
                        placeholder="Facebook Profile URL"
                        style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                      <input
                        type="url"
                        value={socialLinks.website || ""}
                        onChange={(e) => setSocialLinks({ ...socialLinks, website: e.target.value })}
                        placeholder="Personal Website / Portfolio URL"
                        style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px" }}>
                    <button
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Experience", "← পূর্ববর্তী: অভিজ্ঞতা")}
                    </button>
                    <button
                      onClick={handleNextStep}
                      style={{ background: "#0D9488", color: "#ffffff", border: "none", padding: "10px 24px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("Next: Review & Declaration →", "পরবর্তী: পর্যালোচনা ও অঙ্গীকারনামা →")}
                    </button>
                  </div>
                </div>
              )}

              {/* ========================================================== */}
              {/* STEP 7: REVIEW, SUMMARY & FINAL SUBMISSION                 */}
              {/* ========================================================== */}
              {currentStep === 7 && (
                <div style={{ background: "#ffffff", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: "20px" }}>
                  <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
                    <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>
                      {t("Section 7: Application Summary Review & Declaration", "বিভাগ ৭: আবেদন পর্যালোচনা ও অঙ্গীকারনামা")}
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                      {t("Review your complete profile before submitting for clinical administration approval.", "চূড়ান্ত অনুমোদনের জন্য জমা দেওয়ার পূর্বে সকল তথ্য পুনরায় দেখে নিন।")}
                    </p>
                  </div>

                  {/* Summary Cards with Jump-to-Edit */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
                    {/* Personal Summary */}
                    <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0D9488" }}>
                          👤 {t("Personal Information", "ব্যক্তিগত তথ্য")}
                        </h4>
                        <button onClick={() => setCurrentStep(1)} style={{ background: "none", border: "none", color: "#0284c7", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                          {t("Edit", "সম্পাদনা")}
                        </button>
                      </div>
                      <div style={{ fontSize: "12px", color: "#334155", display: "flex", flexDirection: "column", gap: "4px" }}>
                        {(currentUser.uniqueId || nurseProfile?.uniqueId) && (
                          <div>
                            <strong>{t("Permanent ID:", "স্থায়ী আইডি:")}</strong>{" "}
                            <span style={{ fontFamily: "monospace", fontWeight: 800, color: "#0D9488", background: "#ECFDF5", padding: "1px 6px", borderRadius: "4px" }}>
                              {currentUser.uniqueId || nurseProfile?.uniqueId}
                            </span>
                          </div>
                        )}
                        <div><strong>{t("Name:", "নাম:")}</strong> {currentUser.fullName}</div>
                        <div><strong>{t("Parents:", "পিতা-মাতা:")}</strong> {fatherName || "-"} / {motherName || "-"}</div>
                        <div><strong>{t("DOB / Age:", "জন্মতারিখ / বয়স:")}</strong> {dateOfBirth || "-"} ({computedAge} {t("Yrs", "বছর")})</div>
                        <div><strong>{t("Gender / Blood:", "লিঙ্গ / রক্ত:")}</strong> {gender} / {bloodGroup}</div>
                        <div><strong>{t("Phone:", "ফোন:")}</strong> {currentUser.phone}</div>
                      </div>
                    </div>

                    {/* Address Summary */}
                    <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0D9488" }}>
                          📍 {t("Address & Emergency", "ঠিকানা ও যোগাযোগ")}
                        </h4>
                        <button onClick={() => setCurrentStep(2)} style={{ background: "none", border: "none", color: "#0284c7", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                          {t("Edit", "সম্পাদনা")}
                        </button>
                      </div>
                      <div style={{ fontSize: "12px", color: "#334155", display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div><strong>{t("Present:", "বর্তমান:")}</strong> {presentAddress.villageArea}, {presentAddress.district}</div>
                        <div><strong>{t("Permanent:", "স্থায়ী:")}</strong> {permanentAddress.villageArea}, {permanentAddress.district}</div>
                        <div><strong>{t("Emergency Contact:", "জরুরি যোগাযোগ:")}</strong> {emergencyContact.contactPersonName} ({emergencyContact.relationship}) - {emergencyContact.primaryEmergencyPhone}</div>
                      </div>
                    </div>

                    {/* Education Summary */}
                    <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0D9488" }}>
                          🎓 {t("Education & BNMC Credentials", "শিক্ষা ও সনদ")}
                        </h4>
                        <button onClick={() => setCurrentStep(4)} style={{ background: "none", border: "none", color: "#0284c7", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                          {t("Edit", "সম্পাদনা")}
                        </button>
                      </div>
                      <div style={{ fontSize: "12px", color: "#334155", display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div><strong>{t("Qualification:", "ডিগ্রি:")}</strong> {highestQualification} ({passingYear})</div>
                        <div><strong>{t("Institute:", "প্রতিষ্ঠান:")}</strong> {instituteName || "-"}</div>
                        <div><strong>{t("BNMC Reg #:", "বিএনএমসি নং:")}</strong> {bnmcRegistrationNumber || "-"} ({bnmcRegistrationCategory})</div>
                        <div><strong>{t("License Validity:", "মেয়াদ:")}</strong> {licenseExpiryDate || "-"}</div>
                      </div>
                    </div>

                    {/* Experience Summary */}
                    <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0D9488" }}>
                          💉 {t("Experience & Documents", "অভিজ্ঞতা ও নথিপত্র")}
                        </h4>
                        <button onClick={() => setCurrentStep(5)} style={{ background: "none", border: "none", color: "#0284c7", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}>
                          {t("Edit", "সম্পাদনা")}
                        </button>
                      </div>
                      <div style={{ fontSize: "12px", color: "#334155", display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div><strong>{t("Total Experience:", "মোট অভিজ্ঞতা:")}</strong> {totalExperience}</div>
                        <div><strong>{t("Skills Count:", "দক্ষতার সংখ্যা:")}</strong> {clinicalSkills.length} {t("procedures selected", "টি দক্ষতা নির্বাচিত")}</div>
                        <div><strong>{t("Uploaded Documents:", "সংযুক্ত নথি:")}</strong> {uploadedDocuments.length} {t("files uploaded", "টি ফাইল আপলোড করা হয়েছে")}</div>
                      </div>
                    </div>
                  </div>

                  {/* 3 Mandatory Declaration Checkboxes */}
                  <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", padding: "18px", borderRadius: "10px", display: "flex", flexDirection: "column", gap: "12px" }}>
                    <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#065f46" }}>
                      ✍️ {t("Mandatory Applicant Declarations", "বাধ্যতামূলক আবেদনকারীর অঙ্গীকারনামা")} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                    </h4>

                    <div id="field-dec-1">
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13px", color: "#064e3b", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={declaration1}
                          onChange={(e) => {
                            setDeclaration1(e.target.checked);
                            if (fieldErrors.declaration1) setFieldErrors((prev) => ({ ...prev, declaration1: "" }));
                          }}
                          style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "#0D9488" }}
                        />
                        <span>
                          {t(
                            "I hereby certify that all information, qualifications, and certificates submitted in this application are genuine, true, and complete to the best of my knowledge.",
                            "আমি শপথপূর্বক নিশ্চিত করছি যে এই আবেদনে প্রদত্ত সকল তথ্য ও সনদপত্র আমার জ্ঞানমতে সত্য ও নির্ভুল।",
                          )} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </span>
                      </label>
                      {fieldErrors.declaration1 && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0 26px", fontWeight: 600 }}>
                          ⚠️ {fieldErrors.declaration1}
                        </p>
                      )}
                    </div>

                    <div id="field-dec-2">
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13px", color: "#064e3b", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={declaration2}
                          onChange={(e) => {
                            setDeclaration2(e.target.checked);
                            if (fieldErrors.declaration2) setFieldErrors((prev) => ({ ...prev, declaration2: "" }));
                          }}
                          style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "#0D9488" }}
                        />
                        <span>
                          {t(
                            "I authorize Apon Bond Healthcare to independently verify my BNMC registration, educational certificates, and employment history with relevant authorities.",
                            "আমি আপন বন্ড হেলথকেয়ারকে আমার বিএনএমসি নিবন্ধন ও সনদের সত্যতা যাচাই করার অনুমতি প্রদান করছি।",
                          )} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </span>
                      </label>
                      {fieldErrors.declaration2 && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0 26px", fontWeight: 600 }}>
                          ⚠️ {fieldErrors.declaration2}
                        </p>
                      )}
                    </div>

                    <div id="field-dec-3">
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "13px", color: "#064e3b", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={declaration3}
                          onChange={(e) => {
                            setDeclaration3(e.target.checked);
                            if (fieldErrors.declaration3) setFieldErrors((prev) => ({ ...prev, declaration3: "" }));
                          }}
                          style={{ marginTop: "3px", width: "16px", height: "16px", accentColor: "#0D9488" }}
                        />
                        <span>
                          {t(
                            "I agree to uphold the clinical standards, patient confidentiality, code of conduct, and disciplinary policies of Apon Bond Healthcare.",
                            "আমি আপন বন্ড হেলথকেয়ারের ক্লিনিক্যাল মানদণ্ড ও আচরণবিধি মেনে চলতে প্রতিশ্রুতিবদ্ধ।",
                          )} <span style={{ color: "#ef4444", fontWeight: 800 }}>*</span>
                        </span>
                      </label>
                      {fieldErrors.declaration3 && (
                        <p style={{ color: "#ef4444", fontSize: "11px", margin: "4px 0 0 26px", fontWeight: 600 }}>
                          ⚠️ {fieldErrors.declaration3}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Contextual Status Feedback in Section 7 */}
                  {appStatus === "PENDING" && !isEditing && (
                    <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: "10px", padding: "16px", marginTop: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <span style={{ fontSize: "24px" }}>⏳</span>
                        <div>
                          <div style={{ fontWeight: 800, color: "#166534", fontSize: "14px" }}>
                            {t("Application Successfully Submitted & Under Review", "আবেদন ইতিমধ্যে সফলভাবে জমা হয়েছে এবং পর্যালোচনাধীন রয়েছে")}
                          </div>
                          <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "#15803D" }}>
                            {t(
                              "Your nurse credentials and documents are currently with our clinical review board. To modify any submitted information or certificates, click 'Edit & Update Application'.",
                              "আপনার সনদপত্র ও তথ্য বর্তমানে ক্লিনিশিয়ান বোর্ড দ্বারা পর্যালোচনা করা হচ্ছে। কোনো তথ্য সংশোধন বা নতুন ডকুমেন্ট আপলোড করতে চাইলে 'আবেদন সংশোধন করুন' বোতামে চাপুন।",
                            )}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        style={{
                          background: "#D97706",
                          color: "#ffffff",
                          border: "none",
                          padding: "9px 18px",
                          borderRadius: "8px",
                          fontSize: "13px",
                          fontWeight: 700,
                          cursor: "pointer",
                          boxShadow: "0 1px 3px rgba(217,119,6,0.3)",
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <span>✏️</span>
                        <span>{t("Edit & Update Application", "আবেদন সংশোধন করুন")}</span>
                      </button>
                    </div>
                  )}

                  {appStatus === "PENDING" && isEditing && (
                    <div style={{ background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: "10px", padding: "14px 16px", marginTop: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ fontSize: "20px" }}>✏️</span>
                        <div>
                          <div style={{ fontWeight: 800, color: "#92400E", fontSize: "13.5px" }}>
                            {t("Editing Mode Active", "সংশোধন মোড সক্রিয়")}
                          </div>
                          <div style={{ fontSize: "12px", color: "#B45309" }}>
                            {t(
                              "You are editing your previously submitted application. Ensure declarations are checked, then click 'Update & Resubmit Application' below.",
                              "আপনি পূর্বে জমা দেওয়া আবেদন সংশোধন করছেন। প্রস্তুত হলে নিচে 'হালনাগাদ করে পুনরায় জমা দিন' বোতামে চাপুন।",
                            )}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        style={{
                          background: "#ffffff",
                          color: "#78350F",
                          border: "1px solid #FCD34D",
                          padding: "6px 14px",
                          borderRadius: "6px",
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {t("Cancel Editing", "সংশোধন বাতিল")}
                      </button>
                    </div>
                  )}

                  {appStatus === "APPROVED" && (
                    <div style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: "10px", padding: "14px 16px", marginTop: "16px", display: "flex", alignItems: "center", gap: "12px" }}>
                      <span style={{ fontSize: "22px" }}>🛡️</span>
                      <div>
                        <div style={{ fontWeight: 800, color: "#065F46", fontSize: "13.5px" }}>
                          {t("Verified Registered Nurse — Profile Active", "যাচাইকৃত রেজিস্টার্ড নার্স — প্রোফাইল সক্রিয়")}
                        </div>
                        <div style={{ fontSize: "12px", color: "#047857" }}>
                          {t(
                            "Your profile is approved and active. Any profile details or certificates you update here will be saved directly without affecting your approved clinical status.",
                            "আপনার প্রোফাইল অনুমোদিত ও সক্রিয়। যেকোনো তথ্য বা সনদ পরিবর্তন করলে আপনার সক্রিয় স্থিতি অক্ষুণ্ন রেখে তা সরাসরি সংরক্ষিত হবে।",
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bottom Navigation Buttons */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px", flexWrap: "wrap", gap: "12px" }}>
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      style={{ background: "#f1f5f9", color: "#475569", border: "1px solid #cbd5e1", padding: "10px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                      {t("← Previous: Documents", "← পূর্ববর্তী: নথিপত্র")}
                    </button>

                    {appStatus === "PENDING" && !isEditing ? (
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <span style={{ background: "#ECFDF5", color: "#065F46", border: "1px solid #A7F3D0", padding: "10px 18px", borderRadius: "8px", fontWeight: 700, fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <span>✓</span>
                          <span>{t("Application Under Review ⏳", "আবেদন পর্যালোচনাধীন রয়েছে ⏳")}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsEditing(true)}
                          style={{
                            background: "#0D9488",
                            color: "#ffffff",
                            border: "none",
                            padding: "11px 22px",
                            borderRadius: "8px",
                            fontWeight: 800,
                            fontSize: "13.5px",
                            cursor: "pointer",
                            boxShadow: "0 2px 4px rgba(13,148,136,0.25)",
                          }}
                        >
                          ✏️ {t("Edit & Update Application", "আবেদন সংশোধন করুন")}
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                        <button
                          type="button"
                          onClick={handleSubmitApplication}
                          disabled={submitting || isFinalRejection || !declaration1 || !declaration2 || !declaration3}
                          style={{
                            background: submitting || isFinalRejection || !declaration1 || !declaration2 || !declaration3 ? "#94a3b8" : "#0D9488",
                            color: "#ffffff",
                            border: "none",
                            padding: "12px 32px",
                            borderRadius: "8px",
                            fontWeight: 800,
                            fontSize: "14px",
                            cursor: submitting || isFinalRejection || !declaration1 || !declaration2 || !declaration3 ? "not-allowed" : "pointer",
                            boxShadow: "0 2px 6px rgba(13,148,136,0.3)",
                          }}
                        >
                          {isFinalRejection
                            ? t("Application Closed", "আবেদন সমাপ্ত")
                            : submitting
                            ? t("Submitting Application...", "আবেদন জমা হচ্ছে...")
                            : appStatus === "PENDING" && isEditing
                            ? t("Update & Resubmit Application ✓", "হালনাগাদ করে পুনরায় জমা দিন ✓")
                            : isRevisionRequested
                            ? t("Submit Revised Application ✓", "সংশোধিত আবেদন জমা দিন ✓")
                            : appStatus === "APPROVED"
                            ? t("Save Profile Changes ✓", "প্রোফাইল পরিবর্তন সংরক্ষণ করুন ✓")
                            : t("Submit Application for Review ✓", "অনুমোদনের জন্য আবেদন জমা দিন ✓")}
                        </button>
                        {(!declaration1 || !declaration2 || !declaration3) && !isFinalRejection && (
                          <p style={{ margin: "6px 0 0", fontSize: "11.5px", color: "#B45309", textAlign: "right" }}>
                            ⚠️ {t("Please check all three declarations above to enable submission.", "আবেদন জমা দিতে উপরের ৩টি ঘোষণাপত্রে সম্মতি দিন।")}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: PATIENT CARE SCHEDULE                                   */}
          {/* ============================================================== */}
          {activeTab === "schedule" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              {/* Header Title & Refresh */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 800, color: "var(--text-main, #0f172a)" }}>
                    {t("Assigned Patient Care Schedule", "নিয়োগকৃত রোগীর সেবার তালিকা")}
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
                    {t(
                      "Review scheduled patient visits, clinical instructions, and contact details.",
                      "রোগীদের নির্ধারিত শিডিউল, নির্দেশনা ও যোগাযোগের তথ্য পর্যালোচনা করুন।",
                    )}
                  </p>
                </div>
                <button
                  onClick={loadSchedule}
                  disabled={scheduleLoading}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "8px 16px",
                    borderRadius: "8px",
                    background: "#0D9488",
                    color: "#ffffff",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: scheduleLoading ? "not-allowed" : "pointer",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  }}
                >
                  <span>{scheduleLoading ? "⏳" : "🔄"}</span>
                  <span>{scheduleLoading ? t("Refreshing...", "রিফ্রেশ...") : t("Refresh Schedule", "শিডিউল রিফ্রেশ")}</span>
                </button>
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
                    border: "1px solid #e2e8f0",
                    padding: "16px 20px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  }}
                >
                  <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>
                    {t("Total Assigned Visits", "মোট বরাদ্দকৃত সেবা")}
                  </div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>
                    {totalAssigned}
                  </div>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>
                    {t("All time patient appointments", "সকল সময়ের সেবা")}
                  </div>
                </div>

                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    padding: "16px 20px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  }}
                >
                  <div style={{ fontSize: "12px", color: "#16a34a", fontWeight: 600, textTransform: "uppercase" }}>
                    {t("Confirmed Shifts", "নিশ্চিতকৃত শিফট")}
                  </div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "#16a34a", marginTop: "4px" }}>
                    {confirmedCount}
                  </div>
                  <div style={{ fontSize: "11px", color: "#86efac", marginTop: "2px" }}>
                    {t("Ready for clinical execution", "সেবা প্রদানের জন্য প্রস্তুত")}
                  </div>
                </div>

                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    padding: "16px 20px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  }}
                >
                  <div style={{ fontSize: "12px", color: "#d97706", fontWeight: 600, textTransform: "uppercase" }}>
                    {t("Pending Confirmation", "অপেক্ষমান শিফট")}
                  </div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "#d97706", marginTop: "4px" }}>
                    {pendingCount}
                  </div>
                  <div style={{ fontSize: "11px", color: "#fcd34d", marginTop: "2px" }}>
                    {t("Awaiting patient or coordinator", "সমন্বয়কের অপেক্ষায়")}
                  </div>
                </div>

                <div
                  style={{
                    background: "#ffffff",
                    borderRadius: "12px",
                    border: "1px solid #e2e8f0",
                    padding: "16px 20px",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  }}
                >
                  <div style={{ fontSize: "12px", color: "#0284c7", fontWeight: 600, textTransform: "uppercase" }}>
                    {t("Completed Care", "সম্পন্ন সেবা")}
                  </div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "#0284c7", marginTop: "4px" }}>
                    {completedCount}
                  </div>
                  <div style={{ fontSize: "11px", color: "#7dd3fc", marginTop: "2px" }}>
                    {t("Successfully served", "সফলভাবে সমাপ্ত")}
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  flexWrap: "wrap",
                  alignItems: "center",
                  background: "#ffffff",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <input
                  type="text"
                  placeholder={t(
                    "Search by patient name, phone, service, area, reference...",
                    "রোগীর নাম, ফোন, সেবা বা এলাকা দিয়ে খুঁজুন...",
                  )}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "240px",
                    padding: "8px 12px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    fontSize: "13px",
                    color: "inherit",
                    background: "var(--bg-main, #ffffff)",
                  }}
                />

                <div style={{ display: "flex", gap: "6px" }}>
                  {(["ALL", "CONFIRMED", "PENDING", "COMPLETED"] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setStatusFilter(filter)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "6px",
                        fontSize: "12px",
                        fontWeight: 600,
                        border: "1px solid",
                        borderColor: statusFilter === filter ? "#0D9488" : "#cbd5e1",
                        background: statusFilter === filter ? "#0D9488" : "#ffffff",
                        color: statusFilter === filter ? "#ffffff" : "#475569",
                        cursor: "pointer",
                      }}
                    >
                      {filter === "ALL"
                        ? t("All", "সকল")
                        : filter === "CONFIRMED"
                          ? t("Confirmed", "নিশ্চিত")
                          : filter === "PENDING"
                            ? t("Pending", "অপেক্ষমান")
                            : t("Completed", "সম্পন্ন")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Schedule List */}
              {scheduleLoading && (
                <div style={{ textAlign: "center", padding: "48px 0", color: "#64748b" }}>
                  <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
                  <div>{t("Loading assigned clinical schedule...", "শিডিউল লোড হচ্ছে...")}</div>
                </div>
              )}

              {!scheduleLoading && scheduleError && (
                <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", borderRadius: "12px", padding: "20px", textAlign: "center" }}>
                  <p style={{ margin: "0 0 12px", fontSize: "14px", fontWeight: 600 }}>{scheduleError}</p>
                  <button
                    onClick={loadSchedule}
                    style={{ background: "#dc2626", color: "#ffffff", border: "none", padding: "6px 14px", borderRadius: "6px", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                  >
                    {t("Retry", "পুনরায় চেষ্টা করুন")}
                  </button>
                </div>
              )}

              {!scheduleLoading && !scheduleError && filteredBookings.length === 0 && (
                <div style={{ background: "#ffffff", border: "1px dashed #cbd5e1", borderRadius: "12px", padding: "48px 16px", textAlign: "center", color: "#64748b" }}>
                  <div style={{ fontSize: "36px", marginBottom: "8px" }}>📋</div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#0f172a" }}>
                    {t("No assigned patients found", "কোনো বরাদ্দকৃত রোগী পাওয়া যায়নি")}
                  </h3>
                  <p style={{ margin: 0, fontSize: "13px" }}>
                    {searchTerm || statusFilter !== "ALL"
                      ? t("Try adjusting your search query or filters.", "অনুসন্ধান বা ফিল্টার পরিবর্তন করে দেখুন।")
                      : t("You currently have no patient visits assigned by the coordinator.", "বর্তমানে কোনো রোগীর সেবার দায়িত্ব সমন্বয়কারী দ্বারা বরাদ্দ নেই।")}
                  </p>
                </div>
              )}

              {!scheduleLoading && !scheduleError && filteredBookings.length > 0 && (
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
                      {/* Top Bar: Service & Status Badge */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                            {b.patientName}
                          </h4>
                          <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                            {b.serviceTitle}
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

                      {/* Visit Details */}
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
                              background: "#e0f2fe",
                              border: "1px solid #7dd3fc",
                              color: "#0284c7",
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
                      </div>

                      {/* Coordinator Instructions */}
                      {b.careNotes && (
                        <div
                          style={{
                            background: "#f0fdf4",
                            border: "1px solid #bbf7d0",
                            borderRadius: "8px",
                            padding: "10px",
                            fontSize: "12px",
                            color: "#166534",
                          }}
                        >
                          <div style={{ fontWeight: 700, marginBottom: "2px" }}>
                            📝 {t("Care Instructions from Coordinator:", "কেয়ার নির্দেশনা:")}
                          </div>
                          <div style={{ whiteSpace: "pre-wrap" }}>{b.careNotes}</div>
                        </div>
                      )}

                      {/* Action / Contact Footer */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingTop: "8px",
                          borderTop: "1px solid #f1f5f9",
                        }}
                      >
                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                          {b.status === "CONFIRMED"
                            ? t("Active clinical shift", "সক্রিয় শিডিউল")
                            : b.status === "COMPLETED"
                              ? t("Shift completed", "সেবা সম্পন্ন হয়েছে")
                              : t("Awaiting coordinator dispatch", "সমন্বয়কের অনুমোদনের অপেক্ষায়")}
                        </span>

                        {b.patientPhone && (
                          <a
                            href={`tel:${b.patientPhone}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              background: "#0D9488",
                              color: "#ffffff",
                              textDecoration: "none",
                              padding: "6px 14px",
                              borderRadius: "6px",
                              fontSize: "12px",
                              fontWeight: 700,
                              transition: "background 0.15s ease",
                            }}
                            title={t("Call patient directly", "রোগীকে সরাসরি কল করুন")}
                          >
                            <span>📞</span>
                            <span>{t("Call Patient", "কল করুন")}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </div>
          )}

        </div>
      </div>
    </div>
  );
};
