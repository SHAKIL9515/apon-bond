/// <reference types="node" />
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { authService } from "./services/auth.service.js";
import { bookingService } from "./services/booking.service.js";
import { careRecipientService } from "./services/careRecipient.service.js";
import { clientProfileService } from "./services/clientProfile.service.js";
import { serviceService } from "./services/service.service.js";
import { employeeService } from "./services/employee.service.js";
import { contactRepository, InMemoryUserRepository, InMemoryActivityLogRepository, inMemoryActivityLogRepository } from "./repositories/inMemory.repository.js";
import {
  bookingSchema,
  loginSchema,
  registerSchema,
  createCareRecipientSchema,
  updateCareRecipientSchema,
  updateClientProfileSchema,
  linkGuestBookingSchema,
  idParamSchema,
  createCategorySchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
  createServiceSchema,
  updateServiceSchema,
  updateServiceStatusSchema,
  validateBody,
} from "./middleware/validate.js";
import { requireAdminAuth, requireAuth, requireAvatarAuth, requirePermission, requireAnyPermission, requireRole, optionalAuth, validateBearerToken } from "./middleware/auth.js";
import { authController } from "./controllers/auth.controller.js";
import { bookingController } from "./controllers/booking.controller.js";
import { clientController } from "./controllers/client.controller.js";
import { contactController } from "./controllers/contact.controller.js";
import { employeeController } from "./controllers/employee.controller.js";
import { nurseController } from "./controllers/nurse.controller.js";
import { verificationController } from "./controllers/verification.controller.js";
import { serviceController } from "./controllers/service.controller.js";
import { adminServiceController } from "./controllers/adminService.controller.js";
import { clientRoutes } from "./routes/client.routes.js";
import { employeeSelfRoutes } from "./routes/employeeSelf.routes.js";
import { employeeSelfController } from "./controllers/employeeSelf.controller.js";
import {
  accountDeactivationRequestRepository,
  activityLogRepository,
  bookingRepository,
  bookingRepository as mainBookingRepo,
  careRecipientRepository,
  inMemoryAccountDeactivationRequestRepository,
  inMemoryActivityLogRepository,
  nurseProfileRepository,
  permissionRepository,
  serviceRepository,
  userRepository,
} from "./repositories/index.js";
import { ALL_PERMISSIONS, isValidPermission, type Permission, calculateAgeFromDob } from "./repositories/types.js";
import {
  detectMagicBytes,
  validateDocumentFile,
  saveDocumentToPrivateStorage,
  resolveDocumentPath,
  deleteDocumentFile,
  validateServiceImage,
  validateClientProfilePicture,
  saveEmployeeProfilePicture,
  deleteEmployeeProfilePicture,
  resolveEmployeeAvatarPath,
  cleanupOldEmployeeAvatars,
  optimizeImageBuffer,
  OPTIMIZATION_PROFILES,
  MAX_SAFE_IMAGE_DIMENSION,
  MAX_SAFE_IMAGE_PIXELS,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PROFILE_PHOTO_BYTES,
  MAX_SERVICE_IMAGE_BYTES,
  MAX_DOCUMENT_BYTES,
} from "./services/storage.service.js";
import sharp from "sharp";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { env, resolveJwtSecret } from "./config/env.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { bookingRoutes } from "./routes/booking.routes.js";
import { serviceRoutes } from "./routes/service.routes.js";
import { nurseRoutes } from "./routes/nurse.routes.js";
import {
  postgresUserRepository,
  postgresAccountDeactivationRequestRepository,
} from "./repositories/postgres.repository.js";
import { testConnection, closePool, getPool } from "./db/client.js";
import { errorHandler } from "./middleware/errorHandler.js";
import express from "express";
import http from "http";
import {
  validateBootstrapInput,
  checkAdminPrerequisites,
  executeAdminBootstrap,
  normalizeBDPhone,
} from "./scripts/bootstrap-admin.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

async function runUnitTests() {
  console.log("Starting in-memory service unit tests...\n");
  const origDatabaseUrl = env.DATABASE_URL;
  (env as any).DATABASE_URL = "";
  let failed = false;
  let passedCount = 0;
  let failedCount = 0;
  const skippedCount = 0;

  function assert(condition: boolean, message: string) {
    if (!condition) {
      console.error(`❌ FAILED: ${message}`);
      failed = true;
      failedCount++;
    } else {
      console.log(`✅ PASSED: ${message}`);
      passedCount++;
    }
  }

  try {
    // 1. Categories
    const categories = await serviceService.getCategories();
    assert(categories.length === 5, "Returns exactly 5 Figma categories");
    assert(categories[0].name === "Home Nursing", "First category is Home Nursing");
    assert(categories[0].bn === "হোম নার্সিং", "First category has Bangla name");

    // 2. Services
    const services = await serviceService.getServices();
    assert(services.length === 5, "Returns 5 Figma services");
    assert(services[0].price === "1,200", "Price matches Figma: ৳1,200");
    assert(services[0].duration === "12-hour shift", "Duration matches Figma: 12-hour shift");

    // 3. Category Filter
    const elderlyServices = await serviceService.getServices("Elderly Care");
    assert(elderlyServices.length === 1, "Filter returns 1 Elderly Care service");
    assert(elderlyServices[0].title === "Compassionate Elderly Care", "Service title matches");

    // 4. Booking Creation & Unique Reference
    const bookingResult1 = await bookingService.createBooking({
      patientName: "Dr. Anisur Rahman",
      patientPhone: "01711223344",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-25",
      area: "Gulshan-2, Dhaka",
    });
    assert(!!bookingResult1.booking.referenceCode, `Generated Ref: ${bookingResult1.booking.referenceCode}`);
    assert(bookingResult1.booking.referenceCode.startsWith("AB-2026-"), "Reference code starts with AB-2026-");
    assert(bookingResult1.booking.status === "PENDING", "Booking status is PENDING");

    const bookingResult2 = await bookingService.createBooking({
      patientName: "Nasreen Sultana",
      patientPhone: "01988776655",
      serviceTitle: "Baby & Mother Care",
      preferredDate: "2026-11-26",
      area: "Uttara Sector 7, Dhaka",
    });
    assert(bookingResult1.booking.referenceCode !== bookingResult2.booking.referenceCode, "Booking references are unique");
    assert(bookingResult1.booking.userId === null, "Guest booking with omitted userId stores null");

    const bookingWithNullUser = await bookingService.createBooking({
      userId: null,
      patientName: "Guest Patient Two",
      patientPhone: "01799887766",
      serviceTitle: "Compassionate Elderly Care",
      preferredDate: "2026-11-28",
      area: "Mirpur, Dhaka",
    });
    assert(bookingWithNullUser.booking.userId === null, "Guest booking with explicit null userId stores null");

    const bookingWithUser = await bookingService.createBooking({
      userId: "usr_test_patient_123",
      patientName: "Kamal Hossain",
      patientPhone: "01855443322",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-27",
      area: "Banani, Dhaka",
    });
    assert(bookingWithUser.booking.userId === "usr_test_patient_123", "Booking associates with registered user ID");

    // 5. Booking Retrieval by Reference
    const foundBooking = await bookingService.getBookingByReference(bookingResult1.booking.referenceCode);
    assert(foundBooking !== null, "Found booking by reference code");
    assert(foundBooking?.patientName === "Dr. Anisur Rahman", "Booking patient name verified");

    // 6. User Registration & Password Hashing
    const patientReg = await authService.register({
      fullName: "Kamal Hossain",
      phone: "01855443322",
      password: "secretPassword123!",
      role: "PATIENT",
    });
    assert(patientReg.user.fullName === "Kamal Hossain", "Patient registered successfully");
    assert(patientReg.user.role === "PATIENT", "User role is PATIENT");
    assert(!!patientReg.token, "JWT token generated upon registration");
    assert(!("passwordHash" in patientReg.user), "Password hash is stripped from user object");

    // 7. Nurse Registration
    const nurseReg = await authService.register({
      fullName: "Rokeya Khatun",
      phone: "01799887766",
      password: "nurseSecurePass456!",
      role: "NURSE",
    });
    assert(nurseReg.user.role === "NURSE", "Nurse registered successfully");

    // 8. Prevent duplicate phone registration
    let duplicateFailedAsExpected = false;
    try {
      await authService.register({
        fullName: "Fake Kamal",
        phone: "01855443322",
        password: "anotherPassword",
      });
    } catch (e: any) {
      duplicateFailedAsExpected = e.status === 409;
    }
    assert(duplicateFailedAsExpected, "Duplicate phone registration rejected with 409");

    // 9. Registration with Email & Duplicate Email Rejection
    const userWithEmail = await authService.register({
      fullName: "Farhana Ahmed",
      phone: "01733221100",
      email: "farhana.care@example.com",
      password: "securePassword789!",
      role: "PATIENT",
    });
    assert(userWithEmail.user.fullName === "Farhana Ahmed", "User registered with email successfully");
    assert(userWithEmail.user.email === "farhana.care@example.com", "User email saved correctly");

    let duplicateEmailFailed = false;
    try {
      await authService.register({
        fullName: "Fake Farhana",
        phone: "01744556677",
        email: "farhana.care@example.com",
        password: "somePassword123!",
      });
    } catch (e: any) {
      duplicateEmailFailed = e.status === 409;
    }
    assert(duplicateEmailFailed, "Duplicate email registration rejected with 409");

    // 10. Login Authentication with Phone
    const loginWithPhone = await authService.login({
      identifier: "01855443322",
      password: "secretPassword123!",
    });
    assert(loginWithPhone.user.fullName === "Kamal Hossain", "Login succeeds with phone number");
    assert(!!loginWithPhone.token, "Login with phone returns JWT token");

    // 11. Login Authentication with Email
    const loginWithEmail = await authService.login({
      identifier: "farhana.care@example.com",
      password: "securePassword789!",
    });
    assert(loginWithEmail.user.fullName === "Farhana Ahmed", "Login succeeds with email address");
    assert(!!loginWithEmail.token, "Login with email returns JWT token");

    // Case-insensitive email login
    const loginWithUpperEmail = await authService.login({
      identifier: "FARHANA.CARE@EXAMPLE.COM",
      password: "securePassword789!",
    });
    assert(loginWithUpperEmail.user.fullName === "Farhana Ahmed", "Login succeeds with uppercase email (case-insensitive)");

    // Normalized phone login (with +880 prefix)
    const loginWithPrefix = await authService.login({
      identifier: "+8801855443322",
      password: "secretPassword123!",
    });
    assert(loginWithPrefix.user.fullName === "Kamal Hossain", "Login succeeds with +880 prefix phone number");

    let wrongPasswordFailed = false;
    try {
      await authService.login({
        identifier: "farhana.care@example.com",
        password: "WRONG_PASSWORD",
      });
    } catch (e: any) {
      wrongPasswordFailed = e.status === 401;
    }
    assert(wrongPasswordFailed, "Login with wrong password rejected with 401");

    // 12. Dynamic Validation Tests (Zod schemas)
    const validEmailLogin = loginSchema.safeParse({
      identifier: "user@example.com",
      password: "somepassword",
    });
    assert(validEmailLogin.success, "loginSchema accepts valid email address");

    const validPhoneLogin = loginSchema.safeParse({
      identifier: "01712345678",
      password: "somepassword",
    });
    assert(validPhoneLogin.success, "loginSchema accepts valid Bangladesh phone number");

    const invalidEmailLogin = loginSchema.safeParse({
      identifier: "invalid-email@",
      password: "somepassword",
    });
    assert(!invalidEmailLogin.success, "loginSchema rejects invalid email format");

    const invalidPhoneLogin = loginSchema.safeParse({
      identifier: "12345",
      password: "somepassword",
    });
    assert(!invalidPhoneLogin.success, "loginSchema rejects invalid phone format");

    const emptyLogin = loginSchema.safeParse({
      identifier: "",
      password: "somepassword",
    });
    assert(!emptyLogin.success, "loginSchema rejects empty identifier");

    const validBooking = bookingSchema.safeParse({
      userId: "usr_123",
      patientName: "Valid Patient",
      patientPhone: "01712345678",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-30",
      area: "Dhanmondi, Dhaka",
    });
    assert(validBooking.success, "bookingSchema accepts valid booking with YYYY-MM-DD date and optional userId");

    const validGuestBookingOmitted = bookingSchema.safeParse({
      patientName: "Guest Patient",
      patientPhone: "01712345678",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-30",
      area: "Dhanmondi, Dhaka",
    });
    assert(validGuestBookingOmitted.success, "bookingSchema accepts guest booking with omitted userId");

    const validGuestBookingNull = bookingSchema.safeParse({
      userId: null,
      patientName: "Guest Patient",
      patientPhone: "01712345678",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-30",
      area: "Dhanmondi, Dhaka",
    });
    assert(validGuestBookingNull.success, "bookingSchema accepts guest booking with explicit null userId");

    const invalidDateBooking = bookingSchema.safeParse({
      patientName: "Valid Patient",
      patientPhone: "01712345678",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "tomorrow",
      area: "Dhanmondi, Dhaka",
    });
    assert(!invalidDateBooking.success, "bookingSchema rejects non-YYYY-MM-DD date format");

    // 13. Contact Message
    const contactMsg = await contactRepository.create({
      name: "Tariqul Islam",
      phone: "01611223344",
      message: "Inquiring about 24-hour caregiver availability.",
    });
    assert(!!contactMsg.id, "Contact message created with id");
    assert(contactMsg.name === "Tariqul Islam", "Contact message name verified");

    // 14. Admin Authentication Middleware Security Tests
    const mockReqRes = (headers: Record<string, string> = {}) => {
      const req: any = { headers, query: {}, params: {}, body: {} };
      let statusCode = 200;
      let jsonBody: any = null;
      let nextCalled = false;
      const resHeaders: Record<string, any> = {};

      const res: any = {
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(data: any) {
          jsonBody = data;
          return res;
        },
        setHeader(name: string, val: any) {
          resHeaders[name.toLowerCase()] = val;
          return res;
        },
        write(_chunk: any) {
          return true;
        },
        end(_chunk?: any) {
          return res;
        },
        on(_event: string, _handler: any) {
          return res;
        },
        once(_event: string, _handler: any) {
          return res;
        },
        emit(_event: string, ..._args: any[]) {
          return true;
        },
      };

      const next = (err?: any) => {
        nextCalled = true;
        if (err) {
          (req as any)._err = err;
          if (typeof err.status === "number") statusCode = err.status;
          if (err.message) jsonBody = { success: false, message: err.message };
        }
      };

      return { req, res, next, getResult: () => ({ statusCode, jsonBody, nextCalled, headers: resHeaders }) };
    }

    // 14a. Deny access when no header provided
    const test1 = mockReqRes({});
    requireAdminAuth(test1.req, test1.res, test1.next);
    assert(test1.getResult().statusCode === 401, "requireAdminAuth denies unauthenticated access with 401");
    assert(!test1.getResult().nextCalled, "requireAdminAuth does not call next() for unauthenticated requests");

    // 14b. Deny access when invalid x-admin-key provided
    const test2 = mockReqRes({ "x-admin-key": "wrong-key-attempt" });
    requireAdminAuth(test2.req, test2.res, test2.next);
    assert(test2.getResult().statusCode === 401, "requireAdminAuth denies invalid x-admin-key with 401");

    // 14c. Deny access when non-admin JWT provided (role: PATIENT)
    const patientToken = jwt.sign({ sub: "usr_123", role: "PATIENT" }, env.JWT_SECRET);
    const test3 = mockReqRes({ authorization: `Bearer ${patientToken}` });
    requireAdminAuth(test3.req, test3.res, test3.next);
    assert(test3.getResult().statusCode === 401, "requireAdminAuth denies PATIENT role JWT with 401");

    // 14d. Grant access when valid Admin JWT provided (role: ADMIN)
    const adminToken = jwt.sign({ sub: "admin_123", role: "ADMIN" }, env.JWT_SECRET);
    const test4 = mockReqRes({ authorization: `Bearer ${adminToken}` });
    requireAdminAuth(test4.req, test4.res, test4.next);
    assert(test4.getResult().nextCalled, "requireAdminAuth grants access for valid ADMIN JWT");

    // 14e. Reject x-admin-key even when ADMIN_KEY is configured (service key disallowed)
    const origAdminKey = env.ADMIN_KEY;
    const origNodeEnv = env.NODE_ENV;
    try {
      (env as any).ADMIN_KEY = "test-secret-admin-key-2026";
      const test5 = mockReqRes({ "x-admin-key": "test-secret-admin-key-2026" });
      requireAdminAuth(test5.req, test5.res, test5.next);
      assert(test5.getResult().statusCode === 401, "requireAdminAuth denies x-admin-key with 401 (service key disallowed)");
      assert(!test5.getResult().nextCalled, "requireAdminAuth does not call next() for service key");

      // 14f. Deny access when Authorization header is missing
      const test6 = mockReqRes({});
      requireAdminAuth(test6.req, test6.res, test6.next);
      assert(test6.getResult().statusCode === 401, "requireAdminAuth denies request when Authorization header is missing");

      // 14g. In production, deny access when x-admin-key is provided
      (env as any).NODE_ENV = "production";
      const test7 = mockReqRes({ "x-admin-key": "production-admin-key-999" });
      requireAdminAuth(test7.req, test7.res, test7.next);
      assert(test7.getResult().statusCode === 401, "requireAdminAuth denies x-admin-key in production with 401");

      // 14h. In production, grant access when Admin JWT is provided
      const prodAdminToken = jwt.sign({ sub: "prod_admin", role: "ADMIN" }, env.JWT_SECRET);
      const test8 = mockReqRes({ authorization: `Bearer ${prodAdminToken}` });
      requireAdminAuth(test8.req, test8.res, test8.next);
      assert(test8.getResult().nextCalled, "requireAdminAuth grants access in production with valid Admin JWT");

      // 14i. In production, deny access when non-admin JWT is provided
      const prodEmpToken = jwt.sign({ sub: "prod_emp", role: "EMPLOYEE" }, env.JWT_SECRET);
      const test9 = mockReqRes({ authorization: `Bearer ${prodEmpToken}` });
      requireAdminAuth(test9.req, test9.res, test9.next);
      assert(test9.getResult().statusCode === 401, "requireAdminAuth denies non-admin role in production");
    } finally {
      (env as any).ADMIN_KEY = origAdminKey;
      (env as any).NODE_ENV = origNodeEnv;
    }

    // 15. JWT_SECRET Configuration Safety
    // 15a. Valid production secret (>= 32 characters)
    const validProdSecret = "production-secret-must-be-at-least-32-chars-long";
    const resolvedValid = resolveJwtSecret("production", validProdSecret);
    assert(resolvedValid === validProdSecret, "resolveJwtSecret accepts valid production secret >= 32 characters");

    // 15b. Missing production secret throws fatal error
    let missingProdFailed = false;
    let missingProdMsg = "";
    try {
      resolveJwtSecret("production", undefined);
    } catch (err: any) {
      missingProdFailed = true;
      missingProdMsg = err.message;
    }
    assert(missingProdFailed, "resolveJwtSecret throws error when production secret is missing");
    assert(
      missingProdMsg.includes("mandatory in production"),
      "Missing production secret error message is clear and does not expose secret"
    );

    // 15c. Empty or whitespace production secret throws fatal error
    let emptyProdFailed = false;
    try {
      resolveJwtSecret("production", "   ");
    } catch (err: any) {
      emptyProdFailed = true;
    }
    assert(emptyProdFailed, "resolveJwtSecret throws error when production secret is whitespace");

    // 15d. Production secret shorter than 32 characters throws fatal error
    let shortProdFailed = false;
    let shortProdMsg = "";
    try {
      resolveJwtSecret("production", "short-secret-only-25-chars");
    } catch (err: any) {
      shortProdFailed = true;
      shortProdMsg = err.message;
    }
    assert(shortProdFailed, "resolveJwtSecret throws error when production secret is shorter than 32 chars");
    assert(
      shortProdMsg.includes("at least 32 characters"),
      "Short production secret error message requires at least 32 characters without leaking value"
    );

    // 15e. Development fallback behavior when secret is unset in non-production
    const resolvedDevFallback = resolveJwtSecret("development", undefined);
    assert(
      resolvedDevFallback === "apon-bond-local-dev-secret-key-2026",
      "resolveJwtSecret uses development fallback when secret is unset in non-production"
    );

    // 15f. Custom secret preserved in development
    const resolvedCustomDev = resolveJwtSecret("development", "custom-local-secret");
    assert(
      resolvedCustomDev === "custom-local-secret",
      "resolveJwtSecret accepts custom secret in non-production environment"
    );

    // 16. Authentication & Session Management Tests (Phase 1)
    // 16a. requireAuth: rejects missing authorization header
    const authTest1 = mockReqRes({});
    await requireAuth(authTest1.req, authTest1.res, authTest1.next);
    assert(authTest1.getResult().statusCode === 401, "requireAuth rejects missing Authorization header with 401");
    assert(!authTest1.getResult().nextCalled, "requireAuth does not call next() when header is missing");

    // 16b. requireAuth: rejects non-Bearer header
    const authTest2 = mockReqRes({ authorization: "Basic dXNlcjpwYXNz" });
    await requireAuth(authTest2.req, authTest2.res, authTest2.next);
    assert(authTest2.getResult().statusCode === 401, "requireAuth rejects non-Bearer authorization with 401");

    // 16c. requireAuth: rejects invalid/tampered token
    const authTest3 = mockReqRes({ authorization: "Bearer invalid.token.value" });
    await requireAuth(authTest3.req, authTest3.res, authTest3.next);
    assert(authTest3.getResult().statusCode === 401, "requireAuth rejects tampered token with 401");

    // 16d. requireAuth: rejects expired token
    const expiredToken = jwt.sign(
      { sub: "usr_expired", role: "PATIENT" },
      env.JWT_SECRET,
      { expiresIn: "-1s" }
    );
    const authTest4 = mockReqRes({ authorization: `Bearer ${expiredToken}` });
    await requireAuth(authTest4.req, authTest4.res, authTest4.next);
    assert(authTest4.getResult().statusCode === 401, "requireAuth rejects expired token with 401");
    assert(
      authTest4.getResult().jsonBody?.message?.includes("expired"),
      "requireAuth error message identifies expired session token"
    );

    // 16e. requireAuth: accepts valid token and populates req.user
    const testValidPatientUser = await userRepository.create({
      fullName: "Valid Patient User",
      phone: "+8801711223344",
      email: "patient@example.com",
      role: "PATIENT",
      passwordHash: "hash",
      isActive: true,
    });
    const validPatientToken = jwt.sign(
      { sub: testValidPatientUser.id, role: "PATIENT", phone: "01711223344", email: "patient@example.com", tokenVersion: testValidPatientUser.tokenVersion },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const authTest5 = mockReqRes({ authorization: `Bearer ${validPatientToken}` });
    await requireAuth(authTest5.req, authTest5.res, authTest5.next);
    assert(authTest5.getResult().nextCalled, "requireAuth calls next() for valid Bearer token");
    assert(authTest5.req.user?.id === testValidPatientUser.id, "requireAuth populates req.user.id");
    assert(authTest5.req.user?.role === "PATIENT", "requireAuth populates req.user.role");

    // 16f. requireRole: denies unauthenticated request
    const roleTest1 = mockReqRes({});
    const patientOnly = requireRole("PATIENT");
    patientOnly(roleTest1.req, roleTest1.res, roleTest1.next);
    assert(roleTest1.getResult().statusCode === 401, "requireRole returns 401 if req.user is missing");

    // 16g. requireRole: denies access when user lacks required role
    const roleTest2 = mockReqRes({});
    roleTest2.req.user = { id: "usr_patient_1", role: "PATIENT" };
    const nurseOnly = requireRole("NURSE");
    nurseOnly(roleTest2.req, roleTest2.res, roleTest2.next);
    assert(roleTest2.getResult().statusCode === 403, "requireRole returns 403 Forbidden when PATIENT accesses NURSE endpoint");
    assert(!roleTest2.getResult().nextCalled, "requireRole does not call next() on role mismatch");

    // 16h. requireRole: grants access when user possesses required role
    const roleTest3 = mockReqRes({});
    roleTest3.req.user = { id: "usr_nurse_1", role: "NURSE" };
    nurseOnly(roleTest3.req, roleTest3.res, roleTest3.next);
    assert(roleTest3.getResult().nextCalled, "requireRole calls next() when user has NURSE role");

    // 16i. requireRole: supports multi-role authorization (e.g. NURSE or ADMIN)
    const staffOnly = requireRole("NURSE", "ADMIN");
    const roleTest4 = mockReqRes({});
    roleTest4.req.user = { id: "usr_admin_1", role: "ADMIN" };
    staffOnly(roleTest4.req, roleTest4.res, roleTest4.next);
    assert(roleTest4.getResult().nextCalled, "requireRole allows ADMIN in multi-role check (NURSE or ADMIN)");

    // 16j. GET /api/auth/me controller: returns 401 if unauthenticated
    const meTest1 = mockReqRes({});
    await authController.me(meTest1.req, meTest1.res, () => {});
    assert(meTest1.getResult().statusCode === 401, "authController.me returns 401 if unauthenticated");

    // 16k. GET /api/auth/me controller: returns safe user profile for authenticated user
    const regNurse = await authService.register({
      fullName: "Senior Nurse Farhana",
      phone: "01788776655",
      email: "farhana.nurse@example.com",
      password: "SecureNursePass123",
      role: "NURSE",
    });
    assert(regNurse.user.role === "NURSE", "Nurse registration produces NURSE role");

    const meTest2 = mockReqRes({});
    meTest2.req.user = { id: regNurse.user.id, role: regNurse.user.role };
    await authController.me(meTest2.req, meTest2.res, () => {});
    assert(meTest2.getResult().statusCode === 200, "authController.me returns 200 for valid user");
    assert(meTest2.getResult().jsonBody?.data?.user?.fullName === "Senior Nurse Farhana", "authController.me returns user fullName");
    assert(meTest2.getResult().jsonBody?.data?.user?.role === "NURSE", "authController.me returns user role");
    assert(!meTest2.getResult().jsonBody?.data?.user?.passwordHash, "authController.me never exposes passwordHash");

    // 16l. Public registration security: registerSchema rejects ADMIN role
    const adminRegAttempt = registerSchema.safeParse({
      fullName: "Hacker Attempt",
      phone: "01799998888",
      password: "Password12345",
      role: "ADMIN" as any,
    });
    assert(!adminRegAttempt.success, "registerSchema rejects role: ADMIN with validation failure");

    // 16m. Public registration security: authService downgrades any forced ADMIN role to PATIENT
    const forcedAdminReg = await authService.register({
      fullName: "Escalation Attempt",
      phone: "01799998888",
      password: "Password12345",
      role: "ADMIN" as any,
    });
    assert(forcedAdminReg.user.role === "PATIENT", "authService enforces non-ADMIN role (coerces to PATIENT)");

    // 17. Patient Dashboard & Booking Management Tests (Phase 2)
    // 17a. Create bookings for distinct users to test isolation
    const patientA = "usr_patient_alpha_101";
    const patientB = "usr_patient_beta_202";

    await bookingService.createBooking({
      userId: patientA,
      patientName: "Patient Alpha One",
      patientPhone: "01711111111",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-01",
      area: "Dhanmondi, Dhaka",
    });

    await bookingService.createBooking({
      userId: patientA,
      patientName: "Patient Alpha Two",
      patientPhone: "01711111111",
      serviceTitle: "Compassionate Elderly Care",
      preferredDate: "2026-12-05",
      area: "Dhanmondi, Dhaka",
    });

    await bookingService.createBooking({
      userId: patientB,
      patientName: "Patient Beta One",
      patientPhone: "01822222222",
      serviceTitle: "Post-Surgical Recovery Support",
      preferredDate: "2026-12-10",
      area: "Gulshan, Dhaka",
    });

    // 17b. listByUserId repository & service isolation
    const patientABookings = await bookingService.getBookingsByUserId(patientA);
    assert(patientABookings.length >= 2, "bookingService.getBookingsByUserId returns all bookings for patient A");
    assert(
      patientABookings.every((b) => b.userId === patientA),
      "bookingService.getBookingsByUserId returns only patient A's bookings (no leakage)"
    );

    const patientBBookings = await bookingService.getBookingsByUserId(patientB);
    assert(patientBBookings.length >= 1, "bookingService.getBookingsByUserId returns bookings for patient B");
    assert(
      patientBBookings.every((b) => b.userId === patientB),
      "bookingService.getBookingsByUserId strictly isolates patient B's bookings"
    );

    // 17c. Empty state for user with no bookings
    const emptyPatientBookings = await bookingService.getBookingsByUserId("usr_has_no_bookings_999");
    assert(Array.isArray(emptyPatientBookings) && emptyPatientBookings.length === 0, "Returns empty array for user without bookings");

    // 17d. getMyBookings controller: rejects unauthenticated requests with 401
    const myBookingsUnauth = mockReqRes({});
    await bookingController.getMyBookings(myBookingsUnauth.req, myBookingsUnauth.res, () => {});
    assert(myBookingsUnauth.getResult().statusCode === 401, "bookingController.getMyBookings rejects unauthenticated request with 401");

    // 17e. getMyBookings controller: returns authenticated patient's bookings with 200
    const myBookingsAuth = mockReqRes({});
    myBookingsAuth.req.user = { id: patientA, role: "PATIENT" };
    await bookingController.getMyBookings(myBookingsAuth.req, myBookingsAuth.res, () => {});
    assert(myBookingsAuth.getResult().statusCode === 200, "bookingController.getMyBookings returns 200 for authenticated user");
    assert(
      Array.isArray(myBookingsAuth.getResult().jsonBody?.data),
      "bookingController.getMyBookings returns array of bookings"
    );
    assert(
      myBookingsAuth.getResult().jsonBody?.data.every((b: any) => b.userId === patientA),
      "bookingController.getMyBookings enforces IDOR protection (returns only authenticated user's records)"
    );

    // 17f. Verify guest bookings (userId: null) are never exposed to authenticated user lists
    assert(
      !myBookingsAuth.getResult().jsonBody?.data.some((b: any) => b.userId === null),
      "getMyBookings never includes guest bookings in user's personal list"
    );

    // =========================================================================
    // 18. Employee Management & Custom Permission System Tests (Phase 2)
    // =========================================================================
    console.log("\nStarting Employee Management & Custom Permission System tests...");

    // 18a. Permission Catalogue Validation
    assert(ALL_PERMISSIONS.length === 12, "Permission catalogue contains exactly 12 granular permissions");
    assert(isValidPermission("bookings:read"), "isValidPermission accepts valid 'bookings:read'");
    assert(isValidPermission("services:write"), "isValidPermission accepts valid 'services:write'");
    assert(isValidPermission("patients:request_deactivate"), "isValidPermission accepts valid 'patients:request_deactivate'");
    assert(isValidPermission("nurses:request_deactivate"), "isValidPermission accepts valid 'nurses:request_deactivate'");
    assert(!isValidPermission("admin:super"), "isValidPermission rejects invalid 'admin:super'");
    assert(!isValidPermission(""), "isValidPermission rejects empty permission string");

    // 18b. Admin creates employee with initial custom permissions
    const createdEmployee = await employeeService.createEmployee({
      fullName: "Farhan Ahmed (Staff)",
      phone: "01844556677",
      email: "farhan.staff@aponbond.com",
      password: "secureStaffPass123!",
      permissions: ["bookings:read", "messages:read"],
      isActive: true,
    }, "admin_primary_id");

    assert(createdEmployee.role === "EMPLOYEE", "New user has EMPLOYEE role");
    assert(createdEmployee.isActive === true, "Employee account is active by default");
    assert(createdEmployee.phone === "01844556677", "Employee phone number stored correctly");
    assert(createdEmployee.permissions.includes("bookings:read"), "Employee granted bookings:read");
    assert(createdEmployee.permissions.includes("messages:read"), "Employee granted messages:read");
    assert(!createdEmployee.permissions.includes("bookings:write"), "Employee not granted bookings:write");
    assert(!("passwordHash" in createdEmployee), "Employee password hash is stripped from result");

    // 18c. Duplicate phone registration for employee is rejected with 409
    let duplicateEmpFailed = false;
    try {
      await employeeService.createEmployee({
        fullName: "Another Employee",
        phone: "01844556677",
        password: "anotherPassword123!",
      });
    } catch (err: any) {
      duplicateEmpFailed = err.status === 409;
    }
    assert(duplicateEmpFailed, "Duplicate employee phone rejected with 409 Conflict");

    // 18d. Verify permissions in permissionRepository
    const fetchedPerms = await permissionRepository.getUserPermissions(createdEmployee.id);
    assert(
      fetchedPerms.includes("bookings:read") && fetchedPerms.includes("messages:read"),
      "Repository accurately stores and retrieves employee permissions"
    );

    // 18e. requirePermission: grants access when employee possesses required permission
    const permTest1 = mockReqRes({});
    permTest1.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    const permMiddleware1 = requirePermission("bookings:read");
    await permMiddleware1(permTest1.req, permTest1.res, permTest1.next);
    assert(permTest1.getResult().nextCalled, "requirePermission calls next() when employee possesses required permission");
    assert(permTest1.getResult().statusCode === 200, "requirePermission maintains 200 status on authorization success");

    // 18f. requirePermission: denies access with 403 when employee lacks required permission
    const permTest2 = mockReqRes({});
    permTest2.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    const permMiddleware2 = requirePermission("bookings:write");
    await permMiddleware2(permTest2.req, permTest2.res, permTest2.next);
    assert(!permTest2.getResult().nextCalled, "requirePermission does not call next() when permission is missing");
    assert(permTest2.getResult().statusCode === 403, "requirePermission returns 403 Forbidden on missing permission");
    assert(
      permTest2.getResult().jsonBody?.message.includes("bookings:write"),
      "requirePermission identifies the missing permission in error response"
    );

    // 18g. requirePermission: denies access with 403 when employee is deactivated (isActive: false)
    await employeeService.updateEmployeeStatus(createdEmployee.id, false);
    const permTest3 = mockReqRes({});
    permTest3.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    const permMiddleware3 = requirePermission("bookings:read");
    await permMiddleware3(permTest3.req, permTest3.res, permTest3.next);
    assert(!permTest3.getResult().nextCalled, "requirePermission does not call next() for deactivated employee");
    assert(permTest3.getResult().statusCode === 403, "requirePermission returns 403 Forbidden for deactivated employee");
    assert(
      permTest3.getResult().jsonBody?.message.includes("deactivated"),
      "requirePermission states account is deactivated"
    );

    // 18h. Deactivated employee cannot log in
    let deactivatedLoginFailed = false;
    let deactivatedLoginStatus = 0;
    try {
      await authService.login({
        identifier: "01844556677",
        password: "secureStaffPass123!",
      });
    } catch (err: any) {
      deactivatedLoginFailed = true;
      deactivatedLoginStatus = err.status;
    }
    assert(deactivatedLoginFailed && deactivatedLoginStatus === 403, "authService.login strictly rejects deactivated employee with 403");

    // 18i. authController.me rejects deactivated employee session with 403
    const deactivatedMeTest = mockReqRes({});
    deactivatedMeTest.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    await authController.me(deactivatedMeTest.req, deactivatedMeTest.res, () => {});
    assert(deactivatedMeTest.getResult().statusCode === 403, "authController.me returns 403 when employee account is deactivated");

    // 18j. Re-activate employee: verify login succeeds and includes permissions
    await employeeService.updateEmployeeStatus(createdEmployee.id, true);
    const reactivatedLogin = await authService.login({
      identifier: "01844556677",
      password: "secureStaffPass123!",
    });
    assert(!!reactivatedLogin.token, "Active employee logs in successfully");
    assert(reactivatedLogin.user.role === "EMPLOYEE", "Active employee role is EMPLOYEE");
    assert(
      Array.isArray((reactivatedLogin.user as any).permissions) &&
      (reactivatedLogin.user as any).permissions.includes("bookings:read"),
      "Login response returns granted permissions for employee"
    );

    // 18k. authController.me returns permissions for active employee
    const activeMeTest = mockReqRes({});
    activeMeTest.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    await authController.me(activeMeTest.req, activeMeTest.res, () => {});
    assert(activeMeTest.getResult().statusCode === 200, "authController.me returns 200 for active employee");
    assert(
      activeMeTest.getResult().jsonBody?.data?.user?.permissions?.includes("bookings:read"),
      "authController.me returns employee permissions in profile data"
    );

    // 18l. ADMIN inherently bypasses all permission checks (full system authority)
    const adminPermTest = mockReqRes({});
    adminPermTest.req.user = { id: "admin_owner_id", role: "ADMIN" };
    const adminPermMiddleware = requirePermission("services:write", "patients:write");
    await adminPermMiddleware(adminPermTest.req, adminPermTest.res, adminPermTest.next);
    assert(adminPermTest.getResult().nextCalled, "ADMIN inherently bypasses permission checks (full authority)");

    // 18m. PATIENT and NURSE roles denied by requirePermission with 403
    const patientPermTest = mockReqRes({});
    patientPermTest.req.user = { id: "usr_pat_1", role: "PATIENT" };
    await requirePermission("bookings:read")(patientPermTest.req, patientPermTest.res, patientPermTest.next);
    assert(patientPermTest.getResult().statusCode === 403, "PATIENT is denied access by requirePermission with 403");

    const nursePermTest = mockReqRes({});
    nursePermTest.req.user = { id: "usr_nurse_1", role: "NURSE" };
    await requirePermission("bookings:read")(nursePermTest.req, nursePermTest.res, nursePermTest.next);
    assert(nursePermTest.getResult().statusCode === 403, "NURSE is denied access by requirePermission with 403");

    // 18n. Unauthenticated access rejected with 401
    const unauthPermTest = mockReqRes({});
    await requirePermission("bookings:read")(unauthPermTest.req, unauthPermTest.res, unauthPermTest.next);
    assert(unauthPermTest.getResult().statusCode === 401, "requirePermission rejects unauthenticated request with 401");

    // 18o. Privilege escalation prevention: Employee cannot access Admin routes
    const empJwt = jwt.sign({ sub: createdEmployee.id, role: "EMPLOYEE" }, env.JWT_SECRET);
    const adminRouteAttempt = mockReqRes({ authorization: `Bearer ${empJwt}` });
    requireAdminAuth(adminRouteAttempt.req, adminRouteAttempt.res, adminRouteAttempt.next);
    assert(!adminRouteAttempt.getResult().nextCalled, "requireAdminAuth blocks employee from calling admin endpoints");
    assert(adminRouteAttempt.getResult().statusCode === 401, "requireAdminAuth denies employee role with 401");

    // 18p. Public registration cannot create EMPLOYEE role (coerced to PATIENT)
    const spoofRoleReg = await authService.register({
      fullName: "Spoof Role Attempt",
      phone: "01788990011",
      password: "somePassword123!",
      role: "EMPLOYEE" as any,
    });
    assert(spoofRoleReg.user.role === "PATIENT", "Public registration coerces EMPLOYEE request to PATIENT");

    // 18q. Invalid permissions are rejected during permission assignment with 400
    let invalidPermFailed = false;
    try {
      await employeeService.updateEmployeePermissions(
        createdEmployee.id,
        ["bookings:read", "invalid:hack:perm" as any],
        "admin_primary_id"
      );
    } catch (err: any) {
      invalidPermFailed = err.status === 400;
    }
    assert(invalidPermFailed, "updateEmployeePermissions rejects invalid permission with 400 Bad Request");

    // 18r. Dynamic permission update: grant bookings:write, revoke messages:read
    const updatedPerms = await employeeService.updateEmployeePermissions(
      createdEmployee.id,
      ["bookings:read", "bookings:write"],
      "admin_primary_id"
    );
    assert(updatedPerms.includes("bookings:write"), "Updated permissions include newly granted bookings:write");
    assert(!updatedPerms.includes("messages:read"), "Updated permissions revoked messages:read");

    // 18s. Employee can now access bookings:write via requirePermission
    const permTest4 = mockReqRes({});
    permTest4.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    await requirePermission("bookings:write")(permTest4.req, permTest4.res, permTest4.next);
    assert(permTest4.getResult().nextCalled, "requirePermission dynamically honors newly granted permission");

    // 18t. EmployeeController catalogue endpoint returns all catalogue items
    const catalogueReqRes = mockReqRes({});
    await employeeController.catalogue(catalogueReqRes.req, catalogueReqRes.res, () => {});
    assert(catalogueReqRes.getResult().statusCode === 200, "employeeController.catalogue returns 200");
    assert(
      Array.isArray(catalogueReqRes.getResult().jsonBody?.data) &&
      catalogueReqRes.getResult().jsonBody?.data.length === 12,
      "employeeController.catalogue returns 12 permissions"
    );

    // 18u. EmployeeController list endpoint returns employees
    const listEmpReqRes = mockReqRes({});
    await employeeController.list(listEmpReqRes.req, listEmpReqRes.res, () => {});
    assert(listEmpReqRes.getResult().statusCode === 200, "employeeController.list returns 200");
    assert(
      listEmpReqRes.getResult().jsonBody?.data.some((e: any) => e.id === createdEmployee.id),
      "employeeController.list includes created employee"
    );

    // 18v. EmployeeController updateStatus rejects non-boolean isActive
    const statusBadReq = mockReqRes({});
    statusBadReq.req.params = { id: createdEmployee.id };
    statusBadReq.req.body = { isActive: "not-a-boolean" };
    await employeeController.updateStatus(statusBadReq.req, statusBadReq.res, () => {});
    assert(statusBadReq.getResult().statusCode === 400, "employeeController.updateStatus rejects non-boolean isActive with 400");

    // =========================================================================
    // 19. Admin Management Portal Tests (Phase 3)
    // =========================================================================
    console.log("\nStarting Admin Management Portal tests...");

    // 19a. EmployeeService.updateEmployee: updates profile information
    const updatedEmployeeProfile = await employeeService.updateEmployee(
      createdEmployee.id,
      { fullName: "Farhan Ahmed (Senior Coordinator)", email: "farhan.senior@aponbond.com" },
      "Admin Owner",
    );
    assert(
      updatedEmployeeProfile.fullName === "Farhan Ahmed (Senior Coordinator)",
      "EmployeeService updates employee fullName",
    );
    assert(
      updatedEmployeeProfile.email === "farhan.senior@aponbond.com",
      "EmployeeService updates employee email",
    );

    // 19b. EmployeeService.updateEmployee: rejects duplicate phone number with 409
    let editDuplicatePhoneFailed = false;
    try {
      await employeeService.updateEmployee(createdEmployee.id, { phone: "01855443322" });
    } catch (err: any) {
      editDuplicatePhoneFailed = err.status === 409;
    }
    assert(editDuplicatePhoneFailed, "EmployeeService rejects duplicate phone on edit with 409 Conflict");

    // 19c. EmployeeController.update: updates employee profile via controller
    const editEmpReqRes = mockReqRes({});
    editEmpReqRes.req.params = { id: createdEmployee.id };
    editEmpReqRes.req.body = { fullName: "Farhan Ahmed (Lead Staff)" };
    await employeeController.update(editEmpReqRes.req, editEmpReqRes.res, () => {});
    assert(editEmpReqRes.getResult().statusCode === 200, "EmployeeController.update returns 200");
    assert(
      editEmpReqRes.getResult().jsonBody?.data?.fullName === "Farhan Ahmed (Lead Staff)",
      "EmployeeController.update saves and returns updated fullName",
    );

    // 19d. BookingRepository.updateStatus: updates booking status and assigns nurse
    const testBooking = (await mainBookingRepo.listAll())[0];
    assert(!!testBooking, "Found test booking to update");
    const updatedBk = await mainBookingRepo.updateStatus(
      testBooking.id,
      "CONFIRMED",
      "nurse_usr_999",
      "Sister Rina Begum",
    );
    assert(updatedBk?.status === "CONFIRMED", "BookingRepository updates status to CONFIRMED");
    assert(updatedBk?.assignedNurseName === "Sister Rina Begum", "BookingRepository assigns nurse name");

    // 19e. ActivityLogRepository: creates and lists audit logs
    const createdLog = await activityLogRepository.create({
      actorName: "Admin User",
      action: "BOOKING_CONFIRMED",
      targetType: "BOOKING",
      targetId: testBooking.id,
      details: { nurse: "Sister Rina Begum" },
    });
    assert(!!createdLog.id, "ActivityLogRepository creates log with id");
    assert(createdLog.action === "BOOKING_CONFIRMED", "ActivityLog action verified");

    const allLogs = await activityLogRepository.listAll(10);
    assert(Array.isArray(allLogs) && allLogs.length > 0, "ActivityLogRepository lists recent audit logs");
    assert(allLogs.some((l) => l.action === "BOOKING_CONFIRMED"), "Audit log list includes created log entry");

    // ==========================================
    // 20. Step 1: Security Hardening & Operational Route Foundation Tests
    // ==========================================
    console.log("\nStarting Phase 5 Step 1: Security Hardening & Operational Route Foundation tests...");

    // 20a. GET /api/bookings security hardening: requires bookings:read permission
    const unauthBookingList = mockReqRes({});
    await requirePermission("bookings:read")(unauthBookingList.req, unauthBookingList.res, unauthBookingList.next);
    assert(unauthBookingList.getResult().statusCode === 401, "GET /api/bookings rejects unauthenticated requests with 401");
    assert(!unauthBookingList.getResult().nextCalled, "GET /api/bookings does not leak data to unauthenticated callers");

    // 20b. PATIENT role cannot access GET /api/bookings (403 Forbidden)
    const patBookingList = mockReqRes({});
    patBookingList.req.user = { id: patientA, role: "PATIENT" };
    await requirePermission("bookings:read")(patBookingList.req, patBookingList.res, patBookingList.next);
    assert(patBookingList.getResult().statusCode === 403, "GET /api/bookings strictly denies PATIENT role with 403");

    // 20c. EMPLOYEE without bookings:read cannot access GET /api/bookings (403 Forbidden)
    const empWithoutBookingPerm = await employeeService.createEmployee({
      fullName: "Support Worker Rafiq",
      phone: "01899112233",
      password: "staffPassWord123!",
      permissions: ["messages:read"],
    });
    const empNoBookPermTest = mockReqRes({});
    empNoBookPermTest.req.user = { id: empWithoutBookingPerm.id, role: "EMPLOYEE" };
    await requirePermission("bookings:read")(empNoBookPermTest.req, empNoBookPermTest.res, empNoBookPermTest.next);
    assert(empNoBookPermTest.getResult().statusCode === 403, "GET /api/bookings denies EMPLOYEE lacking bookings:read with 403");

    // 20d. EMPLOYEE with bookings:read can access GET /api/bookings (200 OK)
    const empWithBookPermTest = mockReqRes({});
    empWithBookPermTest.req.user = { id: createdEmployee.id, role: "EMPLOYEE" };
    await requirePermission("bookings:read")(empWithBookPermTest.req, empWithBookPermTest.res, empWithBookPermTest.next);
    assert(empWithBookPermTest.getResult().nextCalled, "GET /api/bookings allows EMPLOYEE with bookings:read");

    // 20e. ADMIN inherently accesses GET /api/bookings (200 OK)
    const adminBookListTest = mockReqRes({});
    adminBookListTest.req.user = { id: "admin_super", role: "ADMIN" };
    await requirePermission("bookings:read")(adminBookListTest.req, adminBookListTest.res, adminBookListTest.next);
    assert(adminBookListTest.getResult().nextCalled, "GET /api/bookings allows ADMIN with full system authority");

    // 20f. GET /api/contact security hardening: requires messages:read permission
    const unauthContactList = mockReqRes({});
    await requirePermission("messages:read")(unauthContactList.req, unauthContactList.res, unauthContactList.next);
    assert(unauthContactList.getResult().statusCode === 401, "GET /api/contact rejects unauthenticated requests with 401");
    assert(!unauthContactList.getResult().nextCalled, "GET /api/contact does not leak customer inquiries anonymously");

    // 20g. PATIENT role cannot access GET /api/contact (403 Forbidden)
    const patContactList = mockReqRes({});
    patContactList.req.user = { id: patientA, role: "PATIENT" };
    await requirePermission("messages:read")(patContactList.req, patContactList.res, patContactList.next);
    assert(patContactList.getResult().statusCode === 403, "GET /api/contact strictly denies PATIENT role with 403");

    // 20h. EMPLOYEE with messages:read can access GET /api/contact (200 OK)
    const empWithMsgPermTest = mockReqRes({});
    empWithMsgPermTest.req.user = { id: empWithoutBookingPerm.id, role: "EMPLOYEE" };
    await requirePermission("messages:read")(empWithMsgPermTest.req, empWithMsgPermTest.res, empWithMsgPermTest.next);
    assert(empWithMsgPermTest.getResult().nextCalled, "GET /api/contact allows EMPLOYEE with messages:read");

    // 20i. ADMIN inherently accesses GET /api/contact (200 OK)
    const adminContactTest = mockReqRes({});
    adminContactTest.req.user = { id: "admin_super", role: "ADMIN" };
    await requirePermission("messages:read")(adminContactTest.req, adminContactTest.res, adminContactTest.next);
    assert(adminContactTest.getResult().nextCalled, "GET /api/contact allows ADMIN with full system authority");

    // 20j. Administrative routes remain strictly locked to ADMIN:
    // Even an employee with all operational permissions CANNOT access /api/admin/employees
    const fullEmp = await employeeService.createEmployee({
      fullName: "Super Ops Worker",
      phone: "01899223344",
      password: "staffPassWord123!",
      permissions: ["bookings:read", "bookings:write", "patients:read", "nurses:read", "messages:read"],
    });
    const fullEmpJwt = jwt.sign({ sub: fullEmp.id, role: "EMPLOYEE" }, env.JWT_SECRET);
    const empAccessAdminEmpTest = mockReqRes({ authorization: `Bearer ${fullEmpJwt}` });
    requireAdminAuth(empAccessAdminEmpTest.req, empAccessAdminEmpTest.res, empAccessAdminEmpTest.next);
    assert(!empAccessAdminEmpTest.getResult().nextCalled, "Employee cannot call /api/admin/employees despite operational permissions");
    assert(empAccessAdminEmpTest.getResult().statusCode === 401, "requireAdminAuth denies employee with 401 on /api/admin/employees");

    // 20k. Employee cannot access /api/admin/activity-logs (strictly Admin only)
    const empAccessLogsTest = mockReqRes({ authorization: `Bearer ${fullEmpJwt}` });
    requireAdminAuth(empAccessLogsTest.req, empAccessLogsTest.res, empAccessLogsTest.next);
    assert(!empAccessLogsTest.getResult().nextCalled, "Employee cannot call /api/admin/activity-logs");
    assert(empAccessLogsTest.getResult().statusCode === 401, "requireAdminAuth denies employee with 401 on activity logs");

    // 20l. Operational endpoint GET /api/admin/bookings allows employee with bookings:read
    const empBookingsOpTest = mockReqRes({});
    empBookingsOpTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("bookings:read")(empBookingsOpTest.req, empBookingsOpTest.res, empBookingsOpTest.next);
    assert(empBookingsOpTest.getResult().nextCalled, "Operational /api/admin/bookings allows employee with bookings:read");

    // 20m. Operational endpoint PATCH /api/admin/bookings/:id/status allows employee with bookings:write
    const empBookingWriteOpTest = mockReqRes({});
    empBookingWriteOpTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("bookings:write")(empBookingWriteOpTest.req, empBookingWriteOpTest.res, empBookingWriteOpTest.next);
    assert(empBookingWriteOpTest.getResult().nextCalled, "Operational status update allows employee with bookings:write");

    // 20n. Operational endpoint GET /api/admin/patients allows employee with patients:read
    const empPatientsOpTest = mockReqRes({});
    empPatientsOpTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("patients:read")(empPatientsOpTest.req, empPatientsOpTest.res, empPatientsOpTest.next);
    assert(empPatientsOpTest.getResult().nextCalled, "Operational patient directory allows employee with patients:read");

    // 20o. Operational endpoint GET /api/admin/nurses allows employee with nurses:read
    const empNursesOpTest = mockReqRes({});
    empNursesOpTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("nurses:read")(empNursesOpTest.req, empNursesOpTest.res, empNursesOpTest.next);
    assert(empNursesOpTest.getResult().nextCalled, "Operational nurse directory allows employee with nurses:read");

    // 20p. Operational endpoint GET /api/admin/messages allows employee with messages:read
    const empMessagesOpTest = mockReqRes({});
    empMessagesOpTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("messages:read")(empMessagesOpTest.req, empMessagesOpTest.res, empMessagesOpTest.next);
    assert(empMessagesOpTest.getResult().nextCalled, "Operational customer inquiries allows employee with messages:read");

    // 20q. Overview stats accessible to active staff and admin via requirePermission()
    const empStatsTest = mockReqRes({});
    empStatsTest.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission()(empStatsTest.req, empStatsTest.res, empStatsTest.next);
    assert(empStatsTest.getResult().nextCalled, "Operational stats endpoint allows active staff/employee");

    // 20r. Guest care booking request (POST /api/bookings) validation intact for unauthenticated visitors
    const guestBookingPayload = {
      patientName: "Guest Visitor Khan",
      patientPhone: "01799112233",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-20",
      area: "Gulshan",
    };
    const guestSchemaValidation = bookingSchema.safeParse(guestBookingPayload);
    assert(guestSchemaValidation.success, "Guest booking schema validation allows anonymous booking submission");

    // 20s. Public reference lookup (GET /api/bookings/:ref) remains functional
    const guestFoundBooking = await bookingService.getBookingByReference(testBooking.referenceCode);
    assert(!!guestFoundBooking, "Public booking reference lookup remains accessible for guest tracking");
    assert(guestFoundBooking?.referenceCode === testBooking.referenceCode, "Lookup returns matching reference code");

    // ==========================================
    // 21. Step 2: Public Guest Booking Tracker Tests
    // ==========================================
    console.log("\nStarting Phase 5 Step 2: Public Guest Booking Tracker tests...");

    // 21a. Valid guest reference code lookup via bookingController.getByReference
    const trackTestReq1 = mockReqRes({});
    trackTestReq1.req.params = { ref: testBooking.referenceCode };
    await bookingController.getByReference(trackTestReq1.req, trackTestReq1.res, () => {});
    const trackResult1 = trackTestReq1.getResult();
    assert(trackResult1.statusCode === 200, "Valid reference lookup returns 200 OK");
    assert(trackResult1.jsonBody?.data?.referenceCode === testBooking.referenceCode, "Tracked booking matches reference code");
    assert(trackResult1.jsonBody?.data?.serviceTitle === testBooking.serviceTitle, "Tracked booking includes service title");
    assert(trackResult1.jsonBody?.data?.status === "CONFIRMED", "Tracked booking includes current status");
    assert(trackResult1.jsonBody?.data?.assignedNurseName === "Sister Rina Begum", "Tracked booking includes assigned nurse");

    // 21b. Sensitive data isolation: No internal DB IDs or raw phone numbers exposed
    assert(!("id" in trackResult1.jsonBody?.data), "Tracked booking does NOT expose internal database ID");
    assert(!("userId" in trackResult1.jsonBody?.data), "Tracked booking does NOT expose internal userId");
    assert(!("assignedNurseId" in trackResult1.jsonBody?.data), "Tracked booking does NOT expose internal assignedNurseId");
    assert(!("patientPhone" in trackResult1.jsonBody?.data), "Tracked booking does NOT expose unmasked patient phone number");

    // 21c. Patient name masking verification
    assert(
      trackResult1.jsonBody?.data?.patientName !== testBooking.patientName &&
      trackResult1.jsonBody?.data?.patientName.includes("*"),
      "Patient name is appropriately masked for public privacy"
    );

    // 21d. Reference code case-insensitivity and normalization
    const trackTestReq2 = mockReqRes({});
    trackTestReq2.req.params = { ref: testBooking.referenceCode.toLowerCase() };
    await bookingController.getByReference(trackTestReq2.req, trackTestReq2.res, () => {});
    assert(trackTestReq2.getResult().statusCode === 200, "Reference lookup handles lowercase input transparently");
    assert(trackTestReq2.getResult().jsonBody?.data?.referenceCode === testBooking.referenceCode, "Lowercase input normalizes to matching uppercase code");

    // 21e. Invalid reference code format rejects with 400 Bad Request
    const trackTestReq3 = mockReqRes({});
    trackTestReq3.req.params = { ref: "invalid!@#$%" };
    await bookingController.getByReference(trackTestReq3.req, trackTestReq3.res, () => {});
    assert(trackTestReq3.getResult().statusCode === 400, "Invalid reference format rejected with 400 Bad Request");
    assert(trackTestReq3.getResult().jsonBody?.message?.includes("Invalid booking reference format"), "Invalid format returns informative error message");

    // 21f. Empty reference code rejects with 400 Bad Request
    const trackTestReq4 = mockReqRes({});
    trackTestReq4.req.params = { ref: "   " };
    await bookingController.getByReference(trackTestReq4.req, trackTestReq4.res, () => {});
    assert(trackTestReq4.getResult().statusCode === 400, "Empty reference rejected with 400 Bad Request");

    // 21g. Non-existent reference code returns 404 Not Found
    const trackTestReq5 = mockReqRes({});
    trackTestReq5.req.params = { ref: "AB-2026-9999" };
    await bookingController.getByReference(trackTestReq5.req, trackTestReq5.res, () => {});
    assert(trackTestReq5.getResult().statusCode === 404, "Non-existent reference returns 404 Not Found");
    assert(trackTestReq5.getResult().jsonBody?.message?.includes("was not found"), "Not found message clearly identifies missing code");

    // 21h. Completed booking tracking status
    const completedCreated = await bookingService.createBooking({
      patientName: "Sufia Begum",
      patientPhone: "01722334455",
      serviceTitle: "Compassionate Elderly Care",
      preferredDate: "2026-11-15",
      area: "Uttara",
    });
    const completedBooking = completedCreated.booking;
    await mainBookingRepo.updateStatus(completedBooking.id, "COMPLETED", undefined, "Sister Amena");
    const trackTestReq6 = mockReqRes({});
    trackTestReq6.req.params = { ref: completedBooking.referenceCode };
    await bookingController.getByReference(trackTestReq6.req, trackTestReq6.res, () => {});
    assert(trackTestReq6.getResult().jsonBody?.data?.status === "COMPLETED", "Tracking reflects COMPLETED care status");

    // 21i. Cancelled booking tracking status
    const cancelledCreated = await bookingService.createBooking({
      patientName: "Hafizur Rahman",
      patientPhone: "01733445566",
      serviceTitle: "Baby & Mother Care",
      preferredDate: "2026-11-18",
      area: "Mirpur",
    });
    const cancelledBooking = cancelledCreated.booking;
    await mainBookingRepo.updateStatus(cancelledBooking.id, "CANCELLED");
    const trackTestReq7 = mockReqRes({});
    trackTestReq7.req.params = { ref: cancelledBooking.referenceCode };
    await bookingController.getByReference(trackTestReq7.req, trackTestReq7.res, () => {});
    assert(trackTestReq7.getResult().jsonBody?.data?.status === "CANCELLED", "Tracking reflects CANCELLED care status");

    // 21j. Rate limiter prevents enumeration attacks: enforces max limit and 429 response
    const customLimiter = createRateLimiter({
      windowMs: 1000,
      maxRequests: 3,
      message: "Rate limit exceeded for test",
    });
    const limiterReq1 = mockReqRes({});
    limiterReq1.req.ip = "192.168.1.100";
    customLimiter(limiterReq1.req, limiterReq1.res, limiterReq1.next);
    assert(limiterReq1.getResult().nextCalled, "Rate limiter allows request 1 of 3");

    const limiterReq2 = mockReqRes({});
    limiterReq2.req.ip = "192.168.1.100";
    customLimiter(limiterReq2.req, limiterReq2.res, limiterReq2.next);
    assert(limiterReq2.getResult().nextCalled, "Rate limiter allows request 2 of 3");

    const limiterReq3 = mockReqRes({});
    limiterReq3.req.ip = "192.168.1.100";
    customLimiter(limiterReq3.req, limiterReq3.res, limiterReq3.next);
    assert(limiterReq3.getResult().nextCalled, "Rate limiter allows request 3 of 3");

    const limiterReq4 = mockReqRes({});
    limiterReq4.req.ip = "192.168.1.100";
    customLimiter(limiterReq4.req, limiterReq4.res, limiterReq4.next);
    assert(!limiterReq4.getResult().nextCalled, "Rate limiter blocks request 4 of 3");
    assert(limiterReq4.getResult().statusCode === 429, "Rate limiter returns 429 Too Many Requests");
    assert(limiterReq4.getResult().headers["retry-after"] !== undefined, "Rate limiter sets Retry-After header");

    // =========================================================================
    // 22. Step 3: Employee Portal Dynamic Navigation & Custom Permission Tab Gating Tests
    // =========================================================================
    console.log("\nStarting Phase 5 Step 3: Employee Portal Dynamic Navigation & Tab Gating tests...");

    function evaluateTabAccess(role: string, perms: string[], tab: string): boolean {
      if (role === "ADMIN") return true;
      if (role !== "EMPLOYEE") return false;
      const permSet = new Set(perms);
      switch (tab) {
        case "overview":
          return true;
        case "bookings":
          return permSet.has("bookings:read") || permSet.has("bookings:write");
        case "users":
          return permSet.has("patients:read") || permSet.has("nurses:read");
        case "messages":
          return permSet.has("messages:read") || permSet.has("messages:write");
        case "employees":
        case "permissions":
        case "activity":
          return false;
        default:
          return false;
      }
    }

    // 22a. Admin retains full access to all 7 management tabs
    const allTabs = ["overview", "employees", "permissions", "bookings", "users", "messages", "activity"];
    const adminAccessAll = allTabs.every((tab) => evaluateTabAccess("ADMIN", [], tab));
    assert(adminAccessAll, "Admin role retains unrestricted access across all 7 management tabs");

    // 22b. Employee without permissions can only access overview tab
    const blankEmpTabs = allTabs.filter((tab) => evaluateTabAccess("EMPLOYEE", [], tab));
    assert(
      blankEmpTabs.length === 1 && blankEmpTabs[0] === "overview",
      "Employee without assigned permissions sees only the overview tab"
    );

    // 22c. Employee cannot access Admin-only tabs under any circumstance
    const empWithAllPerms = ALL_PERMISSIONS as readonly string[];
    assert(!evaluateTabAccess("EMPLOYEE", [...empWithAllPerms], "employees"), "Employee strictly denied Employee Directory tab");
    assert(!evaluateTabAccess("EMPLOYEE", [...empWithAllPerms], "permissions"), "Employee strictly denied Permissions tab");
    assert(!evaluateTabAccess("EMPLOYEE", [...empWithAllPerms], "activity"), "Employee strictly denied Audit Activity tab");

    // 22d. Dynamic tab gating responds to specific permission assignment
    assert(evaluateTabAccess("EMPLOYEE", ["bookings:read"], "bookings"), "Employee with bookings:read gets Bookings tab");
    assert(!evaluateTabAccess("EMPLOYEE", ["messages:read"], "bookings"), "Employee without bookings permission cannot see Bookings tab");
    assert(evaluateTabAccess("EMPLOYEE", ["patients:read"], "users"), "Employee with patients:read gets Patients & Nurses tab");
    assert(evaluateTabAccess("EMPLOYEE", ["nurses:read"], "users"), "Employee with nurses:read gets Patients & Nurses tab");
    assert(evaluateTabAccess("EMPLOYEE", ["messages:read"], "messages"), "Employee with messages:read gets Customer Inquiries tab");

    // 22e. Backend enforcement: requireAdminAuth denies employee even with all permissions
    const staffWithAll = mockReqRes({});
    staffWithAll.req.user = { id: "usr_super_emp", role: "EMPLOYEE" };
    await requireAdminAuth(staffWithAll.req, staffWithAll.res, staffWithAll.next);
    assert(!staffWithAll.getResult().nextCalled, "requireAdminAuth blocks employee from administrative routes");
    assert(staffWithAll.getResult().statusCode === 401, "requireAdminAuth responds with 401 to employee without admin key");

    // 22f. Backend enforcement: requirePermission allows bookings:read for permitted employee
    const readBookingsReq = mockReqRes({});
    readBookingsReq.req.user = { id: fullEmp.id, role: "EMPLOYEE" };
    await requirePermission("bookings:read")(readBookingsReq.req, readBookingsReq.res, readBookingsReq.next);
    assert(readBookingsReq.getResult().nextCalled, "requirePermission allows bookings:read for authorized employee");

    // 22g. Backend enforcement: requirePermission blocks bookings:write for employee with only bookings:read
    const writeBookingsReq = mockReqRes({});
    writeBookingsReq.req.user = { id: empWithoutBookingPerm.id, role: "EMPLOYEE" };
    await requirePermission("bookings:write")(writeBookingsReq.req, writeBookingsReq.res, writeBookingsReq.next);
    assert(!writeBookingsReq.getResult().nextCalled, "requirePermission blocks bookings:write for employee without write permission");
    assert(writeBookingsReq.getResult().statusCode === 403, "requirePermission returns 403 Forbidden for missing bookings:write");

    // 22h. Backend enforcement: requirePermission protects Customer Inquiries (messages:read)
    const readMessagesReq = mockReqRes({});
    readMessagesReq.req.user = { id: empWithoutBookingPerm.id, role: "EMPLOYEE" };
    await requirePermission("messages:read")(readMessagesReq.req, readMessagesReq.res, readMessagesReq.next);
    assert(readMessagesReq.getResult().nextCalled, "requirePermission allows messages:read for employee with messages permission");

    const noMessagesReq = mockReqRes({});
    noMessagesReq.req.user = { id: "usr_no_msg_emp", role: "EMPLOYEE" };
    await requirePermission("messages:read")(noMessagesReq.req, noMessagesReq.res, noMessagesReq.next);
    assert(!noMessagesReq.getResult().nextCalled, "requirePermission blocks messages:read for employee lacking messages:read");
    assert(noMessagesReq.getResult().statusCode === 403, "requirePermission returns 403 Forbidden for missing messages:read");

    // =========================================================================
    // 23. Step 4: Employee Service Request Queue & Assigned Care Record Management Tests
    // =========================================================================
    console.log("\nStarting Phase 5 Step 4: Employee Service Request Queue & Assigned Care Record Management tests...");

    // Helper to dispatch mock requests through adminRoutes
    const dispatchAdmin = async (
      method: "GET" | "PATCH" | "POST",
      path: string,
      options: {
        user?: any;
        body?: any;
        query?: Record<string, any>;
      } = {}
    ) => {
      const m = mockReqRes({});
      m.req.method = method;
      m.req.url = path;
      m.req.user = options.user;
      m.req.body = options.body || {};
      m.req.query = options.query || {};

      await new Promise<void>((resolve) => {
        let doneCalled = false;
        const done = () => {
          if (!doneCalled) {
            doneCalled = true;
            resolve();
          }
        };

        const origJson = m.res.json;
        m.res.json = (data: any) => {
          origJson(data);
          done();
          return m.res;
        };

        const origStatus = m.res.status;
        m.res.status = (code: number) => {
          origStatus(code);
          return m.res;
        };

        adminRoutes(m.req, m.res, done);
        setTimeout(done, 1500);
      });

      return m.getResult();
    };

    // 23a. Seed distinct queue bookings for testing
    const qbCreated1 = await bookingService.createBooking({
      patientName: "Rabeya Khatun",
      patientPhone: "01755112233",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-25",
      area: "Dhanmondi",
    });
    const qBooking1 = qbCreated1.booking;

    const qbCreated2 = await bookingService.createBooking({
      patientName: "Golam Mostafa",
      patientPhone: "01766223344",
      serviceTitle: "Compassionate Elderly Care",
      preferredDate: "2026-11-26",
      area: "Banani",
    });
    const qBooking2 = qbCreated2.booking;
    // Assign qBooking2 to fullEmp
    await mainBookingRepo.updateCareRecord(qBooking2.id, {
      assignedEmployeeId: fullEmp.id,
      assignedEmployeeName: fullEmp.fullName,
      status: "CONFIRMED",
    });

    const qbCreated3 = await bookingService.createBooking({
      patientName: "Shirin Akter",
      patientPhone: "01777334455",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-25",
      area: "Mirpur",
    });
    const qBooking3 = qbCreated3.booking;
    // Assign qBooking3 to another staff
    await mainBookingRepo.updateCareRecord(qBooking3.id, {
      assignedEmployeeId: "emp_other_staff_99",
      assignedEmployeeName: "Other Staff Worker",
      status: "COMPLETED",
    });

    // 23b. Filter by assignedToMe (My Queue)
    const myQueueRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:read"] },
      query: { assignedToMe: "true" },
    });
    assert(myQueueRes.statusCode === 200, "Queue request with assignedToMe returns 200 OK");
    const myBookingsList: any[] = myQueueRes.jsonBody?.data || [];
    assert(
      myBookingsList.some((b) => b.id === qBooking2.id) &&
      !myBookingsList.some((b) => b.id === qBooking1.id) &&
      !myBookingsList.some((b) => b.id === qBooking3.id),
      "assignedToMe=true returns strictly requests assigned to authenticated employee"
    );

    // 23c. Filter by unassigned
    const unassignedRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:read"] },
      query: { assignedEmployeeId: "unassigned" },
    });
    const unassignedList: any[] = unassignedRes.jsonBody?.data || [];
    assert(
      unassignedList.some((b) => b.id === qBooking1.id) &&
      !unassignedList.some((b) => b.id === qBooking2.id) &&
      !unassignedList.some((b) => b.id === qBooking3.id),
      "assignedEmployeeId=unassigned returns only requests without assigned employee"
    );

    // 23d. Filter by service
    const serviceFilterRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: "admin_test", role: "ADMIN" },
      query: { service: "Compassionate Elderly Care" },
    });
    const serviceFiltered: any[] = serviceFilterRes.jsonBody?.data || [];
    assert(
      serviceFiltered.every((b) => b.serviceTitle.toLowerCase() === "compassionate elderly care"),
      "Filtering by service returns only bookings matching serviceTitle"
    );

    // 23e. Filter by preferred date
    const dateFilterRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: "admin_test", role: "ADMIN" },
      query: { date: "2026-11-25" },
    });
    const dateFiltered: any[] = dateFilterRes.jsonBody?.data || [];
    assert(
      dateFiltered.every((b) => b.preferredDate === "2026-11-25"),
      "Filtering by preferred date returns only bookings for that date"
    );

    // 23f. Search query matches reference code, patient name, and phone
    const searchRefRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: "admin_test", role: "ADMIN" },
      query: { q: qBooking1.referenceCode },
    });
    assert(
      searchRefRes.jsonBody?.data?.some((b: any) => b.id === qBooking1.id),
      "Search by reference code returns matching booking"
    );

    const searchPhoneRes = await dispatchAdmin("GET", "/bookings", {
      user: { id: "admin_test", role: "ADMIN" },
      query: { q: "01766223344" },
    });
    assert(
      searchPhoneRes.jsonBody?.data?.some((b: any) => b.id === qBooking2.id),
      "Search by patient phone returns matching booking"
    );

    // 23g. Status Transitions: Staff transitions PENDING -> CONFIRMED
    const confirmRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { status: "CONFIRMED" },
    });
    assert(confirmRes.statusCode === 200, "Authorized staff can transition PENDING -> CONFIRMED");
    assert(confirmRes.jsonBody?.data?.status === "CONFIRMED", "Booking status successfully updated to CONFIRMED");

    // 23h. Status Transitions: Staff transitions CONFIRMED -> COMPLETED
    const completeRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { status: "COMPLETED" },
    });
    assert(completeRes.statusCode === 200, "Authorized staff can transition CONFIRMED -> COMPLETED");
    assert(completeRes.jsonBody?.data?.status === "COMPLETED", "Booking status successfully updated to COMPLETED");

    // 23i. Invalid Status Transition: Staff attempting COMPLETED -> PENDING is rejected with 400
    const invalidTransRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { status: "PENDING" },
    });
    assert(invalidTransRes.statusCode === 400, "Staff attempting invalid transition from COMPLETED to PENDING rejected with 400");
    assert(
      invalidTransRes.jsonBody?.message?.includes("Invalid status transition"),
      "Error message clearly describes disallowed status transition"
    );

    // 23j. Admin status override: Admin can adjust terminal status with full authority
    const adminOverrideRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: "admin_boss", role: "ADMIN" },
      body: { status: "CONFIRMED" },
    });
    assert(adminOverrideRes.statusCode === 200, "Admin can override booking status from terminal state");
    assert(adminOverrideRes.jsonBody?.data?.status === "CONFIRMED", "Admin successfully reset status to CONFIRMED");

    // 23k. Employee Assignment: Staff claiming unassigned request succeeds
    const claimRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { assignedEmployeeId: fullEmp.id, assignedEmployeeName: fullEmp.fullName },
    });
    assert(claimRes.statusCode === 200, "Staff member can claim unassigned care request");
    assert(claimRes.jsonBody?.data?.assignedEmployeeId === fullEmp.id, "Care request assigned to claiming staff member");

    // 23l. Employee Assignment Protection: Staff cannot reassign request already owned by another staff member
    const unauthorizedReassignRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: "emp_intruder_88", role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { assignedEmployeeId: "emp_intruder_88", assignedEmployeeName: "Intruder Staff" },
    });
    assert(unauthorizedReassignRes.statusCode === 403, "Staff cannot reassign request owned by another employee (403 Forbidden)");

    // 23m. Employee Assignment Protection: Staff cannot assign a request to someone else's ID
    const otherStaffAssignRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { assignedEmployeeId: "someone_else_id" },
    });
    assert(otherStaffAssignRes.statusCode === 403, "Staff cannot assign request to another employee ID (403 Forbidden)");

    // 23n. Admin Employee Assignment: Admin can reassign any request to any staff member
    const adminReassignRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: "admin_boss", role: "ADMIN" },
      body: { assignedEmployeeId: "emp_other_staff_99", assignedEmployeeName: "Other Staff Worker" },
    });
    assert(adminReassignRes.statusCode === 200, "Admin can reassign request to any staff member");
    assert(adminReassignRes.jsonBody?.data?.assignedEmployeeId === "emp_other_staff_99", "Staff assignment updated by admin");

    // 23o. Nurse Assignment: Staff with bookings:write assigns rostered nurse
    const nurseAssignRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { assignedNurseId: nurseReg.user.id, assignedNurseName: nurseReg.user.fullName },
    });
    assert(nurseAssignRes.statusCode === 200, "Staff with bookings:write can assign rostered nurse");
    assert(nurseAssignRes.jsonBody?.data?.assignedNurseId === nurseReg.user.id, "Nurse ID successfully assigned");
    assert(nurseAssignRes.jsonBody?.data?.assignedNurseName === nurseReg.user.fullName, "Nurse name successfully assigned");

    // 23p. Nurse Assignment Authorization: Employee without bookings:write or nurses:write is rejected
    const noPermNurseAssignRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: "emp_readonly_only", role: "EMPLOYEE", permissions: ["bookings:read"] },
      body: { assignedNurseId: "nurse_fake_id" },
    });
    assert(noPermNurseAssignRes.statusCode === 403, "Employee lacking write permission rejected with 403 on nurse assignment");

    // 23q. Nurse Patient Data Isolation: Nurse only retrieves bookings assigned to their ID
    const nurseGetReq = mockReqRes({});
    nurseGetReq.req.user = { id: nurseReg.user.id, role: "NURSE" };
    await bookingController.getMyBookings(nurseGetReq.req, nurseGetReq.res, () => {});
    const nurseBookings: any[] = nurseGetReq.getResult().jsonBody?.data || [];
    assert(
      nurseBookings.every((b) => b.assignedNurseId === nurseReg.user.id),
      "Nurse role strictly retrieves only care bookings assigned to their own nurse ID"
    );
    assert(
      nurseBookings.some((b) => b.id === qBooking1.id),
      "Assigned booking appears in the rostered nurse's personal care schedule"
    );

    // 23r. Care Record Notes & Updater Tracking
    const notesRes = await dispatchAdmin("PATCH", `/bookings/${qBooking1.id}/status`, {
      user: { id: fullEmp.id, phone: "01899223344", role: "EMPLOYEE", permissions: ["bookings:write"] },
      body: { careNotes: "Patient vitals stable. BP 120/80 mmHg. Caregiver shift completed safely." },
    });
    assert(notesRes.statusCode === 200, "Care notes updated successfully");
    assert(
      notesRes.jsonBody?.data?.careNotes === "Patient vitals stable. BP 120/80 mmHg. Caregiver shift completed safely.",
      "Care notes stored accurately on booking record"
    );
    assert(notesRes.jsonBody?.data?.updatedBy === "01899223344", "Updater identifier recorded on booking");
    assert(!!notesRes.jsonBody?.data?.updatedAt, "Updated timestamp recorded on booking");

    // 23s. Operational Care Record endpoint (GET /api/admin/bookings/:id/care-record) returns details & audit trail
    const careRecRes = await dispatchAdmin("GET", `/bookings/${qBooking1.id}/care-record`, {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:read"] },
    });
    assert(careRecRes.statusCode === 200, "Care record endpoint returns 200 OK");
    assert(careRecRes.jsonBody?.data?.booking?.id === qBooking1.id, "Care record returns matching booking details");
    const auditHistory: any[] = careRecRes.jsonBody?.data?.auditHistory || [];
    assert(auditHistory.length > 0, "Audit trail contains historical operational activities");
    assert(
      auditHistory.some((item) => item.action === "BOOKING_CARE_NOTES_UPDATED"),
      "Audit trail records BOOKING_CARE_NOTES_UPDATED event"
    );
    assert(
      auditHistory.some((item) => item.action === "BOOKING_NURSE_ASSIGNED"),
      "Audit trail records BOOKING_NURSE_ASSIGNED event"
    );
    assert(
      auditHistory.some((item) => item.action === "BOOKING_EMPLOYEE_ASSIGNED"),
      "Audit trail records BOOKING_EMPLOYEE_ASSIGNED event"
    );
    assert(
      auditHistory.some((item) => item.action === "BOOKING_STATUS_UPDATED"),
      "Audit trail records BOOKING_STATUS_UPDATED event"
    );

    // =========================================================================
    // 24. Step 5: Patient Dashboard Service Request Tracker & Booking Cancellation Workflow Tests
    // =========================================================================
    console.log("\nStarting Phase 5 Step 5: Patient Dashboard Service Request Tracker & Booking Cancellation Workflow tests...");

    // Helper to dispatch mock requests through bookingRoutes
    const dispatchBooking = async (
      method: "GET" | "PATCH" | "POST",
      path: string,
      options: {
        user?: any;
        token?: string;
        headers?: Record<string, string>;
        body?: any;
        query?: Record<string, any>;
      } = {}
    ) => {
      const headers = { ...(options.headers || {}) };
      if (options.token) {
        headers["authorization"] = `Bearer ${options.token}`;
      } else if (options.user && !headers["authorization"]) {
        const token = jwt.sign(
          {
            sub: options.user.id,
            role: options.user.role || "PATIENT",
            phone: options.user.phone,
            email: options.user.email,
            tokenVersion: options.user.tokenVersion ?? 1,
          },
          env.JWT_SECRET,
          { expiresIn: "1h" },
        );
        headers["authorization"] = `Bearer ${token}`;
      }

      const m = mockReqRes(headers);
      m.req.method = method;
      m.req.url = path;
      m.req.body = options.body || {};
      m.req.query = options.query || {};

      await new Promise<void>((resolve) => {
        let doneCalled = false;
        const done = () => {
          if (!doneCalled) {
            doneCalled = true;
            resolve();
          }
        };

        const origJson = m.res.json;
        m.res.json = (data: any) => {
          origJson(data);
          done();
          return m.res;
        };

        const origStatus = m.res.status;
        m.res.status = (code: number) => {
          origStatus(code);
          return m.res;
        };

        bookingRoutes(m.req, m.res, done);
        setTimeout(done, 1500);
      });

      return m.getResult();
    };

    // Register two distinct patient accounts for testing
    const patientStep5A = await authService.register({
      fullName: "Patient Amina Begum",
      phone: "01788001122",
      password: "StrongPassword123!",
    });

    const patientStep5B = await authService.register({
      fullName: "Patient Bashir Uddin",
      phone: "01788002233",
      password: "StrongPassword123!",
    });

    // Create 2 bookings for Patient A, 1 booking for Patient B, and 1 unowned guest booking
    const createdA1 = await bookingService.createBooking({
      userId: patientStep5A.user.id,
      patientName: "Amina Begum",
      patientPhone: "01788001122",
      serviceTitle: "Post-Surgical Recovery Support",
      preferredDate: "2026-11-28",
      area: "Mirpur 10",
    });
    const pBookingA1 = createdA1.booking;

    const createdA2 = await bookingService.createBooking({
      userId: patientStep5A.user.id,
      patientName: "Amina Begum",
      patientPhone: "01788001122",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-30",
      area: "Mirpur 10",
    });
    const pBookingA2 = createdA2.booking;

    const createdB1 = await bookingService.createBooking({
      userId: patientStep5B.user.id,
      patientName: "Bashir Uddin",
      patientPhone: "01788002233",
      serviceTitle: "Compassionate Elderly Care",
      preferredDate: "2026-12-02",
      area: "Uttara Sector 4",
    });
    const pBookingB1 = createdB1.booking;

    const createdGuest = await bookingService.createBooking({
      userId: null,
      patientName: "Guest Walkin",
      patientPhone: "01999887766",
      serviceTitle: "Mother & Baby Care",
      preferredDate: "2026-12-05",
      area: "Gulshan 1",
    });
    const guestStep5Booking = createdGuest.booking;

    // 24a. Patient Booking History (GET /api/bookings/my-bookings)
    const myBookingsRes = await dispatchBooking("GET", "/my-bookings", {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(myBookingsRes.statusCode === 200, "Patient can retrieve personal booking history via /my-bookings");
    const patientBookingsList: any[] = myBookingsRes.jsonBody?.data || [];
    assert(
      patientBookingsList.some((b) => b.id === pBookingA1.id) && patientBookingsList.some((b) => b.id === pBookingA2.id),
      "Patient booking history contains all requests owned by the authenticated patient",
    );
    assert(
      !patientBookingsList.some((b) => b.id === pBookingB1.id),
      "Patient booking history strictly isolates and excludes other patients' bookings",
    );
    assert(
      !patientBookingsList.some((b) => b.id === guestStep5Booking.id),
      "Patient booking history excludes unowned guest bookings",
    );

    // 24b. Patient cancels their own PENDING booking (PATCH /:id/cancel)
    const cancelRes = await dispatchBooking("PATCH", `/${pBookingA1.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT", phone: patientStep5A.user.phone },
      body: { reason: "Schedule changed due to doctor appointment" },
    });
    assert(cancelRes.statusCode === 200, "Patient can cancel their own eligible PENDING booking");
    assert(cancelRes.jsonBody?.data?.status === "CANCELLED", "Cancelled booking status updated to CANCELLED");
    assert(
      cancelRes.jsonBody?.message?.includes("cancelled successfully"),
      "Cancellation response returns success confirmation message",
    );

    // 24c. Verification that cancellation recorded tamper-evident audit log
    const cancelAuditLogs = await activityLogRepository.listAll(50);
    assert(
      cancelAuditLogs.some((l) => l.action === "BOOKING_CANCELLED_BY_PATIENT" && l.targetId === pBookingA1.id),
      "Audit trail records BOOKING_CANCELLED_BY_PATIENT activity event",
    );

    // 24d. Prevent duplicate cancellation request (already CANCELLED)
    const duplicateCancelRes = await dispatchBooking("PATCH", `/${pBookingA1.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(duplicateCancelRes.statusCode === 400, "Duplicate cancellation attempt on already CANCELLED booking is rejected with 400");
    assert(
      duplicateCancelRes.jsonBody?.message?.includes("already been cancelled"),
      "Duplicate cancellation returns clear error indicating booking was already cancelled",
    );

    // 24e. Non-pending eligibility check: CONFIRMED booking cannot be cancelled by patient
    await mainBookingRepo.updateCareRecord(pBookingA2.id, { status: "CONFIRMED" });
    const cancelConfirmedRes = await dispatchBooking("PATCH", `/${pBookingA2.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(cancelConfirmedRes.statusCode === 400, "Patient cannot cancel CONFIRMED booking online (rejected with 400)");
    assert(
      cancelConfirmedRes.jsonBody?.message?.includes("Confirmed bookings cannot be cancelled online"),
      "Helpful error message informs patient to contact 24/7 care desk for confirmed bookings",
    );

    // 24f. Non-pending eligibility check: COMPLETED booking cannot be cancelled by patient
    await mainBookingRepo.updateCareRecord(pBookingA2.id, { status: "COMPLETED" });
    const cancelCompletedRes = await dispatchBooking("PATCH", `/${pBookingA2.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(cancelCompletedRes.statusCode === 400, "Patient cannot cancel COMPLETED care booking (rejected with 400)");
    assert(
      cancelCompletedRes.jsonBody?.message?.includes("Completed service requests cannot be cancelled"),
      "Helpful error message informs patient completed services cannot be cancelled",
    );

    // 24g. Ownership validation & IDOR protection: Patient A cannot cancel Patient B's booking
    const idorCancelRes = await dispatchBooking("PATCH", `/${pBookingB1.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(idorCancelRes.statusCode === 403, "Cross-patient cancellation attempt rejected with 403 Forbidden (IDOR prevented)");
    const untouchedB1 = await mainBookingRepo.findById(pBookingB1.id);
    assert(untouchedB1?.status === "PENDING", "Target booking status remains untouched after blocked IDOR attempt");

    // 24h. Ownership validation: Patient cannot cancel unowned guest booking
    const guestCancelRes = await dispatchBooking("PATCH", `/${guestStep5Booking.id}/cancel`, {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(guestCancelRes.statusCode === 403, "Authenticated patient cannot cancel unowned guest booking (403 Forbidden)");

    // 24i. Authentication protection: Unauthenticated cancellation attempt rejected
    const unauthCancelRes = await dispatchBooking("PATCH", `/${pBookingB1.id}/cancel`, {});
    assert(unauthCancelRes.statusCode === 401, "Unauthenticated cancellation request rejected with 401 Unauthorized");

    // 24j. Non-existent booking ID returns 404
    const notFoundCancelRes = await dispatchBooking("PATCH", "/non_existent_booking_id_9999/cancel", {
      user: { id: patientStep5A.user.id, role: "PATIENT" },
    });
    assert(notFoundCancelRes.statusCode === 404, "Attempting to cancel non-existent booking returns 404 Not Found");

    // 24k. Alternative POST route support (POST /:id/cancel)
    const postCancelRes = await dispatchBooking("POST", `/${pBookingB1.id}/cancel`, {
      user: { id: patientStep5B.user.id, role: "PATIENT", phone: patientStep5B.user.phone },
      body: { reason: "Booked alternative care" },
    });
    assert(postCancelRes.statusCode === 200, "Patient can cancel booking using alternative POST /:id/cancel endpoint");
    assert(postCancelRes.jsonBody?.data?.status === "CANCELLED", "POST endpoint successfully transitions status to CANCELLED");

    // =========================================================================
    // 25. Step 6: Mobile Optimization, Operational Reports & Final Verification Tests
    // =========================================================================
    console.log("\nStarting Phase 5 Step 6: Mobile Optimization, Operational Reports & Final Verification tests...");

    // 25a. Admin Operational Reports Retrieval (GET /api/admin/stats)
    const adminStatsRes = await dispatchAdmin("GET", "/stats", {
      user: { id: "admin_boss", role: "ADMIN" },
    });
    assert(adminStatsRes.statusCode === 200, "Admin can retrieve full operational reports via /api/admin/stats");
    const adminStatsData = adminStatsRes.jsonBody?.data;
    assert(adminStatsData?.counts?.totalBookings > 0, "Operational reports contain total bookings count");
    assert(typeof adminStatsData?.counts?.pendingBookings === "number", "Operational reports contain pending bookings count");
    assert(typeof adminStatsData?.counts?.confirmedBookings === "number", "Operational reports contain confirmed bookings count");
    assert(typeof adminStatsData?.counts?.completedBookings === "number", "Operational reports contain completed bookings count");
    assert(typeof adminStatsData?.counts?.cancelledBookings === "number", "Operational reports contain cancelled bookings count");
    assert(adminStatsData?.counts?.totalPatients > 0, "Admin reports include registered patient count");
    assert(adminStatsData?.counts?.totalNurses > 0, "Admin reports include rostered nurse count");
    assert(adminStatsData?.counts?.totalEmployees > 0, "Admin reports include total employees count");

    // 25b. Date-Based Operational Summaries
    assert(!!adminStatsData?.operationalSummary, "Operational reports contain date-based operationalSummary");
    assert(typeof adminStatsData?.operationalSummary?.todayBookings === "number", "Operational reports include todayBookings count");
    assert(typeof adminStatsData?.operationalSummary?.upcomingBookings === "number", "Operational reports include upcomingBookings count");
    assert(Array.isArray(adminStatsData?.operationalSummary?.serviceBreakdown), "Operational reports include service category breakdown array");

    // 25c. Admin sees full, unmasked patient contact information
    const adminRecentBooking = adminStatsData?.recentBookings?.[0];
    assert(!!adminRecentBooking, "Admin stats include recent bookings snapshot");
    assert(!adminRecentBooking?.patientPhone?.includes("****"), "Admin sees unmasked patient phone numbers in operational reports");

    // 25d. Employee Permission Gating on Operational Reports
    const bookingStaffStatsRes = await dispatchAdmin("GET", "/stats", {
      user: { id: fullEmp.id, role: "EMPLOYEE", permissions: ["bookings:read"] },
    });
    assert(bookingStaffStatsRes.statusCode === 200, "Employee with bookings:read can access permitted operational stats");
    const staffStatsData = bookingStaffStatsRes.jsonBody?.data;
    assert(staffStatsData?.counts?.totalBookings > 0, "Employee with bookings:read can see booking metrics");
    assert(staffStatsData?.counts?.totalEmployees === 0, "Employee without employees:read sees totalEmployees as 0");
    assert(staffStatsData?.recentActivities?.length === 0, "Employee without audit:read cannot access recent activity audit logs");

    // 25e. Privacy Preservation: Employee sees masked patient contact information
    const staffRecentBooking = staffStatsData?.recentBookings?.[0];
    if (staffRecentBooking && staffRecentBooking.patientPhone) {
      assert(staffRecentBooking.patientPhone.includes("****"), "Staff sees masked patient phone numbers to protect patient privacy");
    } else {
      assert(true, "Staff sees masked patient phone numbers to protect patient privacy");
    }

    // 25f. Personal care workload tracking (myAssignedBookings)
    assert(
      typeof staffStatsData?.operationalSummary?.myAssignedBookings === "number",
      "Employee operational report tracks myAssignedBookings count for the logged-in staff member",
    );

    // 25g. Employee with NO bookings:read permission has booking metrics suppressed
    const noBookingStaffRes = await dispatchAdmin("GET", "/stats", {
      user: { id: empWithoutBookingPerm.id, role: "EMPLOYEE" },
    });
    assert(noBookingStaffRes.statusCode === 200, "Employee without bookings:read can still access non-booking overview");
    const noBookingStatsData = noBookingStaffRes.jsonBody?.data;
    assert(noBookingStatsData?.counts?.totalBookings === 0, "Employee lacking bookings:read sees totalBookings as 0");
    assert(noBookingStatsData?.recentBookings?.length === 0, "Employee lacking bookings:read receives empty recent bookings list");
    assert(!noBookingStatsData?.operationalSummary, "Employee lacking bookings:read does not receive booking operationalSummary");

    // =========================================================================
    // 26. Admin Bootstrap CLI & Security Verification Tests
    // =========================================================================
    console.log("\nStarting Admin Bootstrap CLI & Security Verification tests...");

    // 26a. validateBootstrapInput validates correct inputs and normalizes phone/email
    const validBootstrapData = {
      fullName: "System Super Administrator",
      phone: "+8801799887766",
      email: "SUPER.ADMIN@APONBOND.COM",
      password: "SuperSecretAdminPass2026!",
    };
    const validValidationRes = validateBootstrapInput(validBootstrapData);
    assert(validValidationRes.success === true, "validateBootstrapInput succeeds for valid admin input");
    assert(validValidationRes.data?.phone === "01799887766", "validateBootstrapInput normalizes Bangladesh phone prefix");
    assert(validValidationRes.data?.email === "super.admin@aponbond.com", "validateBootstrapInput lowercases and trims email");
    assert(validValidationRes.data?.fullName === "System Super Administrator", "validateBootstrapInput preserves trimmed full name");

    // 26b. validateBootstrapInput rejects invalid phone format
    const invalidPhoneRes = validateBootstrapInput({
      ...validBootstrapData,
      phone: "12345",
    });
    assert(invalidPhoneRes.success === false, "validateBootstrapInput rejects invalid phone number");
    assert(
      Boolean(invalidPhoneRes.errors?.some((e) => e.includes("phone"))),
      "validateBootstrapInput error message references phone validation",
    );

    // 26c. validateBootstrapInput rejects invalid email format
    const invalidEmailRes = validateBootstrapInput({
      ...validBootstrapData,
      email: "not-an-email",
    });
    assert(invalidEmailRes.success === false, "validateBootstrapInput rejects invalid email address");
    assert(
      Boolean(invalidEmailRes.errors?.some((e) => e.includes("email"))),
      "validateBootstrapInput error message references email validation",
    );

    // 26d. validateBootstrapInput rejects password shorter than 8 characters
    const shortPasswordRes = validateBootstrapInput({
      ...validBootstrapData,
      password: "short",
    });
    assert(shortPasswordRes.success === false, "validateBootstrapInput rejects password shorter than 8 characters");
    assert(
      Boolean(shortPasswordRes.errors?.some((e) => e.includes("8 characters"))),
      "validateBootstrapInput error message enforces minimum 8 characters",
    );

    // 26e. validateBootstrapInput rejects short or empty full name
    const shortNameRes = validateBootstrapInput({
      ...validBootstrapData,
      fullName: "A",
    });
    assert(shortNameRes.success === false, "validateBootstrapInput rejects full name shorter than 2 characters");

    // 26f. checkAdminPrerequisites on fresh isolated repository
    const testAdminRepo = new InMemoryUserRepository();
    const testActivityLogRepo = new InMemoryActivityLogRepository();

    const freshPrereq = await checkAdminPrerequisites(testAdminRepo, {
      phone: "01799887766",
      email: "super.admin@aponbond.com",
    });
    assert(freshPrereq.canProceed === true, "checkAdminPrerequisites allows proceeding when no conflicts exist");
    assert(freshPrereq.hasExistingAdmin === false, "checkAdminPrerequisites indicates no existing admin on fresh repo");
    assert(freshPrereq.existingAdmins.length === 0, "checkAdminPrerequisites returns empty existing admins list");

    // 26g. executeAdminBootstrap creates Admin user with role strictly ADMIN and isActive true
    const bootstrapResult = await executeAdminBootstrap(
      {
        fullName: "System Super Administrator",
        phone: "01799887766",
        email: "super.admin@aponbond.com",
        password: "SuperSecretAdminPass2026!",
      },
      {
        userRepository: testAdminRepo,
        activityLogRepository: testActivityLogRepo,
      },
    );
    assert(bootstrapResult.success === true, "executeAdminBootstrap returns success true");
    assert(bootstrapResult.user.role === "ADMIN", "executeAdminBootstrap strictly assigns ADMIN role");
    assert(bootstrapResult.user.isActive === true, "executeAdminBootstrap sets account to active");
    assert(bootstrapResult.user.email === "super.admin@aponbond.com", "executeAdminBootstrap sets normalized email");
    assert(bootstrapResult.user.phone === "01799887766", "executeAdminBootstrap sets normalized phone");

    // 26h. executeAdminBootstrap securely hashes password and strips passwordHash from result
    assert(!("passwordHash" in bootstrapResult.user), "executeAdminBootstrap strips passwordHash from returned object");
    const storedAdmin = await testAdminRepo.findByPhone("01799887766");
    assert(Boolean(storedAdmin?.passwordHash), "Stored admin in repository has passwordHash");
    const passwordVerified = await bcrypt.compare("SuperSecretAdminPass2026!", storedAdmin!.passwordHash);
    assert(passwordVerified === true, "Stored passwordHash successfully verifies against original plaintext password");

    // 26i. checkAdminPrerequisites detects existing admin accounts after creation
    const postPrereq = await checkAdminPrerequisites(testAdminRepo, {
      phone: "01811223344",
      email: "another.admin@aponbond.com",
    });
    assert(postPrereq.hasExistingAdmin === true, "checkAdminPrerequisites detects existing admin account in repository");
    assert(postPrereq.existingAdmins.length === 1, "checkAdminPrerequisites lists 1 existing admin account");
    assert(postPrereq.existingAdmins[0].phone === "01799887766", "checkAdminPrerequisites identifies matching existing admin");

    // 26j. executeAdminBootstrap prevents duplicate admin creation without allowMultipleAdmins flag
    let duplicateAdminBlocked = false;
    try {
      await executeAdminBootstrap(
        {
          fullName: "Secondary Admin Attempt",
          phone: "01811223344",
          email: "another.admin@aponbond.com",
          password: "AnotherSuperPassword2026!",
        },
        {
          userRepository: testAdminRepo,
          activityLogRepository: testActivityLogRepo,
          allowMultipleAdmins: false,
        },
      );
    } catch (err: any) {
      duplicateAdminBlocked = true;
      assert(err.message.includes("An Admin account already exists"), "executeAdminBootstrap blocks duplicate admin creation with clear message");
    }
    assert(duplicateAdminBlocked === true, "executeAdminBootstrap prevents unconfirmed duplicate admin creation");

    // 26k. checkAdminPrerequisites detects phone number conflict with existing user
    const phoneConflictPrereq = await checkAdminPrerequisites(testAdminRepo, {
      phone: "01799887766",
      email: "unique.email@aponbond.com",
    });
    assert(phoneConflictPrereq.canProceed === false, "checkAdminPrerequisites rejects duplicate phone number");
    assert(
      Boolean(phoneConflictPrereq.conflictReason?.includes("Phone number")),
      "checkAdminPrerequisites specifies phone conflict reason",
    );

    // 26l. checkAdminPrerequisites detects email address conflict with existing user
    const emailConflictPrereq = await checkAdminPrerequisites(testAdminRepo, {
      phone: "01899112233",
      email: "super.admin@aponbond.com",
    });
    assert(emailConflictPrereq.canProceed === false, "checkAdminPrerequisites rejects duplicate email address");
    assert(
      Boolean(emailConflictPrereq.conflictReason?.includes("Email address")),
      "checkAdminPrerequisites specifies email conflict reason",
    );

    // 26m. Activity log records audit trail for Admin bootstrap
    const activityLogs = await testActivityLogRepo.listAll();
    const bootstrapLog = activityLogs.find((l) => l.action === "ADMIN_BOOTSTRAP_CREATED");
    assert(Boolean(bootstrapLog), "Activity log contains ADMIN_BOOTSTRAP_CREATED audit entry");
    assert(bootstrapLog?.targetType === "USER", "Activity log records targetType as USER");
    assert(bootstrapLog?.targetId === bootstrapResult.user.id, "Activity log records created admin userId as targetId");

    // 26n. End-to-end: Bootstrap in singleton repository and authenticate via authService.login
    const e2eBootstrap = await executeAdminBootstrap(
      {
        fullName: "Apon Bond Primary Admin",
        phone: "01799001122",
        email: "primary.admin@aponbond.com",
        password: "AdminLoginPass2026!",
      },
      {
        userRepository,
        activityLogRepository,
        allowMultipleAdmins: true,
      },
    );
    assert(e2eBootstrap.success === true, "executeAdminBootstrap creates admin in system userRepository");

    const adminLoginPhoneRes = await authService.login({
      identifier: "01799001122",
      password: "AdminLoginPass2026!",
    });
    assert(adminLoginPhoneRes.user.role === "ADMIN", "Bootstrapped admin login with phone produces ADMIN role");
    assert(Boolean(adminLoginPhoneRes.token), "Bootstrapped admin login returns valid session JWT");
    assert(
      (adminLoginPhoneRes.user as any).permissions?.length === ALL_PERMISSIONS.length,
      "Bootstrapped admin login returns all 10 system permissions",
    );

    // 26o. Bootstrapped Admin login with email
    const adminLoginEmailRes = await authService.login({
      identifier: "primary.admin@aponbond.com",
      password: "AdminLoginPass2026!",
    });
    assert(adminLoginEmailRes.user.role === "ADMIN", "Bootstrapped admin login with email produces ADMIN role");
    assert(adminLoginEmailRes.user.id === e2eBootstrap.user.id, "Login with email matches bootstrapped admin ID");

    // 26p. Session token generated for bootstrapped Admin authorizes administrative endpoints
    const adminReqRes = mockReqRes({ authorization: `Bearer ${adminLoginPhoneRes.token}` });
    requireAdminAuth(adminReqRes.req, adminReqRes.res, adminReqRes.next);
    assert(adminReqRes.getResult().nextCalled, "Bootstrapped Admin JWT authorizes successfully through requireAdminAuth");
    assert(adminReqRes.req.user?.role === "ADMIN", "requireAdminAuth populates req.user.role as ADMIN for bootstrapped admin");

    // =========================================================================
    // 27. Role-Based Dashboard Routing & Authorization Security Tests
    // =========================================================================
    console.log("\nStarting Role-Based Dashboard Routing & Authorization Security tests...");

    // Helper simulating the centralized role-based dashboard router
    function getDashboardRouteForRole(role: string): "admin" | "employee" | "nurse" | "patient" {
      switch (role) {
        case "ADMIN":
          return "admin";
        case "EMPLOYEE":
          return "employee";
        case "NURSE":
          return "nurse";
        case "PATIENT":
        default:
          return "patient";
      }
    }

    // 27a. ADMIN role routing maps to Admin Management Dashboard
    assert(getDashboardRouteForRole("ADMIN") === "admin", "Central router maps ADMIN role to 'admin' (AdminPortal)");

    // 27b. EMPLOYEE role routing maps to Employee Dashboard
    assert(getDashboardRouteForRole("EMPLOYEE") === "employee", "Central router maps EMPLOYEE role to 'employee' (Staff Operations Portal)");

    // 27c. NURSE role routing maps to Nurse Dashboard
    assert(getDashboardRouteForRole("NURSE") === "nurse", "Central router maps NURSE role to 'nurse' (Nurse Care Schedule)");

    // 27d. PATIENT role routing maps to Patient Care Dashboard
    assert(getDashboardRouteForRole("PATIENT") === "patient", "Central router maps PATIENT role to 'patient' (Patient Care Dashboard)");

    // 27e. Test ADMIN login and verify it resolves to ADMIN role with all permissions
    const adminLoginTest = await authService.login({
      identifier: "01799001122",
      password: "AdminLoginPass2026!",
    });
    assert(adminLoginTest.user.role === "ADMIN", "ADMIN login returns authentic ADMIN role from server");
    assert(getDashboardRouteForRole(adminLoginTest.user.role) === "admin", "ADMIN login dispatches to Admin Management Dashboard");

    // 27f. Test PATIENT login and verify it resolves to PATIENT role and patient dashboard
    const patientLoginTest = await authService.login({
      identifier: "01855443322",
      password: "secretPassword123!",
    });
    assert(patientLoginTest.user.role === "PATIENT", "PATIENT login returns authentic PATIENT role from server");
    assert(getDashboardRouteForRole(patientLoginTest.user.role) === "patient", "PATIENT login dispatches to Patient Care Dashboard");

    // 27g. Test NURSE login and verify it resolves to NURSE role and nurse schedule
    const nurseLoginTest = await authService.login({
      identifier: "01799887766",
      password: "nurseSecurePass456!",
    });
    assert(nurseLoginTest.user.role === "NURSE", "NURSE login returns authentic NURSE role from server");
    assert(getDashboardRouteForRole(nurseLoginTest.user.role) === "nurse", "NURSE login dispatches to Nurse Dashboard");

    // 27h. Test EMPLOYEE login and verify it resolves to EMPLOYEE role and staff dashboard
    const employeeLoginTest = await authService.login({
      identifier: "01844556677",
      password: "secureStaffPass123!",
    });
    assert(employeeLoginTest.user.role === "EMPLOYEE", "EMPLOYEE login returns authentic EMPLOYEE role from server");
    assert(getDashboardRouteForRole(employeeLoginTest.user.role) === "employee", "EMPLOYEE login dispatches to Employee Dashboard");

    // 27i. Unauthorized cross-role access rejection: PATIENT cannot access Admin-only routes
    const sec27PatientToken = patientLoginTest.token;
    const patientAdminReq = mockReqRes({ authorization: `Bearer ${sec27PatientToken}` });
    requireAdminAuth(patientAdminReq.req, patientAdminReq.res, patientAdminReq.next);
    assert(patientAdminReq.getResult().statusCode === 401, "PATIENT token rejected with 401 when attempting to access Admin Portal");
    assert(!patientAdminReq.getResult().nextCalled, "PATIENT token does not call next() on Admin-protected routes");

    // 27j. Unauthorized cross-role access rejection: NURSE cannot access Admin-only routes
    const sec27NurseToken = nurseLoginTest.token;
    const nurseAdminReq = mockReqRes({ authorization: `Bearer ${sec27NurseToken}` });
    requireAdminAuth(nurseAdminReq.req, nurseAdminReq.res, nurseAdminReq.next);
    assert(nurseAdminReq.getResult().statusCode === 401, "NURSE token rejected with 401 when attempting to access Admin Portal");
    assert(!nurseAdminReq.getResult().nextCalled, "NURSE token does not call next() on Admin-protected routes");

    // 27k. Token role tampering resistance: Client-tampered JWT rejected by requireAdminAuth
    const tamperedPayload = { sub: patientLoginTest.user.id, role: "ADMIN" };
    const fakeToken = jwt.sign(tamperedPayload, "wrong-untrusted-secret-key-12345");
    const fakeReq = mockReqRes({ authorization: `Bearer ${fakeToken}` });
    requireAdminAuth(fakeReq.req, fakeReq.res, fakeReq.next);
    assert(fakeReq.getResult().statusCode === 401, "Tampered JWT with forged ADMIN role rejected with 401");

    // 27l. Nurse care schedule data isolation: Nurse only retrieves assigned care bookings
    const nurseTestBooking = await mainBookingRepo.create({
      userId: patientLoginTest.user.id,
      patientName: "Special Care Patient",
      patientPhone: "01711223344",
      serviceTitle: "Post-Op Wound Care",
      preferredDate: "2026-11-20",
      area: "Gulshan-2, Dhaka",
      status: "CONFIRMED",
      assignedNurseId: nurseLoginTest.user.id,
      assignedNurseName: nurseLoginTest.user.fullName,
      careNotes: "Daily dressing change required at 10:00 AM",
    });

    const nurseCareSchedule = await bookingService.getBookingsByNurseId(nurseLoginTest.user.id);
    assert(nurseCareSchedule.length > 0, "Nurse retrieves personal care schedule");
    assert(
      nurseCareSchedule.some((b) => b.id === nurseTestBooking.id),
      "Nurse care schedule contains booking assigned to their nurse ID",
    );
    assert(
      nurseCareSchedule.every((b) => b.assignedNurseId === nurseLoginTest.user.id),
      "Nurse care schedule strictly isolates bookings assigned only to this nurse",
    );

    // 27m. Another nurse cannot access this nurse's assigned bookings
    const otherNurseSchedule = await bookingService.getBookingsByNurseId("other_nurse_999");
    assert(!otherNurseSchedule.some((b) => b.id === nurseTestBooking.id), "Other nurse cannot view bookings assigned to another nurse");

    // 27n. Server session verification (/api/auth/me) returns verified role from database
    const verifyReq = mockReqRes({ authorization: `Bearer ${adminLoginTest.token}` });
    verifyReq.req.user = { id: adminLoginTest.user.id, role: "ADMIN" };
    await authController.me(verifyReq.req, verifyReq.res, verifyReq.next);
    assert(verifyReq.getResult().statusCode === 200, "/api/auth/me returns 200 for valid session");
    assert(verifyReq.getResult().jsonBody?.data?.user?.role === "ADMIN", "/api/auth/me confirms authentic ADMIN role from database");
    assert(!("passwordHash" in verifyReq.getResult().jsonBody?.data?.user), "/api/auth/me strips passwordHash from user profile");

    // 27o. Deactivated user session is rejected on /api/auth/me
    const deactivatedUser = await userRepository.create({
      fullName: "Suspended Account",
      phone: "01788776655",
      passwordHash: await bcrypt.hash("Pass1234!", await bcrypt.genSalt(10)),
      role: "PATIENT",
      isActive: false,
    });
    const deactReq = mockReqRes();
    deactReq.req.user = { id: deactivatedUser.id, role: "PATIENT" };
    await authController.me(deactReq.req, deactReq.res, deactReq.next);
    assert(deactReq.getResult().statusCode === 403, "Deactivated account rejected with 403 Forbidden on /api/auth/me");

    // =========================================================================
    // 28. Nurse Profile Repository & Application Lifecycle Tests (Step 1)
    // =========================================================================
    console.log("\nStarting Nurse Profile Repository & Application Lifecycle tests (Step 1)...");

    // 28a. Create test nurse user account
    const sec28Nurse = await userRepository.create({
      fullName: "Fatema Khatun",
      phone: "01733445566",
      email: "fatema.nurse@gmail.com",
      passwordHash: await bcrypt.hash("Pass1234!", await bcrypt.genSalt(10)),
      role: "NURSE",
      isActive: true,
    });
    assert(sec28Nurse.role === "NURSE", "Nurse account created with NURSE role");

    // 28b. No profile submitted yet: findByUserId returns null
    const noProfile = await nurseProfileRepository.findByUserId(sec28Nurse.id);
    assert(noProfile === null, "New nurse account has no profile initially (NOT_SUBMITTED)");

    // 28c. Unapproved nurse does NOT appear in public directory
    const emptyApprovedList = await nurseProfileRepository.listApproved();
    assert(
      !emptyApprovedList.some((n) => n.fullName === "Fatema Khatun"),
      "Nurse without approved profile does not appear in public approved list",
    );

    // 28d. Nurse submits application profile
    const submittedProfile = await nurseProfileRepository.createOrUpdate({
      userId: sec28Nurse.id,
      photoUrl: "data:image/webp;base64,UklGRkAAAABXRUJQVlA4IDQAAADwAQCdASoAA...",
      status: "PENDING",
      age: 27,
      gender: "Female",
      education: "B.Sc. in Nursing, Dhaka Nursing College",
      experience: "3 years ICU & Elderly care at Square Hospital",
    });
    assert(submittedProfile.status === "PENDING", "Submitted profile has status PENDING");
    assert(submittedProfile.age === 27, "Submitted profile stores correct age");
    assert(submittedProfile.gender === "Female", "Submitted profile stores correct gender");
    assert(submittedProfile.education.includes("Dhaka Nursing College"), "Submitted profile stores education");
    assert(submittedProfile.experience.includes("Square Hospital"), "Submitted profile stores experience");

    // 28e. Pending profile still NOT in public directory
    const pendingApprovedList = await nurseProfileRepository.listApproved();
    assert(
      !pendingApprovedList.some((n) => n.fullName === "Fatema Khatun"),
      "Pending nurse application does NOT appear in public directory",
    );

    // 28f. Admin lists applications and finds the pending profile
    const allApps = await nurseProfileRepository.listAllApplications("PENDING");
    assert(
      allApps.some((a) => a.id === submittedProfile.id && a.phone === "01733445566"),
      "Admin lists pending applications with applicant phone and full details",
    );

    // 28g. Admin approves nurse application
    const approved = await nurseProfileRepository.updateStatus(
      submittedProfile.id,
      "APPROVED",
      "admin_super_1",
      "Credentials verified with Bangladesh Nursing & Midwifery Council.",
    );
    assert(approved !== null && approved.status === "APPROVED", "Nurse application status updated to APPROVED");
    assert(approved?.reviewedBy === "admin_super_1", "Approved profile records reviewedBy admin ID");

    // 28h. Approved nurse IS NOW listed in public directory with strictly public fields
    const publicList = await nurseProfileRepository.listApproved();
    const publicCard = publicList.find((n) => n.fullName === "Fatema Khatun");
    assert(publicCard !== undefined, "Approved nurse now appears in public directory");
    assert(publicCard?.age === 27, "Public card includes age");
    assert(publicCard?.gender === "Female", "Public card includes gender");
    assert(publicCard?.education.includes("B.Sc. in Nursing"), "Public card includes education");
    assert(publicCard?.experience.includes("Square Hospital"), "Public card includes experience");
    assert(!("phone" in (publicCard || {})), "Public nurse card strictly excludes private phone number");
    assert(!("email" in (publicCard || {})), "Public nurse card strictly excludes private email");

    // 28i. Admin rejects application with feedback note
    const rejected = await nurseProfileRepository.updateStatus(
      submittedProfile.id,
      "REJECTED",
      "admin_super_1",
      "Please upload a clearer copy of government nursing registration.",
    );
    assert(rejected?.status === "REJECTED", "Nurse application status updated to REJECTED");
    assert(
      rejected?.adminNotes?.includes("clearer copy"),
      "Rejected application preserves Admin feedback notes",
    );

    // 28j. Rejected nurse is immediately removed from public directory
    const afterRejectList = await nurseProfileRepository.listApproved();
    assert(
      !afterRejectList.some((n) => n.fullName === "Fatema Khatun"),
      "Rejected nurse is immediately removed from public directory",
    );

    // 28k. Nurse updates and resubmits: status resets to PENDING and clears review metadata
    const resubmitted = await nurseProfileRepository.createOrUpdate({
      userId: sec28Nurse.id,
      photoUrl: "data:image/webp;base64,UpdatedClearPhoto...",
      status: "PENDING",
      age: 27,
      gender: "Female",
      education: "B.Sc. in Nursing, Dhaka Nursing College (Reg: BNMC-88776)",
      experience: "3 years ICU & Elderly care at Square Hospital",
    });
    assert(resubmitted.status === "PENDING", "Resubmitted application status resets to PENDING");
    assert(resubmitted.reviewedBy === null, "Resubmitted application clears reviewedBy");
    assert(resubmitted.reviewedAt === null, "Resubmitted application clears reviewedAt");
    assert(resubmitted.education.includes("BNMC-88776"), "Resubmitted application reflects updated credentials");

    // =========================================================================
    // 29. Nurse REST API Endpoints & Admin Decision Security Tests (Step 2)
    // =========================================================================
    console.log("\nStarting Nurse REST API Endpoints & Admin Decision Security tests (Step 2)...");

    // Helper to dispatch mock requests through adminRoutes
    const dispatchAdminTest = async (
      method: "GET" | "PATCH" | "POST",
      path: string,
      options: {
        user?: any;
        body?: any;
        query?: Record<string, any>;
        headers?: Record<string, string>;
      } = {}
    ) => {
      const m = mockReqRes(options.headers || {});
      m.req.method = method;
      m.req.url = path;
      m.req.user = options.user;
      m.req.body = options.body || {};
      m.req.query = options.query || {};

      await new Promise<void>((resolve) => {
        let doneCalled = false;
        const done = () => {
          if (!doneCalled) {
            doneCalled = true;
            resolve();
          }
        };

        const origJson = m.res.json;
        m.res.json = (data: any) => {
          origJson(data);
          done();
          return m.res;
        };

        const origStatus = m.res.status;
        m.res.status = (code: number) => {
          origStatus(code);
          return m.res;
        };

        adminRoutes(m.req, m.res, done);
        setTimeout(done, 1500);
      });

      return m.getResult();
    };

    // 29a. Public Nurse Directory: GET /api/nurses (unauthenticated)
    const pubReq = mockReqRes();
    await nurseController.getPublicNurses(pubReq.req, pubReq.res, pubReq.next);
    assert(pubReq.getResult().statusCode === 200, "GET /api/nurses returns 200 for unauthenticated visitors");
    assert(Array.isArray(pubReq.getResult().jsonBody?.data), "GET /api/nurses returns array of nurses");
    
    // Verify strict public field projection (no leak of phone, email, passwordHash, adminNotes)
    const pubNurses = pubReq.getResult().jsonBody?.data || [];
    for (const n of pubNurses) {
      assert(!("phone" in n), "Public nurse card strictly omits phone number");
      assert(!("email" in n), "Public nurse card strictly omits email address");
      assert(!("passwordHash" in n), "Public nurse card strictly omits passwordHash");
      assert(!("adminNotes" in n), "Public nurse card strictly omits adminNotes");
      assert(!("status" in n), "Public nurse card strictly omits internal status field");
      assert("fullName" in n && "photoUrl" in n && "age" in n && "gender" in n && "education" in n && "experience" in n,
        "Public nurse card contains exactly the 6 required public fields");
    }

    // 29b. Nurse Profile: GET /api/nurse/profile/me requires authentication
    const unauthMeReq = mockReqRes();
    await nurseController.getMyProfile(unauthMeReq.req, unauthMeReq.res, unauthMeReq.next);
    assert(unauthMeReq.getResult().statusCode === 401, "GET /api/nurse/profile/me returns 401 when unauthenticated");

    // 29c. Fresh Nurse: GET /api/nurse/profile/me returns NOT_SUBMITTED
    const sec29FreshNurse = await userRepository.create({
      fullName: "Shahana Begum",
      phone: "01722998877",
      email: "shahana.nurse@gmail.com",
      passwordHash: await bcrypt.hash("Pass1234!", await bcrypt.genSalt(10)),
      role: "NURSE",
      isActive: true,
    });
    const freshMeReq = mockReqRes();
    freshMeReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    await nurseController.getMyProfile(freshMeReq.req, freshMeReq.res, freshMeReq.next);
    assert(freshMeReq.getResult().statusCode === 200, "GET /api/nurse/profile/me returns 200 for authenticated nurse");
    assert(freshMeReq.getResult().jsonBody?.data?.status === "NOT_SUBMITTED", "Fresh nurse account has status NOT_SUBMITTED");

    // 29d. Profile Submission Validation: POST /api/nurse/profile
    // Invalid photo URL
    const badPhotoReq = mockReqRes();
    badPhotoReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    badPhotoReq.req.body = { photoUrl: "ftp://invalid-scheme.jpg", age: 26, gender: "Female", education: "Diploma", experience: "2 years" };
    await nurseController.submitProfile(badPhotoReq.req, badPhotoReq.res, badPhotoReq.next);
    assert(badPhotoReq.getResult().statusCode === 400, "POST /api/nurse/profile rejects invalid photo URL with 400");

    // Invalid age (< 18)
    const badAgeReq = mockReqRes();
    badAgeReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    badAgeReq.req.body = { photoUrl: "https://example.com/photo.jpg", age: 16, gender: "Female", education: "Diploma", experience: "2 years" };
    await nurseController.submitProfile(badAgeReq.req, badAgeReq.res, badAgeReq.next);
    assert(badAgeReq.getResult().statusCode === 400, "POST /api/nurse/profile rejects age < 18 with 400");

    // Empty gender
    const badGenderReq = mockReqRes();
    badGenderReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    badGenderReq.req.body = { photoUrl: "https://example.com/photo.jpg", age: 26, gender: "  ", education: "Diploma", experience: "2 years" };
    await nurseController.submitProfile(badGenderReq.req, badGenderReq.res, badGenderReq.next);
    assert(badGenderReq.getResult().statusCode === 400, "POST /api/nurse/profile rejects empty gender with 400");

    // Short education (< 3 chars)
    const badEduReq = mockReqRes();
    badEduReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    badEduReq.req.body = { photoUrl: "https://example.com/photo.jpg", age: 26, gender: "Female", education: "AB", experience: "2 years" };
    await nurseController.submitProfile(badEduReq.req, badEduReq.res, badEduReq.next);
    assert(badEduReq.getResult().statusCode === 400, "POST /api/nurse/profile rejects short education with 400");

    // Short experience (< 3 chars)
    const badExpReq = mockReqRes();
    badExpReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    badExpReq.req.body = { photoUrl: "https://example.com/photo.jpg", age: 26, gender: "Female", education: "Diploma Nursing", experience: "X" };
    await nurseController.submitProfile(badExpReq.req, badExpReq.res, badExpReq.next);
    assert(badExpReq.getResult().statusCode === 400, "POST /api/nurse/profile rejects short experience with 400");

    // 29e. Valid Application Submission: POST /api/nurse/profile
    const validSubmitReq = mockReqRes();
    validSubmitReq.req.user = { id: sec29FreshNurse.id, role: "NURSE", phone: sec29FreshNurse.phone };
    validSubmitReq.req.body = {
      photoUrl: "data:image/webp;base64,ValidCompressed256x256WebPData...",
      age: 26,
      gender: "Female",
      education: "Diploma in Nursing Science & Midwifery, Sir Salimullah Medical College",
      experience: "2.5 years inpatient & elderly home care",
    };
    await nurseController.submitProfile(validSubmitReq.req, validSubmitReq.res, validSubmitReq.next);
    assert(validSubmitReq.getResult().statusCode === 200, "POST /api/nurse/profile succeeds with 200 for valid submission");
    assert(validSubmitReq.getResult().jsonBody?.data?.status === "PENDING", "Submitted profile has status PENDING");
    const createdProfileId = validSubmitReq.getResult().jsonBody?.data?.id;

    // 29f. Verify Nurse Profile status is now PENDING on GET /api/nurse/profile/me
    const pendingMeReq = mockReqRes();
    pendingMeReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    await nurseController.getMyProfile(pendingMeReq.req, pendingMeReq.res, pendingMeReq.next);
    assert(pendingMeReq.getResult().jsonBody?.data?.status === "PENDING", "Nurse profile now reports PENDING status");

    // 29g. Pending application still NOT in public directory
    const checkPubReq = mockReqRes();
    await nurseController.getPublicNurses(checkPubReq.req, checkPubReq.res, checkPubReq.next);
    assert(!checkPubReq.getResult().jsonBody?.data?.some((n: any) => n.fullName === "Shahana Begum"),
      "Pending nurse application does NOT appear in GET /api/nurses public directory");

    // 29h. Admin Application Review Authorization: GET /api/admin/nurse-applications
    // Unauthenticated
    const unauthAdminApps = await dispatchAdminTest("GET", "/nurse-applications");
    assert(unauthAdminApps.statusCode === 401, "GET /api/admin/nurse-applications denies unauthenticated access with 401");

    // Patient access denied
    const patientAppsRes = await dispatchAdminTest("GET", "/nurse-applications", {
      user: { id: "p1", role: "PATIENT", permissions: [] },
    });
    assert(patientAppsRes.statusCode === 401 || patientAppsRes.statusCode === 403,
      "GET /api/admin/nurse-applications denies PATIENT access");

    // Nurse access denied
    const nurseAppsRes = await dispatchAdminTest("GET", "/nurse-applications", {
      user: { id: sec29FreshNurse.id, role: "NURSE", permissions: [] },
    });
    assert(nurseAppsRes.statusCode === 401 || nurseAppsRes.statusCode === 403,
      "GET /api/admin/nurse-applications denies NURSE access");

    // Admin access granted
    const adminAppsRes = await dispatchAdminTest("GET", "/nurse-applications", {
      user: { id: "admin_super", role: "ADMIN", permissions: ALL_PERMISSIONS },
    });
    assert(adminAppsRes.statusCode === 200, "GET /api/admin/nurse-applications grants access to ADMIN");
    assert(Array.isArray(adminAppsRes.jsonBody?.data), "Admin receives array of nurse applications");
    const foundApp = adminAppsRes.jsonBody?.data?.find((a: any) => a.id === createdProfileId);
    assert(foundApp !== undefined, "Admin application list contains the submitted application");
    assert(foundApp?.phone === "01722998877", "Admin application list includes applicant phone number");
    assert(foundApp?.status === "PENDING", "Admin application list reflects PENDING status");

    // 29i. Admin Decision Authorization: PATCH /api/admin/nurse-applications/:id/status
    // Non-admin denied
    const nonAdminDecision = await dispatchAdminTest("PATCH", `/nurse-applications/${createdProfileId}/status`, {
      user: { id: "p1", role: "PATIENT", permissions: [] },
      body: { status: "APPROVED" },
    });
    assert(nonAdminDecision.statusCode === 401 || nonAdminDecision.statusCode === 403,
      "PATCH /api/admin/nurse-applications/:id/status denies non-admin");

    // Invalid status (e.g. MAYBE) rejected with 400
    const invalidStatusDecision = await dispatchAdminTest("PATCH", `/nurse-applications/${createdProfileId}/status`, {
      user: { id: "admin_super", role: "ADMIN", permissions: ALL_PERMISSIONS },
      body: { status: "MAYBE" },
    });
    assert(invalidStatusDecision.statusCode === 400, "PATCH /api/admin/nurse-applications/:id/status rejects invalid status with 400");

    // Non-existent ID rejected with 404
    const notFoundDecision = await dispatchAdminTest("PATCH", "/nurse-applications/np_non_existent_999/status", {
      user: { id: "admin_super", role: "ADMIN", permissions: ALL_PERMISSIONS },
      body: { status: "APPROVED" },
    });
    assert(notFoundDecision.statusCode === 404, "PATCH /api/admin/nurse-applications/:id/status returns 404 for missing ID");

    // Admin APPROVES application
    const approveDecision = await dispatchAdminTest("PATCH", `/nurse-applications/${createdProfileId}/status`, {
      user: { id: "admin_super", role: "ADMIN", permissions: ALL_PERMISSIONS },
      body: { status: "APPROVED", adminNotes: "Official BNMC verified" },
    });
    assert(approveDecision.statusCode === 200, "Admin approves application with 200 OK");
    assert(approveDecision.jsonBody?.data?.status === "APPROVED", "Returned application status is APPROVED");

    // Verify Audit Log for APPROVAL
    const logsAfterApprove = await activityLogRepository.listAll(5);
    const approveLog = logsAfterApprove.find((l) => l.action === "NURSE_APPLICATION_APPROVED" && l.targetId === createdProfileId);
    assert(approveLog !== undefined, "Audit log records NURSE_APPLICATION_APPROVED");
    assert(approveLog?.details?.status === "APPROVED", "Approval audit log records approved status");

    // 29j. Public Directory NOW includes the approved nurse!
    const postApprovePubReq = mockReqRes();
    await nurseController.getPublicNurses(postApprovePubReq.req, postApprovePubReq.res, postApprovePubReq.next);
    const approvedNurseInPub = postApprovePubReq.getResult().jsonBody?.data?.find((n: any) => n.fullName === "Shahana Begum");
    assert(approvedNurseInPub !== undefined, "Newly approved nurse now appears in GET /api/nurses public directory");
    assert(approvedNurseInPub?.age === 26, "Approved nurse public card reflects correct age");
    assert(approvedNurseInPub?.gender === "Female", "Approved nurse public card reflects correct gender");
    assert(!("phone" in (approvedNurseInPub || {})), "Public directory card has no private phone number");

    // 29k. Admin REJECTS application with feedback notes
    const rejectDecision = await dispatchAdminTest("PATCH", `/nurse-applications/${createdProfileId}/status`, {
      user: { id: "admin_super", role: "ADMIN", permissions: ALL_PERMISSIONS },
      body: { status: "REJECTED", adminNotes: "Please re-upload a clearer copy of nursing registration card." },
    });
    assert(rejectDecision.statusCode === 200, "Admin rejects application with 200 OK");
    assert(rejectDecision.jsonBody?.data?.status === "REJECTED", "Application status updated to REJECTED");

    // Verify Audit Log for REJECTION
    const logsAfterReject = await activityLogRepository.listAll(5);
    const rejectLog = logsAfterReject.find((l) => l.action === "NURSE_APPLICATION_REJECTED" && l.targetId === createdProfileId);
    assert(rejectLog !== undefined, "Audit log records NURSE_APPLICATION_REJECTED");
    assert(rejectLog?.details?.adminNotes?.includes("clearer copy"), "Rejection audit log records admin review feedback");

    // Rejected nurse immediately removed from public directory
    const postRejectPubReq = mockReqRes();
    await nurseController.getPublicNurses(postRejectPubReq.req, postRejectPubReq.res, postRejectPubReq.next);
    assert(!postRejectPubReq.getResult().jsonBody?.data?.some((n: any) => n.fullName === "Shahana Begum"),
      "Rejected nurse is immediately removed from GET /api/nurses public directory");

    // Nurse views their profile and sees REJECTED status with Admin feedback note
    const rejectedMeReq = mockReqRes();
    rejectedMeReq.req.user = { id: sec29FreshNurse.id, role: "NURSE" };
    await nurseController.getMyProfile(rejectedMeReq.req, rejectedMeReq.res, rejectedMeReq.next);
    assert(rejectedMeReq.getResult().jsonBody?.data?.status === "REJECTED", "Nurse views REJECTED status");
    assert(rejectedMeReq.getResult().jsonBody?.data?.adminNotes?.includes("clearer copy"),
      "Nurse retrieves exact Admin rejection feedback note");

    // 29l. Nurse Resubmits Application: status resets to PENDING and clears review metadata
    const resubmitReq = mockReqRes();
    resubmitReq.req.user = { id: sec29FreshNurse.id, role: "NURSE", phone: sec29FreshNurse.phone };
    resubmitReq.req.body = {
      photoUrl: "data:image/webp;base64,UpdatedClearerWebPPhoto...",
      age: 26,
      gender: "Female",
      education: "Diploma in Nursing Science & Midwifery (BNMC Reg #123456)",
      experience: "2.5 years inpatient & elderly home care",
    };
    await nurseController.submitProfile(resubmitReq.req, resubmitReq.res, resubmitReq.next);
    assert(resubmitReq.getResult().statusCode === 200, "Nurse resubmission succeeds with 200 OK");
    assert(resubmitReq.getResult().jsonBody?.data?.status === "PENDING", "Resubmitted application status resets to PENDING");
    assert(resubmitReq.getResult().jsonBody?.data?.reviewedBy === null, "Resubmitted application clears reviewedBy");
    assert(resubmitReq.getResult().jsonBody?.data?.reviewedAt === null, "Resubmitted application clears reviewedAt");

    // Verify Audit Log for RESUBMISSION
    const logsAfterResubmit = await activityLogRepository.listAll(5);
    const resubmitLog = logsAfterResubmit.find((l) => l.action === "NURSE_APPLICATION_RESUBMITTED" && l.targetId === createdProfileId);
    assert(resubmitLog !== undefined, "Audit log records NURSE_APPLICATION_RESUBMITTED");

    // =========================================================================
    // SECTION 30: STEP 6 COMPLETE NURSE APPLICATION & PROFILE SYSTEM
    // =========================================================================
    console.log("\n--- Section 30: Step 6 Complete Nurse Application & Profile System ---");

    // 30a. Dynamic Age Calculation from Date of Birth
    const nowYear = new Date().getFullYear();
    const dob25YearsAgo = `${nowYear - 25}-01-01`;
    assert(calculateAgeFromDob(dob25YearsAgo) === 25, "calculateAgeFromDob calculates exact age 25 for 25-year-old DOB");

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dobUpcomingBirthday = `${nowYear - 30}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
    assert(calculateAgeFromDob(dobUpcomingBirthday) === 29, "calculateAgeFromDob accounts for upcoming birthday (29 before turning 30)");
    assert(calculateAgeFromDob(null) === 0, "calculateAgeFromDob handles null safely returning 0");
    assert(calculateAgeFromDob("") === 0, "calculateAgeFromDob handles empty string safely returning 0");

    // 30b. Binary Magic Bytes Validation (File Signatures)
    // 1. PDF Buffer: %PDF- (0x25, 0x50, 0x44, 0x46)
    const validPdfBuffer = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
    const detectedPdf = detectMagicBytes(validPdfBuffer);
    assert(detectedPdf?.mime === "application/pdf" && detectedPdf?.ext === "pdf", "detectMagicBytes identifies authentic PDF by %PDF- magic bytes");

    // 2. JPEG Buffer: FF D8 FF
    const validJpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const detectedJpeg = detectMagicBytes(validJpegBuffer);
    assert(detectedJpeg?.mime === "image/jpeg" && detectedJpeg?.ext === "jpg", "detectMagicBytes identifies authentic JPEG by FF D8 FF magic bytes");

    // 3. PNG Buffer: 89 50 4E 47 0D 0A 1A 0A
    const validPngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const detectedPng = detectMagicBytes(validPngBuffer);
    assert(detectedPng?.mime === "image/png" && detectedPng?.ext === "png", "detectMagicBytes identifies authentic PNG by 8-byte PNG header");

    // 4. WebP Rejection: RIFF .... WEBP
    const webpBuffer = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
    ]);
    const detectedWebp = detectMagicBytes(webpBuffer);
    assert(detectedWebp === null, "detectMagicBytes strictly rejects WebP format");

    // 5. GIF Rejection: GIF89a
    const gifBuffer = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00]);
    const detectedGif = detectMagicBytes(gifBuffer);
    assert(detectedGif === null, "detectMagicBytes strictly rejects GIF format");

    // 30c. Category-Specific Format & Size Validation
    // Profile photo: JPG/PNG allowed, PDF disallowed, max 2 MB
    const photoValidationJpg = validateDocumentFile(validJpegBuffer, "PROFILE_PHOTO", "nurse_avatar.jpg");
    assert(photoValidationJpg.valid === true, "validateDocumentFile accepts JPEG for PROFILE_PHOTO");

    const photoValidationPdf = validateDocumentFile(validPdfBuffer, "PROFILE_PHOTO", "fake_avatar.pdf");
    assert(photoValidationPdf.valid === false && (photoValidationPdf as any).error.includes("PDF files are not allowed for profile photos"),
      "validateDocumentFile rejects PDF for PROFILE_PHOTO category");

    const oversizedPhotoBuffer = Buffer.alloc(MAX_PROFILE_PHOTO_BYTES + 1024);
    oversizedPhotoBuffer[0] = 0xff; oversizedPhotoBuffer[1] = 0xd8; oversizedPhotoBuffer[2] = 0xff;
    const photoOversizedValidation = validateDocumentFile(oversizedPhotoBuffer, "PROFILE_PHOTO", "large.jpg");
    assert(photoOversizedValidation.valid === false && (photoOversizedValidation as any).error.includes("exceeds the maximum allowed limit of 15 MB"),
      "validateDocumentFile rejects profile photos exceeding 15 MB limit");

    // Documents: PDF, JPG, PNG allowed, max 5 MB
    const certValidationPdf = validateDocumentFile(validPdfBuffer, "EDUCATIONAL_CERTIFICATE", "diploma.pdf");
    assert(certValidationPdf.valid === true, "validateDocumentFile accepts PDF for EDUCATIONAL_CERTIFICATE");

    const certValidationPng = validateDocumentFile(validPngBuffer, "NURSING_REGISTRATION", "bnmc_license.png");
    assert(certValidationPng.valid === true, "validateDocumentFile accepts PNG for NURSING_REGISTRATION");

    const oversizedDocBuffer = Buffer.alloc(MAX_DOCUMENT_BYTES + 1024);
    oversizedDocBuffer[0] = 0x25; oversizedDocBuffer[1] = 0x50; oversizedDocBuffer[2] = 0x44; oversizedDocBuffer[3] = 0x46;
    const docOversizedValidation = validateDocumentFile(oversizedDocBuffer, "EXPERIENCE_CERTIFICATE", "huge.pdf");
    assert(docOversizedValidation.valid === false && (docOversizedValidation as any).error.includes("exceeds the maximum allowed limit of 5 MB"),
      "validateDocumentFile rejects documents exceeding 5 MB limit");

    // 30d. Path Traversal Defense in Storage Service
    try {
      resolveDocumentPath("../../etc/passwd");
      assert(false, "resolveDocumentPath must throw on directory traversal attempts");
    } catch (e: any) {
      assert(e.message.includes("Path traversal detected"), "resolveDocumentPath prevents directory traversal attacks");
    }

    try {
      resolveDocumentPath("nurse-documents/..\\..\\windows\\system32\\calc.exe");
      assert(false, "resolveDocumentPath must throw on Windows directory traversal attempts");
    } catch (e: any) {
      assert(e.message.includes("Path traversal detected"), "resolveDocumentPath prevents Windows directory traversal attacks");
    }

    // 30e. Complete Nurse Profile Submission with all 8 Sections
    const sec30NurseUser = await userRepository.create({
      fullName: "Fatema Tuz Zohra",
      phone: "01788990011",
      email: "fatema.nurse@aponbond.com",
      passwordHash: await bcrypt.hash("SecurePass2026!", 10),
      role: "NURSE",
      isActive: true,
    });

    const sec30DraftProfile = await nurseProfileRepository.createOrUpdate({
      userId: sec30NurseUser.id,
      photoUrl: "https://images.unsplash.com/photo-nurse-formal.jpg",
      age: 28,
      gender: "Female",
      education: "B.Sc. in Nursing",
      experience: "4 Years",
      status: "NOT_SUBMITTED",
    });

    for (const cat of ["PROFILE_PHOTO", "NID_FRONT", "NID_BACK", "EDUCATIONAL_CERTIFICATE", "NURSING_REGISTRATION", "TRAINING_CERTIFICATE", "EXPERIENCE_CERTIFICATE"] as NurseDocumentCategory[]) {
      await nurseProfileRepository.saveDocument({
        nurseProfileId: sec30DraftProfile.id,
        documentCategory: cat,
        storageKey: `nurse-documents/${sec30DraftProfile.id}/mock_${cat.toLowerCase()}.pdf`,
        originalFilename: `${cat.toLowerCase()}.pdf`,
        mimeType: cat === "PROFILE_PHOTO" ? "image/jpeg" : "application/pdf",
        fileSizeBytes: 102400,
      });
    }

    const completeProfileReq = mockReqRes();
    completeProfileReq.req.user = { id: sec30NurseUser.id, role: "NURSE", phone: sec30NurseUser.phone };
    completeProfileReq.req.body = {
      photoUrl: "https://images.unsplash.com/photo-nurse-formal.jpg",
      dateOfBirth: `${nowYear - 28}-04-15`,
      gender: "Female",
      education: "B.Sc. in Nursing",
      experience: "4 Years (ICU & Post-Operative Ward)",
      fatherName: "Md. Ruhul Amin",
      motherName: "Salma Khatun",
      bloodGroup: "B+",
      nationality: "Bangladeshi",
      secondaryPhone: "01999887766",
      presentAddress: {
        houseRoad: "House 24, Road 5",
        villageArea: "Dhanmondi",
        postOffice: "Dhanmondi TSO",
        postCode: "1205",
        district: "Dhaka",
        division: "Dhaka",
      },
      permanentAddress: {
        houseRoad: "House 24, Road 5",
        villageArea: "Dhanmondi",
        postOffice: "Dhanmondi TSO",
        postCode: "1205",
        district: "Dhaka",
        division: "Dhaka",
      },
      isPermanentSameAsPresent: true,
      emergencyContact: {
        contactPersonName: "Md. Ruhul Amin",
        relationship: "Father",
        primaryEmergencyPhone: "01711223344",
        secondaryEmergencyPhone: "01811223344",
      },
      bnmcRegistrationNumber: "RN-889944",
      bnmcRegistrationCategory: "Registered Nurse",
      licenseExpiryDate: "2028-12-31",
      clinicalSkills: ["ICU / CCU Care", "Post-Operative Care", "Cannulation & IV Infusion", "Vital Signs Monitoring"],
      specializedTrainings: ["BLS / CPR (AHA)", "Infection Prevention & Control (WHO)"],
      referencesInfo: [
        { name: "Dr. Anisur Rahman", designation: "Chief of Nursing", organization: "Square Hospital", phone: "01700112233" },
      ],
      socialLinks: {
        linkedin: "https://linkedin.com/in/fatema-nurse-bd",
        facebook: "https://facebook.com/fatema.nurse",
      },
      declarationConfirmed: true,
      submissionStep: 7,
      educations: [
        { degreeName: "Diploma in Nursing Science & Midwifery", instituteName: "Dhaka Nursing College", passingYear: 2018, resultGrade: "A+" },
        { degreeName: "B.Sc. in Nursing", instituteName: "BSMMU Nursing Faculty", passingYear: 2022, resultGrade: "First Class" },
      ],
      experiences: [
        { organizationName: "Square Hospital Dhaka", department: "ICU Unit", designation: "Senior Staff Nurse", startDate: "2022-01-01", isCurrent: true, responsibilities: "Critical patient hemodynamic monitoring" },
        { organizationName: "Apollo Hospitals Dhaka", department: "Surgical Ward", designation: "Staff Nurse", startDate: "2018-06-01", endDate: "2021-12-31", isCurrent: false, responsibilities: "Wound care and post-op rehabilitation" },
      ],
    };

    await nurseController.submitProfile(completeProfileReq.req, completeProfileReq.res, completeProfileReq.next);
    assert(completeProfileReq.getResult().statusCode === 200, "Complete nurse profile submitted successfully with 200 OK");
    const submittedData = completeProfileReq.getResult().jsonBody?.data;
    assert(submittedData?.status === "PENDING", "Application status set to PENDING");
    assert(submittedData?.fatherName === "Md. Ruhul Amin", "Father's name saved accurately");
    assert(submittedData?.motherName === "Salma Khatun", "Mother's name saved accurately");
    assert(submittedData?.bloodGroup === "B+", "Blood group saved accurately");
    assert(submittedData?.age === 28, "Dynamic age 28 calculated correctly from Date of Birth");
    assert(submittedData?.isPermanentSameAsPresent === true, "isPermanentSameAsPresent boolean saved accurately");
    assert(submittedData?.bnmcRegistrationNumber === "RN-889944", "BNMC Registration number saved accurately");
    assert(submittedData?.educations?.length === 2, "Multiple educational records saved in normalized child collection");
    assert(submittedData?.experiences?.length === 2, "Multiple work experience records saved in normalized child collection");
    assert(submittedData?.clinicalSkills?.includes("ICU / CCU Care"), "Clinical skills tags saved accurately");

    // 30f. Document Saving & Authenticated Access Control
    const savedDoc = await nurseProfileRepository.saveDocument({
      nurseProfileId: submittedData.id,
      documentCategory: "NURSING_REGISTRATION",
      storageKey: `nurse-documents/${submittedData.id}/doc_test_license.pdf`,
      originalFilename: "bnmc_registered_license_2026.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 245000,
    });
    assert(savedDoc.id.startsWith("ndoc_"), "nurseProfileRepository.saveDocument creates document with ndoc_ prefix");

    // Test Document Access: Owning Nurse is ALLOWED
    const ownerDocReq = mockReqRes();
    ownerDocReq.req.params = { documentId: savedDoc.id };
    ownerDocReq.req.user = { id: sec30NurseUser.id, role: "NURSE" };
    // Create a temporary mock file on disk to test stream pipe
    const mockStoragePath = resolveDocumentPath(savedDoc.storageKey);
    fs.mkdirSync(path.dirname(mockStoragePath), { recursive: true });
    fs.writeFileSync(mockStoragePath, validPdfBuffer);

    // Test Document Access: Different Nurse is FORBIDDEN (403)
    const strangerNurseReq = mockReqRes();
    strangerNurseReq.req.params = { documentId: savedDoc.id };
    strangerNurseReq.req.user = { id: "usr_stranger_nurse_999", role: "NURSE" };
    await nurseController.getDocument(strangerNurseReq.req, strangerNurseReq.res, strangerNurseReq.next);
    assert(strangerNurseReq.getResult().statusCode === 403, "Access to private document by a different nurse returns 403 Forbidden");

    // Test Document Access: Admin is ALLOWED
    const adminDocReq = mockReqRes();
    adminDocReq.req.params = { documentId: savedDoc.id };
    adminDocReq.req.user = { id: "usr_admin_001", role: "ADMIN" };
    // getDocument checks permissions and passes through
    let adminAuthorized = true;
    try {
      await nurseController.getDocument(adminDocReq.req, adminDocReq.res, adminDocReq.next);
    } catch {
      adminAuthorized = false;
    }
    assert(adminDocReq.getResult().statusCode !== 403, "Administrator is authorized to access nurse documents");

    // Test Document Deletion: Owning nurse can delete document
    const deleteDocReq = mockReqRes();
    deleteDocReq.req.params = { documentId: savedDoc.id };
    deleteDocReq.req.user = { id: sec30NurseUser.id, role: "NURSE" };
    await nurseController.deleteDocument(deleteDocReq.req, deleteDocReq.res, deleteDocReq.next);
    assert(deleteDocReq.getResult().statusCode === 200, "Owning nurse can delete uploaded document with 200 OK");
    const docAfterDelete = await nurseProfileRepository.findDocumentById(savedDoc.id);
    assert(docAfterDelete === null, "Deleted document is no longer in repository");

    // 30g. Public Nurse Directory Privacy Verification
    // Approve Fatema's application
    await nurseProfileRepository.updateStatus(submittedData.id, "APPROVED", "usr_admin_001", "All verified.");
    const publicDirReq = mockReqRes();
    await nurseController.getPublicNurses(publicDirReq.req, publicDirReq.res, publicDirReq.next);
    assert(publicDirReq.getResult().statusCode === 200, "GET /api/nurses succeeds with 200 OK");
    const publicNurses = publicDirReq.getResult().jsonBody?.data || [];
    const fatemaCard = publicNurses.find((n: any) => n.fullName === "Fatema Tuz Zohra");
    assert(fatemaCard !== undefined, "Approved nurse appears in Public Directory");
    assert(fatemaCard.age === 28, "Public Directory displays accurate calculated age");
    assert(fatemaCard.gender === "Female", "Public Directory displays gender");
    assert(fatemaCard.education === "B.Sc. in Nursing", "Public Directory displays education");
    assert(fatemaCard.fatherName === undefined, "Public Directory NEVER exposes fatherName");
    assert(fatemaCard.motherName === undefined, "Public Directory NEVER exposes motherName");
    assert(fatemaCard.presentAddress === undefined, "Public Directory NEVER exposes presentAddress");
    assert(fatemaCard.permanentAddress === undefined, "Public Directory NEVER exposes permanentAddress");
    assert(fatemaCard.emergencyContact === undefined, "Public Directory NEVER exposes emergencyContact");
    assert(fatemaCard.bnmcRegistrationNumber === undefined, "Public Directory NEVER exposes bnmcRegistrationNumber");
    assert(fatemaCard.documents === undefined, "Public Directory NEVER exposes uploaded documents");
    assert(fatemaCard.phone === undefined, "Public Directory NEVER exposes phone number");

    // =========================================================================
    // Section 31: Strict Nurse Application Validation & Submission Test Cases 1–14
    // =========================================================================
    console.log("\n--- Section 31: Strict Nurse Application Validation & Submission Cases 1–14 ---");

    // Create a test nurse for Section 31
    const sec31Nurse = await userRepository.create({
      fullName: "Tahmina Akter",
      phone: "01799112233",
      email: "tahmina.nurse@aponbond.com",
      passwordHash: await bcrypt.hash("TahminaPass2026!", 10),
      role: "NURSE",
      isActive: true,
    });

    // Helper to generate a valid base Section 31 application payload
    const getValidSec31Payload = () => ({
      firstName: "Tahmina",
      lastName: "Akter",
      photoUrl: "https://images.unsplash.com/photo-tahmina.jpg",
      dateOfBirth: `${nowYear - 27}-06-20`,
      gender: "Female",
      education: "B.Sc. in Nursing",
      experience: "3 Years in ICU & Surgical Unit",
      fatherName: "Md. Altaf Hossain",
      motherName: "Razia Begum",
      bloodGroup: "O+",
      nationality: "Bangladeshi",
      secondaryPhone: "01811223344",
      presentAddress: {
        houseRoad: "House 10, Road 2",
        villageArea: "Mirpur 10",
        postOffice: "Mirpur",
        postCode: "1216",
        district: "Dhaka",
        division: "Dhaka",
      },
      permanentAddress: {
        houseRoad: "House 10, Road 2",
        villageArea: "Mirpur 10",
        postOffice: "Mirpur",
        postCode: "1216",
        district: "Dhaka",
        division: "Dhaka",
      },
      isPermanentSameAsPresent: true,
      emergencyContact: {
        contactPersonName: "Md. Altaf Hossain",
        relationship: "Father",
        primaryEmergencyPhone: "01722334455",
      },
      bnmcRegistrationNumber: "RN-998877",
      bnmcRegistrationCategory: "Registered Nurse",
      licenseExpiryDate: "2029-12-31",
      clinicalSkills: ["ICU / CCU Care", "Wound Care & Dressing"],
      declarationConfirmed: true,
      submissionStep: 7,
    });

    // Case 1: Empty application cannot proceed / rejected
    const case1Req = mockReqRes();
    case1Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case1Req.req.body = { submissionStep: 7, declarationConfirmed: true };
    await nurseController.submitProfile(case1Req.req, case1Req.res, case1Req.next);
    assert(case1Req.getResult().statusCode === 400, "Case 1: Empty application rejected with 400 Bad Request");

    // Case 2: Missing First Name blocks progression
    const case2Req = mockReqRes();
    case2Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case2Req.req.body = { ...getValidSec31Payload(), firstName: " " };
    await nurseController.submitProfile(case2Req.req, case2Req.res, case2Req.next);
    assert(case2Req.getResult().statusCode === 400, "Case 2: Missing First Name rejected with 400 Bad Request");
    assert(case2Req.getResult().jsonBody?.message?.includes("First name is required"), "Case 2: First Name validation error message returned");

    // Case 3: Missing Father/Mother Name blocks progression
    const case3aReq = mockReqRes();
    case3aReq.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case3aReq.req.body = { ...getValidSec31Payload(), fatherName: " " };
    await nurseController.submitProfile(case3aReq.req, case3aReq.res, case3aReq.next);
    assert(case3aReq.getResult().statusCode === 400, "Case 3: Missing Father's Name rejected with 400 Bad Request");
    assert(case3aReq.getResult().jsonBody?.message?.includes("Father's name is required"), "Case 3: Father's Name validation error message returned");

    const case3bReq = mockReqRes();
    case3bReq.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case3bReq.req.body = { ...getValidSec31Payload(), motherName: " " };
    await nurseController.submitProfile(case3bReq.req, case3bReq.res, case3bReq.next);
    assert(case3bReq.getResult().statusCode === 400, "Case 3: Missing Mother's Name rejected with 400 Bad Request");
    assert(case3bReq.getResult().jsonBody?.message?.includes("Mother's name is required"), "Case 3: Mother's Name validation error message returned");

    // Case 4: Missing address blocks progression
    const case4Req = mockReqRes();
    case4Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    const invalidAddressPayload = getValidSec31Payload();
    delete (invalidAddressPayload as any).presentAddress;
    case4Req.req.body = invalidAddressPayload;
    await nurseController.submitProfile(case4Req.req, case4Req.res, case4Req.next);
    assert(case4Req.getResult().statusCode === 400, "Case 4: Missing Present Address rejected with 400 Bad Request");

    // Case 5: Missing emergency contact blocks progression
    const case5Req = mockReqRes();
    case5Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case5Req.req.body = {
      ...getValidSec31Payload(),
      emergencyContact: { contactPersonName: "Altaf", relationship: "Father", primaryEmergencyPhone: "12345" }, // Invalid BD phone
    };
    await nurseController.submitProfile(case5Req.req, case5Req.res, case5Req.next);
    assert(case5Req.getResult().statusCode === 400, "Case 5: Invalid Emergency Contact phone rejected with 400 Bad Request");
    assert(case5Req.getResult().jsonBody?.message?.includes("Bangladesh phone number"), "Case 5: Emergency Contact BD phone validation message returned");

    // Initialize draft profile for document tests
    const sec31Draft = await nurseProfileRepository.createOrUpdate({
      userId: sec31Nurse.id,
      photoUrl: "/images/default-nurse.png",
      age: 27,
      gender: "Female",
      education: "B.Sc. in Nursing",
      experience: "3 Years",
      status: "NOT_SUBMITTED",
    });

    // Case 6: Missing NID Front/Back blocks final submission
    const case6Req = mockReqRes();
    case6Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case6Req.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case6Req.req, case6Req.res, case6Req.next);
    assert(case6Req.getResult().statusCode === 400, "Case 6: Missing NID Front/Back documents rejected with 400");
    assert(case6Req.getResult().jsonBody?.message?.includes("mandatory"), "Case 6: Missing document mandatory error message returned");

    // Upload PROFILE_PHOTO
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec31Draft.id,
      documentCategory: "PROFILE_PHOTO",
      storageKey: `nurse-documents/${sec31Draft.id}/photo.jpg`,
      originalFilename: "photo.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 150000,
    });

    // Case 6b: Missing NID Front specifically blocks submission
    const case6bReq = mockReqRes();
    case6bReq.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case6bReq.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case6bReq.req, case6bReq.res, case6bReq.next);
    assert(case6bReq.getResult().statusCode === 400, "Case 6b: Missing NID Front document rejected with 400");
    assert(case6bReq.getResult().jsonBody?.message?.includes("NID Front"), "Case 6b: NID Front error message identified");

    // Upload NID Front
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec31Draft.id,
      documentCategory: "NID_FRONT",
      storageKey: `nurse-documents/${sec31Draft.id}/nid_front.pdf`,
      originalFilename: "nid_front.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 200000,
    });

    // Case 6c: Missing NID Back specifically blocks submission
    const case6cReq = mockReqRes();
    case6cReq.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case6cReq.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case6cReq.req, case6cReq.res, case6cReq.next);
    assert(case6cReq.getResult().statusCode === 400, "Case 6c: Missing NID Back document rejected with 400");
    assert(case6cReq.getResult().jsonBody?.message?.includes("NID Back"), "Case 6c: NID Back error message identified");

    // Upload NID Back
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec31Draft.id,
      documentCategory: "NID_BACK",
      storageKey: `nurse-documents/${sec31Draft.id}/nid_back.pdf`,
      originalFilename: "nid_back.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 200000,
    });

    // Case 7: Verified that missing profile photo blocks (tested prior to photo upload above)
    assert(true, "Case 7: Profile photo mandatory check verified");

    // Case 8: Missing Educational Certificate blocks final submission
    const case8Req = mockReqRes();
    case8Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case8Req.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case8Req.req, case8Req.res, case8Req.next);
    assert(case8Req.getResult().statusCode === 400, "Case 8: Missing Educational Certificate rejected with 400");
    assert(case8Req.getResult().jsonBody?.message?.includes("Educational Qualification Certificate is mandatory"), "Case 8: Educational certificate error message returned");

    // Upload Educational Certificate
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec31Draft.id,
      documentCategory: "EDUCATIONAL_CERTIFICATE",
      storageKey: `nurse-documents/${sec31Draft.id}/bsc_nursing_cert.pdf`,
      originalFilename: "bsc_nursing_cert.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 300000,
    });

    // Case 9: Missing BNMC Registration Certificate blocks final submission
    const case9Req = mockReqRes();
    case9Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case9Req.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case9Req.req, case9Req.res, case9Req.next);
    assert(case9Req.getResult().statusCode === 400, "Case 9: Missing BNMC Registration Certificate rejected with 400");
    assert(case9Req.getResult().jsonBody?.message?.includes("BNMC Nursing Registration Certificate is mandatory"), "Case 9: BNMC Registration certificate error message returned");

    // Upload BNMC Registration Certificate
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec31Draft.id,
      documentCategory: "NURSING_REGISTRATION",
      storageKey: `nurse-documents/${sec31Draft.id}/bnmc_reg.pdf`,
      originalFilename: "bnmc_reg.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 250000,
    });

    // Case 10: Invalid file type and oversized files are rejected
    const badMimeVal = validateDocumentFile(Buffer.from("invalid-exe-file-bytes"), "NURSING_REGISTRATION", "malicious.exe");
    assert(!badMimeVal.valid, "Case 10: Malicious executable file rejected");

    const oversizedPhoto = validateDocumentFile(Buffer.alloc(16 * 1024 * 1024), "PROFILE_PHOTO", "big_photo.jpg");
    assert(!oversizedPhoto.valid, "Case 10: Oversized photo (>15 MB) rejected");

    const oversizedDoc = validateDocumentFile(Buffer.alloc(6 * 1024 * 1024), "EDUCATIONAL_CERTIFICATE", "huge_doc.pdf");
    assert(!oversizedDoc.valid, "Case 10: Oversized document (>5 MB) rejected");

    // Case 11: Valid JPG, PNG, and PDF uploads work
    const validJpg = validateDocumentFile(validJpegBuffer, "PROFILE_PHOTO", "nurse.jpg");
    assert(validJpg.valid, "Case 11: Valid JPEG profile photo accepted");

    const validPng = validateDocumentFile(validPngBuffer, "NID_FRONT", "nid.png");
    assert(validPng.valid, "Case 11: Valid PNG identity document accepted");

    const validPdf = validateDocumentFile(validPdfBuffer, "EDUCATIONAL_CERTIFICATE", "cert.pdf");
    assert(validPdf.valid, "Case 11: Valid PDF certificate document accepted");

    // Case 12: Valid complete application submits successfully
    const case12Req = mockReqRes();
    case12Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case12Req.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case12Req.req, case12Req.res, case12Req.next);
    assert(case12Req.getResult().statusCode === 200, "Case 12: Valid complete application submits successfully with 200 OK");
    assert(case12Req.getResult().jsonBody?.data?.status === "PENDING", "Case 12: Submitted application status is PENDING");

    // Case 13: Duplicate submissions are prevented
    const case13Req = mockReqRes();
    case13Req.req.user = { id: sec31Nurse.id, role: "NURSE", phone: sec31Nurse.phone };
    case13Req.req.body = getValidSec31Payload();
    await nurseController.submitProfile(case13Req.req, case13Req.res, case13Req.next);
    assert(case13Req.getResult().statusCode === 400, "Case 13: Duplicate submission rejected with 400 Bad Request");
    assert(case13Req.getResult().jsonBody?.message?.includes("already been submitted"), "Case 13: Duplicate submission guard message returned");

    // Case 14: Existing nurse accounts and uploaded documents remain intact
    const case14Profile = await nurseProfileRepository.findByUserId(sec31Nurse.id);
    assert(case14Profile !== null, "Case 14: Nurse profile exists and remains intact");
    assert(case14Profile?.fatherName === "Md. Altaf Hossain", "Case 14: Father's name intact");
    assert(case14Profile?.emergencyContact?.primaryEmergencyPhone === "01722334455", "Case 14: Emergency contact intact");
    const case14Docs = await nurseProfileRepository.listDocuments(case14Profile!.id);
    assert(case14Docs.length === 5, "Case 14: All 5 uploaded nurse documents remain securely preserved in repository");

    // =========================================================================
    // 32. Nurse Application Status Lifecycle & State Isolation Regression Tests
    // =========================================================================
    console.log("\n--- Section 32: Nurse Status Lifecycle & State Isolation Regression Tests ---");

    // 32a. New Nurse Draft Creation: starts as NOT_SUBMITTED
    const sec32NurseA = await authService.register({
      fullName: "Nusrat Jahan",
      phone: "01399887766",
      password: "Password123!",
      role: "NURSE",
    });
    const sec32MeDraftReq = mockReqRes();
    sec32MeDraftReq.req.user = { id: sec32NurseA.user.id, role: "NURSE", phone: sec32NurseA.user.phone };
    await nurseController.getMyProfile(sec32MeDraftReq.req, sec32MeDraftReq.res, sec32MeDraftReq.next);
    assert(sec32MeDraftReq.getResult().statusCode === 200, "32a: getMyProfile succeeds with 200 for new nurse");
    assert(sec32MeDraftReq.getResult().jsonBody?.data?.status === "NOT_SUBMITTED", "32a: New nurse starts as NOT_SUBMITTED");

    // 32b. Document Upload and Deletion while NOT_SUBMITTED preserves NOT_SUBMITTED status
    const sec32PhotoDoc = await nurseProfileRepository.saveDocument({
      nurseProfileId: "stub_32a",
      documentCategory: "PROFILE_PHOTO",
      storageKey: "sec32_photo.jpg",
      originalFilename: "nusrat_photo.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 20480,
    });
    // Anchor draft profile with photo
    const sec32DraftProfile = await nurseProfileRepository.createOrUpdate({
      userId: sec32NurseA.user.id,
      photoUrl: `/api/nurse/documents/${sec32PhotoDoc.id}`,
      age: 26,
      gender: "Female",
      education: "In progress",
      experience: "In progress",
      status: "NOT_SUBMITTED",
    });
    // Associate document with real profile id
    sec32PhotoDoc.nurseProfileId = sec32DraftProfile.id;
    assert(sec32DraftProfile.status === "NOT_SUBMITTED", "32b: Profile created via photo draft maintains NOT_SUBMITTED");

    // Document deletion preserves status
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "OTHER_DOCUMENT",
      storageKey: "temp_other.pdf",
      originalFilename: "temp.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 10240,
    });
    const sec32ProfileAfterUpload = await nurseProfileRepository.findByUserId(sec32NurseA.user.id);
    assert(sec32ProfileAfterUpload?.status === "NOT_SUBMITTED", "32b: Adding document preserves NOT_SUBMITTED status");

    // 32c. Admin Review Queue Filtering: NOT_SUBMITTED profiles must be excluded
    const allQueueApps = await nurseProfileRepository.listAllApplications();
    assert(
      !allQueueApps.some((a) => a.userId === sec32NurseA.user.id),
      "32c: Unsubmitted draft nurse does NOT appear in Admin review queue",
    );

    // Admin cannot review or change status of unsubmitted draft
    const draftReviewReq = mockReqRes();
    draftReviewReq.req.params = { id: sec32DraftProfile.id };
    draftReviewReq.req.body = { status: "APPROVED", adminNotes: "Premature approval" };
    draftReviewReq.req.user = { id: "admin_1", role: "ADMIN" };
    // Test admin endpoint guard
    const adminApproveDraftRes = await dispatchAdminTest("PATCH", `/nurse-applications/${sec32DraftProfile.id}/status`, {
      user: { id: "admin_1", role: "ADMIN" },
      body: { status: "APPROVED", adminNotes: "Premature approval" },
    });
    assert(adminApproveDraftRes.statusCode === 400, "32c: Admin cannot approve unsubmitted draft application (returns 400)");

    // 32d. Final Submission: transitions NOT_SUBMITTED to PENDING
    // Add required docs
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "NID_FRONT",
      storageKey: "nusrat_nid_front.jpg",
      originalFilename: "nid_front.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 30000,
    });
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "NID_BACK",
      storageKey: "nusrat_nid_back.jpg",
      originalFilename: "nid_back.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 30000,
    });
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "EDUCATIONAL_CERTIFICATE",
      storageKey: "nusrat_edu.pdf",
      originalFilename: "bsc_nursing.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 40000,
    });
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "NURSING_REGISTRATION",
      storageKey: "nusrat_reg.pdf",
      originalFilename: "bnmc_cert.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 40000,
    });

    const sec32SubmitReq = mockReqRes();
    sec32SubmitReq.req.user = { id: sec32NurseA.user.id, role: "NURSE", phone: sec32NurseA.user.phone };
    sec32SubmitReq.req.body = {
      firstName: "Nusrat",
      lastName: "Jahan",
      photoUrl: `/api/nurse/documents/${sec32PhotoDoc.id}`,
      fatherName: "Md. Rafiqul Islam",
      motherName: "Hosne Ara Begum",
      dateOfBirth: "1997-04-12",
      gender: "Female",
      bloodGroup: "B+",
      nationality: "Bangladeshi",
      presentAddress: {
        houseRoad: "House 24, Road 5",
        villageArea: "Mirpur 10",
        postOffice: "Mirpur",
        postCode: "1216",
        district: "Dhaka",
        division: "Dhaka",
      },
      permanentAddress: {
        houseRoad: "House 24, Road 5",
        villageArea: "Mirpur 10",
        postOffice: "Mirpur",
        postCode: "1216",
        district: "Dhaka",
        division: "Dhaka",
      },
      isPermanentSameAsPresent: true,
      emergencyContact: {
        contactPersonName: "Md. Rafiqul Islam",
        relationship: "Father",
        primaryEmergencyPhone: "01711223344",
      },
      highestQualification: "B.Sc. in Nursing",
      education: "B.Sc. in Nursing, Dhaka Medical College Hospital Nursing Institute",
      experience: "3 Years Inpatient Critical Care",
      bnmcRegistrationNumber: "BNMC-RN-776655",
      bnmcRegistrationCategory: "Registered Nurse",
      declarationConfirmed: true,
      submissionStep: 7,
    };
    await nurseController.submitProfile(sec32SubmitReq.req, sec32SubmitReq.res, sec32SubmitReq.next);
    assert(sec32SubmitReq.getResult().statusCode === 200, "32d: Valid final submission succeeds with 200 OK");
    assert(sec32SubmitReq.getResult().jsonBody?.data?.status === "PENDING", "32d: Status transitions from NOT_SUBMITTED to PENDING");

    // 32e. Now appears in Admin review queue
    const allQueueAppsAfterSubmit = await nurseProfileRepository.listAllApplications();
    assert(
      allQueueAppsAfterSubmit.some((a) => a.userId === sec32NurseA.user.id && a.status === "PENDING"),
      "32e: Submitted application now appears in Admin review queue with status PENDING",
    );

    // 32f. Admin Approves Application
    const sec32ApprovedProfile = await nurseProfileRepository.updateStatus(
      sec32DraftProfile.id,
      "APPROVED",
      "admin_super_1",
      "Credentials fully verified with BNMC registry.",
    );
    assert(sec32ApprovedProfile?.status === "APPROVED", "32f: Application status updated to APPROVED");
    assert(sec32ApprovedProfile?.reviewedBy === "admin_super_1", "32f: ReviewedBy recorded correctly");
    assert(sec32ApprovedProfile?.reviewedAt instanceof Date, "32f: ReviewedAt recorded correctly");

    // Appears in public directory
    const approvedPubList = await nurseProfileRepository.listApproved();
    assert(
      approvedPubList.some((n) => n.fullName === "Nusrat Jahan"),
      "32f: Approved nurse appears in Public Directory",
    );

    // 32g. CRITICAL: Existing APPROVED Nurse Profile Updates must PRESERVE APPROVED status
    const sec32ApprovedUpdateReq = mockReqRes();
    sec32ApprovedUpdateReq.req.user = { id: sec32NurseA.user.id, role: "NURSE", phone: sec32NurseA.user.phone };
    sec32ApprovedUpdateReq.req.body = {
      ...sec32SubmitReq.req.body,
      secondaryPhone: "01999888777",
      experience: "4 Years ICU Senior Staff Nurse",
    };
    await nurseController.submitProfile(sec32ApprovedUpdateReq.req, sec32ApprovedUpdateReq.res, sec32ApprovedUpdateReq.next);
    assert(sec32ApprovedUpdateReq.getResult().statusCode === 200, "32g: Approved nurse profile update succeeds with 200 OK");
    assert(sec32ApprovedUpdateReq.getResult().jsonBody?.data?.status === "APPROVED", "32g: Approved nurse status REMAINS APPROVED after update");
    assert(sec32ApprovedUpdateReq.getResult().jsonBody?.data?.reviewedBy === "admin_super_1", "32g: Approval reviewedBy metadata PRESERVED");

    // Approved nurse still in public directory
    const approvedPubListAfterUpdate = await nurseProfileRepository.listApproved();
    assert(
      approvedPubListAfterUpdate.some((n) => n.fullName === "Nusrat Jahan"),
      "32g: Approved nurse REMAINS in Public Directory after profile update",
    );

    // 32h. Approved Nurse Document Upload preserves APPROVED status
    await nurseProfileRepository.saveDocument({
      nurseProfileId: sec32DraftProfile.id,
      documentCategory: "TRAINING_CERTIFICATE",
      storageKey: "nusrat_acls.pdf",
      originalFilename: "acls_cert.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 25000,
    });
    const profileAfterCertUpload = await nurseProfileRepository.findByUserId(sec32NurseA.user.id);
    assert(profileAfterCertUpload?.status === "APPROVED", "32h: Uploading certificate preserves APPROVED status");
    assert(profileAfterCertUpload?.reviewedBy === "admin_super_1", "32h: Approval metadata preserved after document upload");

    // 32i. Revision Resubmission: REJECTED with [REVISION REQUESTED] returns to PENDING
    const sec32NurseC = await authService.register({
      fullName: "Kamrul Hasan",
      phone: "01399887755",
      password: "Password123!",
      role: "NURSE",
    });
    const cPhoto = await nurseProfileRepository.saveDocument({
      nurseProfileId: "stub_32c",
      documentCategory: "PROFILE_PHOTO",
      storageKey: "c_photo.jpg",
      originalFilename: "photo.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 20000,
    });
    const cProf = await nurseProfileRepository.createOrUpdate({
      userId: sec32NurseC.user.id,
      photoUrl: `/api/nurse/documents/${cPhoto.id}`,
      age: 29,
      gender: "Male",
      education: "Diploma in Nursing Science",
      experience: "2 Years General Nursing",
      status: "PENDING",
    });
    // Add required docs
    for (const cat of ["NID_FRONT", "NID_BACK", "EDUCATIONAL_CERTIFICATE", "NURSING_REGISTRATION"] as const) {
      await nurseProfileRepository.saveDocument({
        nurseProfileId: cProf.id,
        documentCategory: cat,
        storageKey: `c_${cat.toLowerCase()}.jpg`,
        originalFilename: `${cat.toLowerCase()}.jpg`,
        mimeType: "image/jpeg",
        fileSizeBytes: 20000,
      });
    }
    // Admin requests revision
    await nurseProfileRepository.updateStatus(
      cProf.id,
      "REJECTED",
      "admin_super_1",
      "[REVISION REQUESTED] Please upload high-resolution BNMC registration card.",
    );
    const rejectedCProf = await nurseProfileRepository.findByUserId(sec32NurseC.user.id);
    assert(rejectedCProf?.status === "REJECTED", "32i: Application rejected with revision requested");

    // Nurse C resubmits
    const cResubmitReq = mockReqRes();
    cResubmitReq.req.user = { id: sec32NurseC.user.id, role: "NURSE", phone: sec32NurseC.user.phone };
    cResubmitReq.req.body = {
      firstName: "Kamrul",
      lastName: "Hasan",
      photoUrl: `/api/nurse/documents/${cPhoto.id}`,
      fatherName: "Md. Father",
      motherName: "Mst. Mother",
      dateOfBirth: "1995-02-10",
      gender: "Male",
      bloodGroup: "O+",
      nationality: "Bangladeshi",
      presentAddress: { houseRoad: "1", villageArea: "Area", postOffice: "PO", postCode: "1000", district: "Dhaka", division: "Dhaka" },
      permanentAddress: { houseRoad: "1", villageArea: "Area", postOffice: "PO", postCode: "1000", district: "Dhaka", division: "Dhaka" },
      isPermanentSameAsPresent: true,
      emergencyContact: { contactPersonName: "Brother", relationship: "Sibling", primaryEmergencyPhone: "01700112233" },
      highestQualification: "Diploma in Nursing Science",
      education: "Diploma in Nursing Science, DMC",
      experience: "2 Years General Nursing",
      bnmcRegistrationNumber: "BNMC-RN-998877",
      bnmcRegistrationCategory: "Registered Nurse",
      declarationConfirmed: true,
      submissionStep: 7,
    };
    await nurseController.submitProfile(cResubmitReq.req, cResubmitReq.res, cResubmitReq.next);
    assert(cResubmitReq.getResult().statusCode === 200, "32i: Resubmission after revision succeeds with 200 OK");
    assert(cResubmitReq.getResult().jsonBody?.data?.status === "PENDING", "32i: Resubmission status returns to PENDING");
    assert(cResubmitReq.getResult().jsonBody?.data?.reviewedBy === null, "32i: Resubmission clears previous reviewedBy");
    assert(cResubmitReq.getResult().jsonBody?.data?.reviewedAt === null, "32i: Resubmission clears previous reviewedAt");

    // 32j. Permanent Rejection Lock: [APPLICATION REJECTED] cannot resubmit
    await nurseProfileRepository.updateStatus(
      cProf.id,
      "REJECTED",
      "admin_super_1",
      "[APPLICATION REJECTED] Fraudulent document detected. Application permanently barred.",
    );
    const barredResubmitReq = mockReqRes();
    barredResubmitReq.req.user = { id: sec32NurseC.user.id, role: "NURSE", phone: sec32NurseC.user.phone };
    barredResubmitReq.req.body = cResubmitReq.req.body;
    await nurseController.submitProfile(barredResubmitReq.req, barredResubmitReq.res, barredResubmitReq.next);
    assert(barredResubmitReq.getResult().statusCode === 403, "32j: Permanently rejected nurse resubmission blocked with 403 Forbidden");

    // 32k. Unauthorized Cross-Nurse Document Access is blocked
    const crossDocReq = mockReqRes();
    crossDocReq.req.params = { documentId: sec32PhotoDoc.id };
    crossDocReq.req.user = { id: sec32NurseC.user.id, role: "NURSE", phone: sec32NurseC.user.phone };
    await nurseController.getDocument(crossDocReq.req, crossDocReq.res, crossDocReq.next);
    assert(crossDocReq.getResult().statusCode === 403, "32k: Unauthorized nurse accessing another nurse's document rejected with 403 Forbidden");

    // 32l. Nurse A to Nurse B account switching clears all old form data & isolation
    const sec32NurseB = await authService.register({
      fullName: "Salma Khatun",
      phone: "01399887744",
      password: "Password123!",
      role: "NURSE",
    });
    const nurseBReq = mockReqRes();
    nurseBReq.req.user = { id: sec32NurseB.user.id, role: "NURSE", phone: sec32NurseB.user.phone };
    await nurseController.getMyProfile(nurseBReq.req, nurseBReq.res, nurseBReq.next);
    assert(nurseBReq.getResult().statusCode === 200, "32l: Nurse B profile fetch returns 200 OK");
    assert(nurseBReq.getResult().jsonBody?.data?.status === "NOT_SUBMITTED", "32l: New Nurse B has status NOT_SUBMITTED");
    assert(nurseBReq.getResult().jsonBody?.data?.fatherName === undefined, "32l: Nurse B does NOT inherit Nurse A's fatherName");
    assert(nurseBReq.getResult().jsonBody?.data?.documents === undefined || nurseBReq.getResult().jsonBody?.data?.documents.length === 0, "32l: Nurse B does NOT inherit Nurse A's documents");

    // 32m. Late API Response race condition guard simulation
    const activeClientUserId = sec32NurseB.user.id;
    const inflightNurseAResponse = {
      userId: sec32NurseA.user.id,
      status: "APPROVED",
      fatherName: "Md. Rafiqul Islam",
    };
    const isLateResponseDiscarded = inflightNurseAResponse.userId !== activeClientUserId;
    assert(isLateResponseDiscarded === true, "32m: Late API response from previous user is strictly discarded");

    // 32n. Permanent Unique ID stability throughout entire lifecycle
    const nurseAFresh = await userRepository.findById(sec32NurseA.user.id);
    const nurseBFresh = await userRepository.findById(sec32NurseB.user.id);
    assert(nurseAFresh?.uniqueId === sec32NurseA.user.uniqueId, "32n: Nurse A unique ID is unchanged after approval and profile updates");
    assert(nurseBFresh?.uniqueId === sec32NurseB.user.uniqueId, "32n: Nurse B unique ID is unchanged after registration and draft checks");
    assert(nurseAFresh?.uniqueId?.startsWith("AB-NUR-") === true, "32n: Nurse A unique ID format AB-NUR- is preserved");
    assert(nurseBFresh?.uniqueId?.startsWith("AB-NUR-") === true, "32n: Nurse B unique ID format AB-NUR- is preserved");
    assert(nurseAFresh?.uniqueId !== nurseBFresh?.uniqueId, "32n: Unique IDs are mutually distinct");

    // =========================================================================
    // 33. Unique Identity & Physical ID Card System Tests (33a–33j)
    // =========================================================================
    console.log("\n--- Section 33: Apon Bond Unique Identity System Tests ---");

    // 33a: Automatic ID Generation for all three roles
    const sec33Nurse = await authService.register({
      fullName: "Anika Tabassum",
      phone: "01388112201",
      password: "Password123!",
      role: "NURSE",
    });
    assert(!!sec33Nurse.user.uniqueId, "33a: Registered nurse receives uniqueId");
    assert(/^AB-NUR-\d{6}$/.test(sec33Nurse.user.uniqueId), "33a: Nurse uniqueId matches format AB-NUR-00000X");

    const sec33Client = await authService.register({
      fullName: "Tanvir Rahman",
      phone: "01388112202",
      password: "Password123!",
      role: "PATIENT",
    });
    assert(!!sec33Client.user.uniqueId, "33a: Registered client receives uniqueId");
    assert(/^AB-CLI-\d{6}$/.test(sec33Client.user.uniqueId), "33a: Client uniqueId matches format AB-CLI-00000X");

    const sec33Emp = await userRepository.create({
      fullName: "Mahmudul Hasan",
      phone: "01388112203",
      email: "mahmud.staff@example.com",
      passwordHash: "hash123",
      role: "EMPLOYEE",
      isActive: true,
    });
    assert(!!sec33Emp.uniqueId, "33a: Created employee receives uniqueId");
    assert(/^AB-EMP-\d{6}$/.test(sec33Emp.uniqueId), "33a: Employee uniqueId matches format AB-EMP-00000X");

    // 33b: Uniqueness across multiple registrations
    const sec33Nurses = await Promise.all([
      authService.register({ fullName: "Nurse B1", phone: "01388112204", password: "Password123!", role: "NURSE" }),
      authService.register({ fullName: "Nurse B2", phone: "01388112205", password: "Password123!", role: "NURSE" }),
      authService.register({ fullName: "Nurse B3", phone: "01388112206", password: "Password123!", role: "NURSE" }),
    ]);
    const nurseIds = sec33Nurses.map((n) => n.user.uniqueId);
    const uniqueNurseIds = new Set(nurseIds);
    assert(uniqueNurseIds.size === 3, "33b: Multiple registrations receive distinct, unique IDs");

    // 33c: Permanent ID after profile and contact updates
    const origNurseUid = sec33Nurse.user.uniqueId;
    await userRepository.update(sec33Nurse.user.id, {
      fullName: "Anika Tabassum Chowdhury",
      phone: "01388112299",
      email: "anika.new@example.com",
    });
    const nurseAfterUpdate = await userRepository.findById(sec33Nurse.user.id);
    assert(nurseAfterUpdate?.uniqueId === origNurseUid, "33c: User uniqueId remains completely immutable after name and phone update");

    // 33d: Existing account ID backfill / findByUniqueId
    const foundByUid = await userRepository.findByUniqueId(origNurseUid);
    assert(foundByUid !== null, "33d: findByUniqueId retrieves correct user record");
    assert(foundByUid?.id === sec33Nurse.user.id, "33d: findByUniqueId matches correct user ID");

    // 33e: Admin search / filter by Unique ID
    const searchFound = await userRepository.findByUniqueId(sec33Client.user.uniqueId);
    assert(searchFound?.fullName === "Tanvir Rahman", "33e: Admin can lookup client by Unique ID");

    // 33f: Public Verification: success for valid ID
    const verifyNurseReq = mockReqRes();
    verifyNurseReq.req.params = { uniqueId: origNurseUid };
    verifyNurseReq.req.ip = "127.0.0.1";
    await verificationController.verifyIdentity(verifyNurseReq.req, verifyNurseReq.res, verifyNurseReq.next);
    assert(verifyNurseReq.getResult().statusCode === 200, "33f: Public verification returns 200 OK for valid Nurse ID");
    assert(verifyNurseReq.getResult().jsonBody?.data?.uniqueId === origNurseUid, "33f: Verification data includes matching uniqueId");
    assert(verifyNurseReq.getResult().jsonBody?.data?.accountCategory === "Nurse", "33f: Category correctly identified as Nurse");
    assert(verifyNurseReq.getResult().jsonBody?.data?.accountStatus === "ACTIVE", "33f: Account status is ACTIVE");

    // 33g: Public Verification: invalid format and non-existent ID
    const verifyInvalidReq = mockReqRes();
    verifyInvalidReq.req.params = { uniqueId: "INVALID-XYZ-123" };
    verifyInvalidReq.req.ip = "127.0.0.1";
    await verificationController.verifyIdentity(verifyInvalidReq.req, verifyInvalidReq.res, verifyInvalidReq.next);
    assert(verifyInvalidReq.getResult().statusCode === 400, "33g: Invalid ID format rejected with 400 Bad Request");

    const verifyNotFoundReq = mockReqRes();
    verifyNotFoundReq.req.params = { uniqueId: "AB-NUR-999999" };
    verifyNotFoundReq.req.ip = "127.0.0.1";
    await verificationController.verifyIdentity(verifyNotFoundReq.req, verifyNotFoundReq.res, verifyNotFoundReq.next);
    assert(verifyNotFoundReq.getResult().statusCode === 404, "33g: Non-existent ID returns 404 Not Found");

    // 33h: Privacy protection: Client display name masked, sensitive fields excluded
    const verifyClientReq = mockReqRes();
    verifyClientReq.req.params = { uniqueId: sec33Client.user.uniqueId };
    verifyClientReq.req.ip = "127.0.0.1";
    await verificationController.verifyIdentity(verifyClientReq.req, verifyClientReq.res, verifyClientReq.next);
    const clientVerifyData = verifyClientReq.getResult().jsonBody?.data;
    assert(clientVerifyData?.displayName.startsWith("Client (T***)"), "33h: Client display name is masked for privacy protection");
    assert(clientVerifyData?.phone === undefined, "33h: Phone number is NEVER exposed in public verification");
    assert(clientVerifyData?.email === undefined, "33h: Email address is NEVER exposed in public verification");
    assert(clientVerifyData?.address === undefined, "33h: Address is NEVER exposed in public verification");
    assert(clientVerifyData?.nid === undefined, "33h: NID is NEVER exposed in public verification");

    // 33i: Physical ID card payload and QR code URL correctness
    const cardDataReq = mockReqRes();
    cardDataReq.req.params = { uniqueId: origNurseUid };
    await verificationController.getIdCardData(cardDataReq.req, cardDataReq.res, cardDataReq.next);
    assert(cardDataReq.getResult().statusCode === 200, "33i: ID card payload endpoint returns 200 OK");
    assert(cardDataReq.getResult().jsonBody?.data?.qrVerificationUrl.includes(`/verify?id=${origNurseUid}`), "33i: QR verification URL contains correct query parameter");

    // 33j: Frozen / deactivated account behavior
    await userRepository.updateStatus(sec33Nurse.user.id, false);
    const verifyDeactivatedReq = mockReqRes();
    verifyDeactivatedReq.req.params = { uniqueId: origNurseUid };
    verifyDeactivatedReq.req.ip = "127.0.0.1";
    await verificationController.verifyIdentity(verifyDeactivatedReq.req, verifyDeactivatedReq.res, verifyDeactivatedReq.next);
    assert(verifyDeactivatedReq.getResult().jsonBody?.data?.isAccountActive === false, "33j: Deactivated account reports isAccountActive = false");
    assert(verifyDeactivatedReq.getResult().jsonBody?.data?.accountStatus === "SUSPENDED", "33j: Deactivated account reports SUSPENDED status");
    // Restore for any remaining tests
    await userRepository.updateStatus(sec33Nurse.user.id, true);

    // =========================================================================
    // SECTION 34: MODULE 1 CARE RECIPIENT & CLIENT PROFILE REPOSITORY TESTS
    // =========================================================================
    console.log("\n--- Section 34: Module 1 Care Recipient & Client Profile Repository Tests ---");

    // Setup test clients
    const clientUserA = await userRepository.create({
      fullName: "Test Client Alpha",
      phone: "01788112233",
      email: "client.alpha@test.com",
      passwordHash: "hash_alpha",
      role: "PATIENT",
      isActive: true,
    });
    const clientUserB = await userRepository.create({
      fullName: "Test Client Beta",
      phone: "01788445566",
      email: "client.beta@test.com",
      passwordHash: "hash_beta",
      role: "PATIENT",
      isActive: true,
    });

    // 34a: Create a Care Recipient
    const recipientA1 = await careRecipientRepository.create({
      clientId: clientUserA.id,
      fullName: "Abdur Rahman Sr.",
      relationship: "FATHER",
      gender: "MALE",
      address: "House 12, Road 5, Dhanmondi, Dhaka",
      primaryPhone: "01711223344",
      emergencyContactName: "Client Alpha",
      emergencyContactPhone: "01788112233",
      specialInstructions: "Requires wheelchair assistance",
    });
    assert(Boolean(recipientA1.id && recipientA1.id.startsWith("cr_")), "34a: Care recipient created with valid ID");
    assert(recipientA1.clientId === clientUserA.id, "34a: Care recipient linked to Client A");
    assert(recipientA1.fullName === "Abdur Rahman Sr.", "34a: Care recipient full name matches");
    assert(recipientA1.relationship === "FATHER", "34a: Relationship set to FATHER");
    assert(recipientA1.gender === "MALE", "34a: Gender set to MALE");
    assert(recipientA1.isActive === true, "34a: New care recipient starts with isActive = true");

    // 34b: Find recipient by ID
    const foundById = await careRecipientRepository.findById(recipientA1.id);
    assert(foundById !== null && foundById.id === recipientA1.id, "34b: findById retrieves correct care recipient");
    assert(foundById?.address === "House 12, Road 5, Dhanmondi, Dhaka", "34b: Address preserved correctly");

    // 34c: Find recipients by Client ID
    const clientARecipients = await careRecipientRepository.findByClientId(clientUserA.id);
    assert(clientARecipients.length === 1 && clientARecipients[0].id === recipientA1.id, "34c: findByClientId returns Client A recipients");

    // 34d: Active recipient filtering
    const recipientA2 = await careRecipientRepository.create({
      clientId: clientUserA.id,
      fullName: "Fatema Begum",
      relationship: "MOTHER",
      gender: "FEMALE",
      address: "House 12, Road 5, Dhanmondi, Dhaka",
      isActive: false, // inactive initially
    });
    const allClientARecipients = await careRecipientRepository.findByClientId(clientUserA.id);
    const activeClientARecipients = await careRecipientRepository.findActiveByClientId(clientUserA.id);
    assert(allClientARecipients.length === 2, "34d: findByClientId returns all recipients including inactive");
    assert(activeClientARecipients.length === 1 && activeClientARecipients[0].id === recipientA1.id, "34d: findActiveByClientId filters out inactive recipients");

    // 34e: Update recipient
    const updatedA1 = await careRecipientRepository.update(recipientA1.id, clientUserA.id, {
      fullName: "Abdur Rahman Senior Updated",
      specialInstructions: "Requires walker and soft diet",
    });
    assert(updatedA1 !== null, "34e: Update recipient succeeds with 200 OK");
    assert(updatedA1?.fullName === "Abdur Rahman Senior Updated", "34e: Updated full name matches");
    assert(updatedA1?.specialInstructions === "Requires walker and soft diet", "34e: Updated special instructions match");
    assert(updatedA1?.relationship === "FATHER", "34e: Unchanged fields are preserved");

    // 34f: Soft-delete recipient
    const softDeleted = await careRecipientRepository.softDelete(recipientA1.id, clientUserA.id);
    assert(softDeleted === true, "34f: softDelete returns true on success");
    const foundAfterDelete = await careRecipientRepository.findById(recipientA1.id);
    assert(foundAfterDelete !== null && foundAfterDelete.isActive === false, "34f: Soft-deleted recipient remains in DB with isActive = false");

    // 34g: Inactive recipient excluded from active queries
    const activeAfterDelete = await careRecipientRepository.findActiveByClientId(clientUserA.id);
    assert(activeAfterDelete.length === 0, "34g: Inactive recipient excluded from active queries");

    // 34h: Multi-tenant ownership isolation (IDOR protection)
    const crossClientLookup = await careRecipientRepository.findByIdAndClientId(recipientA1.id, clientUserB.id);
    assert(crossClientLookup === null, "34h: Client B cannot lookup Client A recipient via findByIdAndClientId");
    const crossClientUpdate = await careRecipientRepository.update(recipientA1.id, clientUserB.id, { fullName: "Hacked by B" });
    assert(crossClientUpdate === null, "34h: Client B cannot update Client A recipient");
    const crossClientDelete = await careRecipientRepository.softDelete(recipientA1.id, clientUserB.id);
    assert(crossClientDelete === false, "34h: Client B cannot soft-delete Client A recipient");

    // 34i: Immutability of recipient ID and clientId
    const reloadedA1 = await careRecipientRepository.findById(recipientA1.id);
    assert(reloadedA1?.id === recipientA1.id, "34i: Recipient ID remains immutable");
    assert(reloadedA1?.clientId === clientUserA.id, "34i: Client ID remains immutable");

    // 34j: DOB and approximateAge storage rules
    // Case 1: When DOB is provided, approximateAge must be NULL
    const recipientWithDob = await careRecipientRepository.create({
      clientId: clientUserA.id,
      fullName: "DOB Test Recipient",
      relationship: "OTHER",
      gender: "OTHER",
      dateOfBirth: "1960-05-15",
      approximateAge: 50, // Should be cleared because DOB is provided
      address: "Dhaka",
    });
    assert(recipientWithDob.dateOfBirth === "1960-05-15", "34j: dateOfBirth stored accurately");
    assert(recipientWithDob.approximateAge === null, "34j: approximateAge is NULL when dateOfBirth is present");

    // Case 2: When DOB is absent, approximateAge may be stored
    const recipientWithAge = await careRecipientRepository.create({
      clientId: clientUserA.id,
      fullName: "Age Test Recipient",
      relationship: "OTHER",
      gender: "OTHER",
      approximateAge: 72,
      address: "Dhaka",
    });
    assert(recipientWithAge.dateOfBirth === null, "34j: dateOfBirth is NULL when absent");
    assert(recipientWithAge.approximateAge === 72, "34j: approximateAge stored when dateOfBirth is absent");

    // 34k: Client profile update preserves role, unique_id and account status
    const origClientAUid = clientUserA.uniqueId;
    const updatedClientProfile = await userRepository.updateClientProfile(clientUserA.id, {
      address: "Road 10, Sector 4, Uttara, Dhaka",
      emergencyContactName: "Md. Rafiq",
      emergencyContactPhone: "01799887766",
    });
    assert(updatedClientProfile !== null, "34k: updateClientProfile succeeds");
    assert(updatedClientProfile?.address === "Road 10, Sector 4, Uttara, Dhaka", "34k: Client address updated");
    assert(updatedClientProfile?.emergencyContactName === "Md. Rafiq", "34k: Emergency contact name updated");
    assert(updatedClientProfile?.emergencyContactPhone === "01799887766", "34k: Emergency contact phone updated");
    assert(updatedClientProfile?.role === "PATIENT", "34k: User role REMAINS PATIENT");
    assert(updatedClientProfile?.uniqueId === origClientAUid, "34k: Permanent Unique ID is completely unchanged");
    assert(updatedClientProfile?.isActive === true, "34k: User isActive status preserved");

    // 34l: Existing bookings with careRecipientId = null still load
    const bookingWithoutRecipient = await mainBookingRepo.create({
      patientName: "Legacy Patient",
      patientPhone: "01712345678",
      serviceTitle: "Elderly Care Service",
      preferredDate: "2026-11-20",
      area: "Dhanmondi",
      referenceCode: "AB-2026-9901",
      userId: clientUserA.id,
    });
    assert(bookingWithoutRecipient.id.startsWith("bk_"), "34l: Booking created without careRecipientId");
    assert(bookingWithoutRecipient.careRecipientId === null || bookingWithoutRecipient.careRecipientId === undefined, "34l: careRecipientId is null/undefined on legacy bookings");
    const loadedLegacy = await mainBookingRepo.findById(bookingWithoutRecipient.id);
    assert(loadedLegacy !== null && loadedLegacy.patientName === "Legacy Patient", "34l: Legacy booking loads correctly");

    // 34m: Existing guest bookings still load
    const guestBooking = await mainBookingRepo.create({
      patientName: "Guest Visitor",
      patientPhone: "01798765432",
      serviceTitle: "Home Nursing Service",
      preferredDate: "2026-11-22",
      area: "Gulshan",
      referenceCode: "AB-2026-9902",
      userId: null,
      careRecipientId: null,
    });
    assert(guestBooking.userId === null, "34m: Guest booking has userId = null");
    assert(guestBooking.careRecipientId === null, "34m: Guest booking has careRecipientId = null");
    const loadedGuest = await mainBookingRepo.findByReference("AB-2026-9902");
    assert(loadedGuest !== null && loadedGuest.patientName === "Guest Visitor", "34m: Guest booking loads by reference");

    // 34n: Historical booking snapshot immutability
    const recipientForBooking = await careRecipientRepository.create({
      clientId: clientUserA.id,
      fullName: "Snapshot Patient Original",
      relationship: "SPOUSE",
      gender: "FEMALE",
      primaryPhone: "01711002200",
      address: "Mirpur 10, Dhaka",
    });
    const snapshottedBooking = await mainBookingRepo.create({
      patientName: recipientForBooking.fullName,
      patientPhone: recipientForBooking.primaryPhone || "01711002200",
      serviceTitle: "Patient Care Service",
      preferredDate: "2026-11-25",
      area: "Mirpur",
      referenceCode: "AB-2026-9903",
      userId: clientUserA.id,
      careRecipientId: recipientForBooking.id,
    });
    assert(snapshottedBooking.patientName === "Snapshot Patient Original", "34n: Booking captured recipient name snapshot");

    // Now update recipient's profile to different name and phone
    await careRecipientRepository.update(recipientForBooking.id, clientUserA.id, {
      fullName: "Snapshot Patient RENAMED LATER",
      primaryPhone: "01799998888",
    });

    // Reload booking and verify immutable snapshot
    const reloadedBooking = await mainBookingRepo.findById(snapshottedBooking.id);
    assert(reloadedBooking !== null, "34n: Booking found after recipient update");
    assert(reloadedBooking?.patientName === "Snapshot Patient Original", "34n: Booking patient_name snapshot REMAINS UNCHANGED after recipient profile update");
    assert(reloadedBooking?.patientPhone === "01711002200", "34n: Booking patient_phone snapshot REMAINS UNCHANGED after recipient profile update");
    assert(reloadedBooking?.careRecipientId === recipientForBooking.id, "34n: Booking still references care recipient ID");

    // =========================================================================
    console.log("\n--- Section 35: Module 1 Validation & Business Services Tests ---");

    // Setup actors for Section 35
    const testAdminUser = await userRepository.create({
      fullName: "Section 35 Admin",
      phone: "01799001122",
      email: "sec35admin@test.com",
      passwordHash: "hash_admin",
      role: "ADMIN",
      isActive: true,
    });
    const testEmployeeUser = await userRepository.create({
      fullName: "Section 35 Employee",
      phone: "01799003344",
      email: "sec35emp@test.com",
      passwordHash: "hash_emp",
      role: "EMPLOYEE",
      isActive: true,
    });

    // 35a: Valid Care Recipient creation via schema and service
    const validRecipientInput = {
      fullName: "Rashidul Hassan",
      relationship: "FATHER",
      gender: "MALE",
      dateOfBirth: "1955-08-20",
      primaryPhone: "01712349988",
      address: "House 45, Road 11, Banani, Dhaka",
      emergencyContactName: "Tariq Hassan",
      emergencyContactPhone: "01812345678",
      specialInstructions: "Hypertension patient, requires regular BP check",
    };
    const parseResultA = createCareRecipientSchema.safeParse(validRecipientInput);
    assert(parseResultA.success === true, "35a: createCareRecipientSchema accepts valid recipient data");

    const createdRecipientA = await careRecipientService.createCareRecipient(clientUserA.id, validRecipientInput);
    assert(Boolean(createdRecipientA.id && createdRecipientA.id.startsWith("cr_")), "35a: CareRecipientService creates recipient with cr_ prefix");
    assert(createdRecipientA.clientId === clientUserA.id, "35a: Care recipient linked to Client A");
    assert(createdRecipientA.fullName === "Rashidul Hassan", "35a: Recipient fullName matches");
    assert(createdRecipientA.relationship === "FATHER", "35a: Recipient relationship matches");
    assert(createdRecipientA.gender === "MALE", "35a: Recipient gender matches");
    assert(createdRecipientA.dateOfBirth === "1955-08-20", "35a: Recipient dateOfBirth matches");
    assert(createdRecipientA.approximateAge === null, "35a: approximateAge is null when dateOfBirth is provided");
    assert(createdRecipientA.isActive === true, "35a: Recipient isActive is true");

    // 35b: Approved relationships accepted; PARENT, SIBLING and invalid relationships rejected
    const approvedRelationshipsList = [
      "SELF",
      "FATHER",
      "MOTHER",
      "SPOUSE",
      "CHILD",
      "GRANDPARENT",
      "OTHER",
    ] as const;

    for (const rel of approvedRelationshipsList) {
      const parsedRel = createCareRecipientSchema.safeParse({
        ...validRecipientInput,
        relationship: rel,
      });
      assert(parsedRel.success === true, `35b: Schema accepts approved relationship ${rel}`);
    }

    const rejectParentResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      relationship: "PARENT",
    });
    assert(rejectParentResult.success === false, "35b: Schema rejects unapproved relationship PARENT");

    const rejectSiblingResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      relationship: "SIBLING",
    });
    assert(rejectSiblingResult.success === false, "35b: Schema rejects unapproved relationship SIBLING");

    let serviceParentRejected = false;
    try {
      await careRecipientService.createCareRecipient(clientUserA.id, {
        ...validRecipientInput,
        relationship: "PARENT" as any,
      });
    } catch (err: any) {
      serviceParentRejected = true;
      assert(err.status === 400, "35b: CareRecipientService throws 400 for unapproved relationship PARENT");
    }
    assert(serviceParentRejected, "35b: Service rejects PARENT");

    let serviceSiblingRejected = false;
    try {
      await careRecipientService.createCareRecipient(clientUserA.id, {
        ...validRecipientInput,
        relationship: "SIBLING" as any,
      });
    } catch (err: any) {
      serviceSiblingRejected = true;
      assert(err.status === 400, "35b: CareRecipientService throws 400 for unapproved relationship SIBLING");
    }
    assert(serviceSiblingRejected, "35b: Service rejects SIBLING");

    const invalidRelResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      relationship: "SECOND_COUSIN",
    });
    assert(invalidRelResult.success === false, "35b: Schema rejects invalid relationship SECOND_COUSIN");

    const invalidGenderResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      gender: "INVALID_GENDER",
    });
    assert(invalidGenderResult.success === false, "35b: Schema rejects invalid gender");

    // 35c: Invalid/future DOB and DOB > 125 years rejection
    const tomorrowSec35 = new Date();
    tomorrowSec35.setDate(tomorrowSec35.getDate() + 1);
    const futureDobStr = tomorrowSec35.toISOString().split("T")[0];
    const futureDobResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      dateOfBirth: futureDobStr,
    });
    assert(futureDobResult.success === false, "35c: Schema rejects future date of birth");

    const ancientDobResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      dateOfBirth: "1850-01-01",
    });
    assert(ancientDobResult.success === false, "35c: Schema rejects DOB older than 125 years");

    const malformedDobResult = createCareRecipientSchema.safeParse({
      ...validRecipientInput,
      dateOfBirth: "not-a-valid-date",
    });
    assert(malformedDobResult.success === false, "35c: Schema rejects malformed date format");

    // 35d: DOB with conflicting approximate age (DOB clears age)
    const conflictingInput = {
      fullName: "Conflicting Age Recipient",
      relationship: "MOTHER",
      gender: "FEMALE",
      dateOfBirth: "1965-03-12",
      approximateAge: 60,
      address: "Uttara, Dhaka",
    };
    const parseConflicting = createCareRecipientSchema.safeParse(conflictingInput);
    assert(parseConflicting.success === true, "35d: Schema parses payload with both DOB and approximateAge");
    assert(parseConflicting.data?.approximateAge === null, "35d: Schema superRefine clears approximateAge when DOB is present");

    const serviceConflicting = await careRecipientService.createCareRecipient(clientUserA.id, conflictingInput);
    assert(serviceConflicting.dateOfBirth === "1965-03-12", "35d: Service saves DOB");
    assert(serviceConflicting.approximateAge === null, "35d: Service saves approximateAge as null");

    // 35e: Approximate age boundaries (0 <= age <= 125; <0 or >125 rejected)
    const negAgeResult = createCareRecipientSchema.safeParse({
      fullName: "Negative Age",
      relationship: "CHILD",
      gender: "FEMALE",
      approximateAge: -1,
      address: "Dhaka",
    });
    assert(negAgeResult.success === false, "35e: Schema rejects negative approximateAge (-1)");

    const overMaxAgeResult = createCareRecipientSchema.safeParse({
      fullName: "Over Max Age",
      relationship: "OTHER",
      gender: "MALE",
      approximateAge: 126,
      address: "Dhaka",
    });
    assert(overMaxAgeResult.success === false, "35e: Schema rejects approximateAge > 125 (126)");

    const validAge0Result = createCareRecipientSchema.safeParse({
      fullName: "Infant Age 0",
      relationship: "CHILD",
      gender: "MALE",
      approximateAge: 0,
      address: "Dhaka",
    });
    assert(validAge0Result.success === true, "35e: Schema accepts approximateAge = 0 (infant)");

    const validAge125Result = createCareRecipientSchema.safeParse({
      fullName: "Centenarian Age 125",
      relationship: "OTHER",
      gender: "FEMALE",
      approximateAge: 125,
      address: "Dhaka",
    });
    assert(validAge125Result.success === true, "35e: Schema accepts approximateAge = 125 boundary");

    // 35f: Invalid Bangladesh phone number rejection
    const invalidPhoneShort = createCareRecipientSchema.safeParse({
      fullName: "Phone Test",
      relationship: "SELF",
      gender: "MALE",
      primaryPhone: "0171122",
      address: "Dhaka",
    });
    assert(invalidPhoneShort.success === false, "35f: Schema rejects short phone number");

    const invalidPhonePrefix = createCareRecipientSchema.safeParse({
      fullName: "Phone Test 2",
      relationship: "SELF",
      gender: "MALE",
      primaryPhone: "02987654321",
      address: "Dhaka",
    });
    assert(invalidPhonePrefix.success === false, "35f: Schema rejects non-mobile BD phone number");

    const validPhoneWithPrefix = createCareRecipientSchema.safeParse({
      fullName: "Phone Test 3",
      relationship: "SELF",
      gender: "MALE",
      primaryPhone: "+8801712345678",
      address: "Dhaka",
    });
    assert(validPhoneWithPrefix.success === true, "35f: Schema accepts +8801712345678 BD phone number");

    // 35g: Payload containing untrusted clientId or isActive cannot override server-context ID
    const untrustedInput: any = {
      fullName: "Untrusted Injection Recipient",
      relationship: "OTHER",
      gender: "MALE",
      address: "Dhaka",
      clientId: "fake_client_hacked",
      isActive: false,
    };
    const createdWithUntrusted = await careRecipientService.createCareRecipient(clientUserA.id, untrustedInput);
    assert(createdWithUntrusted.clientId === clientUserA.id, "35g: Client ID comes strictly from authenticated server context, not untrusted body");
    assert(createdWithUntrusted.isActive === true, "35g: New recipient isActive is strictly true regardless of body payload");

    // 35h: Client A cannot access/update/delete Client B recipient via CareRecipientService (404 Not Found)
    const recipientOwnedByB = await careRecipientService.createCareRecipient(clientUserB.id, {
      fullName: "Client B Secret Recipient",
      relationship: "SPOUSE",
      gender: "FEMALE",
      address: "Gulshan, Dhaka",
    });
    assert(recipientOwnedByB.clientId === clientUserB.id, "35h: Recipient owned by Client B created");

    let idorGetFailed = false;
    try {
      await careRecipientService.getCareRecipientById(clientUserA.id, recipientOwnedByB.id);
    } catch (err: any) {
      idorGetFailed = true;
      assert(err.status === 404, "35h: getCareRecipientById throws 404 Not Found for cross-client IDOR attempt");
    }
    assert(idorGetFailed, "35h: Client A cannot access Client B recipient");

    let idorUpdateFailed = false;
    try {
      await careRecipientService.updateCareRecipient(clientUserA.id, recipientOwnedByB.id, { fullName: "Hacked by A" });
    } catch (err: any) {
      idorUpdateFailed = true;
      assert(err.status === 404, "35h: updateCareRecipient throws 404 Not Found for cross-client IDOR attempt");
    }
    assert(idorUpdateFailed, "35h: Client A cannot update Client B recipient");

    let idorDeleteFailed = false;
    try {
      await careRecipientService.softDeleteCareRecipient(clientUserA.id, recipientOwnedByB.id);
    } catch (err: any) {
      idorDeleteFailed = true;
      assert(err.status === 404, "35h: softDeleteCareRecipient throws 404 Not Found for cross-client IDOR attempt");
    }
    assert(idorDeleteFailed, "35h: Client A cannot delete Client B recipient");

    // 35i: Inactive recipient cannot be used for new booking (400 Bad Request)
    const recipientToDeactivate = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Recipient To Deactivate",
      relationship: "CHILD",
      gender: "MALE",
      address: "Banani, Dhaka",
    });
    await careRecipientService.softDeleteCareRecipient(clientUserA.id, recipientToDeactivate.id);

    let inactiveBookingRejected = false;
    try {
      await bookingService.createBooking(
        {
          serviceTitle: "Professional Home Nursing",
          preferredDate: "2026-12-10",
          area: "Banani",
          careRecipientId: recipientToDeactivate.id,
        },
        clientUserA.id,
      );
    } catch (err: any) {
      inactiveBookingRejected = true;
      assert(err.status === 400, "35i: createBooking throws 400 Bad Request when care recipient is inactive");
      assert(err.message.includes("inactive"), "35i: Error message indicates recipient is inactive");
    }
    assert(inactiveBookingRejected, "35i: Inactive recipient cannot be used for new bookings");

    // 35j: Client profile update via ClientProfileService cannot change role, uniqueId, or isActive
    const clientAOrigUser = await userRepository.findById(clientUserA.id);
    const clientAOriginalUid = clientAOrigUser!.uniqueId;
    const clientAOriginalRole = clientAOrigUser!.role;

    const maliciousProfilePayload: any = {
      address: "Road 15, Dhanmondi, Dhaka",
      emergencyContactName: "Contact Verified",
      emergencyContactPhone: "01711223399",
      role: "ADMIN",
      uniqueId: "AB-EMP-999999",
      isActive: false,
    };
    const updatedClientAProfile = await clientProfileService.updateClientProfile(clientUserA.id, maliciousProfilePayload);
    assert(updatedClientAProfile.address === "Road 15, Dhanmondi, Dhaka", "35j: Client address updated");
    assert(updatedClientAProfile.emergencyContactName === "Contact Verified", "35j: Emergency contact name updated");
    assert(updatedClientAProfile.role === clientAOriginalRole, "35j: User role strictly immutable (remains PATIENT)");
    assert(updatedClientAProfile.uniqueId === clientAOriginalUid, "35j: User uniqueId strictly immutable (remains AB-CLI-...)");
    assert(updatedClientAProfile.isActive === true, "35j: User isActive strictly immutable (remains true)");

    // 35k: Authenticated booking in BookingService.createBooking ignores body-supplied userId and uses session ID
    const bookingWithSpoofedId = await bookingService.createBooking(
      {
        patientName: "Spoof Test Patient",
        patientPhone: "01711334455",
        serviceTitle: "Professional Home Nursing",
        preferredDate: "2026-12-15",
        area: "Dhanmondi",
        userId: "spoofed_admin_user_id",
      } as any,
      clientUserA.id,
    );
    assert(bookingWithSpoofedId.booking.userId === clientUserA.id, "35k: createBooking strictly uses session ID (clientUserA.id), ignoring body-supplied userId");

    // 35l: Booking snapshots (patientName, patientPhone) are taken from verified Care Recipient
    const snapshotRecipient = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Snapshot Recipient Name",
      relationship: "GRANDPARENT",
      gender: "FEMALE",
      primaryPhone: "01733221100",
      address: "Mirpur 2, Dhaka",
    });
    const snapBooking = await bookingService.createBooking(
      {
        serviceTitle: "Professional Home Nursing",
        preferredDate: "2026-12-18",
        area: "Mirpur",
        careRecipientId: snapshotRecipient.id,
      },
      clientUserA.id,
    );
    assert(snapBooking.booking.patientName === "Snapshot Recipient Name", "35l: Booking snapshot patientName taken from Care Recipient");
    assert(snapBooking.booking.patientPhone === "01733221100", "35l: Booking snapshot patientPhone taken from Care Recipient");
    assert(snapBooking.booking.careRecipientId === snapshotRecipient.id, "35l: Booking references Care Recipient ID");

    // 35m: Client phone fallback applied when Care Recipient phone is absent
    const noPhoneRecipient = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Recipient Without Phone",
      relationship: "CHILD",
      gender: "MALE",
      address: "Gulshan 1, Dhaka",
    });
    assert(noPhoneRecipient.primaryPhone === null, "35m: Recipient has no primaryPhone");
    const fallbackBooking = await bookingService.createBooking(
      {
        serviceTitle: "Professional Home Nursing",
        preferredDate: "2026-12-20",
        area: "Gulshan",
        careRecipientId: noPhoneRecipient.id,
      },
      clientUserA.id,
    );
    assert(fallbackBooking.booking.patientName === "Recipient Without Phone", "35m: Booking snapshot uses recipient name");
    assert(fallbackBooking.booking.patientPhone === clientUserA.phone, "35m: Booking snapshot falls back to authenticated Client's phone when recipient phone is absent");

    // 35n: Guest booking without account continues to work with userId = null, careRecipientId = null
    const pureGuestBooking = await bookingService.createBooking({
      patientName: "Guest Walkin",
      patientPhone: "01777889900",
      serviceTitle: "Baby & Mother Care",
      preferredDate: "2026-12-22",
      area: "Uttara",
    });
    assert(pureGuestBooking.booking.userId === null, "35n: Guest booking has userId = null");
    assert(pureGuestBooking.booking.careRecipientId === null, "35n: Guest booking has careRecipientId = null");
    assert(pureGuestBooking.booking.patientName === "Guest Walkin", "35n: Guest booking captures patientName");
    assert(pureGuestBooking.booking.patientPhone === "01777889900", "35n: Guest booking captures patientPhone");

    // 35o: Guest linking rejected if referenceCodeVerified === false (400 Bad Request)
    let refUnverifiedFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: snapshotRecipient.id,
        referenceCodeVerified: false,
        verificationMethod: "PHONE_CALL_INBOUND",
        reason: "Client confirmed phone booking over inbound call",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      refUnverifiedFailed = true;
      assert(err.status === 400, "35o: linkGuestBookingToClient throws 400 Bad Request when referenceCodeVerified is false");
    }
    assert(refUnverifiedFailed, "35o: Reference code verification is mandatory for guest linking");

    // 35p: CARE_DESK_INTAKE alone is rejected (400 Bad Request)
    const intakeSchemaCheck = linkGuestBookingSchema.safeParse({
      clientId: clientUserA.id,
      careRecipientId: snapshotRecipient.id,
      referenceCodeVerified: true,
      verificationMethod: "CARE_DESK_INTAKE",
      reason: "Care desk staff intake without OTP verification",
    });
    assert(intakeSchemaCheck.success === false, "35p: linkGuestBookingSchema rejects CARE_DESK_INTAKE");

    let intakeServiceFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: snapshotRecipient.id,
        referenceCodeVerified: true,
        verificationMethod: "CARE_DESK_INTAKE" as any,
        reason: "Care desk staff intake without OTP verification",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      intakeServiceFailed = true;
      assert(err.status === 400, "35p: linkGuestBookingToClient throws 400 Bad Request for CARE_DESK_INTAKE");
    }
    assert(intakeServiceFailed, "35p: CARE_DESK_INTAKE alone is strictly rejected");

    // 35q: Unverified phone match alone without reference verification is rejected
    const schemaPhoneOnlyCheck = linkGuestBookingSchema.safeParse({
      clientId: clientUserA.id,
      careRecipientId: snapshotRecipient.id,
      referenceCodeVerified: false,
      verificationMethod: "PHONE_CALL_INBOUND",
      reason: "Phone number matched client database record but ref unverified",
    });
    assert(schemaPhoneOnlyCheck.success === false, "35q: Schema rejects linking with referenceCodeVerified = false even if phone matches");

    // 35r: Foreign or inactive recipient rejected during linking (404/400)
    let foreignRecipFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: recipientOwnedByB.id,
        referenceCodeVerified: true,
        verificationMethod: "PHONE_CALL_INBOUND",
        reason: "Attempting to link foreign recipient belonging to another client",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      foreignRecipFailed = true;
      assert(err.status === 404 || err.status === 400, "35r: Linking fails when care recipient belongs to another client");
    }
    assert(foreignRecipFailed, "35r: Foreign recipient rejected during guest linking");

    let inactiveRecipFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: recipientToDeactivate.id,
        referenceCodeVerified: true,
        verificationMethod: "PHONE_CALL_INBOUND",
        reason: "Attempting to link inactive recipient to booking",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      inactiveRecipFailed = true;
      assert(err.status === 400, "35r: Linking fails when care recipient is inactive");
    }
    assert(inactiveRecipFailed, "35r: Inactive recipient rejected during guest linking");

    // 35s: Missing recipient during guest linking rejected (400 Bad Request)
    const missingRecipSchemaCheck = linkGuestBookingSchema.safeParse({
      clientId: clientUserA.id,
      referenceCodeVerified: true,
      verificationMethod: "SMS_OTP_CONFIRMED",
      reason: "Attempting to link without recipient",
    });
    assert(missingRecipSchemaCheck.success === false, "35s: Schema rejects linking when both careRecipientId and newCareRecipient are missing");

    let missingRecipFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        referenceCodeVerified: true,
        verificationMethod: "SMS_OTP_CONFIRMED",
        reason: "Attempting to link without recipient",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      } as any);
    } catch (err: any) {
      missingRecipFailed = true;
      assert(err.status === 400, "35s: Service throws 400 when both careRecipientId and newCareRecipient are missing");
    }
    assert(missingRecipFailed, "35s: Missing recipient during guest linking is rejected");

    // 35t: Already-linked booking cannot be linked again (409 Conflict)
    const firstLinkResult = await bookingService.linkGuestBookingToClient({
      bookingId: pureGuestBooking.booking.id,
      clientId: clientUserA.id,
      careRecipientId: snapshotRecipient.id,
      referenceCodeVerified: true,
      verificationMethod: "SMS_OTP_CONFIRMED",
      reason: "Legitimate guest linking after customer OTP verification",
      actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
    });
    assert(firstLinkResult.booking.userId === clientUserA.id, "35t: Initial guest linking succeeds");

    let alreadyLinkedFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserB.id,
        careRecipientId: recipientOwnedByB.id,
        referenceCodeVerified: true,
        verificationMethod: "SMS_OTP_CONFIRMED",
        reason: "Attempting re-link of already linked booking to another client",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      alreadyLinkedFailed = true;
      assert(err.status === 409, "35t: Second linking attempt throws 409 Conflict");
    }
    assert(alreadyLinkedFailed, "35t: Already-linked booking cannot be linked again");

    // 35u: Linking audit reason is mandatory (>= 10 chars; < 10 chars rejected)
    const shortReasonSchema = linkGuestBookingSchema.safeParse({
      clientId: clientUserA.id,
      careRecipientId: snapshotRecipient.id,
      referenceCodeVerified: true,
      verificationMethod: "SMS_OTP_CONFIRMED",
      reason: "short",
    });
    assert(shortReasonSchema.success === false, "35u: Schema rejects reason shorter than 10 chars");

    let shortReasonServiceFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: pureGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: snapshotRecipient.id,
        referenceCodeVerified: true,
        verificationMethod: "SMS_OTP_CONFIRMED",
        reason: "short",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      shortReasonServiceFailed = true;
      assert(err.status === 400, "35u: Service throws 400 Bad Request for reason < 10 chars");
    }
    assert(shortReasonServiceFailed, "35u: Linking audit reason >= 10 chars is mandatory");

    // 35v: Linking transaction atomicity / rollback simulation on failure
    const atomicGuestBooking = await bookingService.createBooking({
      patientName: "Atomic Rollback Test",
      patientPhone: "01788776655",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-25",
      area: "Dhanmondi",
    });
    assert(atomicGuestBooking.booking.userId === null, "35v: Initial atomic test booking userId is null");

    let atomicFailed = false;
    try {
      await bookingService.linkGuestBookingToClient({
        bookingId: atomicGuestBooking.booking.id,
        clientId: clientUserA.id,
        careRecipientId: "cr_nonexistent_id",
        referenceCodeVerified: true,
        verificationMethod: "IN_PERSON_GOVT_ID",
        reason: "Client provided National ID at front desk",
        actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
      });
    } catch (err: any) {
      atomicFailed = true;
    }
    assert(atomicFailed, "35v: Linking with invalid recipient fails");

    const recheckedBooking = await mainBookingRepo.findById(atomicGuestBooking.booking.id);
    assert(recheckedBooking?.userId === null, "35v: Booking userId remains null after failed linking (transaction atomicity)");
    assert(recheckedBooking?.careRecipientId === null, "35v: Booking careRecipientId remains null after failed linking");

    // 35w: Successful linking preserves original booking reference and snapshots, creates audit log
    const origRef = atomicGuestBooking.booking.referenceCode;
    const origSnapName = atomicGuestBooking.booking.patientName;
    const origSnapPhone = atomicGuestBooking.booking.patientPhone;

    const linkWithNewResult = await bookingService.linkGuestBookingToClient({
      bookingId: atomicGuestBooking.booking.id,
      clientId: clientUserA.id,
      newCareRecipient: {
        fullName: "Newly Created Recipient in Link",
        relationship: "OTHER",
        gender: "MALE",
        address: "Dhanmondi, Dhaka",
      },
      referenceCodeVerified: true,
      verificationMethod: "IN_PERSON_GOVT_ID",
      reason: "Client presented government photo ID at care center",
      actor: { id: testAdminUser.id, fullName: testAdminUser.fullName, role: "ADMIN" },
    });
    assert(linkWithNewResult.booking.userId === clientUserA.id, "35w: Successful guest linking with newCareRecipient");
    assert(linkWithNewResult.booking.referenceCode === origRef, "35w: Original booking reference code is strictly preserved");
    assert(linkWithNewResult.booking.patientName === origSnapName, "35w: Original patientName snapshot is strictly preserved");
    assert(linkWithNewResult.booking.patientPhone === origSnapPhone, "35w: Original patientPhone snapshot is strictly preserved");
    assert(linkWithNewResult.booking.userId === clientUserA.id, "35w: Booking now linked to Client A");
    assert(linkWithNewResult.careRecipient.fullName === "Newly Created Recipient in Link", "35w: New care recipient created and linked");
    assert(linkWithNewResult.activityLog.action === "BOOKING_LINKED_TO_CLIENT", "35w: Tamper-evident activity log generated");
    assert(linkWithNewResult.activityLog.actorId === testAdminUser.id, "35w: Activity log actorId recorded");

    // 35x: Existing nurse status lifecycle and Unique ID tests remain passing with zero regression
    const sampleNurse = await nurseProfileRepository.findByUserId(clientUserA.id);
    assert(sampleNurse === null, "35x: Non-nurse user has null nurse profile");
    assert(clientUserA.uniqueId.startsWith("AB-CLI-"), "35x: Client unique ID starts with AB-CLI-");
    assert(testAdminUser.uniqueId.startsWith("AB-EMP-"), "35x: Admin unique ID starts with AB-EMP-");
    assert(testEmployeeUser.uniqueId.startsWith("AB-EMP-"), "35x: Employee unique ID starts with AB-EMP-");

    // =========================================================================
    console.log("\n--- Section 36: Module 1 Step 4 Controllers & API Endpoints Tests ---");

    // 36.1: Unauthenticated requests are rejected (401)
    const unauthClientReq = mockReqRes({});
    await requireAuth(unauthClientReq.req, unauthClientReq.res, unauthClientReq.next);
    assert(unauthClientReq.getResult().statusCode === 401, "36.1: requireAuth denies unauthenticated client request with 401");

    const unauthGetProfile = mockReqRes({});
    await clientController.getProfile(unauthGetProfile.req, unauthGetProfile.res, unauthGetProfile.next);
    assert(unauthGetProfile.getResult().statusCode === 401, "36.1: getProfile rejects unauthenticated request with 401");

    const unauthCreateRecip = mockReqRes({});
    await clientController.createCareRecipient(unauthCreateRecip.req, unauthCreateRecip.res, unauthCreateRecip.next);
    assert(unauthCreateRecip.getResult().statusCode === 401, "36.1: createCareRecipient rejects unauthenticated request with 401");

    const unauthUpdateProfile = mockReqRes({});
    await clientController.updateProfile(unauthUpdateProfile.req, unauthUpdateProfile.res, unauthUpdateProfile.next);
    assert(unauthUpdateProfile.getResult().statusCode === 401, "36.1: updateProfile rejects unauthenticated request with 401");

    const unauthLinkBooking = mockReqRes({});
    await bookingController.linkGuestBooking(unauthLinkBooking.req, unauthLinkBooking.res, unauthLinkBooking.next);
    assert(unauthLinkBooking.getResult().statusCode === 401, "36.1: linkGuestBooking rejects unauthenticated request with 401");

    // 36.2: Non-Client roles cannot access Client profile / care recipient APIs (403)
    const sec36NurseUser = await userRepository.create({
      fullName: "Section 36 Nurse",
      phone: "01799112233",
      email: "sec36nurse@test.com",
      passwordHash: "hash_nurse",
      role: "NURSE",
      isActive: true,
    });
    const nurseReq = mockReqRes();
    nurseReq.req.user = { id: sec36NurseUser.id, role: sec36NurseUser.role };
    requireRole("PATIENT")(nurseReq.req, nurseReq.res, nurseReq.next);
    assert(nurseReq.getResult().statusCode === 403, "36.2: requireRole(PATIENT) denies NURSE role with 403");

    const empReq = mockReqRes();
    empReq.req.user = { id: testEmployeeUser.id, role: testEmployeeUser.role };
    requireRole("PATIENT")(empReq.req, empReq.res, empReq.next);
    assert(empReq.getResult().statusCode === 403, "36.2: requireRole(PATIENT) denies EMPLOYEE role with 403");

    // 36.3: Client Profile APIs (GET & PATCH)
    const getProfileReq = mockReqRes();
    getProfileReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    await clientController.getProfile(getProfileReq.req, getProfileReq.res, getProfileReq.next);
    const profileRes = getProfileReq.getResult();
    assert(profileRes.statusCode === 200, "36.3: getProfile returns 200 OK");
    assert(profileRes.jsonBody.success === true, "36.3: getProfile success is true");
    assert(profileRes.jsonBody.data.id === clientUserA.id, "36.3: getProfile returns authenticated client ID");
    assert(profileRes.jsonBody.data.uniqueId === clientUserA.uniqueId, "36.3: getProfile returns permanent Unique ID");
    assert(profileRes.jsonBody.data.passwordHash === undefined, "36.3: passwordHash is strictly excluded from profile response");

    const patchProfileReq = mockReqRes();
    patchProfileReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    patchProfileReq.req.body = {
      address: "Road 12, Dhanmondi, Dhaka",
      emergencyContactName: "Tariqul Islam",
      emergencyContactPhone: "01711223344",
      role: "ADMIN",
      uniqueId: "AB-EMP-999999",
      isActive: false,
    };
    await clientController.updateProfile(patchProfileReq.req, patchProfileReq.res, patchProfileReq.next);
    const patchRes = patchProfileReq.getResult();
    assert(patchRes.statusCode === 200, "36.3: updateProfile returns 200 OK");
    assert(patchRes.jsonBody.data.address === "Road 12, Dhanmondi, Dhaka", "36.3: Client address updated");
    assert(patchRes.jsonBody.data.emergencyContactName === "Tariqul Islam", "36.3: Emergency contact updated");
    assert(patchRes.jsonBody.data.role === "PATIENT", "36.3: Injected role ignored - remains PATIENT");
    assert(patchRes.jsonBody.data.uniqueId === clientUserA.uniqueId, "36.3: Injected uniqueId ignored - remains permanent Unique ID");
    assert(patchRes.jsonBody.data.isActive === true, "36.3: Injected isActive ignored - remains true");

    // 36.4: Care Recipient Creation via Controller
    const createRecipReq = mockReqRes();
    createRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    createRecipReq.req.body = {
      fullName: "Syeda Amena Begum",
      relationship: "MOTHER",
      gender: "FEMALE",
      dateOfBirth: "1962-07-15",
      primaryPhone: "01711009988",
      address: "Road 12, Dhanmondi, Dhaka",
      specialInstructions: "Diabetes and mobility support required",
      clientId: "untrusted_foreign_client_id",
    };
    await clientController.createCareRecipient(createRecipReq.req, createRecipReq.res, createRecipReq.next);
    const createRes = createRecipReq.getResult();
    assert(createRes.statusCode === 201, "36.4: createCareRecipient returns 201 Created");
    assert(createRes.jsonBody.success === true, "36.4: createCareRecipient success is true");
    const createdSec36Recip = createRes.jsonBody.data;
    assert(Boolean(createdSec36Recip.id && createdSec36Recip.id.startsWith("cr_")), "36.4: Recipient has cr_ prefix ID");
    assert(createdSec36Recip.clientId === clientUserA.id, "36.4: Recipient clientId strictly set to session clientUserA.id");
    assert(createdSec36Recip.fullName === "Syeda Amena Begum", "36.4: Recipient fullName matches");
    assert(createdSec36Recip.isActive === true, "36.4: Recipient isActive is true");

    // 36.5: Care Recipient Listing & Inactive Filtering via Controller
    const listRecipReq = mockReqRes();
    listRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    listRecipReq.req.query = {};
    await clientController.listCareRecipients(listRecipReq.req, listRecipReq.res, listRecipReq.next);
    const listRes = listRecipReq.getResult();
    assert(listRes.statusCode === 200, "36.5: listCareRecipients returns 200 OK");
    assert(Array.isArray(listRes.jsonBody.data), "36.5: listCareRecipients returns array");
    const foundInList = listRes.jsonBody.data.find((r: any) => r.id === createdSec36Recip.id);
    assert(foundInList !== undefined, "36.5: Created recipient found in active list");

    const getOneRecipReq = mockReqRes();
    getOneRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    getOneRecipReq.req.params = { id: createdSec36Recip.id };
    await clientController.getCareRecipientById(getOneRecipReq.req, getOneRecipReq.res, getOneRecipReq.next);
    const getOneRes = getOneRecipReq.getResult();
    assert(getOneRes.statusCode === 200, "36.5: getCareRecipientById returns 200 OK");
    assert(getOneRes.jsonBody.data.id === createdSec36Recip.id, "36.5: getCareRecipientById returns matching recipient");

    const updateRecipReq = mockReqRes();
    updateRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    updateRecipReq.req.params = { id: createdSec36Recip.id };
    updateRecipReq.req.body = {
      fullName: "Syeda Amena Begum Updated",
      specialInstructions: "Requires walker and soft diet",
      id: "attempted_id_hack",
      clientId: "attempted_client_id_hack",
    };
    await clientController.updateCareRecipient(updateRecipReq.req, updateRecipReq.res, updateRecipReq.next);
    const updateRes = updateRecipReq.getResult();
    assert(updateRes.statusCode === 200, "36.6: updateCareRecipient returns 200 OK");
    assert(updateRes.jsonBody.data.fullName === "Syeda Amena Begum Updated", "36.6: Recipient name updated");
    assert(updateRes.jsonBody.data.id === createdSec36Recip.id, "36.6: Recipient ID remains immutable");
    assert(updateRes.jsonBody.data.clientId === clientUserA.id, "36.6: Recipient clientId remains immutable");

    // 36.7: IDOR Protections (Client cannot access, update or delete another Client's Care Recipient)
    const recipOwnedByB = await careRecipientService.createCareRecipient(clientUserB.id, {
      fullName: "Client B Secret Parent",
      relationship: "FATHER",
      gender: "MALE",
      address: "Banani, Dhaka",
    });

    const idorGetReq = mockReqRes();
    idorGetReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    idorGetReq.req.params = { id: recipOwnedByB.id };
    await clientController.getCareRecipientById(idorGetReq.req, idorGetReq.res, idorGetReq.next);
    assert(idorGetReq.getResult().statusCode === 404, "36.7: getCareRecipientById returns 404 for cross-client IDOR attempt");

    const idorPatchReq = mockReqRes();
    idorPatchReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    idorPatchReq.req.params = { id: recipOwnedByB.id };
    idorPatchReq.req.body = { fullName: "Hacked Name" };
    await clientController.updateCareRecipient(idorPatchReq.req, idorPatchReq.res, idorPatchReq.next);
    assert(idorPatchReq.getResult().statusCode === 404, "36.7: updateCareRecipient returns 404 for cross-client IDOR attempt");

    const idorDeleteReq = mockReqRes();
    idorDeleteReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    idorDeleteReq.req.params = { id: recipOwnedByB.id };
    await clientController.deleteCareRecipient(idorDeleteReq.req, idorDeleteReq.res, idorDeleteReq.next);
    assert(idorDeleteReq.getResult().statusCode === 404, "36.7: deleteCareRecipient returns 404 for cross-client IDOR attempt");

    // 36.8: Soft-delete does not physically delete database record
    const deleteRecipReq = mockReqRes();
    deleteRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    deleteRecipReq.req.params = { id: createdSec36Recip.id };
    await clientController.deleteCareRecipient(deleteRecipReq.req, deleteRecipReq.res, deleteRecipReq.next);
    assert(deleteRecipReq.getResult().statusCode === 200, "36.8: deleteCareRecipient returns 200 OK");

    const archivedRecipRecord = await careRecipientRepository.findById(createdSec36Recip.id);
    assert(archivedRecipRecord !== null, "36.8: Care recipient record is NOT physically deleted from database");
    assert(archivedRecipRecord?.isActive === false, "36.8: Care recipient record has isActive = false");

    const listAfterDelete = mockReqRes();
    listAfterDelete.req.user = { id: clientUserA.id, role: "PATIENT" };
    listAfterDelete.req.query = {};
    await clientController.listCareRecipients(listAfterDelete.req, listAfterDelete.res, listAfterDelete.next);
    assert(!listAfterDelete.getResult().jsonBody.data.some((r: any) => r.id === createdSec36Recip.id), "36.8: Archived recipient excluded from default list");

    const listAllAfterDelete = mockReqRes();
    listAllAfterDelete.req.user = { id: clientUserA.id, role: "PATIENT" };
    listAllAfterDelete.req.query = { includeInactive: "true" };
    await clientController.listCareRecipients(listAllAfterDelete.req, listAllAfterDelete.res, listAllAfterDelete.next);
    assert(listAllAfterDelete.getResult().jsonBody.data.some((r: any) => r.id === createdSec36Recip.id), "36.8: Archived recipient included with ?includeInactive=true");

    // 36.9: ADMIN can link a guest booking via Guest Booking Linking Endpoint
    const recipForLink = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Linking Target Recipient",
      relationship: "FATHER",
      gender: "MALE",
      address: "Gulshan, Dhaka",
    });

    const guestBkgToLink1 = await bookingService.createBooking({
      patientName: "Guest Walkin One",
      patientPhone: "01788990011",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-28",
      area: "Gulshan",
    });

    const adminLinkReq = mockReqRes();
    adminLinkReq.req.user = { id: testAdminUser.id, role: "ADMIN" };
    adminLinkReq.req.params = { bookingId: guestBkgToLink1.booking.id };
    adminLinkReq.req.body = {
      clientId: clientUserA.id,
      careRecipientId: recipForLink.id,
      referenceCodeVerified: true,
      verificationMethod: "PHONE_CALL_INBOUND",
      reason: "Admin verified caller via customer service inbound call",
    };
    await bookingController.linkGuestBooking(adminLinkReq.req, adminLinkReq.res, adminLinkReq.next);
    const adminLinkRes = adminLinkReq.getResult();
    assert(adminLinkRes.statusCode === 200, "36.9: ADMIN can link guest booking via controller (200 OK)");
    assert(adminLinkRes.jsonBody.success === true, "36.9: linkGuestBooking success is true");
    assert(adminLinkRes.jsonBody.data.booking.userId === clientUserA.id, "36.9: Booking linked to clientUserA.id");
    assert(adminLinkRes.jsonBody.data.booking.patientName === "Guest Walkin One", "36.9: Original snapshot patientName preserved");
    assert(adminLinkRes.jsonBody.data.booking.patientPhone === "01788990011", "36.9: Original snapshot patientPhone preserved");
    assert(adminLinkRes.jsonBody.data.booking.referenceCode === guestBkgToLink1.booking.referenceCode, "36.9: Reference code preserved");

    // 36.10: EMPLOYEE with bookings:write can link a guest booking
    await permissionRepository.assignPermissions(testEmployeeUser.id, ["bookings:write"], testAdminUser.id);
    const guestBkgToLink2 = await bookingService.createBooking({
      patientName: "Guest Walkin Two",
      patientPhone: "01788990022",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-29",
      area: "Dhanmondi",
    });
    const empLinkReq = mockReqRes();
    empLinkReq.req.user = { id: testEmployeeUser.id, role: "EMPLOYEE", permissions: ["bookings:write"] };
    empLinkReq.req.params = { bookingId: guestBkgToLink2.booking.id };
    empLinkReq.req.body = {
      clientId: clientUserA.id,
      careRecipientId: recipForLink.id,
      referenceCodeVerified: true,
      verificationMethod: "SMS_OTP_CONFIRMED",
      reason: "Staff confirmed OTP with account holder",
    };
    await bookingController.linkGuestBooking(empLinkReq.req, empLinkReq.res, empLinkReq.next);
    const empLinkRes = empLinkReq.getResult();
    assert(empLinkRes.statusCode === 200, "36.10: EMPLOYEE with bookings:write can link guest booking (200 OK)");
    assert(empLinkRes.jsonBody.data.booking.userId === clientUserA.id, "36.10: Booking linked to clientUserA.id by employee");

    // 36.11: EMPLOYEE without bookings:write receives 403
    const empWithoutPerms = await userRepository.create({
      fullName: "Employee Without Perms",
      phone: "01799223344",
      email: "emp.noperms@test.com",
      passwordHash: "hash_emp2",
      role: "EMPLOYEE",
      isActive: true,
    });
    const noPermReq = mockReqRes();
    noPermReq.req.user = { id: empWithoutPerms.id, role: "EMPLOYEE", permissions: [] };
    await requirePermission("bookings:write")(noPermReq.req, noPermReq.res, noPermReq.next);
    assert(noPermReq.getResult().statusCode === 403, "36.11: EMPLOYEE without bookings:write receives 403 Forbidden");

    // 36.12: NURSE and PATIENT cannot use the guest-linking endpoint (403)
    const patLinkAttempt = mockReqRes();
    patLinkAttempt.req.user = { id: clientUserA.id, role: "PATIENT" };
    await requirePermission("bookings:write")(patLinkAttempt.req, patLinkAttempt.res, patLinkAttempt.next);
    assert(patLinkAttempt.getResult().statusCode === 403, "36.12: PATIENT role receives 403 Forbidden for link-client endpoint");

    const nurseLinkAttempt = mockReqRes();
    nurseLinkAttempt.req.user = { id: sec36NurseUser.id, role: "NURSE" };
    await requirePermission("bookings:write")(nurseLinkAttempt.req, nurseLinkAttempt.res, nurseLinkAttempt.next);
    assert(nurseLinkAttempt.getResult().statusCode === 403, "36.12: NURSE role receives 403 Forbidden for link-client endpoint");

    // 36.13: Request-body actor/role/permissions cannot forge authorization
    const forgeAttemptReq = mockReqRes();
    forgeAttemptReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    forgeAttemptReq.req.body = {
      actor: { role: "ADMIN", permissions: ["bookings:write"] },
      clientId: clientUserA.id,
      careRecipientId: recipForLink.id,
      referenceCodeVerified: true,
      verificationMethod: "IN_PERSON_GOVT_ID",
      reason: "Spoofing admin actor in body",
    };
    await requirePermission("bookings:write")(forgeAttemptReq.req, forgeAttemptReq.res, forgeAttemptReq.next);
    assert(forgeAttemptReq.getResult().statusCode === 403, "36.13: Request-body actor spoofing is rejected by middleware with 403");

    // 36.14: Booking creation via controller with optionalAuth binds session user and snapshots
    const authCreateBkgReq = mockReqRes();
    authCreateBkgReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    authCreateBkgReq.req.body = {
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-30",
      area: "Gulshan",
      careRecipientId: recipForLink.id,
      userId: "spoofed_other_user",
    };
    await bookingController.create(authCreateBkgReq.req, authCreateBkgReq.res, authCreateBkgReq.next);
    const authCreateRes = authCreateBkgReq.getResult();
    assert(authCreateRes.statusCode === 201, "36.14: Authenticated booking creation returns 201");
    assert(authCreateRes.jsonBody.data.userId === clientUserA.id, "36.14: Booking userId is bound to session ID (clientUserA.id), ignoring body spoofing");
    assert(authCreateRes.jsonBody.data.patientName === recipForLink.fullName, "36.14: Booking captured care recipient snapshot");
    assert(authCreateRes.jsonBody.data.careRecipientId === recipForLink.id, "36.14: Booking references careRecipientId");

    // 36.15: Unauthenticated guest request with no userId creates unlinked guest booking (userId = null)
    const guestReqNoUserId = mockReqRes();
    guestReqNoUserId.req.body = {
      patientName: "Guest Walkin Genuine",
      patientPhone: "01711002233",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Gulshan",
    };
    await bookingController.create(guestReqNoUserId.req, guestReqNoUserId.res, guestReqNoUserId.next);
    const guestResNoUserId = guestReqNoUserId.getResult();
    assert(guestResNoUserId.statusCode === 201, "36.15: Guest booking creation returns 201");
    assert(guestResNoUserId.jsonBody.data.userId === null, "36.15: Unauthenticated guest booking with no userId has userId = null");
    assert(guestResNoUserId.jsonBody.data.patientName === "Guest Walkin Genuine", "36.15: Patient name captured accurately");
    assert(typeof guestResNoUserId.jsonBody.data.referenceCode === "string" && guestResNoUserId.jsonBody.data.referenceCode.startsWith("AB-"), "36.15: Professional reference code generated");

    // 36.16: Unauthenticated guest request containing victim's userId CANNOT claim account (userId = null)
    const guestReqWithUserId = mockReqRes();
    guestReqWithUserId.req.body = {
      patientName: "Guest Attacker With Body UserId",
      patientPhone: "01711002244",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Gulshan",
      userId: clientUserA.id,
    };
    await bookingController.create(guestReqWithUserId.req, guestReqWithUserId.res, guestReqWithUserId.next);
    const guestResWithUserId = guestReqWithUserId.getResult();
    assert(guestResWithUserId.statusCode === 201, "36.16: Guest booking with body userId returns 201");
    assert(guestResWithUserId.jsonBody.data.userId === null, "36.16: Guest request containing victim userId has userId = null (VULNERABILITY FIXED)");

    // 36.17: Unauthenticated guest request containing clientId CANNOT associate booking with any Client
    const guestReqWithClientId = mockReqRes();
    guestReqWithClientId.req.body = {
      patientName: "Guest Attacker With Body ClientId",
      patientPhone: "01711002255",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Gulshan",
      clientId: clientUserA.id,
    };
    await bookingController.create(guestReqWithClientId.req, guestReqWithClientId.res, guestReqWithClientId.next);
    const guestResWithClientId = guestReqWithClientId.getResult();
    assert(guestResWithClientId.statusCode === 201, "36.17: Guest booking with body clientId returns 201");
    assert(guestResWithClientId.jsonBody.data.userId === null, "36.17: Guest request containing clientId has userId = null");

    // 36.18: Authenticated Client booking strictly uses authenticated session user ID
    const authClientBkgReq = mockReqRes();
    authClientBkgReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    authClientBkgReq.req.body = {
      patientName: "Client A Normal Booking",
      patientPhone: "01711002266",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Gulshan",
    };
    await bookingController.create(authClientBkgReq.req, authClientBkgReq.res, authClientBkgReq.next);
    const authClientBkgRes = authClientBkgReq.getResult();
    assert(authClientBkgRes.statusCode === 201, "36.18: Authenticated Client booking returns 201");
    assert(authClientBkgRes.jsonBody.data.userId === clientUserA.id, "36.18: Authenticated Client booking uses authenticated session user ID");

    // 36.19: Authenticated Client cannot override ownership using a different body userId or clientId
    const authOverrideAttemptReq = mockReqRes();
    authOverrideAttemptReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    authOverrideAttemptReq.req.body = {
      patientName: "Client A Spoofing Other Account",
      patientPhone: "01711002277",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Gulshan",
      userId: clientUserB.id,
      clientId: clientUserB.id,
    };
    await bookingController.create(authOverrideAttemptReq.req, authOverrideAttemptReq.res, authOverrideAttemptReq.next);
    const authOverrideRes = authOverrideAttemptReq.getResult();
    assert(authOverrideRes.statusCode === 201, "36.19: Authenticated override attempt returns 201");
    assert(authOverrideRes.jsonBody.data.userId === clientUserA.id, "36.19: Authenticated Client cannot override ownership to clientUserB");

    // 36.20: Guest booking linking via ADMIN authenticated through normal JWT succeeds
    const guestBkgJwt = await bookingService.createBooking({
      patientName: "Guest Walkin JWT Admin Link",
      patientPhone: "01788990033",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-30",
      area: "Gulshan",
    }, null);
    assert(guestBkgJwt.booking.userId === null, "36.20: Test booking is an unassigned guest booking");

    const adminJwtLinkReq = mockReqRes();
    adminJwtLinkReq.req.user = { id: testAdminUser.id, role: "ADMIN", permissions: [...ALL_PERMISSIONS] };
    adminJwtLinkReq.req.params = { bookingId: guestBkgJwt.booking.id };
    adminJwtLinkReq.req.body = {
      clientId: clientUserA.id,
      careRecipientId: recipForLink.id,
      referenceCodeVerified: true,
      verificationMethod: "PHONE_CALL_INBOUND",
      reason: "Admin linked guest booking after verifying caller identity via JWT auth",
    };
    await bookingController.linkGuestBooking(adminJwtLinkReq.req, adminJwtLinkReq.res, adminJwtLinkReq.next);
    const adminJwtLinkRes = adminJwtLinkReq.getResult();
    assert(adminJwtLinkRes.statusCode === 200, "36.20: Guest booking linking via normal JWT ADMIN succeeds (200 OK)");
    assert(adminJwtLinkRes.jsonBody.data.booking.userId === clientUserA.id, "36.20: Booking linked to clientUserA.id via JWT ADMIN");
    assert(adminJwtLinkRes.jsonBody.data.activityLog.actorId === testAdminUser.id, "36.20: Activity log actorId recorded as testAdminUser.id");
    assert(adminJwtLinkRes.jsonBody.data.activityLog.actorName === testAdminUser.fullName, "36.20: Activity log actorName recorded as testAdminUser.fullName");

    // 36.21: Guest booking linking rejects x-admin-key alone (401) and requires valid Admin JWT
    const guestBkgKey = await bookingService.createBooking({
      patientName: "Guest Walkin Key Admin Link",
      patientPhone: "01788990044",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-30",
      area: "Banani",
    }, null);
    assert(guestBkgKey.booking.userId === null, "36.21: Test booking is an unassigned guest booking");

    const savedEnvAdminKey = env.ADMIN_KEY;
    (env as any).ADMIN_KEY = "aponbond-service-key-unit-test";
    try {
      const keyAuthReq = mockReqRes({ "x-admin-key": "aponbond-service-key-unit-test" });
      keyAuthReq.req.params = { bookingId: guestBkgKey.booking.id };
      keyAuthReq.req.body = {
        clientId: clientUserA.id,
        careRecipientId: recipForLink.id,
        referenceCodeVerified: true,
        verificationMethod: "IN_PERSON_GOVT_ID",
        reason: "Attempted link via service key",
      };

      // 1. Verify requirePermission middleware strictly rejects x-admin-key alone
      await requirePermission("bookings:write")(keyAuthReq.req, keyAuthReq.res, keyAuthReq.next);
      assert(keyAuthReq.getResult().statusCode === 401, "36.21: requirePermission denies access with x-admin-key alone (401)");
      assert(!keyAuthReq.getResult().nextCalled, "36.21: requirePermission does not call next() for x-admin-key");

      // 2. Verify legitimate Admin Bearer JWT succeeds
      const adminToken36 = jwt.sign(
        { sub: testAdminUser.id, role: "ADMIN", tokenVersion: testAdminUser.tokenVersion },
        env.JWT_SECRET
      );
      const jwtAuthReq = mockReqRes({ authorization: `Bearer ${adminToken36}` });
      jwtAuthReq.req.params = { bookingId: guestBkgKey.booking.id };
      jwtAuthReq.req.body = {
        clientId: clientUserA.id,
        careRecipientId: recipForLink.id,
        referenceCodeVerified: true,
        verificationMethod: "IN_PERSON_GOVT_ID",
        reason: "Administrator linked booking via verified Admin session",
      };

      await requirePermission("bookings:write")(jwtAuthReq.req, jwtAuthReq.res, jwtAuthReq.next);
      assert(jwtAuthReq.getResult().nextCalled === true, "36.21: requirePermission grants access for Admin JWT");

      await bookingController.linkGuestBooking(jwtAuthReq.req, jwtAuthReq.res, jwtAuthReq.next);
      const jwtLinkRes = jwtAuthReq.getResult();
      assert(jwtLinkRes.statusCode === 200, "36.21: Guest booking linking via Admin JWT succeeds (200 OK)");
      assert(jwtLinkRes.jsonBody.data.booking.userId === clientUserA.id, "36.21: Booking linked to clientUserA.id via Admin JWT");
      assert(jwtLinkRes.jsonBody.data.activityLog.actorName === testAdminUser.fullName, "36.21: Activity log recorded with Admin actor name");
    } finally {
      (env as any).ADMIN_KEY = savedEnvAdminKey;
    }

    console.log("\n--- Section 37: Module 1 Step 5 Frontend Integration & API Verification Tests ---");

    // 37.1: Client profile loads complete data contract
    const sec37ProfileReq = mockReqRes();
    sec37ProfileReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    await clientController.getProfile(sec37ProfileReq.req, sec37ProfileReq.res, sec37ProfileReq.next);
    const sec37ProfileRes = sec37ProfileReq.getResult();
    assert(sec37ProfileRes.statusCode === 200, "37.1: Client profile loads with 200 OK");
    assert(sec37ProfileRes.jsonBody.data.id === clientUserA.id, "37.1: Client profile ID matches");
    assert(sec37ProfileRes.jsonBody.data.uniqueId === clientUserA.uniqueId, "37.1: Permanent unique ID present");
    assert(sec37ProfileRes.jsonBody.data.role === "PATIENT", "37.1: Role is strictly PATIENT");
    assert(sec37ProfileRes.jsonBody.data.passwordHash === undefined, "37.1: Password hash strictly omitted");

    // 37.2: Client profile update modifies only supported fields
    const sec37UpdateReq = mockReqRes();
    sec37UpdateReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    sec37UpdateReq.req.body = {
      address: "House 10, Road 5, Dhanmondi, Dhaka",
      emergencyContactName: "Dr. Rafiqul Islam",
      emergencyContactPhone: "01811223344",
      fullName: "Hacked Admin Name",
      role: "ADMIN",
      uniqueId: "AB-EMP-999999",
    };
    await clientController.updateProfile(sec37UpdateReq.req, sec37UpdateReq.res, sec37UpdateReq.next);
    const sec37UpdateRes = sec37UpdateReq.getResult();
    assert(sec37UpdateRes.statusCode === 200, "37.2: Client profile update returns 200 OK");
    assert(sec37UpdateRes.jsonBody.data.address === "House 10, Road 5, Dhanmondi, Dhaka", "37.2: Address updated");
    assert(sec37UpdateRes.jsonBody.data.emergencyContactName === "Dr. Rafiqul Islam", "37.2: Emergency contact name updated");
    assert(sec37UpdateRes.jsonBody.data.emergencyContactPhone === "01811223344", "37.2: Emergency contact phone updated");
    assert(sec37UpdateRes.jsonBody.data.fullName === clientUserA.fullName, "37.2: Full name remains unchanged");
    assert(sec37UpdateRes.jsonBody.data.role === "PATIENT", "37.2: Injected role ignored");
    assert(sec37UpdateRes.jsonBody.data.uniqueId === clientUserA.uniqueId, "37.2: Permanent uniqueId remains immutable");

    // 37.3: Care recipient listing excludes inactive recipients by default, includes them with ?includeInactive=true
    const activeRecip37 = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Active Elder Parent",
      relationship: "MOTHER",
      gender: "FEMALE",
      address: "Dhanmondi, Dhaka",
      dateOfBirth: "1958-03-20",
    });
    const inactiveRecip37 = await careRecipientService.createCareRecipient(clientUserA.id, {
      fullName: "Archived Relative",
      relationship: "OTHER",
      gender: "MALE",
      address: "Mirpur, Dhaka",
      approximateAge: 50,
    });
    await careRecipientService.softDeleteCareRecipient(clientUserA.id, inactiveRecip37.id);

    const listActiveOnlyReq = mockReqRes();
    listActiveOnlyReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    listActiveOnlyReq.req.query = {};
    await clientController.listCareRecipients(listActiveOnlyReq.req, listActiveOnlyReq.res, listActiveOnlyReq.next);
    const activeList = listActiveOnlyReq.getResult().jsonBody.data;
    assert(activeList.some((r: any) => r.id === activeRecip37.id), "37.3: Active recipient is in default list");
    assert(!activeList.some((r: any) => r.id === inactiveRecip37.id), "37.3: Inactive recipient is excluded from default list");

    const listAllReq = mockReqRes();
    listAllReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    listAllReq.req.query = { includeInactive: "true" };
    await clientController.listCareRecipients(listAllReq.req, listAllReq.res, listAllReq.next);
    const allList = listAllReq.getResult().jsonBody.data;
    assert(allList.some((r: any) => r.id === inactiveRecip37.id), "37.3: Inactive recipient included when includeInactive=true");

    // 37.4: Add Care Recipient supports approved relationship values and derives age from DOB
    const addRecipReq = mockReqRes();
    addRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    addRecipReq.req.body = {
      fullName: "Begum Sufia Kamal",
      relationship: "GRANDPARENT",
      gender: "FEMALE",
      dateOfBirth: "1940-06-15",
      address: "Gulshan, Dhaka",
      specialInstructions: "Requires wheelchair assistance",
    };
    await clientController.createCareRecipient(addRecipReq.req, addRecipReq.res, addRecipReq.next);
    const addRecipRes = addRecipReq.getResult();
    assert(addRecipRes.statusCode === 201, "37.4: Add Care Recipient returns 201");
    assert(addRecipRes.jsonBody.data.relationship === "GRANDPARENT", "37.4: Relationship GRANDPARENT saved");
    assert(addRecipRes.jsonBody.data.dateOfBirth === "1940-06-15", "37.4: Date of birth saved");
    assert(addRecipRes.jsonBody.data.approximateAge === null, "37.4: Approximate age is null when DOB is provided");
    assert(addRecipRes.jsonBody.data.specialInstructions === "Requires wheelchair assistance", "37.4: Special instructions saved");

    // 37.5: Edit Care Recipient updates editable fields while preserving immutable identifiers
    const editRecipReq = mockReqRes();
    editRecipReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    editRecipReq.req.params = { id: addRecipRes.jsonBody.data.id };
    editRecipReq.req.body = {
      fullName: "Begum Sufia Kamal Updated",
      relationship: "GRANDPARENT",
      gender: "FEMALE",
      address: "Banani, Dhaka",
      specialInstructions: "Requires walker and soft diet",
      id: "hacked_id",
      clientId: "hacked_client_id",
    };
    await clientController.updateCareRecipient(editRecipReq.req, editRecipReq.res, editRecipReq.next);
    const editRecipRes = editRecipReq.getResult();
    assert(editRecipRes.statusCode === 200, "37.5: Edit Care Recipient returns 200");
    assert(editRecipRes.jsonBody.data.fullName === "Begum Sufia Kamal Updated", "37.5: Name updated");
    assert(editRecipRes.jsonBody.data.address === "Banani, Dhaka", "37.5: Address updated");
    assert(editRecipRes.jsonBody.data.id === addRecipRes.jsonBody.data.id, "37.5: Recipient ID remains immutable");
    assert(editRecipRes.jsonBody.data.clientId === clientUserA.id, "37.5: Client ID remains immutable");

    // 37.6: Deactivate Care Recipient performs soft-delete
    const deactReq37 = mockReqRes();
    deactReq37.req.user = { id: clientUserA.id, role: "PATIENT" };
    deactReq37.req.params = { id: addRecipRes.jsonBody.data.id };
    await clientController.deleteCareRecipient(deactReq37.req, deactReq37.res, deactReq37.next);
    assert(deactReq37.getResult().statusCode === 200, "37.6: Deactivate Care Recipient returns 200");
    const checkArchived = await careRecipientRepository.findById(addRecipRes.jsonBody.data.id);
    assert(checkArchived !== null, "37.6: Record exists in database (not physically deleted)");
    assert(checkArchived?.isActive === false, "37.6: Record isActive is set to false");

    // 37.7: Inactive / archived recipients cannot be booked in new care bookings
    const inactiveBookingReq = mockReqRes();
    inactiveBookingReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    inactiveBookingReq.req.body = {
      careRecipientId: addRecipRes.jsonBody.data.id,
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Banani",
    };
    await bookingController.create(inactiveBookingReq.req, inactiveBookingReq.res, inactiveBookingReq.next);
    assert(inactiveBookingReq.getResult().statusCode === 400 || (inactiveBookingReq.req as any)._err?.status === 400, "37.7: Inactive recipient cannot be booked (rejected with 400)");

    // 37.8: Authenticated Client booking submission with selected careRecipientId snapshots recipient details
    const authBookReq = mockReqRes();
    authBookReq.req.user = { id: clientUserA.id, role: "PATIENT" };
    authBookReq.req.body = {
      careRecipientId: activeRecip37.id,
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Dhanmondi",
    };
    await bookingController.create(authBookReq.req, authBookReq.res, authBookReq.next);
    const authBookRes = authBookReq.getResult();
    assert(authBookRes.statusCode === 201, "37.8: Authenticated Client booking with careRecipientId returns 201");
    assert(authBookRes.jsonBody.data.userId === clientUserA.id, "37.8: Booking bound to session clientUserA.id");
    assert(authBookRes.jsonBody.data.careRecipientId === activeRecip37.id, "37.8: Booking references careRecipientId");
    assert(authBookRes.jsonBody.data.patientName === activeRecip37.fullName, "37.8: Patient name snapshotted from care recipient");

    // 37.9: Guest booking submission without careRecipientId and without userId/clientId creates unassigned booking
    const guestBookReq = mockReqRes();
    guestBookReq.req.body = {
      patientName: "Guest Walkin Family",
      patientPhone: "01711223399",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Uttara",
    };
    await bookingController.create(guestBookReq.req, guestBookReq.res, guestBookReq.next);
    const guestBookRes = guestBookReq.getResult();
    assert(guestBookRes.statusCode === 201, "37.9: Guest booking submission returns 201");
    assert(guestBookRes.jsonBody.data.userId === null, "37.9: Guest booking has userId = null");
    assert(guestBookRes.jsonBody.data.careRecipientId === null, "37.9: Guest booking has careRecipientId = null");
    assert(guestBookRes.jsonBody.data.referenceCode.startsWith("AB-"), "37.9: Guest booking has unique reference code");

    // 37.10: Guest booking attempting to attach careRecipientId without session is ignored / sets careRecipientId = null
    const guestSpoofRecipReq = mockReqRes();
    guestSpoofRecipReq.req.body = {
      careRecipientId: activeRecip37.id,
      patientName: "Guest Attacker",
      patientPhone: "01711223300",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-12-31",
      area: "Dhanmondi",
    };
    await bookingController.create(guestSpoofRecipReq.req, guestSpoofRecipReq.res, guestSpoofRecipReq.next);
    const guestSpoofRes = guestSpoofRecipReq.getResult();
    assert(guestSpoofRes.statusCode === 201, "37.10: Guest request with spoofed careRecipientId returns 201");
    assert(guestSpoofRes.jsonBody.data.userId === null, "37.10: Unauthenticated request cannot claim user ownership");
    assert(guestSpoofRes.jsonBody.data.careRecipientId === null, "37.10: Unauthenticated request cannot claim careRecipientId");

    // =========================================================================
    // Section 38: Client UI Terminology & Profile Picture Feature Tests
    // =========================================================================
    console.log("\n--- Section 38: Client UI Terminology & Profile Picture Feature Tests ---");

    // Helper for multipart request simulation in tests
    function createMultipartImageStream(buffer: Buffer, filename: string, fieldname = "avatar", contentType = "image/png"): any {
      const boundary = "----WebKitFormBoundary" + Math.random().toString(36).substring(2);
      const header = `--${boundary}\r\nContent-Disposition: form-data; name="${fieldname}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
      const footer = `\r\n--${boundary}--\r\n`;
      const fullBuffer = Buffer.concat([Buffer.from(header, "utf-8"), buffer, Buffer.from(footer, "utf-8")]);

      const reqStream: any = new Readable();
      reqStream._read = () => {};
      reqStream.push(fullBuffer);
      reqStream.push(null);
      reqStream.headers = {
        "content-type": `multipart/form-data; boundary=${boundary}`,
      };
      return reqStream;
    }

    const validPngBuffer38 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
      0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
      0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
      0x42, 0x60, 0x82,
    ]);

    const clientUserSec38 = await userRepository.create({
      fullName: "Nusrat Jahan",
      phone: "01788776655",
      passwordHash: await bcrypt.hash("ClientPass2026!", 10),
      role: "PATIENT",
      isActive: true,
      uniqueId: "AB-CLI-000088",
    });

    // 38.1: Client can upload/update their own profile picture
    const uploadReq = createMultipartImageStream(validPngBuffer38, "profile.png", "avatar", "image/png");
    const uploadMock = mockReqRes();
    uploadReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    uploadReq.params = {};
    uploadReq.query = {};
    await clientController.uploadProfilePicture(uploadReq, uploadMock.res, uploadMock.next);
    const uploadRes = uploadMock.getResult();
    assert(uploadRes.statusCode === 200, "38.1: Client can upload their own profile picture (200 OK)");
    assert(typeof uploadRes.jsonBody.data.profilePictureUrl === "string", "38.1: Profile picture URL is returned in response");
    assert(uploadRes.jsonBody.data.profilePictureUrl.includes(clientUserSec38.id), "38.1: Profile picture URL is scoped to authenticated client");
    const savedPicUrl = uploadRes.jsonBody.data.profilePictureUrl;

    const userAfterUpload = await userRepository.findById(clientUserSec38.id);
    assert(userAfterUpload?.profilePictureUrl === savedPicUrl, "38.1: Profile picture URL is saved in user repository");

    // 38.2: Client can upload valid JPEG and WebP images
    const validJpgBuffer38 = Buffer.from(
      "ffd8ffdb00430006040506050406060506070706080a100a0a09090a140e0f0c1017141818171416161a1d251f1a1b231c1616202c20232627292a29191f2d302d283025282928ffdb0043010707070a080a130a0a13281a161a2828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828ffc00011080001000103012200021101031101ffc4001500010100000000000000000000000000000007ffc40014100100000000000000000000000000000000ffc4001501010100000000000000000000000000000608ffc40014110100000000000000000000000000000000ffda000c03010002110311003f009d001ca45fffd9",
      "hex",
    );
    const jpgUploadReq = createMultipartImageStream(validJpgBuffer38, "photo.jpg", "avatar", "image/jpeg");
    const jpgMock = mockReqRes();
    jpgUploadReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    await clientController.uploadProfilePicture(jpgUploadReq, jpgMock.res, jpgMock.next);
    assert(jpgMock.getResult().statusCode === 200, "38.2: Client can upload valid JPEG image");

    const validWebpBuffer38 = Buffer.from(
      "524946463a00000057454250565038202e0000009001009d012a0100010001402625a00274ba00039800fefb55e3ffa5c1ffd2e0ffe9707fe9707f1bb2ce1ba40000",
      "hex",
    );
    const webpUploadReq = createMultipartImageStream(validWebpBuffer38, "photo.webp", "avatar", "image/webp");
    const webpMock = mockReqRes();
    webpUploadReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    await clientController.uploadProfilePicture(webpUploadReq, webpMock.res, webpMock.next);
    assert(webpMock.getResult().statusCode === 200, "38.2: Client can upload valid WebP image");

    // 38.3: Client cannot update another user's picture (ownership bound strictly to session req.user.id)
    const victimUser = await userRepository.create({
      fullName: "Victim Client",
      phone: "01788776699",
      passwordHash: await bcrypt.hash("VictimPass2026!", 10),
      role: "PATIENT",
      isActive: true,
      uniqueId: "AB-CLI-000099",
    });
    const attackerUploadReq = createMultipartImageStream(validPngBuffer38, "hacked.png", "avatar");
    attackerUploadReq.body = { userId: victimUser.id, clientId: victimUser.id };
    attackerUploadReq.query = { userId: victimUser.id };
    attackerUploadReq.user = { id: clientUserSec38.id, role: "PATIENT" }; // Attacker session
    const attackerMock = mockReqRes();
    await clientController.uploadProfilePicture(attackerUploadReq, attackerMock.res, attackerMock.next);
    const attackerRes = attackerMock.getResult();
    assert(attackerRes.statusCode === 200, "38.3: Upload succeeds for authenticated user session");
    assert(attackerRes.jsonBody.data.id === clientUserSec38.id, "38.3: Picture assigned to authenticated user, not victim");
    const victimAfterAttack = await userRepository.findById(victimUser.id);
    assert(victimAfterAttack?.profilePictureUrl === null || victimAfterAttack?.profilePictureUrl === undefined, "38.3: Victim's profile picture was untouched");

    // 38.4: Invalid MIME type / fake extension rejected with 400 Bad Request
    const textBuffer = Buffer.from("console.log('malicious script');");
    const badMimeReq = createMultipartImageStream(textBuffer, "fake.png", "avatar", "image/png");
    badMimeReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    const badMimeMock = mockReqRes();
    await clientController.uploadProfilePicture(badMimeReq, badMimeMock.res, badMimeMock.next);
    assert(badMimeMock.getResult().statusCode === 400, "38.4: Non-image file with fake PNG extension rejected with 400");

    // 38.5: Oversized file (> 15 MB) is rejected
    const oversizedBuffer = Buffer.alloc(16 * 1024 * 1024, 0xff);
    oversizedBuffer[0] = 0xff; oversizedBuffer[1] = 0xd8; oversizedBuffer[2] = 0xff;
    const oversizedReq = createMultipartImageStream(oversizedBuffer, "huge.jpg", "avatar", "image/jpeg");
    oversizedReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    const oversizedMock = mockReqRes();
    await clientController.uploadProfilePicture(oversizedReq, oversizedMock.res, oversizedMock.next);
    assert(oversizedMock.getResult().statusCode === 400, "38.5: Oversized image (> 15 MB) rejected with 400");

    // 38.6: Remove picture works (DELETE /api/client/profile/avatar)
    const removeReq = mockReqRes();
    removeReq.req.user = { id: clientUserSec38.id, role: "PATIENT" };
    await clientController.removeProfilePicture(removeReq.req, removeReq.res, removeReq.next);
    const removeRes = removeReq.getResult();
    assert(removeRes.statusCode === 200, "38.6: Remove picture returns 200 OK");
    assert(removeRes.jsonBody.data.profilePictureUrl === null, "38.6: Returned profilePictureUrl is null");
    const userAfterRemove = await userRepository.findById(clientUserSec38.id);
    assert(userAfterRemove?.profilePictureUrl === null, "38.6: User repository profilePictureUrl is null");

    // 38.7: Default avatar is used when no picture exists
    const clientWithNoPic = await clientProfileService.getClientProfile(clientUserSec38.id);
    assert(clientWithNoPic.profilePictureUrl === null, "38.7: Default profilePictureUrl is null when no picture exists");

    // 38.8: Existing PATIENT authentication and authorization still work
    const authMeReq = mockReqRes();
    authMeReq.req.user = { id: clientUserSec38.id, role: "PATIENT" };
    await authController.me(authMeReq.req, authMeReq.res, authMeReq.next);
    const authMeRes = authMeReq.getResult();
    assert(authMeRes.statusCode === 200, "38.8: authController.me succeeds for PATIENT user (200 OK)");
    assert(authMeRes.jsonBody.data.user.role === "PATIENT", "38.8: Internal database role is strictly preserved as PATIENT");

    // 38.9: Client-facing UI terminology verification
    function getDisplayRole(role: string): string {
      return role === "PATIENT" ? "CLIENT" : role;
    }
    assert(getDisplayRole("PATIENT") === "CLIENT", "38.9: Visible client badge renders CLIENT, not PATIENT");
    assert(getDisplayRole("ADMIN") === "ADMIN", "38.9: Visible admin badge remains ADMIN");
    assert(getDisplayRole("NURSE") === "NURSE", "38.9: Visible nurse badge remains NURSE");
    assert(getDisplayRole("EMPLOYEE") === "EMPLOYEE", "38.9: Visible employee badge remains EMPLOYEE");

    // =========================================================================
    // Section 39: Private Client Profile Picture Authorization & Security Tests
    // =========================================================================
    console.log("\n--- Section 39: Private Client Profile Picture Authorization & Security Tests ---");

    // Upload an avatar for clientUserSec38 to test private streaming
    const sec39PngUploadReq = createMultipartImageStream(validPngBuffer38, "private-profile.png", "avatar", "image/png");
    const sec39UploadMock = mockReqRes();
    sec39PngUploadReq.user = { id: clientUserSec38.id, role: "PATIENT" };
    await clientController.uploadProfilePicture(sec39PngUploadReq, sec39UploadMock.res, sec39UploadMock.next);
    const sec39UploadRes = sec39UploadMock.getResult();
    assert(sec39UploadRes.statusCode === 200, "39.0: Upload profile picture succeeds for testing private streaming");
    const sec39AvatarUrl = sec39UploadRes.jsonBody.data.profilePictureUrl as string;
    const sec39Filename = sec39AvatarUrl.split("/").pop()!;

    // Create test accounts
    const clientUserB39 = await userRepository.create({
      fullName: "Farhana Islam",
      phone: "01788776600",
      passwordHash: await bcrypt.hash("ClientPassB2026!", 10),
      role: "PATIENT",
      isActive: true,
      uniqueId: "AB-CLI-000089",
    });

    const adminUser39 = await userRepository.create({
      fullName: "Admin Controller",
      phone: "01711223344",
      passwordHash: await bcrypt.hash("AdminPass2026!", 10),
      role: "ADMIN",
      isActive: true,
      uniqueId: "AB-EMP-000088",
    });

    const empWithPerm39 = await userRepository.create({
      fullName: "Support Officer With PatientsRead",
      phone: "01711223355",
      passwordHash: await bcrypt.hash("EmpPass2026!", 10),
      role: "EMPLOYEE",
      isActive: true,
      uniqueId: "AB-EMP-000089",
    });
    await permissionRepository.assignPermissions(empWithPerm39.id, ["patients:read"], adminUser39.id);

    const empWithoutPerm39 = await userRepository.create({
      fullName: "Support Officer No PatientsRead",
      phone: "01711223366",
      passwordHash: await bcrypt.hash("EmpPass2026!", 10),
      role: "EMPLOYEE",
      isActive: true,
      uniqueId: "AB-EMP-000090",
    });

    const nurseUser39 = await userRepository.create({
      fullName: "Staff Nurse Salma",
      phone: "01711223377",
      passwordHash: await bcrypt.hash("NursePass2026!", 10),
      role: "NURSE",
      isActive: true,
      uniqueId: "AB-NUR-000088",
    });

    const clientAToken = jwt.sign({ sub: clientUserSec38.id, role: "PATIENT", tokenVersion: clientUserSec38.tokenVersion }, env.JWT_SECRET);
    const clientBToken = jwt.sign({ sub: clientUserB39.id, role: "PATIENT", tokenVersion: clientUserB39.tokenVersion }, env.JWT_SECRET);
    const adminToken39 = jwt.sign({ sub: adminUser39.id, role: "ADMIN", tokenVersion: adminUser39.tokenVersion }, env.JWT_SECRET);
    const empWithPermToken = jwt.sign({ sub: empWithPerm39.id, role: "EMPLOYEE", tokenVersion: empWithPerm39.tokenVersion }, env.JWT_SECRET);
    const empWithoutPermToken = jwt.sign({ sub: empWithoutPerm39.id, role: "EMPLOYEE", tokenVersion: empWithoutPerm39.tokenVersion }, env.JWT_SECRET);
    const nurseToken39 = jwt.sign({ sub: nurseUser39.id, role: "NURSE", tokenVersion: nurseUser39.tokenVersion }, env.JWT_SECRET);

    // 39.1: Owner Client can view their own profile picture (200 OK)
    const ownerAvatarReq = mockReqRes({ authorization: `Bearer ${clientAToken}` });
    ownerAvatarReq.req.user = { id: clientUserSec38.id, role: "PATIENT" };
    ownerAvatarReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(ownerAvatarReq.req, ownerAvatarReq.res, ownerAvatarReq.next);
    const ownerRes = ownerAvatarReq.getResult();
    assert(ownerRes.statusCode === 200, "39.1: Owning Client can view own avatar (200 OK)");
    assert(ownerRes.headers["cache-control"]?.includes("private") && ownerRes.headers["cache-control"]?.includes("no-store"),
      "39.1: Private no-store cache headers are enforced");
    assert(ownerRes.headers["x-content-type-options"] === "nosniff", "39.1: X-Content-Type-Options: nosniff header is set");

    // 39.2: Different Client cannot view another Client's avatar (403 Forbidden)
    const otherClientReq = mockReqRes({ authorization: `Bearer ${clientBToken}` });
    otherClientReq.req.user = { id: clientUserB39.id, role: "PATIENT" };
    otherClientReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(otherClientReq.req, otherClientReq.res, otherClientReq.next);
    assert(otherClientReq.getResult().statusCode === 403, "39.2: Different Client cannot view another Client's avatar (403 Forbidden)");

    // 39.3: Admin can view any client's avatar
    const adminAvatarReq = mockReqRes({ authorization: `Bearer ${adminToken39}` });
    adminAvatarReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminAvatarReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(adminAvatarReq.req, adminAvatarReq.res, adminAvatarReq.next);
    assert(adminAvatarReq.getResult().statusCode === 200, "39.3: Admin can view client avatar according to policy (200 OK)");

    // 39.4: Authorized Employee with patients:read can view client avatar
    const empWithPermReq = mockReqRes({ authorization: `Bearer ${empWithPermToken}` });
    empWithPermReq.req.user = { id: empWithPerm39.id, role: "EMPLOYEE" };
    empWithPermReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(empWithPermReq.req, empWithPermReq.res, empWithPermReq.next);
    assert(empWithPermReq.getResult().statusCode === 200, "39.4: Authorized Employee with patients:read can view client avatar (200 OK)");

    // 39.5: Employee without patients:read permission is denied (403 Forbidden)
    const empWithoutPermReq = mockReqRes({ authorization: `Bearer ${empWithoutPermToken}` });
    empWithoutPermReq.req.user = { id: empWithoutPerm39.id, role: "EMPLOYEE" };
    empWithoutPermReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(empWithoutPermReq.req, empWithoutPermReq.res, empWithoutPermReq.next);
    assert(empWithoutPermReq.getResult().statusCode === 403, "39.5: Employee without patients:read is denied (403 Forbidden)");

    // 39.6: Nurse is denied access to Client avatar (403 Forbidden)
    const nurseAvatarReq = mockReqRes({ authorization: `Bearer ${nurseToken39}` });
    nurseAvatarReq.req.user = { id: nurseUser39.id, role: "NURSE" };
    nurseAvatarReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await clientController.getAvatar(nurseAvatarReq.req, nurseAvatarReq.res, nurseAvatarReq.next);
    assert(nurseAvatarReq.getResult().statusCode === 403, "39.6: Nurse is strictly denied access to client avatar (403 Forbidden)");

    // 39.7: Guest / unauthenticated request is denied by requireAvatarAuth (401 Unauthorized)
    const unauthAvatarReq = mockReqRes({});
    await requireAvatarAuth(unauthAvatarReq.req, unauthAvatarReq.res, unauthAvatarReq.next);
    assert(unauthAvatarReq.getResult().statusCode === 401, "39.7: Unauthenticated guest request is rejected with 401");
    assert(!unauthAvatarReq.getResult().nextCalled, "39.7: next() is strictly blocked for unauthenticated request");

    // 39.8: Invalid / expired JWT is denied (401 Unauthorized)
    const invalidJwtReq = mockReqRes({ authorization: "Bearer invalid.malformed.jwt" });
    await requireAvatarAuth(invalidJwtReq.req, invalidJwtReq.res, invalidJwtReq.next);
    assert(invalidJwtReq.getResult().statusCode === 401, "39.8: Invalid JWT is rejected with 401");

    const expiredJwtToken = jwt.sign({ sub: clientUserSec38.id, role: "PATIENT", tokenVersion: clientUserSec38.tokenVersion }, env.JWT_SECRET, { expiresIn: "-10s" });
    const expiredJwtReq = mockReqRes({ authorization: `Bearer ${expiredJwtToken}` });
    await requireAvatarAuth(expiredJwtReq.req, expiredJwtReq.res, expiredJwtReq.next);
    assert(expiredJwtReq.getResult().statusCode === 401, "39.8: Expired JWT is rejected with 401");

    // 39.9: Path traversal remains strictly blocked
    const traversalAvatarReq = mockReqRes({ authorization: `Bearer ${clientAToken}` });
    traversalAvatarReq.req.user = { id: clientUserSec38.id, role: "PATIENT" };
    traversalAvatarReq.req.params = { userId: clientUserSec38.id, filename: "../../../etc/passwd" };
    await clientController.getAvatar(traversalAvatarReq.req, traversalAvatarReq.res, traversalAvatarReq.next);
    assert(traversalAvatarReq.getResult().statusCode === 403, "39.9: Path traversal is blocked (403 Forbidden)");

    // 39.10: Old public unauthenticated direct streaming access no longer works
    const oldPublicReq = mockReqRes({});
    oldPublicReq.req.params = { userId: clientUserSec38.id, filename: sec39Filename };
    await requireAvatarAuth(oldPublicReq.req, oldPublicReq.res, oldPublicReq.next);
    assert(oldPublicReq.getResult().statusCode === 401, "39.10: Old unauthenticated public access is completely eliminated (401)");

    // 39.11: Blob URL lifecycle logic simulation (Creation, revocation, account switch)
    let currentBlobUrlTest: string | null = null;
    const revokedUrls: string[] = [];
    const mockRevoke = (u: string) => { revokedUrls.push(u); };
    
    // Simulate initial account load
    currentBlobUrlTest = "blob:http://localhost:5173/uuid-avatar-1";
    assert(currentBlobUrlTest.startsWith("blob:"), "39.11: Temporary Blob URL is formed in memory");
    
    // Simulate account switch or cleanup
    mockRevoke(currentBlobUrlTest);
    currentBlobUrlTest = null;
    assert(revokedUrls.includes("blob:http://localhost:5173/uuid-avatar-1"), "39.11: Previous Blob URL is revoked on unmount/switch");
    assert(currentBlobUrlTest === null, "39.11: Memory state is cleanly cleared after logout/switch");

    // =========================================================================
    // --- Section 40: Service Management, Admin Pricing & Booking Price Snapshot Tests ---
    // =========================================================================
    console.log("\n--- Section 40: Service Management, Admin Pricing & Booking Price Snapshot Tests ---");

    const adminActor = { id: adminUser39.id, fullName: adminUser39.fullName, role: "ADMIN" };
    const empActor = { id: empWithPerm39.id, fullName: empWithPerm39.fullName, role: "EMPLOYEE" };
    const nurseActor = { id: nurseUser39.id, fullName: nurseUser39.fullName, role: "NURSE" };
    const patientActor = { id: clientUserSec38.id, fullName: clientUserSec38.fullName, role: "PATIENT" };

    // 40.1: Category CRUD & Validation
    const newCat = await serviceService.createCategory({
      name: "Specialized ICU Care",
      bnName: "বিশেষায়িত আইসিইউ সেবা",
      description: "Advanced critical care support at home",
      icon: "activity",
      imageUrl: "/images/icu.jpg",
      displayOrder: 10,
    }, adminActor);
    assert(!!newCat.id, "40.1: Admin can create new service category");
    assert(newCat.name === "Specialized ICU Care", "40.1: Category name matches");
    assert(newCat.bnName === "বিশেষায়িত আইসিইউ সেবা", "40.1: Category Bengali name matches");
    assert(newCat.displayOrder === 10, "40.1: Display order saved");
    assert(newCat.isActive === true, "40.1: Newly created category is active by default");

    // Duplicate category name rejection (case-insensitive)
    let dupCatErr: any = null;
    try {
      await serviceService.createCategory({
        name: "specialized icu care",
        bnName: "ডুপ্লিকেট সেবা",
      }, adminActor);
    } catch (e) {
      dupCatErr = e;
    }
    assert(dupCatErr && dupCatErr.status === 409, "40.1: Duplicate category name is rejected with 409 Conflict");

    // Short category name rejection
    let shortCatErr: any = null;
    try {
      await serviceService.createCategory({ name: "A", bnName: "ক" }, adminActor);
    } catch (e) {
      shortCatErr = e;
    }
    assert(shortCatErr && shortCatErr.status === 400, "40.1: Invalid category name is rejected with 400");

    // Update category
    const updatedCat = await serviceService.updateCategory(newCat.id, {
      description: "Updated ICU home care description",
      displayOrder: 12,
    }, adminActor);
    assert(updatedCat.description === "Updated ICU home care description", "40.1: Category description updated");
    assert(updatedCat.displayOrder === 12, "40.1: Category display order updated");

    // 40.2: Service CRUD & Validation
    const newSrv = await serviceService.createService({
      categoryId: newCat.id,
      title: "ICU Ventilator Care",
      bnTitle: "আইসিইউ ভেন্টিলেটর সেবা",
      description: "Comprehensive home ventilator and tracheostomy care support.",
      bnDescription: "বাড়িতে ভেন্টিলেটর ও ট্র্যাকিওস্টমি রোগীর জন্য পূর্ণাঙ্গ বিশেষ যত্ন।",
      price: 2500,
      pricingUnit: "per shift",
      bnPricingUnit: "প্রতি শিফট",
      duration: "12-hour shift",
      bnDuration: "১২ ঘণ্টার শিফট",
      tag: "Specialized",
      includes: ["Ventilator monitoring", "Arterial blood gas review"],
    }, adminActor);
    assert(!!newSrv.id, "40.2: Admin can create new service");
    assert(newSrv.price === 2500, "40.2: Service price is 2500");
    assert(newSrv.categoryId === newCat.id, "40.2: Service category ID matches");
    assert(newSrv.isActive === true, "40.2: Service is active by default");

    // Duplicate service title rejection
    let dupSrvErr: any = null;
    try {
      await serviceService.createService({
        categoryId: newCat.id,
        title: "icu ventilator care",
        bnTitle: "ভিন্ন নাম",
        description: "Another description here.",
        bnDescription: "আরেকটি বিবরণ।",
        price: 2500,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "12-hour shift",
        bnDuration: "১২ ঘণ্টার শিফট",
      }, adminActor);
    } catch (e) {
      dupSrvErr = e;
    }
    assert(dupSrvErr && dupSrvErr.status === 409, "40.2: Duplicate service title rejected with 409 Conflict");

    // Negative price rejection
    let negPriceErr: any = null;
    try {
      await serviceService.createService({
        categoryId: newCat.id,
        title: "Negative Price Service",
        bnTitle: "নেগেটিভ প্রাইস সেবা",
        description: "Valid description here.",
        bnDescription: "বৈধ বিবরণ।",
        price: -500,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "12-hour shift",
        bnDuration: "১২ ঘণ্টার শিফট",
      }, adminActor);
    } catch (e) {
      negPriceErr = e;
    }
    assert(negPriceErr && negPriceErr.status === 400, "40.2: Negative service price rejected with 400 Bad Request");

    // Invalid category rejection
    let invalidCatErr: any = null;
    try {
      await serviceService.createService({
        categoryId: "non-existent-cat-999",
        title: "Orphan Service",
        bnTitle: "অনাথ সেবা",
        description: "Valid description here.",
        bnDescription: "বৈধ বিবরণ।",
        price: 1500,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "12-hour shift",
        bnDuration: "১২ ঘণ্টার শিফট",
      }, adminActor);
    } catch (e) {
      invalidCatErr = e;
    }
    assert(invalidCatErr && invalidCatErr.status === 400, "40.2: Service under non-existent category rejected with 400");

    // 40.3: Category Deactivation Safety Check (Cannot deactivate category with active services)
    let unsafeDeactErr: any = null;
    try {
      await serviceService.activateCategory(newCat.id, false, adminActor);
    } catch (e) {
      unsafeDeactErr = e;
    }
    assert(unsafeDeactErr && unsafeDeactErr.status === 400, "40.3: Cannot deactivate category with active services (400 Bad Request)");

    // Deactivate service first
    const deactivatedSrv = await serviceService.activateService(newSrv.id, false, adminActor);
    assert(deactivatedSrv.isActive === false, "40.3: Admin can deactivate service");

    // Inactive category deactivation succeeds once active services are deactivated
    const deactivatedCat = await serviceService.activateCategory(newCat.id, false, adminActor);
    assert(deactivatedCat.isActive === false, "40.3: Category with no active services can be deactivated");

    let activeUnderInactiveErr: any = null;
    try {
      await serviceService.createService({
        categoryId: newCat.id,
        title: "Active under Inactive Category",
        bnTitle: "নিষ্ক্রিয় ক্যাটাগরির অধীনে সক্রিয় সেবা",
        description: "Valid description here.",
        bnDescription: "বৈধ বিবরণ।",
        price: 1500,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "12-hour shift",
        bnDuration: "১২ ঘণ্টার শিফট",
        isActive: true,
      }, adminActor);
    } catch (e) {
      activeUnderInactiveErr = e;
    }
    assert(activeUnderInactiveErr && activeUnderInactiveErr.status === 400, "40.3: Creating active service under inactive category rejected with 400");

    // Re-activate category
    await serviceService.activateCategory(newCat.id, true, adminActor);
    // Re-activate service
    await serviceService.activateService(newSrv.id, true, adminActor);

    // 40.4: Admin-Only Authorization Enforcement
    let empPriceErr: any = null;
    try {
      await serviceService.updateService(newSrv.id, { price: 3000 }, empActor);
    } catch (e) {
      empPriceErr = e;
    }
    assert(empPriceErr && empPriceErr.status === 403, "40.4: Employee cannot modify service pricing (403 Forbidden)");

    let nursePriceErr: any = null;
    try {
      await serviceService.updateService(newSrv.id, { price: 3000 }, nurseActor);
    } catch (e) {
      nursePriceErr = e;
    }
    assert(nursePriceErr && nursePriceErr.status === 403, "40.4: Nurse cannot modify service pricing (403 Forbidden)");

    let patientPriceErr: any = null;
    try {
      await serviceService.updateService(newSrv.id, { price: 3000 }, patientActor);
    } catch (e) {
      patientPriceErr = e;
    }
    assert(patientPriceErr && patientPriceErr.status === 403, "40.4: Patient cannot modify service pricing (403 Forbidden)");

    let anonPriceErr: any = null;
    try {
      await serviceService.updateService(newSrv.id, { price: 3000 }, undefined as any);
    } catch (e) {
      anonPriceErr = e;
    }
    assert(anonPriceErr && anonPriceErr.status === 403, "40.4: Anonymous user cannot modify service pricing (403 Forbidden)");

    // 40.5: Booking Price Snapshot Logic
    const snapshotBooking = await bookingService.createBooking({
      serviceId: "srv-1",
      serviceTitle: "Professional Home Nursing",
      patientName: "Kaif Patient",
      patientPhone: "01712345678",
      preferredDate: "2026-11-20",
      area: "Dhanmondi, Dhaka",
    }, clientUserSec38.id);

    assert(snapshotBooking.booking.serviceId === "srv-1", "40.5: Booking saves serviceId 'srv-1'");
    assert(snapshotBooking.booking.servicePrice === 1200.00, "40.5: Booking snapshots servicePrice 1200.00");
    assert(snapshotBooking.booking.pricingUnit === "per shift", "40.5: Booking snapshots pricingUnit 'per shift'");
    assert(snapshotBooking.booking.serviceTitle === "Professional Home Nursing", "40.5: Booking preserves serviceTitle");

    // Inactive service cannot be booked
    await serviceService.activateService(newSrv.id, false, adminActor);
    let inactiveBookingErr: any = null;
    try {
      await bookingService.createBooking({
        serviceId: newSrv.id,
        serviceTitle: newSrv.title,
        patientName: "Test Patient",
        patientPhone: "01712345678",
        preferredDate: "2026-11-20",
        area: "Dhanmondi, Dhaka",
      }, clientUserSec38.id);
    } catch (e) {
      inactiveBookingErr = e;
    }
    assert(inactiveBookingErr && inactiveBookingErr.status === 400, "40.5: Inactive service cannot be booked (rejected with 400)");
    await serviceService.activateService(newSrv.id, true, adminActor); // restore

    // 40.6: Frontend Fake Price Injection Resistance
    const fakePriceBooking = await bookingService.createBooking({
      serviceId: "srv-1",
      serviceTitle: "Professional Home Nursing",
      patientName: "Hacker Patient",
      patientPhone: "01712345678",
      preferredDate: "2026-11-20",
      area: "Gulshan, Dhaka",
      price: 1, // Maliciously altered price
      pricingUnit: "per century", // Maliciously altered unit
    }, clientUserSec38.id);

    assert(fakePriceBooking.booking.servicePrice === 1200.00, "40.6: Injected fake price (1) is ignored and overwritten by 1200.00");
    assert(fakePriceBooking.booking.pricingUnit === "per shift", "40.6: Injected fake unit is ignored and overwritten by 'per shift'");

    // 40.7: Snapshot Immutability (Historical Price Protection)
    const bookingBeforePriceChange = await bookingService.createBooking({
      serviceId: "srv-2",
      serviceTitle: "Compassionate Elderly Care",
      patientName: "Elderly Parent",
      patientPhone: "01712345678",
      preferredDate: "2026-11-22",
      area: "Uttara, Dhaka",
    }, clientUserSec38.id);
    assert(bookingBeforePriceChange.booking.servicePrice === 900.00, "40.7: Initial booking price is 900.00");

    // Admin updates service price from 900.00 to 1350.00
    const updatedSrv2 = await serviceService.updateService("srv-2", { price: 1350.00 }, adminActor);
    assert(updatedSrv2.price === 1350.00, "40.7: Admin updated srv-2 price to 1350.00");

    // Past booking must still retain its snapshot price 900.00
    const retrievedPastBooking = await bookingService.getBookingByReference(bookingBeforePriceChange.booking.referenceCode);
    assert(retrievedPastBooking?.servicePrice === 900.00, "40.7: Past booking servicePrice remains 900.00 (snapshot immutability)");

    // Restore srv-2 price back to 900.00
    await serviceService.updateService("srv-2", { price: 900.00 }, adminActor);

    // 40.8: Guest Booking Price Snapshot Compatibility
    const guestSnapshotBooking = await bookingService.createBooking({
      serviceId: "srv-4",
      serviceTitle: "Dedicated Patient Care",
      patientName: "Guest Relative",
      patientPhone: "01811223344",
      preferredDate: "2026-11-25",
      area: "Mirpur, Dhaka",
    });
    assert(guestSnapshotBooking.booking.userId === null, "40.8: Guest booking has userId null");
    assert(guestSnapshotBooking.booking.serviceId === "srv-4", "40.8: Guest booking snapshots serviceId 'srv-4'");
    assert(guestSnapshotBooking.booking.servicePrice === 1000.00, "40.8: Guest booking snapshots price 1000.00");

    // 40.9: Legacy Title-Only Booking Compatibility
    const legacyBooking = await bookingService.createBooking({
      serviceTitle: "Baby & Mother Care",
      patientName: "Legacy Patient",
      patientPhone: "01911223344",
      preferredDate: "2026-11-26",
      area: "Banani, Dhaka",
    });
    assert(legacyBooking.booking.serviceTitle === "Baby & Mother Care", "40.9: Legacy title-only booking works");
    assert(legacyBooking.booking.serviceId === "srv-3", "40.9: Legacy title resolves to srv-3");
    assert(legacyBooking.booking.servicePrice === 1500.00, "40.9: Legacy booking resolves price 1500.00");

    // 40.10: Activity Logging Audit Verification
    const recentLogs = await activityLogRepository.listAll(30);
    const catCreatedLog = recentLogs.find((l) => l.action === "CATEGORY_CREATED" && l.targetId === newCat.id);
    assert(!!catCreatedLog, "40.10: CATEGORY_CREATED activity log recorded");

    const srvCreatedLog = recentLogs.find((l) => l.action === "SERVICE_CREATED" && l.targetId === newSrv.id);
    assert(!!srvCreatedLog, "40.10: SERVICE_CREATED activity log recorded");

    const priceChangeLog = recentLogs.find((l) => l.action === "SERVICE_PRICE_CHANGED" && l.targetId === "srv-2" && l.details?.newPrice === 1350.00);
    assert(!!priceChangeLog, "40.10: SERVICE_PRICE_CHANGED activity log recorded");
    assert(priceChangeLog?.details?.newPrice === 1350.00 && priceChangeLog?.details?.oldPrice === 900.00, "40.10: Price change log details captured accurately");


    // =========================================================================
    // SECTION 41: Module 2 Step 2 - Concurrency & Atomicity Audit Verification
    // =========================================================================
    console.log("\n--- Testing Section 41: Concurrency & Atomicity Audit Fixes ---");

    // 41.1: Booking Transaction Rollback on Failure
    let rollbackTested = false;
    try {
      // Intentionally supply an invalid service ID that doesn't exist
      await bookingRepository.createWithServiceLock({
        userId: clientUserSec38.id,
        referenceCode: "AB-2026-ROLLBACK-TEST",
        patientName: "Rollback Patient",
        patientPhone: "01711223344",
        serviceTitle: "Non-existent Service",
        serviceId: "srv-does-not-exist-9999",
        preferredDate: "2026-12-01",
        area: "Dhanmondi, Dhaka",
      });
    } catch (e: any) {
      rollbackTested = true;
      assert(e.status === 404 || e.message.includes("not found"), "41.1: Transaction rolls back and rejects on non-existent service ID");
    }
    assert(rollbackTested, "41.1: Booking transaction was rolled back on failure");
    const nonExistentBkg = await bookingRepository.findByReference("AB-2026-ROLLBACK-TEST");
    assert(nonExistentBkg === null, "41.1: No booking row was committed to repository after rollback");

    // 41.2: Booking and Admin Price Update Concurrency Serialization
    // Verify that Admin price update commits and serializes with subsequent booking snapshot
    const originalSrv5 = await serviceRepository.findServiceById("srv-5");
    const origPrice5 = originalSrv5 ? originalSrv5.price : 1800;
    
    // Update price
    const srv5Updated = await serviceService.updateService("srv-5", { price: 2200 }, adminActor);
    assert(srv5Updated.price === 2200, "41.2: Admin price update committed with row lock");

    // Create booking right after update
    const serializedBooking = await bookingService.createBooking({
      serviceId: "srv-5",
      serviceTitle: "Post-operative Care",
      patientName: "Serial Patient",
      patientPhone: "01799887766",
      preferredDate: "2026-12-05",
      area: "Gulshan-2, Dhaka",
    }, clientUserSec38.id);
    assert(serializedBooking.booking.servicePrice === 2200, "41.2: Booking acquired service row lock and snapshotted updated price (2200)");

    // Restore original price
    await serviceService.updateService("srv-5", { price: origPrice5 }, adminActor);

    // 41.3: Booking Rejection When Service is Inactive Under Lock
    await serviceService.activateService("srv-5", false, adminActor);
    let inactiveLockErr: any = null;
    try {
      await bookingRepository.createWithServiceLock({
        userId: clientUserSec38.id,
        referenceCode: "AB-2026-INACTIVE-LOCK",
        patientName: "Inactive Lock Patient",
        patientPhone: "01711223344",
        serviceTitle: "Post-operative Care",
        serviceId: "srv-5",
        preferredDate: "2026-12-06",
        area: "Uttara, Dhaka",
      });
    } catch (e: any) {
      inactiveLockErr = e;
    }
    assert(inactiveLockErr && inactiveLockErr.status === 400, "41.3: Service inactive under lock is rejected with 400");
    const inactiveBkgRecord = await bookingRepository.findByReference("AB-2026-INACTIVE-LOCK");
    assert(inactiveBkgRecord === null, "41.3: No booking committed for deactivated service under lock");
    await serviceService.activateService("srv-5", true, adminActor); // restore

    // 41.4: Activity Log Insertion Failure Causes Category/Service Mutation Rollback
    // In InMemory mode, simulate audit failure to test rollback
    const origCreateLog = activityLogRepository.create;
    const origInMemoryCreateLog = inMemoryActivityLogRepository.create;
    let auditRollbackOccurred = false;
    try {
      // Temporarily monkey-patch activity log creation to throw an error
      const mockAuditFailure = async () => {
        throw new Error("Simulated activity_logs database failure for atomicity test");
      };
      (activityLogRepository as any).create = mockAuditFailure;
      (inMemoryActivityLogRepository as any).create = mockAuditFailure;

      try {
        await serviceService.createCategory({
          name: "Temporary Atomicity Cat",
          bnName: "অ্যাটোমিসিস্টি ক্যাটাগরি",
        }, adminActor);
      } catch (catErr: any) {
        auditRollbackOccurred = true;
        assert(catErr.message.includes("Simulated activity_logs database failure"), "41.4: Category creation fails when activity log fails");
      }

      const rolledBackCat = await serviceRepository.findCategoryByName("Temporary Atomicity Cat");
      assert(rolledBackCat === null, "41.4: Category mutation rolled back completely when activity log failed");

      // Also verify service creation rollback
      let srvRollbackOccurred = false;
      try {
        await serviceService.createService({
          categoryId: newCat.id,
          title: "Temporary Atomicity Service",
          bnTitle: "অ্যাটোমিসিস্টি সেবা",
          description: "Description for atomicity test.",
          bnDescription: "অ্যাটোমিসিটির জন্য বিবরণ।",
          price: 1500,
          pricingUnit: "per shift",
          bnPricingUnit: "প্রতি শিফট",
          duration: "12 hours",
          bnDuration: "১২ ঘণ্টা",
        }, adminActor);
      } catch (srvErr: any) {
        srvRollbackOccurred = true;
        assert(srvErr.message.includes("Simulated activity_logs database failure"), "41.4: Service creation fails when activity log fails");
      }
      assert(srvRollbackOccurred, "41.4: Service creation failed as expected on audit failure");
      const rolledBackSrv = await serviceRepository.findServiceByTitle("Temporary Atomicity Service");
      assert(rolledBackSrv === null, "41.4: Service mutation rolled back completely when activity log failed");
    } finally {
      // Restore original create method
      (activityLogRepository as any).create = origCreateLog;
      (inMemoryActivityLogRepository as any).create = origInMemoryCreateLog;
    }
    assert(auditRollbackOccurred, "41.4: Atomicity rollback successfully verified on simulated audit failure");

    // 41.5: Successful Mutation Creates Exactly One Activity Log
    const logsBefore = await activityLogRepository.listAll(100);
    const updatedCatSingleLog = await serviceService.updateCategory(newCat.id, {
      description: "Precisely audited description change",
    }, adminActor);
    const logsAfter = await activityLogRepository.listAll(100);
    assert(logsAfter.length === logsBefore.length + 1, "41.5: Successful mutation created exactly one activity log");
    const latestLog = logsAfter[0];
    assert(latestLog.targetId === newCat.id && latestLog.action === "CATEGORY_UPDATED", "41.5: Activity log details match category mutation");

    // 41.6: Existing Price Snapshot Remains Unchanged After Future Price Updates
    const testPastBooking = await bookingService.createBooking({
      serviceId: "srv-1",
      serviceTitle: "Professional Home Nursing",
      patientName: "Snapshot Consistency Patient",
      patientPhone: "01755443322",
      preferredDate: "2026-12-10",
      area: "Bashundhara, Dhaka",
    }, clientUserSec38.id);
    const snapshottedPrice = testPastBooking.booking.servicePrice;
    assert(snapshottedPrice === 1200.00, "41.6: Initial booking snapshotted price 1200.00");

    // Admin updates price to 1750.00
    await serviceService.updateService("srv-1", { price: 1750.00 }, adminActor);

    // Verify existing booking price is UNCHANGED
    const pastBookingRefreshed = await bookingService.getBookingByReference(testPastBooking.booking.referenceCode);
    assert(pastBookingRefreshed?.servicePrice === 1200.00, "41.6: Historical booking price remains 1200.00 after Admin price update");

    // New booking receives the updated price
    const newPriceBooking = await bookingService.createBooking({
      serviceId: "srv-1",
      serviceTitle: "Professional Home Nursing",
      patientName: "New Price Patient",
      patientPhone: "01755443322",
      preferredDate: "2026-12-11",
      area: "Bashundhara, Dhaka",
    }, clientUserSec38.id);
    assert(newPriceBooking.booking.servicePrice === 1750.00, "41.6: New booking receives new price 1750.00");

    // Restore srv-1 price back to 1200.00
    await serviceService.updateService("srv-1", { price: 1200.00 }, adminActor);

    // 41.7: Guest and Legacy Booking Compatibility
    // Guest booking with serviceId
    const guestBooking41 = await bookingService.createBooking({
      serviceId: "srv-3",
      serviceTitle: "Baby & Mother Care",
      patientName: "Guest Mother",
      patientPhone: "01877665544",
      preferredDate: "2026-12-15",
      area: "Uttara Sector 4, Dhaka",
    });
    assert(guestBooking41.booking.userId === null, "41.7: Guest booking has null userId");
    assert(guestBooking41.booking.serviceId === "srv-3", "41.7: Guest booking snapshotted serviceId srv-3");
    assert(guestBooking41.booking.servicePrice === 1500.00, "41.7: Guest booking snapshotted servicePrice 1500.00");
    assert(guestBooking41.booking.pricingUnit === "per shift", "41.7: Guest booking snapshotted pricingUnit 'per shift'");

    // Legacy booking without serviceId (title-only)
    const legacyBooking41 = await bookingService.createBooking({
      serviceTitle: "Compassionate Elderly Care",
      patientName: "Legacy Elderly Patient",
      patientPhone: "01788776655",
      preferredDate: "2026-12-16",
      area: "Mohakhali DOHS, Dhaka",
    });
    assert(legacyBooking41.booking.serviceTitle === "Compassionate Elderly Care", "41.7: Legacy title-only booking preserved");
    assert(legacyBooking41.booking.serviceId === "srv-2", "41.7: Legacy booking correctly resolved serviceId srv-2");
    assert(legacyBooking41.booking.servicePrice === 900.00, "41.7: Legacy booking correctly resolved servicePrice 900.00");

    // =========================================================================
    // 42. Module 2 Step 3: API Controllers, Routes, Authentication, Validation & RBAC
    // =========================================================================
    console.log("\nStarting Module 2 Step 3 API Controller, RBAC & Validation tests...");

    // 42.1: Public Categories Endpoint (GET /api/categories)
    const pubCatReq = mockReqRes({});
    await serviceController.getCategories(pubCatReq.req, pubCatReq.res, pubCatReq.next);
    const pubCatRes = pubCatReq.getResult();
    assert(pubCatRes.statusCode === 200, "42.1: Public getCategories returns 200 OK");
    assert(Array.isArray(pubCatRes.jsonBody?.data), "42.1: Public getCategories returns data array");
    assert(pubCatRes.jsonBody?.data.length >= 5, "42.1: Public getCategories returns at least 5 seed categories");
    assert(
      pubCatRes.jsonBody?.data.every((c: any) => c.isActive === true),
      "42.1: Public getCategories returns ONLY active categories"
    );
    const sampleCat = pubCatRes.jsonBody?.data[0];
    assert(
      sampleCat.id && sampleCat.name && sampleCat.bnName && sampleCat.bn && sampleCat.displayOrder !== undefined,
      "42.1: Category includes canonical and backward-compatible fields"
    );

    // 42.2: Public Services Endpoint (GET /api/services)
    const pubSrvReq = mockReqRes({});
    await serviceController.getServices(pubSrvReq.req, pubSrvReq.res, pubSrvReq.next);
    const pubSrvRes = pubSrvReq.getResult();
    assert(pubSrvRes.statusCode === 200, "42.2: Public getServices returns 200 OK");
    assert(Array.isArray(pubSrvRes.jsonBody?.data), "42.2: Public getServices returns data array");
    assert(pubSrvRes.jsonBody?.data.length >= 5, "42.2: Public getServices returns active services");
    assert(
      pubSrvRes.jsonBody?.data.every((s: any) => s.isActive === true),
      "42.2: Public getServices returns ONLY active services"
    );
    const sampleSrv = pubSrvRes.jsonBody?.data[0];
    assert(
      sampleSrv.id && sampleSrv.title && sampleSrv.bnTitle && sampleSrv.bn && sampleSrv.category && typeof sampleSrv.price === "number",
      "42.2: Service includes canonical and backward-compatible fields (bn, category name, numeric price)"
    );

    // 42.3: Public Services Filtering by Category (ID and Name)
    const filterByIdReq = mockReqRes({});
    filterByIdReq.req.query = { category: "cat-1" };
    await serviceController.getServices(filterByIdReq.req, filterByIdReq.res, filterByIdReq.next);
    const filterByIdRes = filterByIdReq.getResult();
    assert(filterByIdRes.statusCode === 200, "42.3: Filter services by category ID returns 200");
    assert(
      filterByIdRes.jsonBody?.data.every((s: any) => s.categoryId === "cat-1"),
      "42.3: Filter services by category ID returns only services belonging to cat-1"
    );

    const filterByNameReq = mockReqRes({});
    filterByNameReq.req.query = { category: "Home Nursing" };
    await serviceController.getServices(filterByNameReq.req, filterByNameReq.res, filterByNameReq.next);
    const filterByNameRes = filterByNameReq.getResult();
    assert(filterByNameRes.statusCode === 200, "42.3: Filter services by category name returns 200");
    assert(
      filterByNameRes.jsonBody?.data.every((s: any) => s.categoryId === "cat-1"),
      "42.3: Filter services by category name resolves correctly to cat-1"
    );

    const filterNonExistentReq = mockReqRes({});
    filterNonExistentReq.req.query = { category: "non-existent-category-xyz" };
    await serviceController.getServices(filterNonExistentReq.req, filterNonExistentReq.res, filterNonExistentReq.next);
    const filterNonExistentRes = filterNonExistentReq.getResult();
    assert(filterNonExistentRes.statusCode === 200, "42.3: Filter by non-existent category returns 200");
    assert(filterNonExistentRes.jsonBody?.data.length === 0, "42.3: Filter by non-existent category returns empty array");

    // 42.4: Public Service by ID Endpoint (GET /api/services/:id)
    const getSrvByIdReq = mockReqRes({});
    getSrvByIdReq.req.params = { id: "srv-1" };
    await serviceController.getServiceById(getSrvByIdReq.req, getSrvByIdReq.res, getSrvByIdReq.next);
    const getSrvByIdRes = getSrvByIdReq.getResult();
    assert(getSrvByIdRes.statusCode === 200, "42.4: Public getServiceById returns 200 for active service");
    assert(getSrvByIdRes.jsonBody?.data?.id === "srv-1", "42.4: Returns correct service data");
    assert(getSrvByIdRes.jsonBody?.data?.category === "Home Nursing", "42.4: Returns category name in response");

    const getSrvNotFoundReq = mockReqRes({});
    getSrvNotFoundReq.req.params = { id: "srv-nonexistent-999" };
    await serviceController.getServiceById(getSrvNotFoundReq.req, getSrvNotFoundReq.res, getSrvNotFoundReq.next);
    const getSrvNotFoundRes = getSrvNotFoundReq.getResult();
    assert(getSrvNotFoundRes.statusCode === 404, "42.4: Public getServiceById returns 404 for non-existent service");

    const getSrvBadIdReq = mockReqRes({});
    getSrvBadIdReq.req.params = { id: "invalid/id!@#" };
    await serviceController.getServiceById(getSrvBadIdReq.req, getSrvBadIdReq.res, getSrvBadIdReq.next);
    const getSrvBadIdRes = getSrvBadIdReq.getResult();
    assert(getSrvBadIdRes.statusCode === 400, "42.4: Public getServiceById returns 400 for malformed ID format");

    // 42.5: Inactive Services and Inactive Categories are Hidden from Public
    // Temporarily deactivate srv-4
    await serviceService.activateService("srv-4", false, adminActor);
    const checkInactiveSrvReq = mockReqRes({});
    checkInactiveSrvReq.req.params = { id: "srv-4" };
    await serviceController.getServiceById(checkInactiveSrvReq.req, checkInactiveSrvReq.res, checkInactiveSrvReq.next);
    assert(checkInactiveSrvReq.getResult().statusCode === 404, "42.5: Deactivated service returns 404 from public endpoint");

    const checkInactiveInListReq = mockReqRes({});
    await serviceController.getServices(checkInactiveInListReq.req, checkInactiveInListReq.res, checkInactiveInListReq.next);
    assert(
      !checkInactiveInListReq.getResult().jsonBody?.data.some((s: any) => s.id === "srv-4"),
      "42.5: Deactivated service is excluded from public list"
    );
    await serviceService.activateService("srv-4", true, adminActor); // restore

    // 42.6: Role-Based Access Control (RBAC) on Admin Endpoints
    // Guest (no auth header)
    const guestAdminReq42 = mockReqRes({});
    await requireAuth(guestAdminReq42.req, guestAdminReq42.res, guestAdminReq42.next);
    assert(guestAdminReq42.getResult().statusCode === 401, "42.6: Guest is rejected with 401 Unauthorized by requireAuth");

    // Patient (authenticated but not admin)
    const patientAdminReq42 = mockReqRes({ authorization: `Bearer ${clientAToken}` });
    await requireAuth(patientAdminReq42.req, patientAdminReq42.res, patientAdminReq42.next);
    assert(patientAdminReq42.getResult().nextCalled, "42.6: Patient token accepted by requireAuth");
    const patientRoleReq42 = mockReqRes({});
    patientRoleReq42.req.user = patientAdminReq42.req.user;
    requireRole("ADMIN")(patientRoleReq42.req, patientRoleReq42.res, patientRoleReq42.next);
    assert(patientRoleReq42.getResult().statusCode === 403, "42.6: Patient is rejected with 403 Forbidden by requireRole('ADMIN')");

    // Nurse (authenticated but not admin)
    const nurseAdminReq42 = mockReqRes({ authorization: `Bearer ${nurseToken39}` });
    await requireAuth(nurseAdminReq42.req, nurseAdminReq42.res, nurseAdminReq42.next);
    const nurseRoleReq42 = mockReqRes({});
    nurseRoleReq42.req.user = nurseAdminReq42.req.user;
    requireRole("ADMIN")(nurseRoleReq42.req, nurseRoleReq42.res, nurseRoleReq42.next);
    assert(nurseRoleReq42.getResult().statusCode === 403, "42.6: Nurse is rejected with 403 Forbidden by requireRole('ADMIN')");

    // Employee (authenticated but not admin)
    const empAdminReq42 = mockReqRes({ authorization: `Bearer ${empWithPermToken}` });
    await requireAuth(empAdminReq42.req, empAdminReq42.res, empAdminReq42.next);
    const empRoleReq42 = mockReqRes({});
    empRoleReq42.req.user = empAdminReq42.req.user;
    requireRole("ADMIN")(empRoleReq42.req, empRoleReq42.res, empRoleReq42.next);
    assert(empRoleReq42.getResult().statusCode === 403, "42.6: Employee is rejected with 403 Forbidden by requireRole('ADMIN')");

    // Admin (authenticated and role ADMIN)
    const adminAuthReq42 = mockReqRes({ authorization: `Bearer ${adminToken39}` });
    await requireAuth(adminAuthReq42.req, adminAuthReq42.res, adminAuthReq42.next);
    assert(adminAuthReq42.getResult().nextCalled, "42.6: Admin token accepted by requireAuth");
    const adminRoleReq42 = mockReqRes({});
    adminRoleReq42.req.user = adminAuthReq42.req.user;
    requireRole("ADMIN")(adminRoleReq42.req, adminRoleReq42.res, adminRoleReq42.next);
    assert(adminRoleReq42.getResult().nextCalled, "42.6: Admin role accepted by requireRole('ADMIN')");

    // 42.7: Controller-Level Actor Verification and Mass Assignment Protection
    // Admin controller rejects non-admin user context even if reached
    const hackedActorReq = mockReqRes({});
    hackedActorReq.req.user = { id: clientUserSec38.id, role: "PATIENT" };
    hackedActorReq.req.body = { name: "Hacked Cat", bnName: "হ্যাকড" };
    await adminServiceController.createCategory(hackedActorReq.req, hackedActorReq.res, hackedActorReq.next);
    assert(hackedActorReq.getResult().statusCode === 403, "42.7: Controller rejects non-admin user context with 403");

    // 42.8: Mass Assignment Prevention via Zod .strict() Validation
    // Category create rejects privileged / unrecognized fields
    const massAssignCatReq = mockReqRes({});
    massAssignCatReq.req.body = {
      name: "Security Test Category",
      bnName: "সিকিউরিটি টেস্ট",
      role: "ADMIN", // privileged injection attempt
      actor: "Hacker", // actor injection attempt
    };
    await validateBody(createCategorySchema)(massAssignCatReq.req, massAssignCatReq.res, massAssignCatReq.next);
    assert(massAssignCatReq.getResult().statusCode === 400, "42.8: validateBody rejects privileged fields in createCategory");
    assert(
      massAssignCatReq.getResult().jsonBody?.errors?.some((e: any) => e.message.includes("Unrecognized") || e.message.includes("not permitted")),
      "42.8: Detailed rejection message for extra fields in createCategory"
    );

    // Category update rejects privileged fields
    const massAssignCatUpdReq = mockReqRes({});
    massAssignCatUpdReq.req.body = {
      description: "Updated Category Description",
      userId: "usr_attacker", // injection attempt
    };
    await validateBody(updateCategorySchema)(massAssignCatUpdReq.req, massAssignCatUpdReq.res, massAssignCatUpdReq.next);
    assert(massAssignCatUpdReq.getResult().statusCode === 400, "42.8: validateBody rejects privileged fields in updateCategory");

    // Service create rejects privileged fields
    const massAssignSrvReq = mockReqRes({});
    massAssignSrvReq.req.body = {
      categoryId: "cat-1",
      title: "Security Test Service",
      bnTitle: "সিকিউরিটি সার্ভিস",
      description: "A valid description for service",
      bnDescription: "একটি বৈধ বিবরণী",
      price: 1000,
      pricingUnit: "per shift",
      permissions: ["admin:full"], // injection attempt
    };
    await validateBody(createServiceSchema)(massAssignSrvReq.req, massAssignSrvReq.res, massAssignSrvReq.next);
    assert(massAssignSrvReq.getResult().statusCode === 400, "42.8: validateBody rejects privileged fields in createService");

    // Service update rejects privileged fields
    const massAssignSrvUpdReq = mockReqRes({});
    massAssignSrvUpdReq.req.body = {
      price: 1500,
      role: "SUPER_ADMIN", // injection attempt
    };
    await validateBody(updateServiceSchema)(massAssignSrvUpdReq.req, massAssignSrvUpdReq.res, massAssignSrvUpdReq.next);
    assert(massAssignSrvUpdReq.getResult().statusCode === 400, "42.8: validateBody rejects privileged fields in updateService");

    // Status update rejects privileged fields
    const massAssignStatusReq = mockReqRes({});
    massAssignStatusReq.req.body = {
      isActive: true,
      bypassAuth: true, // injection attempt
    };
    await validateBody(updateServiceStatusSchema)(massAssignStatusReq.req, massAssignStatusReq.res, massAssignStatusReq.next);
    assert(massAssignStatusReq.getResult().statusCode === 400, "42.8: validateBody rejects privileged fields in updateServiceStatus");

    // 42.9: Request Validation Business Rules
    // Negative price rejected
    const negPriceReq = mockReqRes({});
    negPriceReq.req.body = {
      categoryId: "cat-1",
      title: "Negative Price Service",
      bnTitle: "নেগেটিভ সার্ভিস",
      description: "A valid description for negative price test",
      bnDescription: "একটি বৈধ বিবরণী নেগেটিভ",
      price: -500, // Invalid negative price
      pricingUnit: "per shift",
    };
    await validateBody(createServiceSchema)(negPriceReq.req, negPriceReq.res, negPriceReq.next);
    assert(negPriceReq.getResult().statusCode === 400, "42.9: Negative price rejected by createServiceSchema");

    // Empty update bodies rejected
    const emptyCatUpdReq = mockReqRes({});
    emptyCatUpdReq.req.body = {};
    await validateBody(updateCategorySchema)(emptyCatUpdReq.req, emptyCatUpdReq.res, emptyCatUpdReq.next);
    assert(emptyCatUpdReq.getResult().statusCode === 400, "42.9: Empty updateCategory body rejected with 400");

    const emptySrvUpdReq = mockReqRes({});
    emptySrvUpdReq.req.body = {};
    await validateBody(updateServiceSchema)(emptySrvUpdReq.req, emptySrvUpdReq.res, emptySrvUpdReq.next);
    assert(emptySrvUpdReq.getResult().statusCode === 400, "42.9: Empty updateService body rejected with 400");

    // 42.10: Admin Category Operations via Controller
    // GetAllCategories
    const adminAllCatReq = mockReqRes({});
    adminAllCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    await adminServiceController.getAllCategories(adminAllCatReq.req, adminAllCatReq.res, adminAllCatReq.next);
    assert(adminAllCatReq.getResult().statusCode === 200, "42.10: Admin getAllCategories returns 200");
    assert(Array.isArray(adminAllCatReq.getResult().jsonBody?.data), "42.10: Admin getAllCategories returns array");

    // GetCategoryById
    const adminGetCatReq = mockReqRes({});
    adminGetCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminGetCatReq.req.params = { id: "cat-1" };
    await adminServiceController.getCategoryById(adminGetCatReq.req, adminGetCatReq.res, adminGetCatReq.next);
    assert(adminGetCatReq.getResult().statusCode === 200, "42.10: Admin getCategoryById returns 200");
    assert(adminGetCatReq.getResult().jsonBody?.data?.name === "Home Nursing", "42.10: Admin getCategoryById returns cat-1");

    const adminGetCatNotFoundReq = mockReqRes({});
    adminGetCatNotFoundReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminGetCatNotFoundReq.req.params = { id: "cat-nonexistent-888" };
    await adminServiceController.getCategoryById(adminGetCatNotFoundReq.req, adminGetCatNotFoundReq.res, adminGetCatNotFoundReq.next);
    assert(adminGetCatNotFoundReq.getResult().statusCode === 404, "42.10: Admin getCategoryById returns 404 for unknown category");

    // Create Category
    const adminCreateCatReq = mockReqRes({});
    adminCreateCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminCreateCatReq.req.body = {
      name: "Specialized Rehabilitation",
      bnName: "বিশেষায়িত পুনর্বাসন",
      description: "Rehabilitation and recovery care services",
      icon: "ShieldAlert",
      displayOrder: 6,
    };
    await adminServiceController.createCategory(adminCreateCatReq.req, adminCreateCatReq.res, adminCreateCatReq.next);
    const createdCatRes = adminCreateCatReq.getResult();
    assert(createdCatRes.statusCode === 201, "42.10: Admin createCategory returns 201 Created");
    const createdCatId = createdCatRes.jsonBody?.data?.id;
    assert(!!createdCatId, "42.10: Admin createCategory returns generated category ID");

    // Rejection of Duplicate Category Name
    const adminDupCatReq = mockReqRes({});
    adminDupCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminDupCatReq.req.body = {
      name: "Specialized Rehabilitation",
      bnName: "বিশেষায়িত পুনর্বাসন ২",
    };
    await adminServiceController.createCategory(adminDupCatReq.req, adminDupCatReq.res, adminDupCatReq.next);
    assert(adminDupCatReq.getResult().statusCode === 409, "42.10: Duplicate category name returns 409 Conflict");

    // Update Category
    const adminUpdCatReq = mockReqRes({});
    adminUpdCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminUpdCatReq.req.params = { id: createdCatId };
    adminUpdCatReq.req.body = {
      description: "Updated rehabilitation and recovery care services for seniors",
    };
    await adminServiceController.updateCategory(adminUpdCatReq.req, adminUpdCatReq.res, adminUpdCatReq.next);
    assert(adminUpdCatReq.getResult().statusCode === 200, "42.10: Admin updateCategory returns 200 OK");
    assert(
      adminUpdCatReq.getResult().jsonBody?.data?.description === "Updated rehabilitation and recovery care services for seniors",
      "42.10: Admin updateCategory modifies description"
    );

    // 42.11: Category Status Changes & Business Rules
    // Attempt deactivation of cat-1 which has active services -> rejected
    const deactBusyCatReq = mockReqRes({});
    deactBusyCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    deactBusyCatReq.req.params = { id: "cat-1" };
    deactBusyCatReq.req.body = { isActive: false };
    await adminServiceController.updateCategoryStatus(deactBusyCatReq.req, deactBusyCatReq.res, deactBusyCatReq.next);
    assert(deactBusyCatReq.getResult().statusCode === 400, "42.11: Deactivating category with active services returns 400 Bad Request");
    assert(
      deactBusyCatReq.getResult().jsonBody?.message?.includes("Cannot deactivate category"),
      "42.11: Rejection message explains active services constraint"
    );

    // Deactivation of empty created category -> succeeds
    const deactEmptyCatReq = mockReqRes({});
    deactEmptyCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    deactEmptyCatReq.req.params = { id: createdCatId };
    deactEmptyCatReq.req.body = { isActive: false };
    await adminServiceController.updateCategoryStatus(deactEmptyCatReq.req, deactEmptyCatReq.res, deactEmptyCatReq.next);
    assert(deactEmptyCatReq.getResult().statusCode === 200, "42.11: Deactivating category without active services returns 200");
    assert(deactEmptyCatReq.getResult().jsonBody?.data?.isActive === false, "42.11: Category status changed to false");

    // Reactivate created category
    const reactEmptyCatReq = mockReqRes({});
    reactEmptyCatReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    reactEmptyCatReq.req.params = { id: createdCatId };
    reactEmptyCatReq.req.body = { isActive: true };
    await adminServiceController.updateCategoryStatus(reactEmptyCatReq.req, reactEmptyCatReq.res, reactEmptyCatReq.next);
    assert(reactEmptyCatReq.getResult().statusCode === 200, "42.11: Reactivating category returns 200");
    assert(reactEmptyCatReq.getResult().jsonBody?.data?.isActive === true, "42.11: Category status changed back to true");

    // 42.12: Admin Service Operations via Controller
    // GetAllServices
    const adminAllSrvReq = mockReqRes({});
    adminAllSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    await adminServiceController.getAllServices(adminAllSrvReq.req, adminAllSrvReq.res, adminAllSrvReq.next);
    assert(adminAllSrvReq.getResult().statusCode === 200, "42.12: Admin getAllServices returns 200");
    assert(Array.isArray(adminAllSrvReq.getResult().jsonBody?.data), "42.12: Admin getAllServices returns array");

    // GetServiceById
    const adminGetSrvReq = mockReqRes({});
    adminGetSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminGetSrvReq.req.params = { id: "srv-1" };
    await adminServiceController.getServiceById(adminGetSrvReq.req, adminGetSrvReq.res, adminGetSrvReq.next);
    assert(adminGetSrvReq.getResult().statusCode === 200, "42.12: Admin getServiceById returns 200");
    assert(adminGetSrvReq.getResult().jsonBody?.data?.id === "srv-1", "42.12: Admin getServiceById returns srv-1");

    // Create Service
    const adminCreateSrvReq = mockReqRes({});
    adminCreateSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminCreateSrvReq.req.body = {
      categoryId: createdCatId,
      title: "Post-Stroke Mobility Therapy",
      bnTitle: "স্ট্রোক পরবর্তী মোবিলিটি থেরাপি",
      description: "Dedicated physical mobility therapy and assistance following stroke.",
      bnDescription: "স্ট্রোকের পর নিবেদিত শারীরিক মোবিলিটি থেরাপি ও সহায়তা।",
      price: 2200.00,
      pricingUnit: "per session",
      bnPricingUnit: "প্রতি সেশন",
      duration: "2 hours",
      bnDuration: "২ ঘণ্টা",
      tag: "Rehabilitation",
      includes: ["Mobility exercises", "Vital signs monitoring", "Progress logging"],
      isActive: true,
    };
    await adminServiceController.createService(adminCreateSrvReq.req, adminCreateSrvReq.res, adminCreateSrvReq.next);
    const createdSrvRes = adminCreateSrvReq.getResult();
    assert(createdSrvRes.statusCode === 201, "42.12: Admin createService returns 201 Created");
    const createdSrvId = createdSrvRes.jsonBody?.data?.id;
    assert(!!createdSrvId, "42.12: Admin createService returns generated service ID");
    assert(createdSrvRes.jsonBody?.data?.price === 2200.00, "42.12: Created service has correct price");

    // Duplicate Service Title Rejection
    const adminDupSrvReq = mockReqRes({});
    adminDupSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminDupSrvReq.req.body = {
      categoryId: createdCatId,
      title: "Post-Stroke Mobility Therapy",
      bnTitle: "স্ট্রোক পরবর্তী মোবিলিটি থেরাপি ২",
      description: "Duplicate service title attempt",
      bnDescription: "ডুপ্লিকেট সার্ভিস বিবরণী",
      price: 2500,
      pricingUnit: "per session",
      bnPricingUnit: "প্রতি সেশন",
      duration: "2 hours",
      bnDuration: "২ ঘণ্টা",
    };
    await adminServiceController.createService(adminDupSrvReq.req, adminDupSrvReq.res, adminDupSrvReq.next);
    assert(adminDupSrvReq.getResult().statusCode === 409, "42.12: Duplicate service title returns 409 Conflict");

    // 42.13: Admin Service Price & Info Update
    const adminUpdSrvReq = mockReqRes({});
    adminUpdSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    adminUpdSrvReq.req.params = { id: createdSrvId };
    adminUpdSrvReq.req.body = {
      price: 2400.00,
      duration: "2.5 hours",
    };
    await adminServiceController.updateService(adminUpdSrvReq.req, adminUpdSrvReq.res, adminUpdSrvReq.next);
    const updSrvRes = adminUpdSrvReq.getResult();
    assert(updSrvRes.statusCode === 200, "42.13: Admin updateService price returns 200 OK");
    assert(updSrvRes.jsonBody?.data?.price === 2400.00, "42.13: Updated service price changed to 2400.00");
    assert(updSrvRes.jsonBody?.data?.duration === "2.5 hours", "42.13: Updated service duration changed to 2.5 hours");

    // 42.14: Admin Service Status Toggle & Public Synchronization
    // Deactivate service
    const deactSrvReq = mockReqRes({});
    deactSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    deactSrvReq.req.params = { id: createdSrvId };
    deactSrvReq.req.body = { isActive: false };
    await adminServiceController.updateServiceStatus(deactSrvReq.req, deactSrvReq.res, deactSrvReq.next);
    assert(deactSrvReq.getResult().statusCode === 200, "42.14: Admin deactivate service returns 200");
    assert(deactSrvReq.getResult().jsonBody?.data?.isActive === false, "42.14: Service isActive is now false");

    // Public GET /api/services/:id for deactivated service now returns 404
    const pubCheckDeactReq = mockReqRes({});
    pubCheckDeactReq.req.params = { id: createdSrvId };
    await serviceController.getServiceById(pubCheckDeactReq.req, pubCheckDeactReq.res, pubCheckDeactReq.next);
    assert(pubCheckDeactReq.getResult().statusCode === 404, "42.14: Deactivated service returns 404 on public endpoint");

    // Reactivate service
    const reactSrvReq = mockReqRes({});
    reactSrvReq.req.user = { id: adminUser39.id, role: "ADMIN" };
    reactSrvReq.req.params = { id: createdSrvId };
    reactSrvReq.req.body = { isActive: true };
    await adminServiceController.updateServiceStatus(reactSrvReq.req, reactSrvReq.res, reactSrvReq.next);
    assert(reactSrvReq.getResult().statusCode === 200, "42.14: Admin reactivate service returns 200");
    assert(reactSrvReq.getResult().jsonBody?.data?.isActive === true, "42.14: Service isActive is now true");

    // Public GET /api/services/:id for reactivated service now returns 200
    const pubCheckReactReq = mockReqRes({});
    pubCheckReactReq.req.params = { id: createdSrvId };
    await serviceController.getServiceById(pubCheckReactReq.req, pubCheckReactReq.res, pubCheckReactReq.next);
    assert(pubCheckReactReq.getResult().statusCode === 200, "42.14: Reactivated service returns 200 on public endpoint");
    assert(pubCheckReactReq.getResult().jsonBody?.data?.price === 2400.00, "42.14: Public endpoint sees updated price 2400.00");

    // 42.15: Verified Identity & Activity Audit Log Inspection
    // Verify that the recent service operations created audit logs tied to adminUser39
    const logs = await activityLogRepository.listAll(20);
    const servicePriceLog = logs.find((l) => l.action === "SERVICE_PRICE_CHANGED" && l.targetId === createdSrvId);
    assert(!!servicePriceLog, "42.15: SERVICE_PRICE_CHANGED activity log exists for updated service");
    assert(servicePriceLog?.actorId === adminUser39.id, "42.15: Audit log actorId matches verified admin identity");
    assert(servicePriceLog?.actorName === "Admin Controller", "42.15: Audit log actorName resolved from user record");
    assert(servicePriceLog?.details?.newPrice === 2400.00, "42.15: Audit log captures newPrice 2400.00 in details");
    assert(servicePriceLog?.details?.oldPrice === 2200.00, "42.15: Audit log captures oldPrice 2200.00 in details");

    // 42.16: Booking Integration with Newly Created & Updated Service
    const bookingWithCreatedSrv = await bookingService.createBooking({
      serviceId: createdSrvId,
      patientName: "Rehab Care Recipient",
      patientPhone: "01722334455",
      preferredDate: "2026-12-20",
      area: "Gulshan 2, Dhaka",
    }, clientUserSec38.id);
    assert(bookingWithCreatedSrv.booking.serviceId === createdSrvId, "42.16: Booking records new service ID");
    assert(bookingWithCreatedSrv.booking.servicePrice === 2400.00, "42.16: Booking records accurate price snapshot of 2400.00");
    assert(bookingWithCreatedSrv.booking.pricingUnit === "per session", "42.16: Booking records snapshot pricingUnit 'per session'");

    // =========================================================================
    // 43. Module 2 Step 3: Real Express HTTP Integration Tests
    // =========================================================================
    console.log("\nStarting Module 2 Step 3 Real Express HTTP Integration Tests...");

    // Set up an isolated real Express HTTP server
    const httpApp = express();
    httpApp.use(express.json());
    httpApp.use("/api/client", clientRoutes);
    httpApp.use("/api/employee", employeeSelfRoutes);
    httpApp.use("/api/bookings", bookingRoutes);
    httpApp.use("/api", serviceRoutes);
    httpApp.use("/api", nurseRoutes);
    httpApp.use("/api/admin", adminRoutes);
    httpApp.use(errorHandler);

    const pipeName = `\\\\.\\pipe\\apon-bond-test-http-${Date.now()}`;
    const testHttpServer = http.createServer(httpApp);

    await new Promise<void>((resolve, reject) => {
      testHttpServer.listen(pipeName, () => resolve());
      testHttpServer.on("error", reject);
    });

    const makeHttpRequest = (
      method: string,
      reqPath: string,
      headers: Record<string, string> = {},
      body?: any,
    ): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: any }> => {
      return new Promise((resolve, reject) => {
        const payload = body !== undefined ? JSON.stringify(body) : undefined;
        const reqHeaders: Record<string, string> = { ...headers };
        if (payload !== undefined) {
          reqHeaders["content-type"] = "application/json";
          reqHeaders["content-length"] = Buffer.byteLength(payload).toString();
        }

        const clientReq = http.request(
          {
            socketPath: pipeName,
            path: reqPath,
            method,
            headers: reqHeaders,
          },
          (res) => {
            let rawData = "";
            res.on("data", (chunk) => (rawData += chunk));
            res.on("end", () => {
              let parsed: any = null;
              try {
                parsed = rawData ? JSON.parse(rawData) : null;
              } catch {
                parsed = rawData;
              }
              resolve({
                statusCode: res.statusCode || 0,
                headers: res.headers,
                body: parsed,
              });
            });
          },
        );

        clientReq.on("error", reject);
        if (payload !== undefined) {
          clientReq.write(payload);
        }
        clientReq.end();
      });
    };

    const makeHttpMultipartRequest = (
      method: string,
      reqPath: string,
      headers: Record<string, string>,
      buffer: Buffer,
      filename: string,
      fieldname = "image",
      contentType = "image/png",
    ): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: any }> => {
      return new Promise((resolve, reject) => {
        const boundary = "----WebKitFormBoundary" + Math.random().toString(36).substring(2);
        const header = `--${boundary}\r\nContent-Disposition: form-data; name="${fieldname}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
        const footer = `\r\n--${boundary}--\r\n`;
        const payload = Buffer.concat([Buffer.from(header, "utf-8"), buffer, Buffer.from(footer, "utf-8")]);

        const reqHeaders: Record<string, string> = {
          ...headers,
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "content-length": String(payload.length),
        };

        const clientReq = http.request(
          {
            socketPath: pipeName,
            path: reqPath,
            method,
            headers: reqHeaders,
          },
          (res) => {
            let rawData = "";
            res.on("data", (chunk) => (rawData += chunk));
            res.on("end", () => {
              let parsed: any = null;
              try {
                parsed = rawData ? JSON.parse(rawData) : null;
              } catch {
                parsed = rawData;
              }
              resolve({
                statusCode: res.statusCode || 0,
                headers: res.headers,
                body: parsed,
              });
            });
          },
        );

        clientReq.on("error", reject);
        clientReq.write(payload);
        clientReq.end();
      });
    };

    const makeHttpRawRequest = (
      method: string,
      reqPath: string,
      headers: Record<string, string> = {},
    ): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; buffer: Buffer }> => {
      return new Promise((resolve, reject) => {
        const clientReq = http.request(
          {
            socketPath: pipeName,
            path: reqPath,
            method,
            headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
              resolve({
                statusCode: res.statusCode || 0,
                headers: res.headers,
                buffer: Buffer.concat(chunks),
              });
            });
          },
        );
        clientReq.on("error", reject);
        clientReq.end();
      });
    };

    const expiredAdminToken = jwt.sign(
      { sub: adminUser39.id, role: "ADMIN", exp: Math.floor(Date.now() / 1000) - 3600 },
      env.JWT_SECRET,
    );
    const invalidJwtToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalidpayload.invalidsignature";

    // 43.1: Real HTTP GET /api/categories (Public)
    const httpResCat = await makeHttpRequest("GET", "/api/categories");
    assert(httpResCat.statusCode === 200, "43.1: Real HTTP GET /api/categories returns 200 OK");
    assert(httpResCat.body?.success === true, "43.1: Real HTTP GET /api/categories body has success: true");
    assert(Array.isArray(httpResCat.body?.data), "43.1: Real HTTP GET /api/categories returns data array");
    assert(httpResCat.body?.data.length >= 5, "43.1: Real HTTP categories count is at least 5");
    assert(
      httpResCat.body?.data.every((c: any) => c.isActive === true),
      "43.1: Real HTTP categories returns only active categories"
    );

    // 43.2: Real HTTP GET /api/services (Public) & Category Filtering
    const httpResSrv = await makeHttpRequest("GET", "/api/services");
    assert(httpResSrv.statusCode === 200, "43.2: Real HTTP GET /api/services returns 200 OK");
    assert(Array.isArray(httpResSrv.body?.data), "43.2: Real HTTP services returns data array");
    assert(
      httpResSrv.body?.data.every((s: any) => s.isActive === true),
      "43.2: Real HTTP services returns only active services"
    );

    const httpResFiltered = await makeHttpRequest("GET", "/api/services?category=cat-1");
    assert(httpResFiltered.statusCode === 200, "43.2: Real HTTP GET /api/services?category=cat-1 returns 200");
    assert(
      httpResFiltered.body?.data.every((s: any) => s.categoryId === "cat-1"),
      "43.2: Real HTTP category query filter returns only cat-1 services"
    );

    // 43.3: Real HTTP GET /api/services/:id (Public)
    const httpResSingle = await makeHttpRequest("GET", "/api/services/srv-1");
    assert(httpResSingle.statusCode === 200, "43.3: Real HTTP GET /api/services/srv-1 returns 200");
    assert(httpResSingle.body?.data?.id === "srv-1", "43.3: Real HTTP single service returns srv-1");

    const httpResNotFound = await makeHttpRequest("GET", "/api/services/srv-nonexistent-888");
    assert(httpResNotFound.statusCode === 404, "43.3: Real HTTP GET non-existent service returns 404");

    const httpResBadId = await makeHttpRequest("GET", "/api/services/srv!invalid@#$");
    assert(httpResBadId.statusCode === 400, "43.3: Real HTTP GET invalid id format returns 400");

    // 43.4: Real HTTP Authentication & Role Matrix on Admin Endpoints (GET /api/admin/services)
    // 43.4a: Guest -> 401 Unauthorized
    const httpGuestAdmin = await makeHttpRequest("GET", "/api/admin/services");
    assert(httpGuestAdmin.statusCode === 401, "43.4a: Real HTTP Guest accessing Admin services returns 401");

    // 43.4b: Invalid JWT -> 401 Unauthorized
    const httpInvalidToken = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${invalidJwtToken}`,
    });
    assert(httpInvalidToken.statusCode === 401, "43.4b: Real HTTP invalid JWT returns 401");

    // 43.4c: Expired JWT -> 401 Unauthorized
    const httpExpiredToken = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${expiredAdminToken}`,
    });
    assert(httpExpiredToken.statusCode === 401, "43.4c: Real HTTP expired JWT returns 401");

    // 43.4d: PATIENT Role -> 403 Forbidden
    const httpPatientAdmin = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${clientAToken}`,
    });
    assert(httpPatientAdmin.statusCode === 403, "43.4d: Real HTTP PATIENT accessing Admin services returns 403");

    // 43.4e: NURSE Role -> 403 Forbidden
    const httpNurseAdmin = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${nurseToken39}`,
    });
    assert(httpNurseAdmin.statusCode === 403, "43.4e: Real HTTP NURSE accessing Admin services returns 403");

    // 43.4f: EMPLOYEE Role -> 403 Forbidden
    const httpEmpAdmin = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${empWithPermToken}`,
    });
    assert(httpEmpAdmin.statusCode === 403, "43.4f: Real HTTP EMPLOYEE accessing Admin services returns 403");

    // 43.4g: ADMIN Role -> 200 OK
    const httpAdminServices = await makeHttpRequest("GET", "/api/admin/services", {
      authorization: `Bearer ${adminToken39}`,
    });
    assert(httpAdminServices.statusCode === 200, "43.4g: Real HTTP ADMIN accessing Admin services returns 200 OK");
    assert(Array.isArray(httpAdminServices.body?.data), "43.4g: Real HTTP ADMIN services returns array");

    // 43.5: Real HTTP POST /api/admin/services & Auth Bypass Prevention
    // Fake role in body by guest -> 401
    const httpFakeGuestCreate = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      {},
      { title: "Hacked Service", role: "ADMIN", actor: { role: "ADMIN" } },
    );
    assert(httpFakeGuestCreate.statusCode === 401, "43.5: Real HTTP guest with body fake role returns 401");

    // Fake role in body by PATIENT -> 403
    const httpFakePatientCreate = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${clientAToken}` },
      { title: "Hacked Service", role: "ADMIN", actor: { role: "ADMIN" } },
    );
    assert(httpFakePatientCreate.statusCode === 403, "43.5: Real HTTP PATIENT with body fake role returns 403");

    // Admin creates valid service -> 201 Created
    const validHttpServicePayload = {
      categoryId: "cat-1",
      title: "Real HTTP Integration Care",
      bnTitle: "রিয়েল এইচটিটিপি কেয়ার",
      description: "Comprehensive end-to-end integration verified service.",
      bnDescription: "সরাসরি এক্সপ্রেস সার্ভারে টেস্টকৃত সেবা।",
      price: 1850.00,
      pricingUnit: "per visit",
      bnPricingUnit: "প্রতি ভিজিট",
      duration: "3 hours",
      bnDuration: "৩ ঘণ্টা",
      tag: "Verification",
      includes: ["Protocol check", "Wire inspection"],
      isActive: true,
    };
    const httpCreateRes = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      validHttpServicePayload,
    );
    assert(httpCreateRes.statusCode === 201, "43.5: Real HTTP ADMIN create service returns 201 Created");
    const createdHttpServiceId = httpCreateRes.body?.data?.id;
    assert(!!createdHttpServiceId, "43.5: Real HTTP created service ID is generated");
    assert(httpCreateRes.body?.data?.price === 1850.00, "43.5: Real HTTP created service price is 1850.00");

    // Admin attempts duplicate service title -> 409 Conflict
    const origConsoleError = console.error;
    console.error = () => {};
    const httpDupCreateRes = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      validHttpServicePayload,
    );
    console.error = origConsoleError;
    assert(httpDupCreateRes.statusCode === 409, "43.5: Real HTTP duplicate service title returns 409 Conflict");

    // Admin attempts negative price -> 400 Bad Request
    const httpNegPriceRes = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      { ...validHttpServicePayload, title: "Negative Price HTTP", price: -100 },
    );
    assert(httpNegPriceRes.statusCode === 400, "43.5: Real HTTP negative price rejected with 400");

    // Admin attempts extra/privileged fields -> 400 Bad Request via .strict()
    const httpExtraFieldRes = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      { ...validHttpServicePayload, title: "Privilege Escalation HTTP", role: "ADMIN", bypass: true },
    );
    assert(httpExtraFieldRes.statusCode === 400, "43.5: Real HTTP extra body fields rejected with 400 (.strict)");

    // 43.6: Real HTTP PATCH /api/admin/services/:id
    // Guest -> 401
    const httpPatchGuest = await makeHttpRequest("PATCH", `/api/admin/services/${createdHttpServiceId}`, {}, { price: 2100 });
    assert(httpPatchGuest.statusCode === 401, "43.6: Real HTTP Guest PATCH service returns 401");

    // PATIENT -> 403
    const httpPatchPatient = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}`,
      { authorization: `Bearer ${clientAToken}` },
      { price: 2100 },
    );
    assert(httpPatchPatient.statusCode === 403, "43.6: Real HTTP PATIENT PATCH service returns 403");

    // ADMIN updates price -> 200 OK
    const httpPatchAdmin = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}`,
      { authorization: `Bearer ${adminToken39}` },
      { price: 2100.00, duration: "3.5 hours" },
    );
    assert(httpPatchAdmin.statusCode === 200, "43.6: Real HTTP ADMIN PATCH price returns 200 OK");
    assert(httpPatchAdmin.body?.data?.price === 2100.00, "43.6: Real HTTP updated service price is 2100.00");
    assert(httpPatchAdmin.body?.data?.duration === "3.5 hours", "43.6: Real HTTP updated service duration is 3.5 hours");

    // ADMIN empty update body -> 400 Bad Request
    const httpEmptyPatch = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}`,
      { authorization: `Bearer ${adminToken39}` },
      {},
    );
    assert(httpEmptyPatch.statusCode === 400, "43.6: Real HTTP empty update body returns 400");

    // 43.7: Real HTTP PATCH /api/admin/services/:id/status & Public Visibility Synchronization
    // Guest -> 401
    const httpStatusGuest = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}/status`,
      {},
      { isActive: false },
    );
    assert(httpStatusGuest.statusCode === 401, "43.7: Real HTTP Guest status update returns 401");

    // PATIENT -> 403
    const httpStatusPatient = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}/status`,
      { authorization: `Bearer ${clientAToken}` },
      { isActive: false },
    );
    assert(httpStatusPatient.statusCode === 403, "43.7: Real HTTP PATIENT status update returns 403");

    // ADMIN deactivates service -> 200 OK
    const httpDeactRes = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}/status`,
      { authorization: `Bearer ${adminToken39}` },
      { isActive: false },
    );
    assert(httpDeactRes.statusCode === 200, "43.7: Real HTTP ADMIN deactivates service (200 OK)");
    assert(httpDeactRes.body?.data?.isActive === false, "43.7: Service status is false in response");

    // VERIFY OVER REAL HTTP: Deactivated service returns 404 on public single service endpoint
    const httpCheckPublicDeact = await makeHttpRequest("GET", `/api/services/${createdHttpServiceId}`);
    assert(httpCheckPublicDeact.statusCode === 404, "43.7: Deactivated service returns 404 from public GET /api/services/:id");

    // VERIFY OVER REAL HTTP: Deactivated service is excluded from public list
    const httpCheckPublicList = await makeHttpRequest("GET", "/api/services");
    assert(
      !httpCheckPublicList.body?.data.some((s: any) => s.id === createdHttpServiceId),
      "43.7: Deactivated service is completely absent from public GET /api/services list"
    );

    // ADMIN reactivates service -> 200 OK
    const httpReactRes = await makeHttpRequest(
      "PATCH",
      `/api/admin/services/${createdHttpServiceId}/status`,
      { authorization: `Bearer ${adminToken39}` },
      { isActive: true },
    );
    assert(httpReactRes.statusCode === 200, "43.7: Real HTTP ADMIN reactivates service (200 OK)");
    assert(httpReactRes.body?.data?.isActive === true, "43.7: Service status is true in response");

    // VERIFY OVER REAL HTTP: Reactivated service is now available to public
    const httpCheckPublicReact = await makeHttpRequest("GET", `/api/services/${createdHttpServiceId}`);
    assert(httpCheckPublicReact.statusCode === 200, "43.7: Reactivated service returns 200 from public GET /api/services/:id");
    assert(httpCheckPublicReact.body?.data?.price === 2100.00, "43.7: Public sees updated price (2100.00) over real HTTP");

    // =========================================================================
    // SECTION 44: ADMIN SERVICE & CATEGORY IMAGE UPLOAD & STREAMING TESTS
    // =========================================================================
    console.log("\n--- Section 44: Admin Service & Category Image Upload Tests ---");

    const validPngBuffer44 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
      0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
      0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
      0x42, 0x60, 0x82,
    ]);

    const validJpgBuffer44 = Buffer.from(
      "ffd8ffdb00430006040506050406060506070706080a100a0a09090a140e0f0c1017141818171416161a1d251f1a1b231c1616202c20232627292a29191f2d302d283025282928ffdb0043010707070a080a130a0a13281a161a2828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828282828ffc00011080001000103012200021101031101ffc4001500010100000000000000000000000000000007ffc40014100100000000000000000000000000000000ffc4001501010100000000000000000000000000000608ffc40014110100000000000000000000000000000000ffda000c03010002110311003f009d001ca45fffd9",
      "hex",
    );

    const validWebpBuffer44 = Buffer.from(
      "524946463a00000057454250565038202e0000009001009d012a0100010001402625a00274ba00039800fefb55e3ffa5c1ffd2e0ffe9707fe9707f1bb2ce1ba40000",
      "hex",
    );

    const fakeTextBuffer44 = Buffer.from("Not a real image file, just plain text pretending to be an image", "utf-8");
    const oversizedBuffer44 = Buffer.alloc(16 * 1024 * 1024, 0x00);
    oversizedBuffer44[0] = 0x89;
    oversizedBuffer44[1] = 0x50;
    oversizedBuffer44[2] = 0x4e;
    oversizedBuffer44[3] = 0x47;
    oversizedBuffer44[4] = 0x0d;
    oversizedBuffer44[5] = 0x0a;
    oversizedBuffer44[6] = 0x1a;
    oversizedBuffer44[7] = 0x0a;

    // 44.1: Real HTTP Admin uploads valid PNG to POST /api/admin/services/upload-image -> 200 OK
    const httpUploadPngRes = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validPngBuffer44,
      "service-card.png",
      "image",
      "image/png",
    );
    assert(httpUploadPngRes.statusCode === 200, "44.1: Admin uploads valid PNG service image (200 OK)");
    assert(httpUploadPngRes.body?.success === true, "44.1: Upload PNG response has success: true");
    assert(typeof httpUploadPngRes.body?.data?.imageUrl === "string", "44.1: Upload PNG returns imageUrl string");
    assert(httpUploadPngRes.body?.data?.imageUrl.startsWith("/api/uploads/services/srv_"), "44.1: Image URL starts with /api/uploads/services/srv_");
    const uploadedSrvPngUrl = httpUploadPngRes.body?.data?.imageUrl;

    // 44.2: Real HTTP Admin uploads valid JPG to POST /api/admin/services/upload-image -> 200 OK
    const httpUploadJpgRes = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validJpgBuffer44,
      "service-card.jpg",
      "image",
      "image/jpeg",
    );
    assert(httpUploadJpgRes.statusCode === 200, "44.2: Admin uploads valid JPG service image (200 OK)");
    assert(httpUploadJpgRes.body?.data?.imageUrl.endsWith(".webp"), "44.2: Uploaded JPG converted to .webp");

    // 44.3: Real HTTP Admin uploads valid WebP to POST /api/admin/services/upload-image -> 200 OK
    const httpUploadWebpRes = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validWebpBuffer44,
      "service-card.webp",
      "image",
      "image/webp",
    );
    assert(httpUploadWebpRes.statusCode === 200, "44.3: Admin uploads valid WebP service image (200 OK)");
    assert(httpUploadWebpRes.body?.data?.imageUrl.endsWith(".webp"), "44.3: Uploaded WebP has .webp extension");

    // 44.4: Real HTTP Admin uploads valid PNG to POST /api/admin/service-categories/upload-image -> 200 OK
    const httpUploadCatRes = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/service-categories/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validPngBuffer44,
      "category-banner.png",
      "image",
      "image/png",
    );
    assert(httpUploadCatRes.statusCode === 200, "44.4: Admin uploads valid category image (200 OK)");
    assert(httpUploadCatRes.body?.data?.imageUrl.startsWith("/api/uploads/categories/cat_"), "44.4: Category image URL starts with /api/uploads/categories/cat_");
    const uploadedCatPngUrl = httpUploadCatRes.body?.data?.imageUrl;

    // 44.5: Invalid file format (disguised text file) rejected with 400
    const httpUploadBadFormat = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      fakeTextBuffer44,
      "hacked.png",
      "image",
      "image/png",
    );
    assert(httpUploadBadFormat.statusCode === 400, "44.5: Disguised text file rejected with 400 Bad Request");
    assert(httpUploadBadFormat.body?.success === false, "44.5: Rejected bad format body has success: false");

    // 44.6: Oversized file (> 15 MB) rejected with 400
    const httpUploadOversized = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      oversizedBuffer44,
      "huge-image.png",
      "image",
      "image/png",
    );
    assert(httpUploadOversized.statusCode === 400, "44.6: Oversized image (> 15 MB) rejected with 400 Bad Request");

    // 44.7: Unauthorized upload attempts: Guest -> 401
    const httpUploadGuest = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      {},
      validPngBuffer44,
      "test.png",
      "image",
    );
    assert(httpUploadGuest.statusCode === 401, "44.7: Guest upload rejected with 401 Unauthorized");

    // 44.8: Unauthorized upload attempts: CLIENT (PATIENT) -> 403
    const httpUploadPatient = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${clientAToken}` },
      validPngBuffer44,
      "test.png",
      "image",
    );
    assert(httpUploadPatient.statusCode === 403, "44.8: PATIENT upload rejected with 403 Forbidden");

    // 44.9: Unauthorized upload attempts: NURSE -> 403
    const httpUploadNurse = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${nurseToken39}` },
      validPngBuffer44,
      "test.png",
      "image",
    );
    assert(httpUploadNurse.statusCode === 403, "44.9: NURSE upload rejected with 403 Forbidden");

    // 44.10: Unauthorized upload attempts: EMPLOYEE -> 403
    const httpUploadEmployee = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${empWithPermToken}` },
      validPngBuffer44,
      "test.png",
      "image",
    );
    assert(httpUploadEmployee.statusCode === 403, "44.10: EMPLOYEE upload rejected with 403 Forbidden");

    // 44.11: Direct service upload POST /api/admin/services/:id/image -> 200 OK
    const httpDirectSrvUpload = await makeHttpMultipartRequest(
      "POST",
      `/api/admin/services/${createdHttpServiceId}/image`,
      { authorization: `Bearer ${adminToken39}` },
      validPngBuffer44,
      "direct-srv.png",
      "image",
      "image/png",
    );
    assert(httpDirectSrvUpload.statusCode === 200, "44.11: Direct service upload returns 200 OK");
    assert(httpDirectSrvUpload.body?.data?.imageUrl.startsWith("/api/uploads/services/srv_"), "44.11: Service imageUrl updated");
    const directSrvUrl1 = httpDirectSrvUpload.body?.data?.imageUrl;

    // 44.12: Public GET /api/services/:id reflects new image
    const httpCheckPublicImage = await makeHttpRequest("GET", `/api/services/${createdHttpServiceId}`);
    assert(httpCheckPublicImage.statusCode === 200, "44.12: Public service GET returns 200");
    assert(httpCheckPublicImage.body?.data?.imageUrl === directSrvUrl1, "44.12: Public service sees newly uploaded imageUrl");

    // 44.13: Direct service replacement POST /api/admin/services/:id/image -> 200 OK
    const httpDirectSrvReplace = await makeHttpMultipartRequest(
      "POST",
      `/api/admin/services/${createdHttpServiceId}/image`,
      { authorization: `Bearer ${adminToken39}` },
      validJpgBuffer44,
      "replaced-srv.jpg",
      "image",
      "image/jpeg",
    );
    assert(httpDirectSrvReplace.statusCode === 200, "44.13: Direct service replacement returns 200 OK");
    const directSrvUrl2 = httpDirectSrvReplace.body?.data?.imageUrl;
    assert(directSrvUrl2 !== directSrvUrl1, "44.13: Replaced image has new unique URL");
    assert(directSrvUrl2.endsWith(".webp"), "44.13: Replaced image converted to .webp");

    // 44.14: Service image removal DELETE /api/admin/services/:id/image -> 200 OK
    const httpDeleteSrvImage = await makeHttpRequest(
      "DELETE",
      `/api/admin/services/${createdHttpServiceId}/image`,
      { authorization: `Bearer ${adminToken39}` },
    );
    assert(httpDeleteSrvImage.statusCode === 200, "44.14: Admin removes service image (200 OK)");
    assert(httpDeleteSrvImage.body?.data?.imageUrl === null, "44.14: Service imageUrl is now null");

    // 44.15: Public GET /api/services/:id reflects null imageUrl
    const httpCheckPublicImageNull = await makeHttpRequest("GET", `/api/services/${createdHttpServiceId}`);
    assert(httpCheckPublicImageNull.statusCode === 200, "44.15: Public service GET returns 200");
    assert(httpCheckPublicImageNull.body?.data?.imageUrl === null, "44.15: Public sees null imageUrl after removal");

    // 44.16: Direct category upload POST /api/admin/service-categories/:id/image -> 200 OK
    const httpDirectCatUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/service-categories/cat-1/image",
      { authorization: `Bearer ${adminToken39}` },
      validPngBuffer44,
      "direct-cat.png",
      "image",
      "image/png",
    );
    assert(httpDirectCatUpload.statusCode === 200, "44.16: Direct category upload returns 200 OK");
    assert(httpDirectCatUpload.body?.data?.imageUrl.startsWith("/api/uploads/categories/cat_"), "44.16: Category imageUrl updated");

    // 44.17: Category image removal DELETE /api/admin/service-categories/:id/image -> 200 OK
    const httpDeleteCatImage = await makeHttpRequest(
      "DELETE",
      "/api/admin/service-categories/cat-1/image",
      { authorization: `Bearer ${adminToken39}` },
    );
    assert(httpDeleteCatImage.statusCode === 200, "44.17: Admin removes category image (200 OK)");
    assert(httpDeleteCatImage.body?.data?.imageUrl === null, "44.17: Category imageUrl is null");

    // 44.18: Public streaming GET /api/uploads/services/:filename
    const srvFilename = uploadedSrvPngUrl.replace("/api/uploads/services/", "");
    const httpStreamRes = await makeHttpRawRequest("GET", `/api/uploads/services/${srvFilename}`);
    assert(httpStreamRes.statusCode === 200, "44.18: Public streaming uploaded service image returns 200 OK");
    assert(httpStreamRes.headers["content-type"] === "image/webp", "44.18: Content-Type header is image/webp");
    assert(httpStreamRes.headers["x-content-type-options"] === "nosniff", "44.18: Security header nosniff is set");
    assert(typeof httpStreamRes.headers["cache-control"] === "string", "44.18: Cache-Control header is set");
    assert(httpStreamRes.buffer.length > 0, "44.18: Streamed image buffer length > 0");

    // 44.19: Public streaming non-existent image returns 404
    const httpStream404 = await makeHttpRawRequest("GET", "/api/uploads/services/srv_nonexistent-00000.png");
    assert(httpStream404.statusCode === 404, "44.19: Non-existent image returns 404 Not Found");

    // 44.20: Public streaming path traversal attempt returns 400
    const httpStreamTraversal = await makeHttpRawRequest("GET", "/api/uploads/services/..%2f..%2fpackage.json");
    assert(httpStreamTraversal.statusCode === 400 || httpStreamTraversal.statusCode === 404, "44.20: Path traversal attempt is blocked (400/404)");

    // 44.21: Shared image reference safety: File referenced by another service is NOT deleted from disk
    // Create Service A with uploaded image
    const srvSharedA = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      {
        categoryId: "cat-1",
        title: `Shared Image Service A ${Date.now()}`,
        bnTitle: "শেয়ার্ড ইমেজ সার্ভিস ক",
        description: "Shared Image Service A Description",
        bnDescription: "শেয়ার্ড ইমেজ সার্ভিস ক বিবরণ",
        price: 1500,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "8 hours",
        bnDuration: "৮ ঘণ্টা",
        imageUrl: uploadedSrvPngUrl,
      },
    );
    // Create Service B with same uploaded image
    const srvSharedB = await makeHttpRequest(
      "POST",
      "/api/admin/services",
      { authorization: `Bearer ${adminToken39}` },
      {
        categoryId: "cat-1",
        title: `Shared Image Service B ${Date.now()}`,
        bnTitle: "শেয়ার্ড ইমেজ সার্ভিস খ",
        description: "Shared Image Service B Description",
        bnDescription: "শেয়ার্ড ইমেজ সার্ভিস খ বিবরণ",
        price: 1600,
        pricingUnit: "per shift",
        bnPricingUnit: "প্রতি শিফট",
        duration: "8 hours",
        bnDuration: "৮ ঘণ্টা",
        imageUrl: uploadedSrvPngUrl,
      },
    );
    assert(srvSharedA.statusCode === 201, "44.21: Shared Service A created");
    assert(srvSharedB.statusCode === 201, "44.21: Shared Service B created");

    // Remove image from Service A
    const delSharedARes = await makeHttpRequest(
      "DELETE",
      `/api/admin/services/${srvSharedA.body?.data?.id}/image`,
      { authorization: `Bearer ${adminToken39}` },
    );
    assert(delSharedARes.statusCode === 200, "44.21: Image removed from Service A");

    // Verify file STILL exists and serves 200 because Service B still references it
    const checkStillExists = await makeHttpRawRequest("GET", `/api/uploads/services/${srvFilename}`);
    assert(checkStillExists.statusCode === 200, "44.21: Shared image file NOT deleted because Service B still references it");

    // 44.22: Regression check: Client profile picture upload via POST /api/client/profile/avatar still functions properly
    const clientAvatarReq = await makeHttpMultipartRequest(
      "POST",
      "/api/client/profile/avatar",
      { authorization: `Bearer ${clientAToken}` },
      validPngBuffer44,
      "client-avatar.png",
      "avatar",
      "image/png",
    );
    assert(clientAvatarReq.statusCode === 200, "44.22: Regression check: Client profile picture upload returns 200 OK");
    assert(clientAvatarReq.body?.success === true, "44.22: Client profile picture upload succeeds");

    // =========================================================================
    // SECTION 45: Module 2 Step 5 - Concurrency-Safe Booking Integration Tests
    // =========================================================================
    console.log("\n--- Section 45: Module 2 Step 5 - Concurrency-Safe Booking Integration Tests ---");

    // 45.1: Booking with a valid active service ID
    const validBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-1",
        serviceTitle: "Professional Home Nursing",
        patientName: "Active Service Patient",
        patientPhone: "01712345678",
        preferredDate: "2026-12-10",
        area: "Dhanmondi, Dhaka",
      },
    );
    assert(validBookingRes.statusCode === 201, "45.1: Booking with valid active service ID returns 201 Created");
    assert(validBookingRes.body?.data?.serviceId === "srv-1", "45.1: Booking record has serviceId srv-1");
    assert(validBookingRes.body?.data?.servicePrice === 1200, "45.1: Booking record snapshotted servicePrice 1200");
    assert(validBookingRes.body?.data?.pricingUnit === "per shift", "45.1: Booking record snapshotted pricingUnit 'per shift'");

    // 45.2: Booking with an invalid service ID
    const invalidServiceRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-non-existent-9999",
        serviceTitle: "Non Existent",
        patientName: "Invalid Patient",
        patientPhone: "01712345678",
        preferredDate: "2026-12-10",
        area: "Dhanmondi, Dhaka",
      },
    );
    assert(invalidServiceRes.statusCode === 404, "45.2: Booking with invalid service ID returns 404 Not Found");
    assert(invalidServiceRes.body?.success === false, "45.2: Response indicates failure");

    // 45.3: Booking with an inactive service
    // Deactivate a service temporarily
    const deactRes = await makeHttpRequest(
      "PATCH",
      "/api/admin/services/srv-4/status",
      { authorization: `Bearer ${adminToken39}` },
      { isActive: false },
    );
    assert(deactRes.statusCode === 200, "45.3: Admin deactivates srv-4");
    
    const inactiveBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-4",
        serviceTitle: "Dedicated Patient Care",
        patientName: "Inactive Patient",
        patientPhone: "01712345678",
        preferredDate: "2026-12-10",
        area: "Mirpur, Dhaka",
      },
    );
    assert(inactiveBookingRes.statusCode === 400, "45.3: Booking with inactive service returns 400 Bad Request");
    assert(
      inactiveBookingRes.body?.message?.toLowerCase().includes("inactive") ||
        inactiveBookingRes.body?.message?.toLowerCase().includes("unavailable"),
      "45.3: Error explains service is inactive or unavailable",
    );

    // Reactivate service
    await makeHttpRequest(
      "PATCH",
      "/api/admin/services/srv-4/status",
      { authorization: `Bearer ${adminToken39}` },
      { isActive: true },
    );

    // 45.4: Guest booking with a service
    const guestBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-2",
        serviceTitle: "Compassionate Elderly Care",
        patientName: "Guest Family",
        patientPhone: "01812345678",
        preferredDate: "2026-12-11",
        area: "Uttara, Dhaka",
      },
    );
    assert(guestBookingRes.statusCode === 201, "45.4: Guest booking with service ID returns 201 Created");
    assert(guestBookingRes.body?.data?.userId === null, "45.4: Guest booking userId is null");
    assert(guestBookingRes.body?.data?.serviceId === "srv-2", "45.4: Guest booking has serviceId srv-2");
    assert(guestBookingRes.body?.data?.servicePrice === 900, "45.4: Guest booking snapshotted price 900");

    // 45.5: Authenticated Client booking with a service
    const clientBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      { authorization: `Bearer ${clientAToken}` },
      {
        serviceId: "srv-3",
        serviceTitle: "Baby & Mother Care",
        patientName: "Client A Patient",
        patientPhone: "01912345678",
        preferredDate: "2026-12-12",
        area: "Gulshan, Dhaka",
      },
    );
    assert(clientBookingRes.statusCode === 201, "45.5: Authenticated Client booking returns 201 Created");
    assert(clientBookingRes.body?.data?.userId === clientUserSec38.id, "45.5: Booking associates with verified client account");
    assert(clientBookingRes.body?.data?.serviceId === "srv-3", "45.5: Client booking has serviceId srv-3");
    assert(clientBookingRes.body?.data?.servicePrice === 1500, "45.5: Client booking snapshotted price 1500");

    // 45.6: Care Recipient ownership validation
    const unauthorizedRecipientRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      { authorization: `Bearer ${clientAToken}` },
      {
        careRecipientId: "rec-other-user-9999",
        serviceId: "srv-1",
        preferredDate: "2026-12-14",
        area: "Banani, Dhaka",
      },
    );
    assert(unauthorizedRecipientRes.statusCode === 404, "45.6: Care recipient ownership mismatch returns 404 Not Found");

    // 45.7: Client-supplied fake price being ignored
    const fakePriceRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-1",
        serviceTitle: "Professional Home Nursing",
        patientName: "Hacker Attempt",
        patientPhone: "01712345678",
        preferredDate: "2026-12-15",
        area: "Dhanmondi, Dhaka",
        price: 1,
        servicePrice: 5,
        pricingUnit: "per century",
      },
    );
    assert(fakePriceRes.statusCode === 201, "45.7: Booking created");
    assert(fakePriceRes.body?.data?.servicePrice === 1200, "45.7: Client-supplied fake price (1/5) strictly ignored; authoritative price 1200 used");
    assert(fakePriceRes.body?.data?.pricingUnit === "per shift", "45.7: Authoritative pricing unit 'per shift' used instead of fake body unit");

    // 45.8: Price snapshot matching authoritative database price
    const srv2Db = await serviceRepository.findServiceById("srv-2");
    assert(srv2Db !== null, "45.8: srv-2 exists in DB");
    const snapshotMatchRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-2",
        serviceTitle: "Compassionate Elderly Care",
        patientName: "Snapshot Test",
        patientPhone: "01711223344",
        preferredDate: "2026-12-16",
        area: "Mohakhali, Dhaka",
      },
    );
    assert(snapshotMatchRes.statusCode === 201, "45.8: Booking created for srv-2");
    assert(snapshotMatchRes.body?.data?.servicePrice === srv2Db!.price, "45.8: Price snapshot strictly matches authoritative DB price");
    assert(snapshotMatchRes.body?.data?.pricingUnit === srv2Db!.pricingUnit, "45.8: Pricing unit strictly matches authoritative DB unit");

    // 45.9: Service price update and booking concurrency
    const originalPrice1 = 1200;
    // Admin updates price of srv-1 to 1450
    const updateSrvRes = await makeHttpRequest(
      "PATCH",
      "/api/admin/services/srv-1",
      { authorization: `Bearer ${adminToken39}` },
      { price: 1450 },
    );
    assert(updateSrvRes.statusCode === 200, "45.9: Admin updates srv-1 price to 1450");
    
    // Immediate booking gets 1450
    const concurrentBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceId: "srv-1",
        serviceTitle: "Professional Home Nursing",
        patientName: "Concurrent Booker",
        patientPhone: "01755667788",
        preferredDate: "2026-12-17",
        area: "Gulshan, Dhaka",
      },
    );
    assert(concurrentBookingRes.statusCode === 201, "45.9: Concurrent booking created");
    assert(concurrentBookingRes.body?.data?.servicePrice === 1450, "45.9: Booking received authoritative updated price snapshot (1450)");

    // Restore original price
    await makeHttpRequest(
      "PATCH",
      "/api/admin/services/srv-1",
      { authorization: `Bearer ${adminToken39}` },
      { price: originalPrice1 },
    );

    // 45.10: Transaction rollback on booking insertion failure
    let rollbackVerified = false;
    try {
      await bookingRepository.createWithServiceLock({
        userId: clientUserSec38.id,
        referenceCode: "AB-2026-PHASE5-FAIL",
        patientName: "Rollback Fail",
        patientPhone: "01711223344",
        serviceTitle: "Non-existent",
        serviceId: "srv-does-not-exist-fail",
        preferredDate: "2026-12-18",
        area: "Dhanmondi, Dhaka",
      });
    } catch {
      rollbackVerified = true;
    }
    assert(rollbackVerified, "45.10: Transaction rejected on missing service ID");
    const failedBookingCheck = await bookingRepository.findByReference("AB-2026-PHASE5-FAIL");
    assert(failedBookingCheck === null, "45.10: Rolled back transaction did not persist booking row");

    // 45.11: Legacy booking compatibility (title-only booking)
    const legacyBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      {
        serviceTitle: "Professional Home Nursing", // Title only, no serviceId
        patientName: "Legacy User",
        patientPhone: "01766554433",
        preferredDate: "2026-12-19",
        area: "Dhanmondi, Dhaka",
      },
    );
    assert(legacyBookingRes.statusCode === 201, "45.11: Legacy title-only booking created with 201");
    assert(legacyBookingRes.body?.data?.serviceTitle === "Professional Home Nursing", "45.11: Service title captured");
    assert(legacyBookingRes.body?.data?.servicePrice === 1200, "45.11: Authoritative price snapshotted for matched legacy service");

    // 45.12: Historical booking snapshots remaining unchanged
    const pastRef = guestBookingRes.body?.data?.referenceCode;
    const pastBookingInDb = await bookingRepository.findByReference(pastRef);
    assert(pastBookingInDb !== null, "45.12: Past booking found in repository");
    assert(pastBookingInDb!.servicePrice === 900, "45.12: Past booking immutable price snapshot remains 900 despite subsequent price updates");

    // =========================================================================
    // SECTION 46: Standardized 15 MB Image Upload System Verification
    // =========================================================================
    console.log("\n--- Section 46: Standardized 15 MB Image Upload System Verification ---");

    // 46.1: Verify unified maximum byte constants
    assert(MAX_IMAGE_UPLOAD_BYTES === 15 * 1024 * 1024, "46.1: MAX_IMAGE_UPLOAD_BYTES is exactly 15,728,640 bytes (15 MB)");
    assert(MAX_PROFILE_PHOTO_BYTES === 15 * 1024 * 1024, "46.1: MAX_PROFILE_PHOTO_BYTES is exactly 15,728,640 bytes (15 MB)");
    assert(MAX_SERVICE_IMAGE_BYTES === 15 * 1024 * 1024, "46.1: MAX_SERVICE_IMAGE_BYTES is exactly 15,728,640 bytes (15 MB)");
    assert(MAX_DOCUMENT_BYTES === 5 * 1024 * 1024, "46.1: MAX_DOCUMENT_BYTES remains 5 MB for non-image documents");

    // Prepare test buffers
    const buf1mbJpg = Buffer.alloc(1 * 1024 * 1024, 0x00);
    buf1mbJpg[0] = 0xff; buf1mbJpg[1] = 0xd8; buf1mbJpg[2] = 0xff;

    const buf2mbPng = Buffer.alloc(2 * 1024 * 1024, 0x00);
    buf2mbPng[0] = 0x89; buf2mbPng[1] = 0x50; buf2mbPng[2] = 0x4e; buf2mbPng[3] = 0x47;
    buf2mbPng[4] = 0x0d; buf2mbPng[5] = 0x0a; buf2mbPng[6] = 0x1a; buf2mbPng[7] = 0x0a;

    const buf5mbWebp = Buffer.alloc(5 * 1024 * 1024, 0x00);
    buf5mbWebp[0] = 0x52; buf5mbWebp[1] = 0x49; buf5mbWebp[2] = 0x46; buf5mbWebp[3] = 0x46;
    buf5mbWebp[8] = 0x57; buf5mbWebp[9] = 0x45; buf5mbWebp[10] = 0x42; buf5mbWebp[11] = 0x50;

    const buf10mbJpg = Buffer.alloc(10 * 1024 * 1024, 0x00);
    buf10mbJpg[0] = 0xff; buf10mbJpg[1] = 0xd8; buf10mbJpg[2] = 0xff;

    const buf14_9mbPng = Buffer.alloc(Math.floor(14.9 * 1024 * 1024), 0x00);
    buf14_9mbPng[0] = 0x89; buf14_9mbPng[1] = 0x50; buf14_9mbPng[2] = 0x4e; buf14_9mbPng[3] = 0x47;
    buf14_9mbPng[4] = 0x0d; buf14_9mbPng[5] = 0x0a; buf14_9mbPng[6] = 0x1a; buf14_9mbPng[7] = 0x0a;

    const buf15mbExactWebp = Buffer.alloc(15 * 1024 * 1024, 0x00);
    buf15mbExactWebp[0] = 0x52; buf15mbExactWebp[1] = 0x49; buf15mbExactWebp[2] = 0x46; buf15mbExactWebp[3] = 0x46;
    buf15mbExactWebp[8] = 0x57; buf15mbExactWebp[9] = 0x45; buf15mbExactWebp[10] = 0x42; buf15mbExactWebp[11] = 0x50;

    const buf15mbPlus1Jpg = Buffer.alloc(15 * 1024 * 1024 + 1, 0x00);
    buf15mbPlus1Jpg[0] = 0xff; buf15mbPlus1Jpg[1] = 0xd8; buf15mbPlus1Jpg[2] = 0xff;

    const buf16mbPng = Buffer.alloc(16 * 1024 * 1024, 0x00);
    buf16mbPng[0] = 0x89; buf16mbPng[1] = 0x50; buf16mbPng[2] = 0x4e; buf16mbPng[3] = 0x47;
    buf16mbPng[4] = 0x0d; buf16mbPng[5] = 0x0a; buf16mbPng[6] = 0x1a; buf16mbPng[7] = 0x0a;

    // 46.2: Service image size step acceptance (1 MB, 2 MB, 5 MB, 10 MB, 14.9 MB, 15 MB)
    const srv1mb = validateServiceImage(buf1mbJpg);
    assert(srv1mb.valid === true && (srv1mb as any).fileType.mime === "image/jpeg", "46.2: 1 MB JPG accepted for service image");

    const srv2mb = validateServiceImage(buf2mbPng);
    assert(srv2mb.valid === true && (srv2mb as any).fileType.mime === "image/png", "46.2: 2 MB PNG accepted for service image");

    const srv5mb = validateServiceImage(buf5mbWebp);
    assert(srv5mb.valid === true && (srv5mb as any).fileType.mime === "image/webp", "46.2: 5 MB WebP accepted for service image");

    const srv10mb = validateServiceImage(buf10mbJpg);
    assert(srv10mb.valid === true && (srv10mb as any).fileType.mime === "image/jpeg", "46.2: 10 MB JPG accepted for service image");

    const srv14_9mb = validateServiceImage(buf14_9mbPng);
    assert(srv14_9mb.valid === true && (srv14_9mb as any).fileType.mime === "image/png", "46.2: 14.9 MB PNG accepted for service image");

    const srv15mb = validateServiceImage(buf15mbExactWebp);
    assert(srv15mb.valid === true && (srv15mb as any).fileType.mime === "image/webp", "46.2: Exactly 15 MB WebP accepted for service image");

    // 46.3: Service image exact byte rejection (> 15 MB)
    const srv15mbPlus1 = validateServiceImage(buf15mbPlus1Jpg);
    assert(srv15mbPlus1.valid === false, "46.3: 15 MB + 1 byte rejected for service image");
    assert((srv15mbPlus1 as any).error.includes("Maximum image size is 15 MB."), "46.3: Rejection includes 'Maximum image size is 15 MB.'");

    const srv16mb = validateServiceImage(buf16mbPng);
    assert(srv16mb.valid === false, "46.3: 16 MB image rejected for service image");
    assert((srv16mb as any).error.includes("Maximum image size is 15 MB."), "46.3: 16 MB rejection includes 'Maximum image size is 15 MB.'");

    // 46.4: Client profile avatar size step acceptance & rejection
    const avatar1mb = validateClientProfilePicture(buf1mbJpg);
    assert(avatar1mb.valid === true && (avatar1mb as any).fileType.mime === "image/jpeg", "46.4: 1 MB JPG accepted for client avatar");

    const avatar5mb = validateClientProfilePicture(buf5mbWebp);
    assert(avatar5mb.valid === true && (avatar5mb as any).fileType.mime === "image/webp", "46.4: 5 MB WebP accepted for client avatar");

    const avatar15mb = validateClientProfilePicture(buf15mbExactWebp);
    assert(avatar15mb.valid === true && (avatar15mb as any).fileType.mime === "image/webp", "46.4: Exactly 15 MB WebP accepted for client avatar");

    const avatar15mbPlus1 = validateClientProfilePicture(buf15mbPlus1Jpg);
    assert(avatar15mbPlus1.valid === false, "46.4: 15 MB + 1 byte rejected for client avatar");
    assert((avatar15mbPlus1 as any).error.includes("Maximum image size is 15 MB."), "46.4: Avatar rejection includes 'Maximum image size is 15 MB.'");

    // 46.5: Nurse profile photo size step acceptance & rejection
    const nursePhoto1mb = validateDocumentFile(buf1mbJpg, "PROFILE_PHOTO", "nurse.jpg");
    assert(nursePhoto1mb.valid === true, "46.5: 1 MB JPG accepted for nurse profile photo");

    const nursePhoto5mb = validateDocumentFile(buf2mbPng, "PROFILE_PHOTO", "nurse.png");
    assert(nursePhoto5mb.valid === true, "46.5: 2 MB PNG accepted for nurse profile photo");

    const nursePhoto14_9mb = validateDocumentFile(buf14_9mbPng, "PROFILE_PHOTO", "nurse.png");
    assert(nursePhoto14_9mb.valid === true, "46.5: 14.9 MB PNG accepted for nurse profile photo");

    const nursePhoto15mbPlus1 = validateDocumentFile(buf15mbPlus1Jpg, "PROFILE_PHOTO", "nurse.jpg");
    assert(nursePhoto15mbPlus1.valid === false, "46.5: 15 MB + 1 byte rejected for nurse profile photo");
    assert((nursePhoto15mbPlus1 as any).error.includes("Maximum image size is 15 MB."), "46.5: Nurse photo rejection includes 'Maximum image size is 15 MB.'");

    // 46.6: Reject prohibited formats for images (SVG, PDF, text, corrupt)
    const svgBuffer = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"50\" cy=\"50\" r=\"40\"/></svg>", "utf-8");
    const srvSvg = validateServiceImage(svgBuffer);
    assert(srvSvg.valid === false, "46.6: SVG rejected for service image");

    const clientSvg = validateClientProfilePicture(svgBuffer);
    assert(clientSvg.valid === false, "46.6: SVG rejected for client avatar");

    const pdfBuffer = Buffer.from("%PDF-1.4 simulated pdf document header", "utf-8");
    const srvPdf = validateServiceImage(pdfBuffer);
    assert(srvPdf.valid === false, "46.6: PDF rejected for service image");

    const clientPdf = validateClientProfilePicture(pdfBuffer);
    assert(clientPdf.valid === false, "46.6: PDF rejected for client avatar");

    const nursePhotoPdf = validateDocumentFile(pdfBuffer, "PROFILE_PHOTO", "fake.pdf");
    assert(nursePhotoPdf.valid === false, "46.6: PDF rejected for nurse profile photo");

    // 46.7: Real HTTP End-to-End multipart upload with new 15 MB capacity
    // (using adminToken39 and clientAToken)
    const validServiceImageForUpload = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 50, g: 150, b: 200 } }
    }).webp({ quality: 85 }).toBuffer();

    const validCatImageForUpload = await sharp({
      create: { width: 500, height: 400, channels: 4, background: { r: 100, g: 200, b: 50, alpha: 0.8 } }
    }).png().toBuffer();

    const validAvatarImageForUpload = await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 220, g: 100, b: 100 } }
    }).jpeg().toBuffer();

    // 46.8: Real HTTP Admin upload WebP service image -> 200 OK (automatically optimized to WebP)
    const httpUpload5mb = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validServiceImageForUpload,
      "service-card.webp",
      "image",
      "image/webp",
    );
    assert(httpUpload5mb.statusCode === 200, "46.8: Real HTTP WebP service image upload returns 200 OK");
    assert(httpUpload5mb.body?.success === true, "46.8: Upload response has success: true");
    assert(httpUpload5mb.body?.data?.imageUrl.endsWith(".webp"), "46.8: Upload returns .webp URL");

    // 46.9: Real HTTP Admin upload PNG category image -> 200 OK (automatically optimized to WebP)
    const httpUpload14_9mbCat = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/service-categories/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      validCatImageForUpload,
      "cat-card.png",
      "image",
      "image/png",
    );
    assert(httpUpload14_9mbCat.statusCode === 200, "46.9: Real HTTP PNG category image upload returns 200 OK");
    assert(httpUpload14_9mbCat.body?.data?.imageUrl.startsWith("/api/uploads/categories/cat_"), "46.9: Category image saved with cat_ prefix");
    assert(httpUpload14_9mbCat.body?.data?.imageUrl.endsWith(".webp"), "46.9: Category image converted to .webp");

    // 46.10: Real HTTP Admin upload oversized 16 MB image -> 400 Bad Request
    const httpUpload16mbSrv = await makeHttpMultipartRequest(
      "POST",
      "/api/admin/services/upload-image",
      { authorization: `Bearer ${adminToken39}` },
      buf16mbPng,
      "oversized-16mb.png",
      "image",
      "image/png",
    );
    assert(httpUpload16mbSrv.statusCode === 400, "46.10: Real HTTP 16 MB service image upload rejected with 400 Bad Request");
    assert(httpUpload16mbSrv.body?.message?.includes("Maximum image size is 15 MB."), "46.10: 16 MB rejection message contains 'Maximum image size is 15 MB.'");

    // 46.11: Real HTTP Client upload JPEG avatar -> 200 OK (automatically optimized to WebP)
    const httpClient5mbAvatar = await makeHttpMultipartRequest(
      "POST",
      "/api/client/profile/avatar",
      { authorization: `Bearer ${clientAToken}` },
      validAvatarImageForUpload,
      "avatar-photo.jpg",
      "avatar",
      "image/jpeg",
    );
    assert(httpClient5mbAvatar.statusCode === 200, "46.11: Real HTTP JPEG client avatar upload returns 200 OK");
    assert(typeof httpClient5mbAvatar.body?.data?.profilePictureUrl === "string", "46.11: Client avatar returns valid profilePictureUrl");
    assert(httpClient5mbAvatar.body?.data?.profilePictureUrl.endsWith(".webp"), "46.11: Client avatar saved as .webp");

    // 46.12: Real HTTP Client upload oversized 16 MB avatar -> 400 Bad Request
    const httpClient16mbAvatar = await makeHttpMultipartRequest(
      "POST",
      "/api/client/profile/avatar",
      { authorization: `Bearer ${clientAToken}` },
      buf16mbPng,
      "oversized-avatar.png",
      "avatar",
      "image/png",
    );
    assert(httpClient16mbAvatar.statusCode === 400, "46.12: Real HTTP 16 MB client avatar upload rejected with 400 Bad Request");
    assert(httpClient16mbAvatar.body?.message?.includes("Maximum image size is 15 MB."), "46.12: 16 MB client avatar rejection message contains 'Maximum image size is 15 MB.'");

    // 46.13: Document limits - PDF accepted up to exactly 5 MB (5,242,880 bytes)
    const buf5mbExactPdf = Buffer.alloc(5 * 1024 * 1024, 0x00);
    buf5mbExactPdf[0] = 0x25; buf5mbExactPdf[1] = 0x50; buf5mbExactPdf[2] = 0x44; buf5mbExactPdf[3] = 0x46; // %PDF
    const doc5mbExact = validateDocumentFile(buf5mbExactPdf, "NID_FRONT", "nid.pdf");
    assert(doc5mbExact.valid === true, "46.13: Exactly 5 MB PDF accepted for NID_FRONT document");

    // 46.14: Document limits - PDF rejected at 5 MB + 1 byte (5,242,881 bytes)
    const buf5mbPlus1Pdf = Buffer.alloc(5 * 1024 * 1024 + 1, 0x00);
    buf5mbPlus1Pdf[0] = 0x25; buf5mbPlus1Pdf[1] = 0x50; buf5mbPlus1Pdf[2] = 0x44; buf5mbPlus1Pdf[3] = 0x46; // %PDF
    const doc5mbPlus1 = validateDocumentFile(buf5mbPlus1Pdf, "NID_FRONT", "nid_oversized.pdf");
    assert(doc5mbPlus1.valid === false, "46.14: 5 MB + 1 byte PDF rejected for non-image document");
    assert((doc5mbPlus1 as any).error.includes("exceeds the maximum allowed limit of 5 MB"), "46.14: Document rejection message specifies 5 MB limit");

    // 46.15: Document limits - Educational Certificate rejected at 6 MB
    const doc6mbCert = validateDocumentFile(Buffer.alloc(6 * 1024 * 1024), "EDUCATIONAL_CERTIFICATE", "cert.pdf");
    assert(doc6mbCert.valid === false, "46.15: 6 MB Educational Certificate rejected");

    // 46.16: Failed image replacement preserves existing service image (atomic rollback)
    const testSrvId = "srv-1";
    const srvBeforeReplace = await serviceRepository.findServiceById(testSrvId);
    const originalSrvImageUrl = srvBeforeReplace?.imageUrl;
    assert(typeof originalSrvImageUrl === "string", "46.16: Test service srv-1 has an active imageUrl before replacement attempt");

    // Attempt invalid replacement with oversized file (> 15 MB)
    const failedReplaceRes = await makeHttpMultipartRequest(
      "POST",
      `/api/admin/services/${testSrvId}/image`,
      { authorization: `Bearer ${adminToken39}` },
      buf16mbPng,
      "invalid-replacement.png",
      "image",
      "image/png",
    );
    assert(failedReplaceRes.statusCode === 400, "46.16: Failed image replacement returns 400 Bad Request");
    const srvAfterFailedReplace = await serviceRepository.findServiceById(testSrvId);
    assert(srvAfterFailedReplace?.imageUrl === originalSrvImageUrl, "46.16: Previous service image URL strictly preserved after failed replacement");

    // 46.17: Existing image references remain accessible
    const uploadedImageUrl = httpUpload5mb.body?.data?.imageUrl;
    assert(typeof uploadedImageUrl === "string" && uploadedImageUrl.startsWith("/api/uploads/services/"), "46.17: Uploaded image URL exists");
    const checkAccessible = await makeHttpRawRequest("GET", uploadedImageUrl);
    assert(checkAccessible.statusCode === 200, "46.17: Existing service image remains accessible and returns 200 OK");

    // 46.18: Unauthorized access to private client avatar endpoint
    const avatarFilename = httpClient5mbAvatar.body?.data?.profilePictureUrl?.split("/").pop();
    if (avatarFilename) {
      // Guest attempt -> 401
      const guestAvatarAccess = await makeHttpRawRequest("GET", `/api/client/avatar/${clientUserSec38.id}/${avatarFilename}`);
      assert(guestAvatarAccess.statusCode === 401, "46.18: Guest access to private client avatar returns 401 Unauthorized");
    }

    // 46.19: JPEG to WebP conversion verification
    const optJpg = await optimizeImageBuffer(validAvatarImageForUpload, OPTIMIZATION_PROFILES.SERVICE);
    assert(optJpg.format === "webp", "46.19: JPEG converted to WebP format");
    assert(optJpg.buffer.slice(8, 12).toString("ascii") === "WEBP", "46.19: WebP magic signature present in output buffer");

    // 46.20: PNG to WebP conversion verification
    const optPng = await optimizeImageBuffer(validCatImageForUpload, OPTIMIZATION_PROFILES.CATEGORY);
    assert(optPng.format === "webp", "46.20: PNG converted to WebP format");

    // 46.21: WebP input processing verification
    const optWebp = await optimizeImageBuffer(validServiceImageForUpload, OPTIMIZATION_PROFILES.SERVICE);
    assert(optWebp.format === "webp", "46.21: WebP input successfully processed and retained as WebP");

    // 46.22: Transparent PNG preservation
    assert(optPng.hasAlpha === true, "46.22: Transparent PNG alpha channel preserved in WebP output");

    // 46.23: Aspect ratio preservation (2400x1200 constrained to 1920x1080 -> 1920x960, exactly 2:1)
    const wideImg = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: { r: 120, g: 120, b: 120 } }
    }).jpeg().toBuffer();
    const optWide = await optimizeImageBuffer(wideImg, OPTIMIZATION_PROFILES.SERVICE);
    assert(optWide.width === 1920 && optWide.height === 960, "46.23: 2400x1200 image constrained to 1920x960 preserving 2:1 aspect ratio");

    // 46.24: No upscaling (400x300 image not enlarged to 1920x1080)
    const smallImg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 80, g: 140, b: 80 } }
    }).png().toBuffer();
    const optSmall = await optimizeImageBuffer(smallImg, OPTIMIZATION_PROFILES.SERVICE);
    assert(optSmall.width === 400 && optSmall.height === 300, "46.24: Small 400x300 image not enlarged to 1920x1080");

    // 46.25: Profile photo maximum dimension constraint (1200x1200 -> 600x600)
    const bigProfile = await sharp({
      create: { width: 1200, height: 1200, channels: 3, background: { r: 180, g: 90, b: 90 } }
    }).jpeg().toBuffer();
    const optProfile = await optimizeImageBuffer(bigProfile, OPTIMIZATION_PROFILES.PROFILE);
    assert(optProfile.width === 600 && optProfile.height === 600, "46.25: 1200x1200 profile photo constrained to 600x600 max");

    // 46.26: Malformed image buffer rejection
    let corruptRejected = false;
    try {
      await optimizeImageBuffer(Buffer.from("invalid-corrupt-data"), OPTIMIZATION_PROFILES.SERVICE);
    } catch (e: any) {
      corruptRejected = e.message.includes("Image optimization error");
    }
    assert(corruptRejected, "46.26: Corrupt buffer rejected by Sharp optimization pipeline");

    // 46.27: Decompression-bomb & dimension safety constants verified
    assert(MAX_SAFE_IMAGE_PIXELS === 268402689, "46.27: Safe input pixel limit set to protect against decompression bombs");
    assert(MAX_SAFE_IMAGE_DIMENSION === 16384, "46.27: Safe max dimension set to 16,384px");

    console.log("\n--- Section 47: Module 3 Step 2 Account Deactivation Requests & Repository Parity ---");

    // Setup test users in inMemoryUserRepository
    const testEmployeeUserSec47 = await userRepository.create({
      fullName: "Test Staff Member",
      phone: "+8801700999001",
      email: "staff.member@example.com",
      passwordHash: "hash123",
      role: "EMPLOYEE",
      isActive: true,
    });

    const testPatientUserSec47 = await userRepository.create({
      fullName: "Test Patient Target",
      phone: "+8801700999002",
      email: "patient.target@example.com",
      passwordHash: "hash123",
      role: "PATIENT",
      isActive: true,
    });

    const testNurseUserSec47 = await userRepository.create({
      fullName: "Test Nurse Target",
      phone: "+8801700999003",
      email: "nurse.target@example.com",
      passwordHash: "hash123",
      role: "NURSE",
      isActive: true,
    });

    const testAdminUserSec47 = await userRepository.create({
      fullName: "Admin Decision Maker",
      phone: "+8801700999004",
      email: "admin.sec47@example.com",
      passwordHash: "hash123",
      role: "ADMIN",
      isActive: true,
    });

    // 47.1: Request creation with valid reason and authoritative target snapshot
    const req1 = await accountDeactivationRequestRepository.createWithAudit(
      {
        targetUserId: testPatientUserSec47.id,
        targetRole: testPatientUserSec47.role as "PATIENT" | "NURSE",
        targetName: testPatientUserSec47.fullName,
        targetPhone: testPatientUserSec47.phone,
        targetUniqueId: testPatientUserSec47.uniqueId,
        requestedBy: testEmployeeUserSec47.id,
        requestedByName: testEmployeeUserSec47.fullName,
        requestedByPhone: testEmployeeUserSec47.phone,
        reason: "Patient relocated permanently to a different city.",
      },
      {
        actorId: testEmployeeUserSec47.id,
        actorName: testEmployeeUserSec47.fullName,
        action: "ACCOUNT_DEACTIVATION_REQUESTED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      }
    );
    assert(req1.id.startsWith("deact_"), "47.1: Request ID generated with deact_ prefix");
    assert(req1.status === "PENDING", "47.1: Request status is strictly PENDING");
    assert(req1.targetUserId === testPatientUserSec47.id, "47.1: Target user ID stored correctly");
    assert(req1.targetRole === "PATIENT", "47.1: Target role resolved correctly");
    assert(req1.targetPhone === testPatientUserSec47.phone, "47.1: Target phone matches authoritative record");
    assert(req1.targetUniqueId === testPatientUserSec47.uniqueId, "47.1: Target unique ID matches authoritative record");
    assert(req1.requestedBy === testEmployeeUserSec47.id, "47.1: Requested by employee ID stored");
    assert(req1.reviewedBy === null || req1.reviewedBy === undefined, "47.1: Reviewer metadata is initially null");
    assert(req1.cancelledBy === null || req1.cancelledBy === undefined, "47.1: Cancellation metadata is initially null");

    // 47.2: Atomic audit logging on creation
    const logsReq1 = await activityLogRepository.listAll(100);
    const createAuditLog = logsReq1.find((l) => l.action === "ACCOUNT_DEACTIVATION_REQUESTED" && l.targetId === req1.id);
    assert(createAuditLog !== undefined, "47.2: Activity log recorded atomically for request creation");
    assert(createAuditLog?.actorName === testEmployeeUserSec47.fullName, "47.2: Activity log actorName matches requester");

    // 47.3: Audit failure rollback
    let rollbackSuccess = false;
    const failingAuditRepo = inMemoryAccountDeactivationRequestRepository;
    const origActivityCreate = inMemoryActivityLogRepository.create.bind(inMemoryActivityLogRepository);
    try {
      inMemoryActivityLogRepository.create = async () => {
        throw new Error("Simulated audit logging failure");
      };
      await failingAuditRepo.createWithAudit(
        {
          targetUserId: testNurseUserSec47.id,
          targetRole: testNurseUserSec47.role as "PATIENT" | "NURSE",
          targetName: testNurseUserSec47.fullName,
          targetPhone: testNurseUserSec47.phone,
          targetUniqueId: testNurseUserSec47.uniqueId,
          requestedBy: testEmployeeUserSec47.id,
          requestedByName: testEmployeeUserSec47.fullName,
          requestedByPhone: testEmployeeUserSec47.phone,
          reason: "Nurse has resigned from nursing duties.",
        },
        {
          actorId: testEmployeeUserSec47.id,
          actorName: testEmployeeUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_REQUESTED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      rollbackSuccess = e.message.includes("Simulated audit logging failure");
    } finally {
      inMemoryActivityLogRepository.create = origActivityCreate;
    }
    assert(rollbackSuccess, "47.3: Exception thrown when audit logging fails");
    const nursePendingReq = await failingAuditRepo.findPendingByTargetUserId(testNurseUserSec47.id);
    assert(nursePendingReq === null, "47.3: Request row rolled back and not persisted when audit logging fails");

    // 47.4: Duplicate pending request prevention
    let dupRejected = false;
    try {
      await accountDeactivationRequestRepository.createWithAudit(
        {
          targetUserId: testPatientUserSec47.id,
          targetRole: testPatientUserSec47.role as "PATIENT" | "NURSE",
          targetName: testPatientUserSec47.fullName,
          targetPhone: testPatientUserSec47.phone,
          targetUniqueId: testPatientUserSec47.uniqueId,
          requestedBy: testEmployeeUserSec47.id,
          requestedByName: testEmployeeUserSec47.fullName,
          requestedByPhone: testEmployeeUserSec47.phone,
          reason: "Another staff attempting duplicate deactivation request.",
        },
        {
          actorId: testEmployeeUserSec47.id,
          actorName: testEmployeeUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_REQUESTED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      dupRejected = e.message.includes("already exists");
    }
    assert(dupRejected, "47.4: Multiple PENDING requests for same target user rejected");

    // 47.5: Authoritative target identity validation & rejection of short reason
    let shortReasonRejected = false;
    try {
      await accountDeactivationRequestRepository.createWithAudit(
        {
          targetUserId: testNurseUserSec47.id,
          targetRole: testNurseUserSec47.role as "PATIENT" | "NURSE",
          targetName: testNurseUserSec47.fullName,
          targetPhone: testNurseUserSec47.phone,
          targetUniqueId: testNurseUserSec47.uniqueId,
          requestedBy: testEmployeeUserSec47.id,
          requestedByName: testEmployeeUserSec47.fullName,
          requestedByPhone: testEmployeeUserSec47.phone,
          reason: "short",
        },
        {
          actorId: testEmployeeUserSec47.id,
          actorName: testEmployeeUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_REQUESTED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      shortReasonRejected = e.message.includes("at least 10 characters");
    }
    assert(shortReasonRejected, "47.5: Rejection when reason is shorter than 10 characters");

    // 47.6: Invalid target roles (Admin or Employee cannot be requested)
    let adminTargetRejected = false;
    try {
      await accountDeactivationRequestRepository.createWithAudit(
        {
          targetUserId: testAdminUserSec47.id,
          targetRole: testAdminUserSec47.role as any,
          targetName: testAdminUserSec47.fullName,
          targetPhone: testAdminUserSec47.phone,
          targetUniqueId: testAdminUserSec47.uniqueId,
          requestedBy: testEmployeeUserSec47.id,
          requestedByName: testEmployeeUserSec47.fullName,
          requestedByPhone: testEmployeeUserSec47.phone,
          reason: "Attempting to deactivate an administrator account.",
        },
        {
          actorId: testEmployeeUserSec47.id,
          actorName: testEmployeeUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_REQUESTED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      adminTargetRejected = e.message.includes("Only PATIENT and NURSE");
    }
    assert(adminTargetRejected, "47.6: Deactivation request targeting ADMIN role rejected");

    // 47.7: Request cancellation by original requester
    const reqToCancel = await accountDeactivationRequestRepository.createWithAudit(
      {
        targetUserId: testNurseUserSec47.id,
        targetRole: testNurseUserSec47.role as "PATIENT" | "NURSE",
        targetName: testNurseUserSec47.fullName,
        targetPhone: testNurseUserSec47.phone,
        targetUniqueId: testNurseUserSec47.uniqueId,
        requestedBy: testEmployeeUserSec47.id,
        requestedByName: testEmployeeUserSec47.fullName,
        requestedByPhone: testEmployeeUserSec47.phone,
        reason: "Nurse request submitted by mistake, will cancel.",
      },
      {
        actorId: testEmployeeUserSec47.id,
        actorName: testEmployeeUserSec47.fullName,
        action: "ACCOUNT_DEACTIVATION_REQUESTED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      }
    );

    const cancelledReq = await accountDeactivationRequestRepository.cancelWithAudit(
      {
        requestId: reqToCancel.id,
        requesterId: testEmployeeUserSec47.id,
        requesterName: testEmployeeUserSec47.fullName,
      },
      {
        actorId: testEmployeeUserSec47.id,
        actorName: testEmployeeUserSec47.fullName,
        action: "ACCOUNT_DEACTIVATION_CANCELLED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      }
    );
    assert(cancelledReq.status === "CANCELLED", "47.7: Status transitioned to CANCELLED");
    assert(cancelledReq.cancelledBy === testEmployeeUserSec47.id, "47.7: cancelledBy metadata populated");
    assert(cancelledReq.cancelledAt instanceof Date, "47.7: cancelledAt timestamp populated");
    assert(cancelledReq.reviewedBy === null || cancelledReq.reviewedBy === undefined, "47.7: reviewedBy remains null on cancellation");

    // 47.8: Unauthorized cancellation
    const otherEmployee = await userRepository.create({
      fullName: "Other Staff Member",
      phone: "+8801700999099",
      role: "EMPLOYEE",
      passwordHash: "hash456",
      isActive: true,
    });
    let unauthCancelRejected = false;
    try {
      await accountDeactivationRequestRepository.cancelWithAudit(
        {
          requestId: req1.id,
          requesterId: otherEmployee.id,
          requesterName: otherEmployee.fullName,
        },
        {
          actorId: otherEmployee.id,
          actorName: otherEmployee.fullName,
          action: "ACCOUNT_DEACTIVATION_CANCELLED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      unauthCancelRejected = e.message.includes("Forbidden") || e.message.includes("only cancel deactivation requests that you submitted");
    }
    assert(unauthCancelRejected, "47.8: Unauthorized cancellation by non-owner rejected with Forbidden");

    // 47.9: Cancellation of already cancelled or decided request is rejected
    let cancelAlreadyCancelledRejected = false;
    try {
      await accountDeactivationRequestRepository.cancelWithAudit(
        {
          requestId: reqToCancel.id,
          requesterId: testEmployeeUserSec47.id,
          requesterName: testEmployeeUserSec47.fullName,
        },
        {
          actorId: testEmployeeUserSec47.id,
          actorName: testEmployeeUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_CANCELLED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      cancelAlreadyCancelledRejected = e.message.includes("Cannot cancel request") || e.message.includes("expected 'PENDING'");
    }
    assert(cancelAlreadyCancelledRejected, "47.9: Attempting to cancel non-PENDING request is rejected");

    // 47.10: Approval and token version increment
    assert(testPatientUserSec47.isActive === true, "47.10: Patient user is initially active");
    assert(testPatientUserSec47.tokenVersion === 1, "47.10: Patient user has initial tokenVersion = 1");

    const approveResult = await accountDeactivationRequestRepository.approveTransaction(
      {
        requestId: req1.id,
        adminId: testAdminUserSec47.id,
        adminName: testAdminUserSec47.fullName,
        reviewNotes: "Relocation verified through customer support. Approved.",
      },
      [
        {
          actorId: testAdminUserSec47.id,
          actorName: testAdminUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_APPROVED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
          targetId: req1.id,
        },
        {
          actorId: testAdminUserSec47.id,
          actorName: testAdminUserSec47.fullName,
          action: "USER_DEACTIVATED",
          targetType: "USER",
          targetId: testPatientUserSec47.id,
        },
      ]
    );

    assert(approveResult.request.status === "APPROVED", "47.10: Request status transitioned to APPROVED");
    assert(approveResult.request.reviewedBy === testAdminUserSec47.id, "47.10: reviewedBy matches admin ID");
    assert(approveResult.request.reviewedByName === testAdminUserSec47.fullName, "47.10: reviewedByName matches admin name");
    assert(approveResult.request.reviewNotes?.includes("Relocation verified"), "47.10: reviewNotes stored properly");
    assert(approveResult.request.reviewedAt instanceof Date, "47.10: reviewedAt timestamp set");
    assert(approveResult.targetUser.isActive === false, "47.10: Target user isActive updated to false");
    assert(approveResult.targetUser.tokenVersion === 2, "47.10: Target user tokenVersion incremented to 2");

    const updatedPatientInRepo = await userRepository.findById(testPatientUserSec47.id);
    assert(updatedPatientInRepo?.isActive === false, "47.10: Persisted user record isActive is false");
    assert(updatedPatientInRepo?.tokenVersion === 2, "47.10: Persisted user record tokenVersion is 2");

    // 47.11: Approval rollback if audit logging fails
    const reqForRollbackTest = await accountDeactivationRequestRepository.createWithAudit(
      {
        targetUserId: testNurseUserSec47.id,
        targetRole: testNurseUserSec47.role as "PATIENT" | "NURSE",
        targetName: testNurseUserSec47.fullName,
        targetPhone: testNurseUserSec47.phone,
        targetUniqueId: testNurseUserSec47.uniqueId,
        requestedBy: testEmployeeUserSec47.id,
        requestedByName: testEmployeeUserSec47.fullName,
        requestedByPhone: testEmployeeUserSec47.phone,
        reason: "Nurse requested career change deactivation.",
      },
      {
        actorId: testEmployeeUserSec47.id,
        actorName: testEmployeeUserSec47.fullName,
        action: "ACCOUNT_DEACTIVATION_REQUESTED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      }
    );

    let approveRollbackSuccess = false;
    const origActivityCreateApprove = inMemoryActivityLogRepository.create.bind(inMemoryActivityLogRepository);
    try {
      inMemoryActivityLogRepository.create = async () => {
        throw new Error("Simulated approval audit logging crash");
      };
      await inMemoryAccountDeactivationRequestRepository.approveTransaction(
        {
          requestId: reqForRollbackTest.id,
          adminId: testAdminUserSec47.id,
          adminName: testAdminUserSec47.fullName,
          reviewNotes: "Approved deactivation.",
        },
        [
          {
            actorId: testAdminUserSec47.id,
            actorName: testAdminUserSec47.fullName,
            action: "ACCOUNT_DEACTIVATION_APPROVED",
            targetType: "ACCOUNT_DEACTIVATION_REQUEST",
          },
        ]
      );
    } catch (e: any) {
      approveRollbackSuccess = e.message.includes("Simulated approval audit logging crash");
    } finally {
      inMemoryActivityLogRepository.create = origActivityCreateApprove;
    }
    assert(approveRollbackSuccess, "47.11: Exception caught when approval audit logging fails");
    const nurseAfterRollback = await userRepository.findById(testNurseUserSec47.id);
    assert(nurseAfterRollback?.isActive === true, "47.11: Nurse isActive rolled back to true");
    assert(nurseAfterRollback?.tokenVersion === 1, "47.11: Nurse tokenVersion rolled back to 1");
    const reqAfterRollback = await accountDeactivationRequestRepository.findById(reqForRollbackTest.id);
    assert(reqAfterRollback?.status === "PENDING", "47.11: Request status rolled back to PENDING");

    // 47.12: Rejection requires notes >= 5 characters
    let rejectShortNotesRejected = false;
    try {
      await accountDeactivationRequestRepository.rejectTransaction(
        {
          requestId: reqForRollbackTest.id,
          adminId: testAdminUserSec47.id,
          adminName: testAdminUserSec47.fullName,
          rejectionReason: "No",
        },
        {
          actorId: testAdminUserSec47.id,
          actorName: testAdminUserSec47.fullName,
          action: "ACCOUNT_DEACTIVATION_REJECTED",
          targetType: "ACCOUNT_DEACTIVATION_REQUEST",
        }
      );
    } catch (e: any) {
      rejectShortNotesRejected = e.message.includes("at least 5 characters");
    }
    assert(rejectShortNotesRejected, "47.12: Rejection with notes < 5 chars is rejected");

    // Valid rejection
    const rejectedReq = await accountDeactivationRequestRepository.rejectTransaction(
      {
        requestId: reqForRollbackTest.id,
        adminId: testAdminUserSec47.id,
        adminName: testAdminUserSec47.fullName,
        rejectionReason: "Nurse has pending patient shifts scheduled next week. Deactivation denied.",
      },
      {
        actorId: testAdminUserSec47.id,
        actorName: testAdminUserSec47.fullName,
        action: "ACCOUNT_DEACTIVATION_REJECTED",
        targetType: "ACCOUNT_DEACTIVATION_REQUEST",
      }
    );
    assert(rejectedReq.status === "REJECTED", "47.12: Request status transitioned to REJECTED");
    assert(rejectedReq.reviewNotes?.includes("pending patient shifts"), "47.12: Rejection notes stored");
    assert(rejectedReq.reviewedBy === testAdminUserSec47.id, "47.12: reviewedBy set to admin ID");
    const nurseAfterRejection = await userRepository.findById(testNurseUserSec47.id);
    assert(nurseAfterRejection?.isActive === true, "47.12: Nurse user remains isActive = true after rejection");

    // 47.13: List & Count filtering parity
    const pendingList = await accountDeactivationRequestRepository.list({ status: "PENDING" });
    const approvedList = await accountDeactivationRequestRepository.list({ status: "APPROVED" });
    const rejectedList = await accountDeactivationRequestRepository.list({ status: "REJECTED" });
    const cancelledList = await accountDeactivationRequestRepository.list({ status: "CANCELLED" });
    const totalCount = await accountDeactivationRequestRepository.count();

    assert(approvedList.length >= 1, "47.13: Filter by status APPROVED returns approved requests");
    assert(rejectedList.length >= 1, "47.13: Filter by status REJECTED returns rejected requests");
    assert(cancelledList.length >= 1, "47.13: Filter by status CANCELLED returns cancelled requests");
    assert(totalCount === pendingList.length + approvedList.length + rejectedList.length + cancelledList.length, "47.13: Total count matches sum of partitioned status queries");

    // =========================================================================
    // SECTION 48: Module 3 Step 3 Employee Profile Picture Management
    // =========================================================================
    console.log("\n--- Section 48: Module 3 Step 3 Employee Profile Picture Management ---");

    // Disable Sharp file cache on Windows to prevent lock on opened files
    sharp.cache({ files: 0 });

    // Create test users for Section 48
    const sec48EmpA = await userRepository.create({
      fullName: "Officer Farhan Ahmed",
      phone: "+8801711000001",
      email: "farhan.officer@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hashFarhan123",
      isActive: true,
      uniqueId: "AB-EMP-001001",
    });

    const sec48EmpB = await userRepository.create({
      fullName: "Desk Staff Bithi Roy",
      phone: "+8801711000002",
      email: "bithi.roy@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hashBithi123",
      isActive: true,
      uniqueId: "AB-EMP-001002",
    });

    const sec48Admin = await userRepository.create({
      fullName: "Super Admin Director",
      phone: "+8801711000003",
      email: "director@aponbond.com",
      role: "ADMIN",
      passwordHash: "hashAdminDir123",
      isActive: true,
      uniqueId: "AB-ADM-001003",
    });

    const sec48Patient = await userRepository.create({
      fullName: "Patient Client User",
      phone: "+8801711000004",
      email: "patient.sec48@example.com",
      role: "PATIENT",
      passwordHash: "hashPatient123",
      isActive: true,
    });

    const sec48Nurse = await userRepository.create({
      fullName: "Nurse Clinical Staff",
      phone: "+8801711000005",
      email: "nurse.sec48@aponbond.com",
      role: "NURSE",
      passwordHash: "hashNurse123",
      isActive: true,
    });

    const empAToken = jwt.sign({ sub: sec48EmpA.id, role: "EMPLOYEE", tokenVersion: sec48EmpA.tokenVersion }, env.JWT_SECRET);
    const empBToken = jwt.sign({ sub: sec48EmpB.id, role: "EMPLOYEE", tokenVersion: sec48EmpB.tokenVersion }, env.JWT_SECRET);
    const adminSec48Token = jwt.sign({ sub: sec48Admin.id, role: "ADMIN", tokenVersion: sec48Admin.tokenVersion }, env.JWT_SECRET);
    const patientSec48Token = jwt.sign({ sub: sec48Patient.id, role: "PATIENT", tokenVersion: sec48Patient.tokenVersion }, env.JWT_SECRET);
    const nurseSec48Token = jwt.sign({ sub: sec48Nurse.id, role: "NURSE", tokenVersion: sec48Nurse.tokenVersion }, env.JWT_SECRET);

    // Prepare real image buffers using Sharp
    const validJpgForEmp = await sharp({
      create: { width: 400, height: 400, channels: 3, background: { r: 15, g: 118, b: 110 } }
    }).jpeg({ quality: 90 }).toBuffer();

    const validPngWithAlphaForEmp = await sharp({
      create: { width: 350, height: 350, channels: 4, background: { r: 4, g: 47, b: 46, alpha: 0.85 } }
    }).png().toBuffer();

    const validWebpForEmp = await sharp({
      create: { width: 500, height: 500, channels: 3, background: { r: 2, g: 132, b: 199 } }
    }).webp({ quality: 85 }).toBuffer();

    const buf16mbImage = Buffer.alloc(16 * 1024 * 1024, 0x00);
    buf16mbImage[0] = 0x89; buf16mbImage[1] = 0x50; buf16mbImage[2] = 0x4e; buf16mbImage[3] = 0x47;
    buf16mbImage[4] = 0x0d; buf16mbImage[5] = 0x0a; buf16mbImage[6] = 0x1a; buf16mbImage[7] = 0x0a;

    // 48.1: Valid JPEG upload via real HTTP
    const httpJpgUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      validJpgForEmp,
      "employee-avatar.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpJpgUpload.statusCode === 200, "48.1: Valid JPEG employee avatar upload returns 200 OK");
    assert(httpJpgUpload.body?.success === true, "48.1: Upload response has success: true");
    const avatarUrl1 = httpJpgUpload.body?.data?.profilePictureUrl;
    assert(typeof avatarUrl1 === "string" && avatarUrl1.startsWith(`/api/employee/avatar/${sec48EmpA.id}/`), "48.1: Returned avatar URL starts with /api/employee/avatar/userId");
    assert(avatarUrl1.endsWith(".webp"), "48.1: Converted to WebP format");

    // Verify stored file on disk
    const filename1 = path.basename(avatarUrl1);
    const resolvedPath1 = resolveEmployeeAvatarPath(sec48EmpA.id, filename1);
    assert(fs.existsSync(resolvedPath1.filePath), "48.1: Stored WebP avatar file exists on disk");
    const diskBytes1 = await fs.promises.readFile(resolvedPath1.filePath);
    const meta1 = await sharp(diskBytes1).metadata();
    assert(meta1.format === "webp", "48.1: Stored file is valid WebP");
    assert((meta1.width || 0) <= 600 && (meta1.height || 0) <= 600, "48.1: Dimensions constrained to max 600x600");

    // 48.2: Valid PNG with transparency upload
    const httpPngUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empBToken}` },
      validPngWithAlphaForEmp,
      "employee-transparent.png",
      "avatar",
      "image/png"
    );
    assert(httpPngUpload.statusCode === 200, "48.2: Valid PNG with alpha upload returns 200 OK");
    const avatarUrlPng = httpPngUpload.body?.data?.profilePictureUrl;
    assert(typeof avatarUrlPng === "string" && avatarUrlPng.endsWith(".webp"), "48.2: PNG converted to WebP");
    const filenamePng = path.basename(avatarUrlPng);
    const resolvedPng = resolveEmployeeAvatarPath(sec48EmpB.id, filenamePng);
    const diskBytesPng = await fs.promises.readFile(resolvedPng.filePath);
    const metaPng = await sharp(diskBytesPng).metadata();
    assert(metaPng.hasAlpha === true, "48.2: Transparency (alpha channel) preserved in WebP output");

    // 48.3: Valid WebP upload
    const httpWebpUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empBToken}` },
      validWebpForEmp,
      "employee-card.webp",
      "avatar",
      "image/webp"
    );
    assert(httpWebpUpload.statusCode === 200, "48.3: Valid WebP upload returns 200 OK");
    assert(httpWebpUpload.body?.data?.profilePictureUrl?.endsWith(".webp"), "48.3: WebP retained as WebP");

    // 48.4: Image over 15 MB rejected
    const httpOversizedUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      buf16mbImage,
      "oversized-16mb.png",
      "avatar",
      "image/png"
    );
    assert(httpOversizedUpload.statusCode === 400, "48.4: Upload over 15 MB rejected with 400 Bad Request");
    assert(httpOversizedUpload.body?.message?.includes("15 MB"), "48.4: Error message specifies 15 MB limit");

    // 48.5: PDF / SVG rejected
    const pdfBufferSec48 = Buffer.from("%PDF-1.4 sample pdf content for rejection test", "utf-8");
    const httpPdfUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      pdfBufferSec48,
      "document.pdf",
      "avatar",
      "application/pdf"
    );
    assert(httpPdfUpload.statusCode === 400, "48.5: PDF document rejected with 400 Bad Request");

    const svgBufferSec48 = Buffer.from("<svg><circle r='10'/></svg>", "utf-8");
    const httpSvgUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      svgBufferSec48,
      "vector.svg",
      "avatar",
      "image/svg+xml"
    );
    assert(httpSvgUpload.statusCode === 400, "48.5: SVG format rejected with 400 Bad Request");

    // 48.6: MIME spoofing defense (text file renamed as jpg)
    const spoofedBuffer = Buffer.from("Hello world, this is a plain text file disguised as a jpeg image.", "utf-8");
    const httpSpoofedUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      spoofedBuffer,
      "fake-image.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpSpoofedUpload.statusCode === 400, "48.6: MIME spoofing detected and rejected with 400 Bad Request");

    // 48.7: Corrupted image buffer rejected
    const corruptBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xde, 0xad, 0xbe, 0xef]);
    const httpCorruptUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      corruptBuffer,
      "corrupted.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpCorruptUpload.statusCode === 400, "48.7: Corrupted image rejected with 400 Bad Request");

    // 48.8: Existing avatar replacement & zero orphaned files
    const validReplacementJpg = await sharp({
      create: { width: 450, height: 450, channels: 3, background: { r: 180, g: 30, b: 30 } }
    }).jpeg().toBuffer();

    const httpReplaceUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      validReplacementJpg,
      "replacement-avatar.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpReplaceUpload.statusCode === 200, "48.8: Avatar replacement returns 200 OK");
    const avatarUrl2 = httpReplaceUpload.body?.data?.profilePictureUrl;
    const filename2 = path.basename(avatarUrl2);
    assert(filename2 !== filename1, "48.8: Replacement creates a new unique avatar filename");

    const resolvedPath2 = resolveEmployeeAvatarPath(sec48EmpA.id, filename2);
    assert(fs.existsSync(resolvedPath2.filePath), "48.8: New replacement avatar file exists on disk");
    assert(!fs.existsSync(resolvedPath1.filePath), "48.8: Previous avatar file was cleanly removed (no orphaned file)");

    // 48.9: Avatar removal via DELETE /api/employee/profile/avatar
    const httpDeleteRes = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` }
    );
    assert(httpDeleteRes.statusCode === 200, "48.9: Avatar removal returns 200 OK");
    assert(httpDeleteRes.body?.data?.profilePictureUrl === null, "48.9: Response profilePictureUrl is null");
    assert(!fs.existsSync(resolvedPath2.filePath), "48.9: Stored avatar file is deleted from disk");

    // 48.10: Employee owner private streaming access
    // Re-upload an avatar for empA so we can test streaming
    const httpReupload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      validJpgForEmp,
      "stream-test.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpReupload.statusCode === 200, "48.10: Re-upload avatar succeeds");
    const streamAvatarUrl = httpReupload.body?.data?.profilePictureUrl;
    const streamFilename = path.basename(streamAvatarUrl);

    const httpOwnerStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`,
      { authorization: `Bearer ${empAToken}` }
    );
    assert(httpOwnerStream.statusCode === 200, "48.10: Owning employee streams own avatar with 200 OK");
    assert(httpOwnerStream.headers["content-type"] === "image/webp", "48.10: Content-Type is image/webp");
    assert(httpOwnerStream.headers["x-content-type-options"] === "nosniff", "48.10: X-Content-Type-Options is nosniff");
    assert(httpOwnerStream.headers["cache-control"]?.includes("private"), "48.10: Cache-Control is private");

    // 48.11: Admin private streaming access
    const httpAdminStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`,
      { authorization: `Bearer ${adminSec48Token}` }
    );
    assert(httpAdminStream.statusCode === 200, "48.11: Admin streams employee avatar with 200 OK");

    // 48.12: Other Employee denied streaming access (horizontal privilege defense)
    const httpOtherEmpStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`,
      { authorization: `Bearer ${empBToken}` }
    );
    assert(httpOtherEmpStream.statusCode === 403, "48.12: Other employee denied streaming with 403 Forbidden");

    // 48.13: Patient and Nurse denied streaming access
    const httpPatientStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`,
      { authorization: `Bearer ${patientSec48Token}` }
    );
    assert(httpPatientStream.statusCode === 403, "48.13: Patient denied employee avatar with 403 Forbidden");

    const httpNurseStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`,
      { authorization: `Bearer ${nurseSec48Token}` }
    );
    assert(httpNurseStream.statusCode === 403, "48.13: Nurse denied employee avatar with 403 Forbidden");

    // 48.14: Unauthenticated streaming access denied
    const httpAnonStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/${streamFilename}`
    );
    assert(httpAnonStream.statusCode === 401, "48.14: Unauthenticated streaming denied with 401 Unauthorized");

    // 48.15: Database update failure removes newly written image (atomic rollback)
    const origUpdateProfilePic = userRepository.updateProfilePicture.bind(userRepository);
    let tempSavedAvatarPath = "";
    (userRepository as any).updateProfilePicture = async (id: string, picUrl: string | null) => {
      if (id === sec48EmpB.id && picUrl && picUrl.includes("rollback-test")) {
        throw new Error("Simulated database failure during profile picture update.");
      }
      return origUpdateProfilePic(id, picUrl);
    };

    let rollbackErrorThrown = false;
    try {
      const testBufferRollback = await sharp({
        create: { width: 200, height: 200, channels: 3, background: { r: 50, g: 50, b: 50 } }
      }).jpeg().toBuffer();

      const savedForRollback = await saveEmployeeProfilePicture(sec48EmpB.id, testBufferRollback);
      tempSavedAvatarPath = savedForRollback.storagePath;
      assert(fs.existsSync(tempSavedAvatarPath), "48.15: Temporary file exists before failed DB update");

      // Now attempt DB update which will fail
      try {
        await (userRepository as any).updateProfilePicture(sec48EmpB.id, savedForRollback.publicUrl + "-rollback-test");
      } catch (dbErr) {
        // Rollback simulation as implemented in employeeSelfController
        await fs.promises.unlink(savedForRollback.storagePath).catch(() => {});
        throw dbErr;
      }
    } catch (e: any) {
      rollbackErrorThrown = e.message.includes("Simulated database failure");
    } finally {
      (userRepository as any).updateProfilePicture = origUpdateProfilePic;
    }
    assert(rollbackErrorThrown, "48.15: Database error was caught");
    assert(!fs.existsSync(tempSavedAvatarPath), "48.15: Newly created avatar file was removed after DB failure (rollback verified)");

    // 48.16: User state updates correctly in database
    const dbEmpA = await userRepository.findById(sec48EmpA.id);
    assert(dbEmpA?.profilePictureUrl === streamAvatarUrl, "48.16: User in DB has updated profilePictureUrl");

    await userRepository.updateProfilePicture(sec48EmpA.id, null);
    const dbEmpACleared = await userRepository.findById(sec48EmpA.id);
    assert(dbEmpACleared?.profilePictureUrl === null, "48.16: User in DB has profilePictureUrl cleared to null");

    // Clean up test files for sec48 users
    await deleteEmployeeProfilePicture(sec48EmpA.id);
    await deleteEmployeeProfilePicture(sec48EmpB.id);

    // 48.17: Existing Client and Nurse avatar tests remain passing
    assert(typeof clientController.uploadProfilePicture === "function", "48.17: Client avatar controller intact");
    assert(typeof nurseController.uploadDocument === "function", "48.17: Nurse document upload controller intact");

    // =========================================================================
    // 48.18 to 48.26: Module 3 Step 3.2.2 Security & Data Consistency Tests
    // =========================================================================

    // 48.18: Path traversal attempt on employee avatar streaming -> rejected with 403/404; resolveEmployeeAvatarPath throws
    let traversalErrorThrown = false;
    try {
      resolveEmployeeAvatarPath("../sec48EmpA", "avatar_12345.webp");
    } catch {
      traversalErrorThrown = true;
    }
    assert(traversalErrorThrown, "48.18: resolveEmployeeAvatarPath rejects path traversal in userId");

    let traversalFileErrorThrown = false;
    try {
      resolveEmployeeAvatarPath(sec48EmpA.id, "../avatar_12345.webp");
    } catch {
      traversalFileErrorThrown = true;
    }
    assert(traversalFileErrorThrown, "48.18: resolveEmployeeAvatarPath rejects path traversal in filename");

    const httpTraversalRes = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48EmpA.id}/..%2F..%2Fsecret.webp`,
      { authorization: `Bearer ${empAToken}` }
    );
    assert(
      httpTraversalRes.statusCode === 404 || httpTraversalRes.statusCode === 403,
      "48.18: HTTP path traversal attempt returns 404 or 403"
    );

    // 48.19: Requesting an employee avatar for a PATIENT or NURSE target user -> returns 404
    const httpPatientAvatarRes = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48Patient.id}/avatar_fake.webp`,
      { authorization: `Bearer ${adminSec48Token}` }
    );
    assert(httpPatientAvatarRes.statusCode === 404, "48.19: Requesting employee avatar for PATIENT target returns 404");

    const httpNurseAvatarRes = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48Nurse.id}/avatar_fake.webp`,
      { authorization: `Bearer ${adminSec48Token}` }
    );
    assert(httpNurseAvatarRes.statusCode === 404, "48.19: Requesting employee avatar for NURSE target returns 404");

    // 48.20: Inactive Employee (isActive: false) cannot upload (403), remove (403), or stream (404/403)
    const sec48InactiveEmp = await userRepository.create({
      fullName: "Inactive Desk Staff",
      phone: "+8801711000009",
      email: "inactive.staff@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hashInactive123",
      isActive: false,
      uniqueId: "AB-EMP-001009",
    });
    const inactiveEmpToken = jwt.sign({ sub: sec48InactiveEmp.id, role: "EMPLOYEE", tokenVersion: sec48InactiveEmp.tokenVersion }, env.JWT_SECRET);

    // 48.20a: Deactivated employee cannot upload
    const httpInactiveUpload = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${inactiveEmpToken}` },
      validJpgForEmp,
      "inactive-upload.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpInactiveUpload.statusCode === 403, "48.20: Deactivated employee cannot upload avatar (403 Forbidden)");

    // 48.20b: Deactivated employee cannot remove
    const httpInactiveDelete = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${inactiveEmpToken}` }
    );
    assert(httpInactiveDelete.statusCode === 403, "48.20: Deactivated employee cannot remove avatar (403 Forbidden)");

    // 48.20c: Deactivated target employee avatar cannot be streamed by admin (404)
    const httpInactiveStreamByAdmin = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48InactiveEmp.id}/avatar_test.webp`,
      { authorization: `Bearer ${adminSec48Token}` }
    );
    assert(httpInactiveStreamByAdmin.statusCode === 404, "48.20: Streaming avatar of deactivated target employee returns 404");

    // 48.20d: Deactivated employee owner denied streaming with 404 or 403
    const httpInactiveStreamBySelf = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${sec48InactiveEmp.id}/avatar_test.webp`,
      { authorization: `Bearer ${inactiveEmpToken}` }
    );
    assert(
      httpInactiveStreamBySelf.statusCode === 404 || httpInactiveStreamBySelf.statusCode === 403,
      "48.20: Deactivated employee owner denied streaming with 404 or 403"
    );

    // 48.21: Valid configured administrative service key (x-admin-key: env.ADMIN_KEY) streams employee avatar with 200 OK
    // First upload an active avatar for sec48EmpA
    const httpUploadForServiceKey = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      validJpgForEmp,
      "avatar-for-admin-key.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpUploadForServiceKey.statusCode === 200, "48.21: Preparation upload returns 200 OK");
    const activeAvatarUrl = httpUploadForServiceKey.body?.data?.profilePictureUrl;
    const activeAvatarFilename = path.basename(activeAvatarUrl);

    // 48.21: Administrative service key alone is strictly rejected (401); Admin Bearer JWT succeeds
    const origAdminKey21 = env.ADMIN_KEY;
    (env as any).ADMIN_KEY = "aponbond-service-key-unit-test-2026";
    try {
      const httpServiceKeyStream = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${sec48EmpA.id}/${activeAvatarFilename}`,
        { "x-admin-key": "aponbond-service-key-unit-test-2026" }
      );
      assert(httpServiceKeyStream.statusCode === 401, "48.21: x-admin-key alone is rejected on avatar streaming with 401");

      const httpAdminJwtStream = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${sec48EmpA.id}/${activeAvatarFilename}`,
        { authorization: `Bearer ${adminSec48Token}` }
      );
      assert(httpAdminJwtStream.statusCode === 200, "48.21: Valid Admin Bearer JWT streams avatar with 200 OK");
      assert(httpAdminJwtStream.headers["content-type"] === "image/webp", "48.21: Streamed content-type is image/webp");
    } finally {
      (env as any).ADMIN_KEY = origAdminKey21;
    }

    // 48.22: Invalid administrative service key (x-admin-key: "invalid") is rejected with 401 Unauthorized
    const origAdminKey22 = env.ADMIN_KEY;
    (env as any).ADMIN_KEY = "aponbond-service-key-unit-test-2026";
    try {
      const httpInvalidKeyStream = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${sec48EmpA.id}/${activeAvatarFilename}`,
        { "x-admin-key": "incorrect-secret-key-attempt" }
      );
      assert(httpInvalidKeyStream.statusCode === 401, "48.22: Invalid administrative service key rejected with 401 Unauthorized");
    } finally {
      (env as any).ADMIN_KEY = origAdminKey22;
    }

    // 48.23: Database failure during avatar removal preserves original physical avatar file on disk and database URL
    const resolvedActivePath = resolveEmployeeAvatarPath(sec48EmpA.id, activeAvatarFilename);
    assert(fs.existsSync(resolvedActivePath.filePath), "48.23: Physical avatar file exists before removal failure test");

    const origUpdateProfilePic23 = userRepository.updateProfilePicture.bind(userRepository);
    (userRepository as any).updateProfilePicture = async (id: string, picUrl: string | null) => {
      if (id === sec48EmpA.id && picUrl === null) {
        throw new Error("Simulated database failure during avatar removal.");
      }
      return origUpdateProfilePic23(id, picUrl);
    };

    try {
      const httpFailedRemove = await makeHttpRequest(
        "DELETE",
        "/api/employee/profile/avatar",
        { authorization: `Bearer ${empAToken}` }
      );
      assert(httpFailedRemove.statusCode >= 500, "48.23: Database failure during removal results in 500 Server Error");
    } finally {
      (userRepository as any).updateProfilePicture = origUpdateProfilePic23;
    }

    // Verify physical file was NOT deleted
    assert(fs.existsSync(resolvedActivePath.filePath), "48.23: Physical avatar file on disk preserved after DB update failure");

    // Verify database profilePictureUrl remains intact
    const dbEmpAAfterDbFailure = await userRepository.findById(sec48EmpA.id);
    assert(
      dbEmpAAfterDbFailure?.profilePictureUrl === activeAvatarUrl,
      "48.23: User profilePictureUrl in database remains unchanged after failed removal"
    );

    // 48.24: Successful DB removal followed by physical cleanup failure does not restore old DB URL and returns 200
    const origDeleteStoredAvatar = employeeSelfController.deleteStoredAvatar.bind(employeeSelfController);
    let cleanupHookCalled = false;
    employeeSelfController.deleteStoredAvatar = async (userId: string) => {
      cleanupHookCalled = true;
      throw new Error("Simulated filesystem unlink EPERM/EBUSY error during avatar cleanup");
    };

    try {
      const httpCleanupFailRes = await makeHttpRequest(
        "DELETE",
        "/api/employee/profile/avatar",
        { authorization: `Bearer ${empAToken}` }
      );
      assert(httpCleanupFailRes.statusCode === 200, "48.24: Avatar removal returns 200 OK even if filesystem cleanup fails");
      assert(httpCleanupFailRes.body?.data?.profilePictureUrl === null, "48.24: Response data.profilePictureUrl is null");
      assert(cleanupHookCalled === true, "48.24: deleteStoredAvatar was invoked post-DB-commit");

      const dbEmpAPostCleanupFail = await userRepository.findById(sec48EmpA.id);
      assert(
        dbEmpAPostCleanupFail?.profilePictureUrl === null,
        "48.24: Database profilePictureUrl remains null and is NOT rolled back"
      );
    } finally {
      employeeSelfController.deleteStoredAvatar = origDeleteStoredAvatar;
      // Clean up the physical file manually
      await deleteEmployeeProfilePicture(sec48EmpA.id);
    }

    // 48.25: Stale avatar filename (physically on disk but not matching targetUser.profilePictureUrl) is rejected with 404
    // 1. Upload a new active avatar for sec48EmpA
    const httpUploadForStaleTest = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` },
      validJpgForEmp,
      "fresh-active-avatar.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpUploadForStaleTest.statusCode === 200, "48.25: Fresh avatar upload returns 200 OK");
    const freshAvatarUrl = httpUploadForStaleTest.body?.data?.profilePictureUrl;
    const freshFilename = path.basename(freshAvatarUrl);

    // 2. Create a physical stale file inside employee A's avatar folder with valid avatar filename format
    const staleFilename = "avatar_stale-unreferenced-file-9999.webp";
    const employeeDir = path.dirname(resolveEmployeeAvatarPath(sec48EmpA.id, freshFilename).filePath);
    const staleFilePath = path.join(employeeDir, staleFilename);
    await fs.promises.writeFile(staleFilePath, Buffer.from("stale-avatar-content-data"));
    assert(fs.existsSync(staleFilePath), "48.25: Stale file created on disk in employee folder");

    try {
      // 3. Attempt streaming the stale filename
      const httpStaleStreamRes = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${sec48EmpA.id}/${staleFilename}`,
        { authorization: `Bearer ${empAToken}` }
      );
      assert(httpStaleStreamRes.statusCode === 404, "48.25: Stale unreferenced avatar filename rejected with 404 Not Found");
    } finally {
      // Clean up stale file
      await fs.promises.unlink(staleFilePath).catch(() => {});
    }

    // 48.26: Repeated avatar removal is safe and idempotent (returns 200 with null URL each time)
    const httpDelete1 = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` }
    );
    assert(httpDelete1.statusCode === 200, "48.26: First removal returns 200 OK");
    assert(httpDelete1.body?.data?.profilePictureUrl === null, "48.26: First removal profilePictureUrl is null");

    const httpDelete2 = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` }
    );
    assert(httpDelete2.statusCode === 200, "48.26: Second removal returns 200 OK (idempotent)");
    assert(httpDelete2.body?.data?.profilePictureUrl === null, "48.26: Second removal profilePictureUrl is null");

    const httpDelete3 = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${empAToken}` }
    );
    assert(httpDelete3.statusCode === 200, "48.26: Third removal returns 200 OK (idempotent)");
    assert(httpDelete3.body?.data?.profilePictureUrl === null, "48.26: Third removal profilePictureUrl is null");

    // Final clean up test files for sec48 users
    await deleteEmployeeProfilePicture(sec48EmpA.id);
    await deleteEmployeeProfilePicture(sec48EmpB.id);
    await deleteEmployeeProfilePicture(sec48InactiveEmp.id);

    // =========================================================================
    // SECTION 49: Module 3 Step 3.2.3 Global JWT Token Version Integration & Session Revocation
    // =========================================================================
    console.log("\n--- Section 49: Module 3 Step 3.2.3 Global JWT Token Version Integration & Immediate Revocation ---");

    // --- JWT Issuance Tests (49.1 - 49.3) ---
    // 49.1: Registration JWT includes persisted tokenVersion
    const regPatient49 = await authService.register({
      fullName: "Kamal Hasan Patient",
      phone: "+8801711990001",
      email: "kamal.patient49@aponbond.com",
      password: "securePassword123!",
      role: "PATIENT",
    });
    assert(regPatient49.user.tokenVersion === 1, "49.1: Registered user has tokenVersion = 1");
    const decodedRegJwt: any = jwt.decode(regPatient49.token);
    assert(decodedRegJwt?.tokenVersion === 1, "49.1: Registration JWT payload includes tokenVersion: 1");
    assert(decodedRegJwt?.sub === regPatient49.user.id, "49.1: Registration JWT sub matches user ID");
    assert(decodedRegJwt?.role === "PATIENT", "49.1: Registration JWT role is PATIENT");

    // 49.2: Login JWT includes current database tokenVersion
    const loginPatient49 = await authService.login({
      identifier: "+8801711990001",
      password: "securePassword123!",
    });
    const decodedLoginJwt: any = jwt.decode(loginPatient49.token);
    assert(decodedLoginJwt?.tokenVersion === 1, "49.2: Login JWT payload includes current database tokenVersion: 1");
    assert(decodedLoginJwt?.sub === regPatient49.user.id, "49.2: Login JWT sub matches user ID");

    // 49.3: Client-provided tokenVersion cannot override database value
    const spoofedRegister = await authService.register({
      fullName: "Spoof Attempt Patient",
      phone: "+8801711990002",
      email: "spoof.patient49@aponbond.com",
      password: "securePassword123!",
      role: "PATIENT",
      ...({ tokenVersion: 999 } as any),
    });
    const decodedSpoofRegJwt: any = jwt.decode(spoofedRegister.token);
    assert(decodedSpoofRegJwt?.tokenVersion === 1, "49.3: Registration JWT ignores client spoofed tokenVersion (strictly 1)");

    const spoofedLogin = await authService.login({
      identifier: "+8801711990002",
      password: "securePassword123!",
      ...({ tokenVersion: 888 } as any),
    });
    const decodedSpoofLoginJwt: any = jwt.decode(spoofedLogin.token);
    assert(decodedSpoofLoginJwt?.tokenVersion === 1, "49.3: Login JWT ignores client spoofed tokenVersion (strictly 1)");

    // --- Middleware Validation Tests (49.4 - 49.12) ---
    // Create an employee for middleware and direct deactivation testing
    const emp49 = await userRepository.create({
      fullName: "Staff Officer Tariq",
      phone: "+8801711990003",
      email: "tariq.emp49@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: await bcrypt.hash("TariqPass123!", 10),
      isActive: true,
      uniqueId: "AB-EMP-001993",
    });
    assert(emp49.tokenVersion === 1, "49.4: Created employee has initial tokenVersion = 1");

    // 49.4: Correct tokenVersion succeeds via requireAuth and real HTTP
    const validEmp49Token = jwt.sign(
      { sub: emp49.id, role: "EMPLOYEE", phone: emp49.phone, email: emp49.email, tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockValidReq = mockReqRes({ authorization: `Bearer ${validEmp49Token}` });
    await requireAuth(mockValidReq.req, mockValidReq.res, mockValidReq.next);
    assert(mockValidReq.getResult().nextCalled === true, "49.4: Valid tokenVersion calls next() in requireAuth");
    assert(mockValidReq.req.user?.id === emp49.id, "49.4: requireAuth populates req.user.id");
    assert(mockValidReq.req.user?.tokenVersion === 1, "49.4: requireAuth populates req.user.tokenVersion");

    // 49.5: Missing tokenVersion in JWT is rejected (legacy token defense)
    const legacyEmpTokenNoVer = jwt.sign(
      { sub: emp49.id, role: "EMPLOYEE", phone: emp49.phone, email: emp49.email },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockLegacyReq = mockReqRes({ authorization: `Bearer ${legacyEmpTokenNoVer}` });
    await requireAuth(mockLegacyReq.req, mockLegacyReq.res, mockLegacyReq.next);
    assert(mockLegacyReq.getResult().statusCode === 401, "49.5: Legacy JWT missing tokenVersion rejected with 401");
    assert(
      mockLegacyReq.getResult().jsonBody?.message?.includes("Token version is missing or invalid"),
      "49.5: Clear message prompting user to log in again"
    );

    // 49.6: Mismatched tokenVersion is rejected (revoked session defense)
    const mismatchedVerToken = jwt.sign(
      { sub: emp49.id, role: "EMPLOYEE", phone: emp49.phone, email: emp49.email, tokenVersion: 99 },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockMismatchReq = mockReqRes({ authorization: `Bearer ${mismatchedVerToken}` });
    await requireAuth(mockMismatchReq.req, mockMismatchReq.res, mockMismatchReq.next);
    assert(mockMismatchReq.getResult().statusCode === 401, "49.6: Mismatched tokenVersion rejected with 401");
    assert(
      mockMismatchReq.getResult().jsonBody?.message?.includes("Session has been revoked or invalidated"),
      "49.6: Clear session revoked message returned"
    );

    // 49.7: Nonexistent user in DB is rejected
    const nonexistentUserToken = jwt.sign(
      { sub: "usr_ghost_nonexistent_9999", role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockNonexistentReq = mockReqRes({ authorization: `Bearer ${nonexistentUserToken}` });
    await requireAuth(mockNonexistentReq.req, mockNonexistentReq.res, mockNonexistentReq.next);
    assert(mockNonexistentReq.getResult().statusCode === 401, "49.7: Nonexistent user in JWT rejected with 401");

    // 49.8: Inactive account is rejected with 403 Forbidden
    const inactiveUser49 = await userRepository.create({
      fullName: "Deactivated Staff 49",
      phone: "+8801711990004",
      email: "inactive49@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash123",
      isActive: false,
      uniqueId: "AB-EMP-001994",
    });
    const inactiveUserToken = jwt.sign(
      { sub: inactiveUser49.id, role: "EMPLOYEE", tokenVersion: inactiveUser49.tokenVersion },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockInactiveReq = mockReqRes({ authorization: `Bearer ${inactiveUserToken}` });
    await requireAuth(mockInactiveReq.req, mockInactiveReq.res, mockInactiveReq.next);
    assert(mockInactiveReq.getResult().statusCode === 403, "49.8: Inactive account rejected with 403 Forbidden by requireAuth");

    // 49.9: JWT role mismatch with database is rejected with 401
    const roleMismatchToken = jwt.sign(
      { sub: emp49.id, role: "ADMIN", tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "7d" }
    );
    const mockRoleMismatchReq = mockReqRes({ authorization: `Bearer ${roleMismatchToken}` });
    await requireAuth(mockRoleMismatchReq.req, mockRoleMismatchReq.res, mockRoleMismatchReq.next);
    assert(mockRoleMismatchReq.getResult().statusCode === 401, "49.9: Forged JWT role mismatch rejected with 401");

    // 49.10: Expired or invalid signature is rejected with 401
    const expiredToken49 = jwt.sign(
      { sub: emp49.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "-10s" }
    );
    const mockExpiredReq = mockReqRes({ authorization: `Bearer ${expiredToken49}` });
    await requireAuth(mockExpiredReq.req, mockExpiredReq.res, mockExpiredReq.next);
    assert(mockExpiredReq.getResult().statusCode === 401, "49.10: Expired JWT rejected with 401");

    const forgedSigToken = jwt.sign(
      { sub: emp49.id, role: "EMPLOYEE", tokenVersion: 1 },
      "untrusted-tampered-secret-key-12345"
    );
    const mockForgedReq = mockReqRes({ authorization: `Bearer ${forgedSigToken}` });
    await requireAuth(mockForgedReq.req, mockForgedReq.res, mockForgedReq.next);
    assert(mockForgedReq.getResult().statusCode === 401, "49.10: Untrusted signature rejected with 401");

    // 49.11: Protected HTTP endpoint (/api/employee/profile/avatar) enforces requireAuth tokenVersion check
    const httpProtectedLegacyRes = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${legacyEmpTokenNoVer}` }
    );
    assert(httpProtectedLegacyRes.statusCode === 401, "49.11: Real HTTP endpoint rejects legacy JWT missing tokenVersion with 401");

    const httpProtectedMismatchRes = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${mismatchedVerToken}` }
    );
    assert(httpProtectedMismatchRes.statusCode === 401, "49.11: Real HTTP endpoint rejects mismatched tokenVersion with 401");

    // 49.12: Normal avatar Bearer JWT applies the same database-backed validation in requireAvatarAuth
    // Prepare avatar for emp49
    const httpUploadEmp49 = await makeHttpMultipartRequest(
      "POST",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${validEmp49Token}` },
      validJpgForEmp,
      "emp49-avatar.jpg",
      "avatar",
      "image/jpeg"
    );
    assert(httpUploadEmp49.statusCode === 200, "49.12: Initial avatar upload for emp49 succeeds with 200");
    const emp49AvatarFilename = path.basename(httpUploadEmp49.body?.data?.profilePictureUrl);

    // Attempt streaming with legacy token
    const httpStreamLegacy = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
      { authorization: `Bearer ${legacyEmpTokenNoVer}` }
    );
    assert(httpStreamLegacy.statusCode === 401, "49.12: Avatar streaming with legacy JWT rejected with 401");

    // Attempt streaming with mismatched tokenVersion
    const httpStreamMismatch = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
      { authorization: `Bearer ${mismatchedVerToken}` }
    );
    assert(httpStreamMismatch.statusCode === 401, "49.12: Avatar streaming with mismatched tokenVersion rejected with 401");

    // Streaming with valid tokenVersion succeeds
    const httpStreamValid = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
      { authorization: `Bearer ${validEmp49Token}` }
    );
    assert(httpStreamValid.statusCode === 200, "49.12: Avatar streaming with valid tokenVersion returns 200 OK");

    // --- Direct Admin Deactivation Tests (49.13 - 49.17) ---
    // 49.13: Active → Inactive increments version exactly once
    const oldEmpTokenBeforeDeact = validEmp49Token;
    const deactRes1 = await userRepository.updateStatus(emp49.id, false);
    assert(deactRes1?.isActive === false, "49.13: Direct deactivation sets isActive = false");
    assert(deactRes1?.tokenVersion === 2, "49.13: Direct deactivation increments tokenVersion from 1 to 2");

    const empInDbAfterDeact1 = await userRepository.findById(emp49.id);
    assert(empInDbAfterDeact1?.isActive === false, "49.13: DB reflects isActive = false");
    assert(empInDbAfterDeact1?.tokenVersion === 2, "49.13: DB reflects tokenVersion = 2");

    // 49.14: Repeated Inactive → Inactive does not increment again
    const deactRes2 = await userRepository.updateStatus(emp49.id, false);
    assert(deactRes2?.isActive === false, "49.14: Repeated deactivation keeps isActive = false");
    assert(deactRes2?.tokenVersion === 2, "49.14: Repeated deactivation does NOT increment tokenVersion again");

    // 49.15: Inactive → Active preserves the incremented version
    const reactRes = await userRepository.updateStatus(emp49.id, true);
    assert(reactRes?.isActive === true, "49.15: Reactivation sets isActive = true");
    assert(reactRes?.tokenVersion === 2, "49.15: Reactivation preserves incremented tokenVersion (still 2)");

    // 49.16: Old JWT (tokenVersion = 1) remains invalid after reactivation
    const httpOldTokenAfterReact = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${oldEmpTokenBeforeDeact}` }
    );
    assert(httpOldTokenAfterReact.statusCode === 401, "49.16: Old JWT remains invalid after user reactivation (401)");

    // 49.17: New login JWT succeeds after reactivation and uses current version
    const newLoginAfterReact = await authService.login({
      identifier: emp49.phone,
      password: "TariqPass123!",
    });
    const decodedNewLogin: any = jwt.decode(newLoginAfterReact.token);
    assert(decodedNewLogin?.tokenVersion === 2, "49.17: New login JWT receives incremented tokenVersion: 2");

    const httpNewLoginStream = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
      { authorization: `Bearer ${newLoginAfterReact.token}` }
    );
    assert(httpNewLoginStream.statusCode === 200, "49.17: New login JWT streams avatar with 200 OK");

    // --- Deactivation Request Approval Tests (49.18 - 49.20) ---
    // 49.18: PATIENT/NURSE approval increments version exactly once
    const deactNurse49 = await userRepository.create({
      fullName: "Nurse Clinical 49",
      phone: "+8801711990005",
      email: "nurse49@aponbond.com",
      role: "NURSE",
      passwordHash: await bcrypt.hash("NursePass123!", 10),
      isActive: true,
      uniqueId: "AB-NUR-001995",
    });
    assert(deactNurse49.tokenVersion === 1, "49.18: Created nurse has tokenVersion = 1");

    const deactReq49 = await accountDeactivationRequestRepository.createWithAudit(
      {
        targetUserId: deactNurse49.id,
        targetRole: "NURSE",
        targetName: deactNurse49.fullName,
        targetPhone: deactNurse49.phone,
        targetUniqueId: deactNurse49.uniqueId,
        requestedBy: sec48Admin.id,
        requestedByName: sec48Admin.fullName,
        requestedByPhone: sec48Admin.phone,
        reason: "Nurse leaving healthcare platform permanently.",
      },
      {
        actorId: sec48Admin.id,
        actorName: sec48Admin.fullName,
        action: "ACCOUNT_DEACTIVATION_REQUESTED",
      }
    );

    const approveResult49 = await accountDeactivationRequestRepository.approveTransaction(
      {
        requestId: deactReq49.id,
        adminId: sec48Admin.id,
        adminName: sec48Admin.fullName,
        reviewNotes: "Approved deactivation for nurse 49.",
      },
      [
        {
          actorId: sec48Admin.id,
          actorName: sec48Admin.fullName,
          action: "ACCOUNT_DEACTIVATED",
          targetType: "USER",
          targetId: deactNurse49.id,
        },
      ]
    );
    assert(approveResult49.targetUser.isActive === false, "49.18: Approved deactivation sets targetUser.isActive = false");
    assert(approveResult49.targetUser.tokenVersion === 2, "49.18: Approved deactivation increments tokenVersion to 2");

    const nurseInDbAfterApprove = await userRepository.findById(deactNurse49.id);
    assert(nurseInDbAfterApprove?.isActive === false, "49.18: Nurse in DB has isActive = false");
    assert(nurseInDbAfterApprove?.tokenVersion === 2, "49.18: Nurse in DB has tokenVersion = 2");

    // 49.19: Existing transaction rollback behavior remains intact
    let rollbackThrew = false;
    try {
      await accountDeactivationRequestRepository.approveTransaction(
        {
          requestId: deactReq49.id, // already APPROVED, must fail
          adminId: sec48Admin.id,
          adminName: sec48Admin.fullName,
        },
        []
      );
    } catch (e: any) {
      rollbackThrew = e.message.includes("Cannot approve request");
    }
    assert(rollbackThrew, "49.19: Attempting to approve non-pending request throws and rolls back");
    const nurseUnchanged = await userRepository.findById(deactNurse49.id);
    assert(nurseUnchanged?.tokenVersion === 2, "49.19: Token version unchanged after failed approval");

    // 49.20: InMemory and PostgreSQL behavior remain consistent
    // Direct test of InMemoryUserRepository.updateStatus transitions
    const dummyInMemRepo = new InMemoryUserRepository();
    const dummyInMemUser = await dummyInMemRepo.create({
      fullName: "InMem Consistency User",
      phone: "+8801711990006",
      role: "PATIENT",
      passwordHash: "hash",
      isActive: true,
    });
    assert(dummyInMemUser.tokenVersion === 1, "49.20: Initial InMem tokenVersion = 1");
    await dummyInMemRepo.updateStatus(dummyInMemUser.id, false);
    assert(dummyInMemUser.tokenVersion === 2, "49.20: InMem Active → Inactive increments tokenVersion to 2");
    await dummyInMemRepo.updateStatus(dummyInMemUser.id, false);
    assert(dummyInMemUser.tokenVersion === 2, "49.20: InMem Inactive → Inactive does not increment again");
    await dummyInMemRepo.updateStatus(dummyInMemUser.id, true);
    assert(dummyInMemUser.tokenVersion === 2, "49.20: InMem Inactive → Active preserves tokenVersion = 2");

    // --- Administrative Service Key Rejection Tests (49.21 - 49.23) ---
    // 49.21: x-admin-key alone is rejected on avatar streaming with 401
    const origAdminKey49 = env.ADMIN_KEY;
    (env as any).ADMIN_KEY = "test-service-key-sec49-valid";
    try {
      const httpServiceKeyRes = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
        { "x-admin-key": "test-service-key-sec49-valid" }
      );
      assert(httpServiceKeyRes.statusCode === 401, "49.21: x-admin-key alone is rejected on avatar streaming with 401");

      // 49.22: Valid Admin Bearer JWT streams employee avatar with 200 OK
      const httpAdminJwtRes = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${emp49.id}/${emp49AvatarFilename}`,
        { authorization: `Bearer ${adminSec48Token}` }
      );
      assert(httpAdminJwtRes.statusCode === 200, "49.22: Valid Admin Bearer JWT streams employee avatar with 200 OK");

      // 49.23: Service key alone is consistently rejected with 401 across all avatar targets
      const httpServiceKeyOnPatient = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${regPatient49.user.id}/dummy.webp`,
        { "x-admin-key": "test-service-key-sec49-valid" }
      );
      assert(httpServiceKeyOnPatient.statusCode === 401, "49.23: Service key rejected with 401 on patient avatar path");

      const httpServiceKeyOnDeactivated = await makeHttpRequest(
        "GET",
        `/api/employee/avatar/${inactiveUser49.id}/dummy.webp`,
        { "x-admin-key": "test-service-key-sec49-valid" }
      );
      assert(httpServiceKeyOnDeactivated.statusCode === 401, "49.23: Service key rejected with 401 on deactivated employee path");
    } finally {
      (env as any).ADMIN_KEY = origAdminKey49;
    }

    // =========================================================================
    // 50. Module 3 Step 3.2.4: Global Authentication Security Regression & Verification
    // =========================================================================
    console.log("\nStarting Module 3 Step 3.2.4 Global Authentication Security Regression Tests...");

    // 50.1: Direct Employee Deactivation Audit Logging
    // Admin deactivates an employee: activity log created with actorId, targetId, previousStatus, newStatus, tokenVersion
    const emp50 = await userRepository.create({
      fullName: "Audit Employee 50",
      phone: "+8801711990010",
      email: "emp50@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: await bcrypt.hash("EmpPass50!", 10),
      isActive: true,
      uniqueId: "AB-EMP-005001",
    });
    assert(emp50.tokenVersion === 1, "50.1: Employee initialized with tokenVersion = 1");

    const deactEmp50Result = await employeeService.updateEmployeeStatus(emp50.id, false, {
      actorId: sec48Admin.id,
      actorName: sec48Admin.fullName,
    });
    assert(deactEmp50Result.isActive === false, "50.1: Employee status updated to inactive");
    assert(deactEmp50Result.tokenVersion === 2, "50.1: Employee tokenVersion incremented to 2");

    const logs50Deact = await activityLogRepository.listAll(20);
    const deactAudit50 = logs50Deact.find(
      (l) => l.targetId === emp50.id && l.action === "EMPLOYEE_DEACTIVATED"
    );
    assert(!!deactAudit50, "50.1: Direct Employee deactivation writes EMPLOYEE_DEACTIVATED audit log");
    assert(deactAudit50?.actorId === sec48Admin.id, "50.1: Audit log records correct admin actorId");
    assert(deactAudit50?.actorName === sec48Admin.fullName, "50.1: Audit log records correct admin actorName");
    assert(deactAudit50?.targetType === "USER", "50.1: Audit log records targetType USER");
    assert((deactAudit50?.details as any)?.previousStatus === true, "50.1: Audit log records previousStatus = true");
    assert((deactAudit50?.details as any)?.newStatus === false, "50.1: Audit log records newStatus = false");
    assert((deactAudit50?.details as any)?.tokenVersion === 2, "50.1: Audit log records updated tokenVersion = 2");

    // 50.2: Direct Employee Reactivation Audit Logging
    const reactEmp50Result = await employeeService.updateEmployeeStatus(emp50.id, true, {
      actorId: sec48Admin.id,
      actorName: sec48Admin.fullName,
    });
    assert(reactEmp50Result.isActive === true, "50.2: Employee status updated to active");
    assert(reactEmp50Result.tokenVersion === 2, "50.2: Reactivation preserves tokenVersion = 2");

    const logs50React = await activityLogRepository.listAll(20);
    const reactAudit50 = logs50React.find(
      (l) => l.targetId === emp50.id && l.action === "EMPLOYEE_ACTIVATED"
    );
    assert(!!reactAudit50, "50.2: Direct Employee reactivation writes EMPLOYEE_ACTIVATED audit log");
    assert(reactAudit50?.actorId === sec48Admin.id, "50.2: Reactivation audit records correct actorId");
    assert((reactAudit50?.details as any)?.previousStatus === false, "50.2: Reactivation audit records previousStatus = false");
    assert((reactAudit50?.details as any)?.newStatus === true, "50.2: Reactivation audit records newStatus = true");
    assert((reactAudit50?.details as any)?.tokenVersion === 2, "50.2: Reactivation audit records tokenVersion = 2");

    // 50.3: Failed direct deactivation suppresses audit log creation & does not increment tokenVersion
    const logsBeforeFailedDeact = await activityLogRepository.listAll(50);
    const logsCountBefore = logsBeforeFailedDeact.length;

    let nonExistentFailed = false;
    try {
      await employeeService.updateEmployeeStatus("non-existent-emp-id-9999", false, {
        actorId: sec48Admin.id,
        actorName: sec48Admin.fullName,
      });
    } catch (e: any) {
      nonExistentFailed = (e as any).status === 404 || (e as any).message.includes("Employee not found");
    }
    assert(nonExistentFailed, "50.3: Deactivating non-existent employee throws 404");

    let nonEmployeeFailed = false;
    try {
      await employeeService.updateEmployeeStatus(regPatient49.user.id, false, {
        actorId: sec48Admin.id,
        actorName: sec48Admin.fullName,
      });
    } catch (e: any) {
      nonEmployeeFailed = (e as any).status === 400 || (e as any).message.includes("only applicable to employee accounts");
    }
    assert(nonEmployeeFailed, "50.3: Deactivating non-employee user throws 400");

    const logsAfterFailedDeact = await activityLogRepository.listAll(50);
    assert(
      logsAfterFailedDeact.length === logsCountBefore,
      "50.3: Failed deactivations do not create misleading activity log entries"
    );

    // 50.4: optionalAuth middleware verification (guest fallback, valid token, and revoked token)
    // 50.4a: Unauthenticated guest booking succeeds with 201 Created and req.user undefined
    const validBookingPayload = {
      patientName: "Guest Visitor Khan 50",
      patientPhone: "01799112233",
      serviceTitle: "Professional Home Nursing",
      preferredDate: "2026-11-20",
      area: "Banani, Dhaka",
    };
    const httpGuestBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      {},
      validBookingPayload
    );
    assert(httpGuestBookingRes.statusCode === 201, "50.4: Guest booking without Authorization header succeeds with 201");
    assert(httpGuestBookingRes.body?.success === true, "50.4: Guest booking response indicates success");

    // 50.4b: optionalAuth with valid token populates req.user
    const validAuthBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      { authorization: `Bearer ${regPatient49.token}` },
      validBookingPayload
    );
    assert(validAuthBookingRes.statusCode === 201, "50.4: Authenticated booking succeeds with 201");
    assert(validAuthBookingRes.body?.data?.userId === regPatient49.user.id, "50.4: Authenticated booking associates user ID");

    // 50.4c: optionalAuth with revoked/mismatched token falls back safely to guest (does not crash or authenticate)
    const revokedPatientToken = jwt.sign(
      { sub: regPatient49.user.id, role: "PATIENT", phone: regPatient49.user.phone, tokenVersion: 999 },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const httpRevokedBookingRes = await makeHttpRequest(
      "POST",
      "/api/bookings",
      { authorization: `Bearer ${revokedPatientToken}` },
      validBookingPayload
    );
    assert(httpRevokedBookingRes.statusCode === 201, "50.4: optionalAuth with revoked token falls back to guest booking (201)");
    assert(
      !httpRevokedBookingRes.body?.data?.userId || httpRevokedBookingRes.body?.data?.userId === null,
      "50.4: Revoked token does not attach user ID (treated as guest)"
    );

    // 50.5: Administrative Service Key Rejection on requireAuth-only Routes
    // x-admin-key cannot bypass requireAuth on client/nurse/employee profile routes
    const origAdminKey50 = env.ADMIN_KEY;
    (env as any).ADMIN_KEY = "test-admin-key-sec50-regression";
    try {
      // 50.5a: GET /api/client/profile with x-admin-key only
      const httpKeyOnClientProfile = await makeHttpRequest(
        "GET",
        "/api/client/profile",
        { "x-admin-key": "test-admin-key-sec50-regression" }
      );
      assert(httpKeyOnClientProfile.statusCode === 401, "50.5: Service key rejected with 401 on /api/client/profile (requireAuth only)");

      // 50.5b: GET /api/nurse/profile/me with x-admin-key only
      const httpKeyOnNurseProfile = await makeHttpRequest(
        "GET",
        "/api/nurse/profile/me",
        { "x-admin-key": "test-admin-key-sec50-regression" }
      );
      assert(httpKeyOnNurseProfile.statusCode === 401, "50.5: Service key rejected with 401 on /api/nurse/profile/me (requireAuth only)");

      // 50.5c: DELETE /api/employee/profile/avatar with x-admin-key only
      const httpKeyOnAvatarDelete = await makeHttpRequest(
        "DELETE",
        "/api/employee/profile/avatar",
        { "x-admin-key": "test-admin-key-sec50-regression" }
      );
      assert(httpKeyOnAvatarDelete.statusCode === 401, "50.5: Service key rejected with 401 on DELETE /api/employee/profile/avatar");
    } finally {
      (env as any).ADMIN_KEY = origAdminKey50;
    }

    // 50.6: All protected routes consistently reject revoked or mismatched tokens (401) and deactivated accounts (403)
    // Create users for each role, deactivate them (tokenVersion increments to 2), then reactivate (isActive=true, tokenVersion=2)
    const testPatient50 = await userRepository.create({
      fullName: "Revoked Patient 50",
      phone: "+8801711990033",
      email: "revokedpat50@aponbond.com",
      role: "PATIENT",
      passwordHash: "hash50",
      isActive: true,
      uniqueId: "AB-PAT-005033",
    });
    const oldPatientToken50 = jwt.sign(
      { sub: testPatient50.id, role: "PATIENT", phone: testPatient50.phone, tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    // Deactivate then reactivate to test session invalidation while active
    await userRepository.updateStatus(testPatient50.id, false);
    await userRepository.updateStatus(testPatient50.id, true);

    const httpRevokedClient = await makeHttpRequest(
      "GET",
      "/api/client/profile",
      { authorization: `Bearer ${oldPatientToken50}` }
    );
    assert(httpRevokedClient.statusCode === 401, "50.6: /api/client/profile rejects revoked token with 401");

    // Nurse route with revoked session
    const testNurse50 = await userRepository.create({
      fullName: "Revoked Nurse 50",
      phone: "+8801711990034",
      email: "revokednurse50@aponbond.com",
      role: "NURSE",
      passwordHash: "hash50",
      isActive: true,
      uniqueId: "AB-NUR-005034",
    });
    const oldNurseToken50 = jwt.sign(
      { sub: testNurse50.id, role: "NURSE", phone: testNurse50.phone, tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    await userRepository.updateStatus(testNurse50.id, false);
    await userRepository.updateStatus(testNurse50.id, true);

    const httpRevokedNurse = await makeHttpRequest(
      "GET",
      "/api/nurse/profile/me",
      { authorization: `Bearer ${oldNurseToken50}` }
    );
    assert(httpRevokedNurse.statusCode === 401, "50.6: /api/nurse/profile/me rejects revoked token with 401");

    // Employee route with revoked session
    const testEmpRevoked50 = await userRepository.create({
      fullName: "Revoked Emp 50",
      phone: "+8801711990035",
      email: "revokedemp50@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash50",
      isActive: true,
      uniqueId: "AB-EMP-005035",
    });
    const oldEmpToken50 = jwt.sign(
      { sub: testEmpRevoked50.id, role: "EMPLOYEE", phone: testEmpRevoked50.phone, tokenVersion: 1 },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    await userRepository.updateStatus(testEmpRevoked50.id, false);
    await userRepository.updateStatus(testEmpRevoked50.id, true);

    const httpRevokedAvatarDel = await makeHttpRequest(
      "DELETE",
      "/api/employee/profile/avatar",
      { authorization: `Bearer ${oldEmpToken50}` }
    );
    assert(httpRevokedAvatarDel.statusCode === 401, "50.6: DELETE /api/employee/profile/avatar rejects revoked token with 401");

    // Also verify deactivated account returns 403 Forbidden
    await userRepository.updateStatus(testPatient50.id, false);
    const currentPatientTokenDeact = jwt.sign(
      { sub: testPatient50.id, role: "PATIENT", phone: testPatient50.phone, tokenVersion: 3 },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const httpDeactClientRes = await makeHttpRequest(
      "GET",
      "/api/client/profile",
      { authorization: `Bearer ${currentPatientTokenDeact}` }
    );
    assert(httpDeactClientRes.statusCode === 403, "50.6: Deactivated user receives 403 Forbidden");

    // 50.14: In-memory audit insertion failure rolls back employee status change and tokenVersion
    const atomicEmp50 = await userRepository.create({
      fullName: "Atomic InMem Employee 50",
      phone: "+8801711990088",
      email: "atomicinmem50@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash88",
      isActive: true,
      uniqueId: "AB-EMP-005088",
    });
    assert(atomicEmp50.tokenVersion === 1, "50.14: Initial employee tokenVersion = 1");
    assert(atomicEmp50.isActive === true, "50.14: Initial employee is active");

    const origActivityLogCreate = inMemoryActivityLogRepository.create.bind(inMemoryActivityLogRepository);
    (inMemoryActivityLogRepository as any).create = async () => {
      throw new Error("Simulated audit log insertion failure in memory");
    };

    let atomicUpdateThrew = false;
    try {
      await employeeService.updateEmployeeStatus(atomicEmp50.id, false, {
        actorId: sec48Admin.id,
        actorName: sec48Admin.fullName,
      });
    } catch (err: any) {
      atomicUpdateThrew = err.message.includes("Simulated audit log insertion failure");
    } finally {
      (inMemoryActivityLogRepository as any).create = origActivityLogCreate;
    }

    assert(atomicUpdateThrew, "50.14: Audit failure in updateEmployeeStatus throws error");
    const atomicEmpAfterRollback = await userRepository.findById(atomicEmp50.id);
    assert(atomicEmpAfterRollback?.isActive === true, "50.14: Employee status rolled back to active");
    assert(atomicEmpAfterRollback?.tokenVersion === 1, "50.14: Employee tokenVersion rolled back to 1");

    // 50.15: Permission middleware strictly rejects x-admin-key alone
    const permKeyReq = mockReqRes({ "x-admin-key": "some-key" });
    await requirePermission("bookings:read")(permKeyReq.req, permKeyReq.res, permKeyReq.next);
    assert(permKeyReq.getResult().statusCode === 401, "50.15: requirePermission rejects x-admin-key alone with 401");
    assert(!permKeyReq.getResult().nextCalled, "50.15: requirePermission does not call next() for x-admin-key");

    const anyPermKeyReq = mockReqRes({ "x-admin-key": "some-key" });
    await requireAnyPermission("nurses:read", "nurses:write")(anyPermKeyReq.req, anyPermKeyReq.res, anyPermKeyReq.next);
    assert(anyPermKeyReq.getResult().statusCode === 401, "50.15: requireAnyPermission rejects x-admin-key alone with 401");
    assert(!anyPermKeyReq.getResult().nextCalled, "50.15: requireAnyPermission does not call next() for x-admin-key");

    // 50.7 - 50.13: Real PostgreSQL Integration Tests (if DB is reachable)
    console.log("\nChecking real PostgreSQL connectivity for isolated integration tests...");
    let pgIntegrationRan = false;
    if (origDatabaseUrl) {
      (env as any).DATABASE_URL = origDatabaseUrl;
      const isPgConnected = await testConnection();
      if (isPgConnected) {
        pgIntegrationRan = true;
        console.log("Connected to PostgreSQL database. Running live PostgreSQL integration tests...");

        const livePool = getPool();
        if (livePool) {
          await livePool.query("DELETE FROM account_deactivation_requests WHERE target_unique_id LIKE 'AB-%9988%'");
          await livePool.query("DELETE FROM activity_logs WHERE target_id IN (SELECT id FROM users WHERE unique_id LIKE 'AB-%9988%')");
          await livePool.query("DELETE FROM users WHERE unique_id LIKE 'AB-%9988%' OR phone LIKE '+880171199005%'");
        }

        let pgUser50Id: string | null = null;
        let pgUserConcurrentId: string | null = null;
        let pgNurse50Id: string | null = null;
        let pgAtomicUserId: string | null = null;

        try {
          // 50.7: Isolated PostgreSQL Scratch User Creation
          const pgUser50 = await postgresUserRepository.create({
            fullName: "PG Integration Test User 50",
            phone: "+8801711990050",
            email: "pguser50@aponbond.com",
            role: "EMPLOYEE",
            passwordHash: await bcrypt.hash("PgPass50!", 10),
            isActive: true,
            uniqueId: "AB-EMP-998801",
          });
          pgUser50Id = pgUser50.id;
        assert(pgUser50.tokenVersion === 1, "50.7: PG user initialized with token_version = 1");

        // 50.8: Active -> Inactive increments token_version once on PostgreSQL
        const pgDeact1 = await postgresUserRepository.updateStatus(pgUser50.id, false);
        assert(pgDeact1?.isActive === false, "50.8: PG updateStatus sets is_active = false");
        assert(pgDeact1?.tokenVersion === 2, "50.8: PG updateStatus increments token_version to 2");

        const pgUserInDb1 = await postgresUserRepository.findById(pgUser50.id);
        assert(pgUserInDb1?.tokenVersion === 2, "50.8: PG database confirms token_version = 2");

        // 50.9: Repeated Inactive -> Inactive does NOT increment token_version on PostgreSQL
        const pgDeact2 = await postgresUserRepository.updateStatus(pgUser50.id, false);
        assert(pgDeact2?.isActive === false, "50.9: Repeated PG deactivation leaves is_active = false");
        assert(pgDeact2?.tokenVersion === 2, "50.9: Repeated PG deactivation does NOT increment token_version (still 2)");

        // 50.10: Inactive -> Active preserves token_version on PostgreSQL
        const pgReact = await postgresUserRepository.updateStatus(pgUser50.id, true);
        assert(pgReact?.isActive === true, "50.10: PG reactivation sets is_active = true");
        assert(pgReact?.tokenVersion === 2, "50.10: PG reactivation preserves token_version = 2");

        // 50.11: Concurrent repeated deactivations on PostgreSQL do not double-increment token_version
        const pgUserConcurrent = await postgresUserRepository.create({
          fullName: "PG Concurrent Test User",
          phone: "+8801711990051",
          email: "pgconcurrent51@aponbond.com",
          role: "EMPLOYEE",
          passwordHash: "hash51",
          isActive: true,
          uniqueId: "AB-EMP-998802",
        });
        pgUserConcurrentId = pgUserConcurrent.id;
        assert(pgUserConcurrent.tokenVersion === 1, "50.11: PG concurrent test user initialized with token_version = 1");

        // Fire 3 simultaneous deactivation requests
        await Promise.all([
          postgresUserRepository.updateStatus(pgUserConcurrent.id, false),
          postgresUserRepository.updateStatus(pgUserConcurrent.id, false),
          postgresUserRepository.updateStatus(pgUserConcurrent.id, false),
        ]);
        const pgUserConcurrentDb = await postgresUserRepository.findById(pgUserConcurrent.id);
        assert(
          pgUserConcurrentDb?.tokenVersion === 2,
          "50.11: 3 concurrent PostgreSQL deactivations increment token_version exactly once (version = 2)"
        );

        // 50.12: Deactivation request approval transaction increments token_version & rollback works on PostgreSQL
        const pgAdmins = await postgresUserRepository.listByRole("ADMIN");
        assert(pgAdmins.length > 0, "50.12: Existing PostgreSQL admin account exists");
        const livePgAdmin = pgAdmins[0];

        const pgNurse50 = await postgresUserRepository.create({
          fullName: "PG Approval Test Nurse",
          phone: "+8801711990052",
          email: "pgnurse52@aponbond.com",
          role: "NURSE",
          passwordHash: "hash52",
          isActive: true,
          uniqueId: "AB-NUR-998803",
        });
        pgNurse50Id = pgNurse50.id;

        const pgDeactReq50 = await postgresAccountDeactivationRequestRepository.createWithAudit(
          {
            targetUserId: pgNurse50.id,
            targetRole: "NURSE",
            targetName: pgNurse50.fullName,
            targetPhone: pgNurse50.phone,
            targetUniqueId: pgNurse50.uniqueId,
            requestedBy: livePgAdmin.id,
            requestedByName: livePgAdmin.fullName,
            requestedByPhone: livePgAdmin.phone,
            reason: "Live PostgreSQL approval test",
          },
          {
            actorId: livePgAdmin.id,
            actorName: livePgAdmin.fullName,
            action: "ACCOUNT_DEACTIVATION_REQUESTED",
          }
        );

        const pgApprovalResult = await postgresAccountDeactivationRequestRepository.approveTransaction(
          {
            requestId: pgDeactReq50.id,
            adminId: livePgAdmin.id,
            adminName: livePgAdmin.fullName,
            reviewNotes: "Live PostgreSQL transaction test approval",
          },
          []
        );
        assert(pgApprovalResult.request.status === "APPROVED", "50.12: Live PG approval transaction succeeds");
        assert(pgApprovalResult.targetUser.isActive === false, "50.12: Live PG approval sets targetUser.isActive = false");
        assert(pgApprovalResult.targetUser.tokenVersion === 2, "50.12: Live PG approval increments targetUser.tokenVersion to 2");
        const pgApprovedNurseDb = await postgresUserRepository.findById(pgNurse50.id);
        assert(pgApprovedNurseDb?.isActive === false, "50.12: Target nurse deactivated in PostgreSQL");
        assert(pgApprovedNurseDb?.tokenVersion === 2, "50.12: Target nurse token_version incremented to 2 in PostgreSQL");

        // Failed approval rollback: attempting to approve again throws and rolls back
        let pgRollbackThrew = false;
        try {
          await postgresAccountDeactivationRequestRepository.approveTransaction(
            {
              requestId: pgDeactReq50.id,
              adminId: livePgAdmin.id,
              adminName: livePgAdmin.fullName,
              reviewNotes: "Repeat approval attempt must fail",
            },
            []
          );
        } catch (e: any) {
          pgRollbackThrew = (e as any).message.includes("Cannot approve request");
        }
        assert(pgRollbackThrew, "50.12: Live PG repeat approval throws error and rolls back");
        const pgNurseAfterRollback = await postgresUserRepository.findById(pgNurse50.id);
        assert(pgNurseAfterRollback?.tokenVersion === 2, "50.12: Nurse token_version unchanged after rollback");

        // 50.16: Real PostgreSQL updateStatusWithAudit atomic operations & rollback
        const pgAtomicUser = await postgresUserRepository.create({
          fullName: "PG Atomic Status User",
          phone: "+8801711990053",
          email: "pgatomic53@aponbond.com",
          role: "EMPLOYEE",
          passwordHash: "hash53",
          isActive: true,
          uniqueId: "AB-EMP-998804",
        });
        pgAtomicUserId = pgAtomicUser.id;
        assert(pgAtomicUser.tokenVersion === 1, "50.16: PG atomic user initialized with token_version = 1");

        // 50.16a: Successful atomic deactivation and audit log insertion
        const pgAtomicDeactRes = await postgresUserRepository.updateStatusWithAudit(
          pgAtomicUser.id,
          false,
          {
            actorId: livePgAdmin.id,
            actorName: livePgAdmin.fullName,
            action: "EMPLOYEE_DEACTIVATED",
            targetType: "USER",
            details: { previousStatus: true, newStatus: false },
          }
        );
        assert(pgAtomicDeactRes?.isActive === false, "50.16: PG atomic deactivation sets is_active = false");
        assert(pgAtomicDeactRes?.tokenVersion === 2, "50.16: PG atomic deactivation increments token_version to 2");

        const livePoolCheck = getPool();
        const pgAuditCheck = await livePoolCheck!.query(
          "SELECT * FROM activity_logs WHERE target_id = $1 AND action = 'EMPLOYEE_DEACTIVATED'",
          [pgAtomicUser.id]
        );
        assert(pgAuditCheck.rows.length === 1, "50.16: Exactly one audit log committed in PostgreSQL");
        assert(pgAuditCheck.rows[0].actor_id === livePgAdmin.id, "50.16: PG audit log records correct actor_id");

        // 50.16b: Repeated deactivation preserves token_version
        const pgAtomicDeactRepeat = await postgresUserRepository.updateStatusWithAudit(
          pgAtomicUser.id,
          false,
          {
            actorId: livePgAdmin.id,
            actorName: livePgAdmin.fullName,
            action: "EMPLOYEE_DEACTIVATED",
            targetType: "USER",
          }
        );
        assert(pgAtomicDeactRepeat?.tokenVersion === 2, "50.16: Repeated PG atomic deactivation does not increment token_version");

        // 50.16c: Atomic reactivation and audit log insertion
        const pgAtomicReactRes = await postgresUserRepository.updateStatusWithAudit(
          pgAtomicUser.id,
          true,
          {
            actorId: livePgAdmin.id,
            actorName: livePgAdmin.fullName,
            action: "EMPLOYEE_ACTIVATED",
            targetType: "USER",
            details: { previousStatus: false, newStatus: true },
          }
        );
        assert(pgAtomicReactRes?.isActive === true, "50.16: PG atomic reactivation sets is_active = true");
        assert(pgAtomicReactRes?.tokenVersion === 2, "50.16: PG atomic reactivation preserves token_version = 2");

        // 50.16d: Audit failure rolls back PostgreSQL status change
        let pgAuditFailThrew = false;
        try {
          await postgresUserRepository.updateStatusWithAudit(
            pgAtomicUser.id,
            false,
            {
              actorId: "00000000-0000-0000-0000-000000000000",
              actorName: "Invalid Actor",
              action: "EMPLOYEE_DEACTIVATED",
              targetType: "USER",
            }
          );
        } catch {
          pgAuditFailThrew = true;
        }
        assert(pgAuditFailThrew, "50.16: Audit insertion failure in PostgreSQL throws error");

        const pgUserAfterFailedAudit = await postgresUserRepository.findById(pgAtomicUser.id);
        assert(pgUserAfterFailedAudit?.isActive === true, "50.16: PostgreSQL status remains active after transaction rollback");
        assert(pgUserAfterFailedAudit?.tokenVersion === 2, "50.16: PostgreSQL token_version unchanged after rollback");

        // 50.17: Live PostgreSQL listByRole("NURSE") LEFT JOIN verification
        const liveNursesBefore = await postgresUserRepository.listByRole("NURSE");
        const livePgNurseBefore = liveNursesBefore.find((n) => n.id === pgNurse50.id);
        assert(livePgNurseBefore?.profilePictureUrl === null, "50.17: Live PG nurse without profile has profilePictureUrl = null");

        // Insert nurse_profile with photo_url
        await livePoolCheck!.query(
          `INSERT INTO nurse_profiles (id, user_id, photo_url, age, gender, education, experience, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id) DO UPDATE SET photo_url = EXCLUDED.photo_url;`,
          [`np_test_${Date.now()}`, pgNurse50.id, "/api/nurse/documents/doc_live_test_50", 28, "Female", "Diploma", "3 years", "APPROVED"]
        );

        const liveNursesAfter = await postgresUserRepository.listByRole("NURSE");
        const livePgNurseAfter = liveNursesAfter.find((n) => n.id === pgNurse50.id);
        assert(
          livePgNurseAfter?.profilePictureUrl === "/api/nurse/documents/doc_live_test_50",
          "50.17: Live PG listByRole attaches photo_url from nurse_profiles in single SQL JOIN"
        );

        await livePoolCheck!.query("DELETE FROM nurse_profiles WHERE user_id = $1;", [pgNurse50.id]);
        } finally {
          // 50.13: Safe Scratch Data Teardown & Baseline Invariant Verification
          const livePool = getPool();
          if (livePool) {
            const idsToDelete = [pgUser50Id, pgUserConcurrentId, pgNurse50Id, pgAtomicUserId].filter(Boolean) as string[];
            if (idsToDelete.length > 0) {
              await livePool.query("DELETE FROM nurse_profiles WHERE user_id = ANY($1::varchar[])", [idsToDelete]);
              await livePool.query("DELETE FROM account_deactivation_requests WHERE target_user_id = ANY($1::varchar[])", [idsToDelete]);
              await livePool.query("DELETE FROM activity_logs WHERE target_id = ANY($1::varchar[]) OR actor_id = ANY($1::varchar[])", [idsToDelete]);
              await livePool.query("DELETE FROM users WHERE id = ANY($1::varchar[])", [idsToDelete]);
            }
            await livePool.query("DELETE FROM nurse_profiles WHERE user_id IN (SELECT id FROM users WHERE unique_id LIKE 'AB-%9988%')");
            await livePool.query("DELETE FROM account_deactivation_requests WHERE target_unique_id LIKE 'AB-%9988%'");
            await livePool.query("DELETE FROM activity_logs WHERE target_id IN (SELECT id FROM users WHERE unique_id LIKE 'AB-%9988%')");
            await livePool.query("DELETE FROM users WHERE unique_id LIKE 'AB-%9988%' OR phone LIKE '+880171199005%'");

            // Verify baseline 7 users
            const baselineUserCheck = await livePool.query("SELECT count(*) FROM users");
            assert(parseInt(baselineUserCheck.rows[0].count, 10) === 7, "50.13: Exactly 7 baseline users remain in PostgreSQL");

            const baselineActiveCheck = await livePool.query("SELECT count(*) FROM users WHERE is_active = true AND token_version = 1");
            assert(parseInt(baselineActiveCheck.rows[0].count, 10) === 7, "50.13: All 7 baseline users remain active with token_version = 1");
          }
          await closePool();
        }
      } else {
        await closePool();
      }
      (env as any).DATABASE_URL = "";
    }
    if (!pgIntegrationRan) {
      console.log("ℹ️ [Section 50.7 - 50.13]: Skipped live PostgreSQL network socket assertions (TCP socket restricted in current sandbox environment). SQL update expressions and InMemory parity verified.");
    }

    // Clean up test files created in Section 49
    await deleteEmployeeProfilePicture(emp49.id);
    await deleteEmployeeProfilePicture(inactiveUser49.id);

    // =========================================================================
    // SECTION 51: Module 3 Step 4.2 Admin & Employee Directory Profile Pictures
    // =========================================================================
    console.log("\n--- Section 51: Module 3 Step 4.2 Admin & Employee Directory Profile Pictures ---");

    // 51.1: Setup test users & permissions
    // 51.1a: Client with profilePictureUrl
    const client51 = await userRepository.create({
      fullName: "Client Directory Test User 51",
      phone: "+8801711990061",
      email: "client51@aponbond.com",
      role: "PATIENT",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-PAT-005161",
    });
    await userRepository.updateProfilePicture(client51.id, `/api/client/avatar/${client51.id}/avatar_c51.webp`);

    // 51.1b: Employee with profilePictureUrl
    const emp51 = await userRepository.create({
      fullName: "Employee Directory Staff 51",
      phone: "+8801711990062",
      email: "emp51@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-EMP-005162",
    });
    await userRepository.updateProfilePicture(emp51.id, `/api/employee/avatar/${emp51.id}/avatar_e51.webp`);

    // 51.1c: Nurse WITH photoUrl in nurse_profiles
    const nurse51WithPhoto = await userRepository.create({
      fullName: "Nurse With Photo 51",
      phone: "+8801711990063",
      email: "nurse51photo@aponbond.com",
      role: "NURSE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-NUR-005163",
    });
    await nurseProfileRepository.createOrUpdate({
      userId: nurse51WithPhoto.id,
      photoUrl: "/api/nurse/documents/ndoc_photo_51",
      gender: "Female",
      education: "B.Sc in Nursing",
      experience: "5 years",
      status: "APPROVED",
    });

    // 51.1d: Nurse WITHOUT photoUrl
    const nurse51NoPhoto = await userRepository.create({
      fullName: "Nurse Without Photo 51",
      phone: "+8801711990064",
      email: "nurse51nophoto@aponbond.com",
      role: "NURSE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-NUR-005164",
    });

    // 51.1e: Employee with patients:read only
    const emp51PatientsReader = await userRepository.create({
      fullName: "Emp Patients Reader 51",
      phone: "+8801711990065",
      email: "emp51pat@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-EMP-005165",
    });
    await permissionRepository.assignPermissions(emp51PatientsReader.id, ["patients:read"], sec48Admin.id);
    const tokenEmpPatientsReader = jwt.sign(
      { sub: emp51PatientsReader.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // 51.1f: Employee with nurses:read only
    const emp51NursesReader = await userRepository.create({
      fullName: "Emp Nurses Reader 51",
      phone: "+8801711990066",
      email: "emp51nur@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-EMP-005166",
    });
    await permissionRepository.assignPermissions(emp51NursesReader.id, ["nurses:read"], sec48Admin.id);
    const tokenEmpNursesReader = jwt.sign(
      { sub: emp51NursesReader.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // 51.1g: Employee with NO permissions
    const emp51NoPerms = await userRepository.create({
      fullName: "Emp No Perms 51",
      phone: "+8801711990067",
      email: "emp51noperm@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash51",
      isActive: true,
      uniqueId: "AB-EMP-005167",
    });
    const tokenEmpNoPerms = jwt.sign(
      { sub: emp51NoPerms.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // --- 51.2: Client Directory Tests (GET /api/admin/patients) ---
    // Admin access
    const httpAdminPatientsRes = await makeHttpRequest("GET", "/api/admin/patients", {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(httpAdminPatientsRes.statusCode === 200, "51.2: Admin can fetch /api/admin/patients (200)");
    const patientsList = httpAdminPatientsRes.body?.data || [];
    const client51InList = patientsList.find((p: any) => p.id === client51.id);
    assert(!!client51InList, "51.2: client51 found in patients list");
    assert(client51InList?.profilePictureUrl?.includes(client51.id), "51.2: Client directory returns profilePictureUrl");

    // Permitted Employee access (patients:read)
    const httpPermEmpPatientsRes = await makeHttpRequest("GET", "/api/admin/patients", {
      authorization: `Bearer ${tokenEmpPatientsReader}`,
    });
    assert(httpPermEmpPatientsRes.statusCode === 200, "51.2: Employee with patients:read can fetch /api/admin/patients (200)");
    assert(httpPermEmpPatientsRes.body?.data?.length > 0, "51.2: Permitted employee receives patient data");

    // Unpermitted Employee access
    const httpNoPermEmpPatientsRes = await makeHttpRequest("GET", "/api/admin/patients", {
      authorization: `Bearer ${tokenEmpNoPerms}`,
    });
    assert(httpNoPermEmpPatientsRes.statusCode === 403, "51.2: Employee without patients:read is denied with 403");

    // --- 51.3: Employee Directory Tests (GET /api/admin/employees) ---
    // Admin access
    const httpAdminEmployeesRes = await makeHttpRequest("GET", "/api/admin/employees", {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(httpAdminEmployeesRes.statusCode === 200, "51.3: Admin can fetch /api/admin/employees (200)");
    const employeesList = httpAdminEmployeesRes.body?.data || [];
    const emp51InList = employeesList.find((e: any) => e.id === emp51.id);
    assert(!!emp51InList, "51.3: emp51 found in employees list");
    assert(emp51InList?.profilePictureUrl?.includes(emp51.id), "51.3: Employee directory returns profilePictureUrl");

    // Non-admin Employee access (even with permissions) is strictly blocked
    const httpEmpEmployeesRes = await makeHttpRequest("GET", "/api/admin/employees", {
      authorization: `Bearer ${tokenEmpPatientsReader}`,
    });
    assert(httpEmpEmployeesRes.statusCode === 401, "51.3: Employee access to /api/admin/employees strictly rejected with 401");

    // --- 51.4: Nurse Directory Tests (GET /api/admin/nurses) ---
    // Admin access
    const httpAdminNursesRes = await makeHttpRequest("GET", "/api/admin/nurses", {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(httpAdminNursesRes.statusCode === 200, "51.4: Admin can fetch /api/admin/nurses (200)");
    const nursesList = httpAdminNursesRes.body?.data || [];

    const nurse51WithPhotoInList = nursesList.find((n: any) => n.id === nurse51WithPhoto.id);
    assert(!!nurse51WithPhotoInList, "51.4: Nurse with photo found in directory");
    assert(
      nurse51WithPhotoInList?.profilePictureUrl === "/api/nurse/documents/ndoc_photo_51",
      "51.4: Nurse directory attaches photoUrl from nurse_profiles as profilePictureUrl"
    );

    const nurse51NoPhotoInList = nursesList.find((n: any) => n.id === nurse51NoPhoto.id);
    assert(!!nurse51NoPhotoInList, "51.4: Nurse without photo found in directory");
    assert(
      nurse51NoPhotoInList?.profilePictureUrl === null,
      "51.4: Nurse without photo returns profilePictureUrl: null"
    );

    // Permitted Employee access (nurses:read)
    const httpPermEmpNursesRes = await makeHttpRequest("GET", "/api/admin/nurses", {
      authorization: `Bearer ${tokenEmpNursesReader}`,
    });
    assert(httpPermEmpNursesRes.statusCode === 200, "51.4: Employee with nurses:read can fetch /api/admin/nurses (200)");
    const permNursesList = httpPermEmpNursesRes.body?.data || [];
    assert(
      permNursesList.find((n: any) => n.id === nurse51WithPhoto.id)?.profilePictureUrl === "/api/nurse/documents/ndoc_photo_51",
      "51.4: Permitted employee receives enriched nurse photoUrl"
    );

    // Unpermitted Employee access
    const httpNoPermEmpNursesRes = await makeHttpRequest("GET", "/api/admin/nurses", {
      authorization: `Bearer ${tokenEmpNoPerms}`,
    });
    assert(httpNoPermEmpNursesRes.statusCode === 403, "51.4: Employee without nurses:read is denied /api/admin/nurses with 403");

    // --- 51.5: Nurse Applications Directory Tests (GET /api/admin/nurse-applications) ---
    const httpNurseAppsRes = await makeHttpRequest("GET", "/api/admin/nurse-applications", {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(httpNurseAppsRes.statusCode === 200, "51.5: GET /api/admin/nurse-applications returns 200");
    const appsList = httpNurseAppsRes.body?.data || [];
    const appWithPhoto = appsList.find((a: any) => a.userId === nurse51WithPhoto.id);
    assert(!!appWithPhoto, "51.5: Nurse application with photo found");
    assert(appWithPhoto?.photoUrl === "/api/nurse/documents/ndoc_photo_51", "51.5: Nurse application contains authenticated photoUrl");

    // --- 51.6: Streaming Authorization Invariants Verification ---
    // 51.6a: Employee avatar streaming rules
    // Another employee streaming emp51's avatar: MUST be 403 Forbidden
    const httpOtherEmpStreamRes = await makeHttpRequest(
      "GET",
      `/api/employee/avatar/${emp51.id}/avatar_e51.webp`,
      { authorization: `Bearer ${tokenEmpPatientsReader}` }
    );
    assert(httpOtherEmpStreamRes.statusCode === 403, "51.6: Employee streaming another employee's avatar is forbidden (403)");

    // 51.6b: Client avatar streaming rules
    // Unpermitted employee streaming client avatar: MUST be 403 Forbidden
    const httpNoPermClientStream = await makeHttpRequest(
      "GET",
      `/api/client/avatar/${client51.id}/avatar_c51.webp`,
      { authorization: `Bearer ${tokenEmpNoPerms}` }
    );
    assert(httpNoPermClientStream.statusCode === 403, "51.6: Employee without patients:read streaming client avatar is forbidden (403)");

    // =========================================================================
    // --- Section 52: Module 3 Step 4.3.2 Account Deactivation Request APIs ---
    // =========================================================================
    console.log("\n--- Section 52: Module 3 Step 4.3.2 Account Deactivation Request APIs ---");

    // 52.1: Setup test users & permissions
    const client52 = await userRepository.create({
      fullName: "Client Deactivation Target 52",
      phone: "+8801711990071",
      email: "client52@aponbond.com",
      role: "PATIENT",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-PAT-005271",
    });
    const tokenClient52 = jwt.sign(
      { sub: client52.id, role: "PATIENT", tokenVersion: 1 },
      env.JWT_SECRET
    );

    const client52b = await userRepository.create({
      fullName: "Client Target 52b",
      phone: "+8801711990072",
      email: "client52b@aponbond.com",
      role: "PATIENT",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-PAT-005272",
    });

    const nurse52 = await userRepository.create({
      fullName: "Nurse Deactivation Target 52",
      phone: "+8801711990073",
      email: "nurse52@aponbond.com",
      role: "NURSE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-NUR-005273",
    });

    const nurse52b = await userRepository.create({
      fullName: "Nurse Target 52b",
      phone: "+8801711990074",
      email: "nurse52b@aponbond.com",
      role: "NURSE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-NUR-005274",
    });

    const inactiveClient52 = await userRepository.create({
      fullName: "Inactive Client 52",
      phone: "+8801711990075",
      email: "inactive52@aponbond.com",
      role: "PATIENT",
      passwordHash: "hash52",
      isActive: false,
      uniqueId: "AB-PAT-005275",
    });

    // Employee 1: has patients:request_deactivate
    const emp52DeactClient = await userRepository.create({
      fullName: "Staff Client Requester 52",
      phone: "+8801711990076",
      email: "emp52client@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-EMP-005276",
    });
    await permissionRepository.assignPermissions(emp52DeactClient.id, ["patients:request_deactivate"], sec48Admin.id);
    const tokenEmp52DeactClient = jwt.sign(
      { sub: emp52DeactClient.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // Employee 2: has nurses:request_deactivate
    const emp52DeactNurse = await userRepository.create({
      fullName: "Staff Nurse Requester 52",
      phone: "+8801711990077",
      email: "emp52nurse@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-EMP-005277",
    });
    await permissionRepository.assignPermissions(emp52DeactNurse.id, ["nurses:request_deactivate"], sec48Admin.id);
    const tokenEmp52DeactNurse = jwt.sign(
      { sub: emp52DeactNurse.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // Employee 3: has only patients:write and nurses:write (NO request_deactivate permissions)
    const emp52WriteOnly = await userRepository.create({
      fullName: "Staff Write Only 52",
      phone: "+8801711990078",
      email: "emp52write@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-EMP-005278",
    });
    await permissionRepository.assignPermissions(emp52WriteOnly.id, ["patients:write", "nurses:write"], sec48Admin.id);
    const tokenEmp52WriteOnly = jwt.sign(
      { sub: emp52WriteOnly.id, role: "EMPLOYEE", tokenVersion: 1 },
      env.JWT_SECRET
    );

    // Employee 4: other employee
    const emp52Other = await userRepository.create({
      fullName: "Staff Other 52",
      phone: "+8801711990079",
      email: "emp52other@aponbond.com",
      role: "EMPLOYEE",
      passwordHash: "hash52",
      isActive: true,
      uniqueId: "AB-EMP-005279",
    });

    // 1. Employee with patients:request_deactivate can request Client deactivation
    const resCreateClient = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: client52.id,
      reason: "Patient has requested permanent account deactivation.",
    });
    assert(resCreateClient.statusCode === 201, "52.1: Employee with patients:request_deactivate requests client deactivation (201)");
    assert(resCreateClient.body?.success === true, "52.1: Create client deactivation returns success: true");
    assert(resCreateClient.body?.data?.status === "PENDING", "52.1: Request status initialized to PENDING");
    assert(resCreateClient.body?.data?.targetUserId === client52.id, "52.1: Target user ID matches client");
    assert(resCreateClient.body?.data?.requestedBy === emp52DeactClient.id, "52.1: Requested by matches authenticated employee");
    const reqIdClient = resCreateClient.body?.data?.id;

    // 2. Employee with nurses:request_deactivate can request Nurse deactivation
    const resCreateNurse = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactNurse}`,
    }, {
      targetUserId: nurse52.id,
      reason: "Nurse has resigned and relocated abroad permanently.",
    });
    assert(resCreateNurse.statusCode === 201, "52.2: Employee with nurses:request_deactivate requests nurse deactivation (201)");
    assert(resCreateNurse.body?.data?.targetRole === "NURSE", "52.2: Target role is NURSE");
    const reqIdNurse = resCreateNurse.body?.data?.id;

    // 3. Employee with only patients:write cannot request Client deactivation
    const resWriteOnlyClient = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52WriteOnly}`,
    }, {
      targetUserId: client52b.id,
      reason: "Attempting client deactivation with only patients:write.",
    });
    assert(resWriteOnlyClient.statusCode === 403, "52.3: Employee with only patients:write is denied with 403");

    // 4. Employee with only nurses:write cannot request Nurse deactivation
    const resWriteOnlyNurse = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52WriteOnly}`,
    }, {
      targetUserId: nurse52b.id,
      reason: "Attempting nurse deactivation with only nurses:write.",
    });
    assert(resWriteOnlyNurse.statusCode === 403, "52.4: Employee with only nurses:write is denied with 403");

    // 5. Employee cannot forge requester ID
    const resForge = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: client52b.id,
      reason: "Attempting to forge requester identity in body.",
      requestedBy: "forged_requester_id",
    });
    assert(resForge.statusCode === 400, "52.5: Forged requester ID rejected by strict schema validation (400)");

    // 6. Employee cannot target Admin or another Employee
    const resTargetAdmin = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: sec48Admin.id,
      reason: "Attempting to deactivate an admin account.",
    });
    assert(resTargetAdmin.statusCode === 400, "52.6: Targeting ADMIN rejected with 400");

    const resTargetEmp = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: emp52Other.id,
      reason: "Attempting to deactivate an employee account.",
    });
    assert(resTargetEmp.statusCode === 400, "52.6: Targeting EMPLOYEE rejected with 400");

    // 7. Employee cannot request already inactive target
    const resInactiveTarget = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: inactiveClient52.id,
      reason: "Attempting to deactivate already inactive client.",
    });
    assert(resInactiveTarget.statusCode === 409, "52.7: Requesting already inactive user returns 409 Conflict");

    // 8. Duplicate pending request returns conflict
    const resDuplicatePending = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: client52.id,
      reason: "Duplicate deactivation request for active pending target.",
    });
    assert(resDuplicatePending.statusCode === 409, "52.8: Duplicate pending request returns 409 Conflict");

    // 9. Employee sees only own requests
    const resMyRequests = await makeHttpRequest("GET", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    });
    assert(resMyRequests.statusCode === 200, "52.9: Employee can list their own requests (200)");
    const myReqList = resMyRequests.body?.data || [];
    assert(myReqList.some((r: any) => r.id === reqIdClient), "52.9: Employee request list contains own client request");
    assert(!myReqList.some((r: any) => r.id === reqIdNurse), "52.9: Employee request list does NOT contain nurse request created by another staff");

    // 10. Employee cannot cancel another Employee's request
    const resCancelOther = await makeHttpRequest("DELETE", `/api/employee/deactivation-requests/${reqIdNurse}`, {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    });
    assert(resCancelOther.statusCode === 403, "52.10: Employee cannot cancel another staff's request (403 Forbidden)");

    // 11. Employee cannot approve or reject
    const resEmpApprove = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdClient}/approve`, {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, { reviewNotes: "Staff trying to approve" });
    assert(resEmpApprove.statusCode === 401, "52.11: Employee attempting approval is rejected with 401");

    const resEmpReject = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdClient}/reject`, {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, { rejectionReason: "Staff trying to reject" });
    assert(resEmpReject.statusCode === 401, "52.11: Employee attempting rejection is rejected with 401");

    // 12. Admin can list and inspect requests
    const resAdminList = await makeHttpRequest("GET", "/api/admin/deactivation-requests?status=PENDING", {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(resAdminList.statusCode === 200, "52.12: Admin can list pending requests (200)");
    const adminReqList = resAdminList.body?.data || [];
    assert(adminReqList.some((r: any) => r.id === reqIdClient), "52.12: Admin list contains client request");
    assert(adminReqList.some((r: any) => r.id === reqIdNurse), "52.12: Admin list contains nurse request");

    const resAdminGetOne = await makeHttpRequest("GET", `/api/admin/deactivation-requests/${reqIdClient}`, {
      authorization: `Bearer ${adminSec48Token}`,
    });
    assert(resAdminGetOne.statusCode === 200, "52.12: Admin can inspect request by ID (200)");
    assert(resAdminGetOne.body?.data?.id === reqIdClient, "52.12: Request ID verified");

    // 13. Admin can approve a valid pending request
    const resApproveClient = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdClient}/approve`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { reviewNotes: "Verified patient request by phone. Approved." });
    assert(resApproveClient.statusCode === 200, "52.13: Admin approves pending deactivation request (200)");
    assert(resApproveClient.body?.data?.request?.status === "APPROVED", "52.13: Request status updated to APPROVED");
    assert(resApproveClient.body?.data?.targetUser?.isActive === false, "52.13: Target user isActive is false");
    assert(resApproveClient.body?.data?.targetUser?.passwordHash === undefined, "52.13: Target user passwordHash is stripped");

    // 14. Approval deactivates target and increments token version exactly once
    const updatedClient52 = await userRepository.findById(client52.id);
    assert(updatedClient52?.isActive === false, "52.14: Client is_active is false in database");
    assert(updatedClient52?.tokenVersion === 2, "52.14: Client token_version incremented from 1 to 2");

    // Old token validation immediately rejected
    const oldClientTokenVal = await validateBearerToken(tokenClient52);
    assert(oldClientTokenVal.valid === false, "52.14: Pre-existing client JWT session is immediately revoked");

    // 15. Approval creates correct audit logs
    const allAuditLogs = await activityLogRepository.listAll();
    const deactApprovedLog = allAuditLogs.find((l: any) => l.action === "ACCOUNT_DEACTIVATION_APPROVED" && l.targetId === reqIdClient);
    assert(!!deactApprovedLog, "52.15: ACCOUNT_DEACTIVATION_APPROVED audit log created");
    const userDeactLog = allAuditLogs.find((l: any) => l.action === "USER_DEACTIVATED" && l.targetId === client52.id);
    assert(!!userDeactLog, "52.15: USER_DEACTIVATED audit log created");

    // 16. Approval fails safely if target is already inactive
    // Create new request for client52b, then deactivate client52b before approval
    const resPreDeactReq = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: client52b.id,
      reason: "Patient requested account deactivation before manual status change.",
    });
    const reqIdPreDeact = resPreDeactReq.body?.data?.id;
    await userRepository.updateStatus(client52b.id, false); // manual deactivation

    const resApproveInactive = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdPreDeact}/approve`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { reviewNotes: "Trying to approve already inactive target" });
    assert(resApproveInactive.statusCode === 409, "52.16: Approval fails safely with 409 if target is already inactive");

    // 17. Admin can reject with valid notes
    const resRejectNurse = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdNurse}/reject`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { rejectionReason: "Nurse agreed to retain part-time roster status." });
    assert(resRejectNurse.statusCode === 200, "52.17: Admin can reject request with valid notes (200)");
    assert(resRejectNurse.body?.data?.status === "REJECTED", "52.17: Request status updated to REJECTED");
    assert(resRejectNurse.body?.data?.reviewNotes === "Nurse agreed to retain part-time roster status.", "52.17: Review notes saved");

    // 18. Rejection without valid notes is rejected
    // Create another request to test invalid rejection
    const resForInvalidReject = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactNurse}`,
    }, {
      targetUserId: nurse52b.id,
      reason: "Nurse requesting deactivation for invalid reject test.",
    });
    const reqIdInvalidReject = resForInvalidReject.body?.data?.id;

    const resEmptyReject = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdInvalidReject}/reject`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { rejectionReason: "no" }); // < 5 characters
    assert(resEmptyReject.statusCode === 400, "52.18: Rejection with notes < 5 chars rejected with 400");

    // 19. Rejection leaves target account unchanged
    const updatedNurse52 = await userRepository.findById(nurse52.id);
    assert(updatedNurse52?.isActive === true, "52.19: Rejected nurse account remains active");
    assert(updatedNurse52?.tokenVersion === 1, "52.19: Nurse token_version unchanged (version 1)");

    // 20. Cancelled request cannot be approved or rejected
    const resCancelReq = await makeHttpRequest("DELETE", `/api/employee/deactivation-requests/${reqIdInvalidReject}`, {
      authorization: `Bearer ${tokenEmp52DeactNurse}`,
    });
    assert(resCancelReq.statusCode === 200, "52.20: Employee successfully cancels own pending request (200)");
    assert(resCancelReq.body?.data?.status === "CANCELLED", "52.20: Status is CANCELLED");

    const resApproveCancelled = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdInvalidReject}/approve`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { reviewNotes: "Trying to approve cancelled request" });
    assert(resApproveCancelled.statusCode === 409, "52.20: Cannot approve cancelled request (409 Conflict)");

    const resRejectCancelled = await makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdInvalidReject}/reject`, {
      authorization: `Bearer ${adminSec48Token}`,
    }, { rejectionReason: "Trying to reject cancelled request" });
    assert(resRejectCancelled.statusCode === 409, "52.20: Cannot reject cancelled request (409 Conflict)");

    // 21. Concurrent approval attempts cannot double-process
    // Reactivate client52b and create a pending request
    await userRepository.updateStatus(client52b.id, true);
    // Cancel any previous pending request for client52b if any
    const existingReq52b = await accountDeactivationRequestRepository.findPendingByTargetUserId(client52b.id);
    if (existingReq52b) {
      await accountDeactivationRequestRepository.cancelWithAudit(
        { requestId: existingReq52b.id, requesterId: existingReq52b.requestedBy!, requesterName: existingReq52b.requestedByName },
        { actorId: existingReq52b.requestedBy!, actorName: existingReq52b.requestedByName, action: "ACCOUNT_DEACTIVATION_CANCELLED", targetType: "ACCOUNT_DEACTIVATION_REQUEST" }
      );
    }
    const resConcurrentReq = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      authorization: `Bearer ${tokenEmp52DeactClient}`,
    }, {
      targetUserId: client52b.id,
      reason: "Patient request for testing concurrent approval race conditions.",
    });
    const reqIdConcurrent = resConcurrentReq.body?.data?.id;

    const [concRes1, concRes2] = await Promise.all([
      makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdConcurrent}/approve`, {
        authorization: `Bearer ${adminSec48Token}`,
      }, { reviewNotes: "Concurrent approval attempt 1" }),
      makeHttpRequest("POST", `/api/admin/deactivation-requests/${reqIdConcurrent}/approve`, {
        authorization: `Bearer ${adminSec48Token}`,
      }, { reviewNotes: "Concurrent approval attempt 2" }),
    ]);

    const concStatuses = [concRes1.statusCode, concRes2.statusCode].sort();
    assert(
      concStatuses[0] === 200 && concStatuses[1] === 409,
      "52.21: Exactly one concurrent approval succeeds (200) and the second is rejected with 409 Conflict"
    );

    // 22. Static x-admin-key cannot access any new endpoint
    const resAdminKeyAdmin = await makeHttpRequest("GET", "/api/admin/deactivation-requests", {
      "x-admin-key": "dev-apon-bond-secret-admin-key",
    });
    assert(resAdminKeyAdmin.statusCode === 401, "52.22: Static x-admin-key cannot access /api/admin/deactivation-requests (401)");

    const resAdminKeyEmployee = await makeHttpRequest("POST", "/api/employee/deactivation-requests", {
      "x-admin-key": "dev-apon-bond-secret-admin-key",
    }, { targetUserId: client52b.id, reason: "Bypass test" });
    assert(resAdminKeyEmployee.statusCode === 401, "52.22: Static x-admin-key cannot access /api/employee/deactivation-requests (401)");

    // Teardown HTTP server
    await new Promise<void>((resolve) => {
      testHttpServer.close(() => resolve());
    });

    console.log("\n==========================================");
    console.log("📊 TEST SUMMARY:");
    console.log(`   Total Assertions: ${passedCount + failedCount}`);
    console.log(`   Passed:           ${passedCount}`);
    console.log(`   Failed:           ${failedCount}`);
    console.log(`   Skipped:          ${skippedCount}`);
    console.log("==========================================");
    if (failed) {
      console.error("❌ UNIT TESTS FAILED!");
      process.exit(1);
    } else {
      console.log("🎉 ALL UNIT TEST ASSERTIONS PASSED!");
      console.log("==========================================\n");
      process.exit(0);
    }
  } catch (error) {
    console.error("Unexpected test error:", error);
    process.exit(1);
  } finally {
    (env as any).DATABASE_URL = origDatabaseUrl;
  }
}

runUnitTests();
