/// <reference types="node" />
import { authService } from "./services/auth.service.js";
import { bookingService } from "./services/booking.service.js";
import { serviceService } from "./services/service.service.js";
import { contactRepository } from "./repositories/inMemory.repository.js";
import { bookingSchema, loginSchema } from "./middleware/validate.js";
import { requireAdminAuth } from "./middleware/auth.js";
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
