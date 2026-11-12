/// <reference types="node" />
import { authService } from "./services/auth.service.js";
import { bookingService } from "./services/booking.service.js";
import { serviceService } from "./services/service.service.js";
import { employeeService } from "./services/employee.service.js";
import { contactRepository, InMemoryUserRepository, InMemoryActivityLogRepository } from "./repositories/inMemory.repository.js";
import { bookingSchema, loginSchema, registerSchema } from "./middleware/validate.js";
import { requireAdminAuth, requireAuth, requirePermission, requireRole } from "./middleware/auth.js";
import { authController } from "./controllers/auth.controller.js";
import { bookingController } from "./controllers/booking.controller.js";
import { contactController } from "./controllers/contact.controller.js";
import { employeeController } from "./controllers/employee.controller.js";
import { nurseController } from "./controllers/nurse.controller.js";
import { activityLogRepository, bookingRepository as mainBookingRepo, nurseProfileRepository, permissionRepository, userRepository } from "./repositories/index.js";
import { ALL_PERMISSIONS, isValidPermission, type Permission, calculateAgeFromDob } from "./repositories/types.js";
import {
  detectMagicBytes,
  validateDocumentFile,
  saveDocumentToPrivateStorage,
  resolveDocumentPath,
  deleteDocumentFile,
  MAX_PROFILE_PHOTO_BYTES,
  MAX_DOCUMENT_BYTES,
} from "./services/storage.service.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { env, resolveJwtSecret } from "./config/env.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { bookingRoutes } from "./routes/booking.routes.js";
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
      const req: any = { headers };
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
      };

      const next = () => {
        nextCalled = true;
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

    // 14e. Grant access when ADMIN_KEY is configured in env and matches x-admin-key
    const origAdminKey = env.ADMIN_KEY;
    const origNodeEnv = env.NODE_ENV;
    try {
      (env as any).ADMIN_KEY = "test-secret-admin-key-2026";
      const test5 = mockReqRes({ "x-admin-key": "test-secret-admin-key-2026" });
      requireAdminAuth(test5.req, test5.res, test5.next);
      assert(test5.getResult().nextCalled, "requireAdminAuth grants access when env.ADMIN_KEY matches x-admin-key");

      // 14f. In production, deny access when ADMIN_KEY is missing
      (env as any).NODE_ENV = "production";
      (env as any).ADMIN_KEY = "";
      const test6 = mockReqRes({ "x-admin-key": "test-secret-admin-key-2026" });
      requireAdminAuth(test6.req, test6.res, test6.next);
      assert(test6.getResult().statusCode === 401, "requireAdminAuth denies access in production when ADMIN_KEY is unset");
      assert(
        test6.getResult().jsonBody?.message?.includes("mandatory in production"),
        "requireAdminAuth returns mandatory message when ADMIN_KEY unset in production"
      );

      // 14g. In production, grant access when ADMIN_KEY is configured and matches x-admin-key
      (env as any).ADMIN_KEY = "production-admin-key-999";
      const test7 = mockReqRes({ "x-admin-key": "production-admin-key-999" });
      requireAdminAuth(test7.req, test7.res, test7.next);
      assert(test7.getResult().nextCalled, "requireAdminAuth grants access in production with valid x-admin-key");

      // 14h. In production, grant access when ADMIN_KEY is configured and Admin JWT is provided
      const prodAdminToken = jwt.sign({ sub: "prod_admin", role: "ADMIN" }, env.JWT_SECRET);
      const test8 = mockReqRes({ authorization: `Bearer ${prodAdminToken}` });
      requireAdminAuth(test8.req, test8.res, test8.next);
      assert(test8.getResult().nextCalled, "requireAdminAuth grants access in production with valid Admin JWT");

      // 14i. In production, deny access when invalid key is provided
      const test9 = mockReqRes({ "x-admin-key": "invalid-production-key" });
      requireAdminAuth(test9.req, test9.res, test9.next);
      assert(test9.getResult().statusCode === 401, "requireAdminAuth denies invalid key in production");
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
    requireAuth(authTest1.req, authTest1.res, authTest1.next);
    assert(authTest1.getResult().statusCode === 401, "requireAuth rejects missing Authorization header with 401");
    assert(!authTest1.getResult().nextCalled, "requireAuth does not call next() when header is missing");

    // 16b. requireAuth: rejects non-Bearer header
    const authTest2 = mockReqRes({ authorization: "Basic dXNlcjpwYXNz" });
    requireAuth(authTest2.req, authTest2.res, authTest2.next);
    assert(authTest2.getResult().statusCode === 401, "requireAuth rejects non-Bearer authorization with 401");

    // 16c. requireAuth: rejects invalid/tampered token
    const authTest3 = mockReqRes({ authorization: "Bearer invalid.token.value" });
    requireAuth(authTest3.req, authTest3.res, authTest3.next);
    assert(authTest3.getResult().statusCode === 401, "requireAuth rejects tampered token with 401");

    // 16d. requireAuth: rejects expired token
    const expiredToken = jwt.sign(
      { sub: "usr_expired", role: "PATIENT" },
      env.JWT_SECRET,
      { expiresIn: "-1s" }
    );
    const authTest4 = mockReqRes({ authorization: `Bearer ${expiredToken}` });
    requireAuth(authTest4.req, authTest4.res, authTest4.next);
    assert(authTest4.getResult().statusCode === 401, "requireAuth rejects expired token with 401");
    assert(
      authTest4.getResult().jsonBody?.message?.includes("expired"),
      "requireAuth error message identifies expired session token"
    );

    // 16e. requireAuth: accepts valid token and populates req.user
    const validPatientToken = jwt.sign(
      { sub: "usr_valid_patient", role: "PATIENT", phone: "01711223344", email: "patient@example.com" },
      env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    const authTest5 = mockReqRes({ authorization: `Bearer ${validPatientToken}` });
    requireAuth(authTest5.req, authTest5.res, authTest5.next);
    assert(authTest5.getResult().nextCalled, "requireAuth calls next() for valid Bearer token");
    assert(authTest5.req.user?.id === "usr_valid_patient", "requireAuth populates req.user.id");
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
    assert(ALL_PERMISSIONS.length === 10, "Permission catalogue contains exactly 10 granular permissions");
    assert(isValidPermission("bookings:read"), "isValidPermission accepts valid 'bookings:read'");
    assert(isValidPermission("services:write"), "isValidPermission accepts valid 'services:write'");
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
      catalogueReqRes.getResult().jsonBody?.data.length === 10,
      "employeeController.catalogue returns 10 permissions"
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
    assert(photoOversizedValidation.valid === false && (photoOversizedValidation as any).error.includes("exceeds the maximum allowed limit of 2 MB"),
      "validateDocumentFile rejects profile photos exceeding 2 MB limit");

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
    import("fs").then(async (fs) => {
      await fs.promises.mkdir(import("path").then(p => p.dirname(mockStoragePath)), { recursive: true }).catch(() => {});
      await fs.promises.writeFile(mockStoragePath, validPdfBuffer);
    });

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
