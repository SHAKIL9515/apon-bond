/// <reference types="node" />
import { authService } from "./services/auth.service.js";
import { bookingService } from "./services/booking.service.js";
import { serviceService } from "./services/service.service.js";
import { employeeService } from "./services/employee.service.js";
import { contactRepository } from "./repositories/inMemory.repository.js";
import { bookingSchema, loginSchema, registerSchema } from "./middleware/validate.js";
import { requireAdminAuth, requireAuth, requirePermission, requireRole } from "./middleware/auth.js";
import { authController } from "./controllers/auth.controller.js";
import { bookingController } from "./controllers/booking.controller.js";
import { employeeController } from "./controllers/employee.controller.js";
import { activityLogRepository, bookingRepository as mainBookingRepo, permissionRepository, userRepository } from "./repositories/index.js";
import { ALL_PERMISSIONS, isValidPermission, type Permission } from "./repositories/types.js";
import { env, resolveJwtSecret } from "./config/env.js";
import jwt from "jsonwebtoken";

async function runUnitTests() {
  console.log("Starting in-memory service unit tests...\n");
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

      const res: any = {
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(data: any) {
          jsonBody = data;
          return res;
        },
      };

      const next = () => {
        nextCalled = true;
      };

      return { req, res, next, getResult: () => ({ statusCode, jsonBody, nextCalled }) };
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
  }
}

runUnitTests();
