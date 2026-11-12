import bcrypt from "bcryptjs";
import readline from "node:readline";
import { z } from "zod";
import { closePool, isDatabaseConfigured, testConnection } from "../db/client.js";
import { initializeDatabase } from "../db/schema.js";
import { bdPhoneRegex } from "../middleware/validate.js";
import { activityLogRepository } from "../repositories/index.js";
import { PostgresUserRepository } from "../repositories/postgres.repository.js";
import type { IActivityLogRepository, IUserRepository, User } from "../repositories/types.js";

/**
 * Normalizes Bangladesh phone numbers into standard local format (01XXXXXXXXX).
 */
export function normalizeBDPhone(phone: string): string {
  let cleaned = phone.replace(/[\s-]/g, "");
  if (cleaned.startsWith("+880")) {
    cleaned = "0" + cleaned.slice(4);
  } else if (cleaned.startsWith("880") && cleaned.length === 13) {
    cleaned = "0" + cleaned.slice(3);
  }
  return cleaned;
}

/**
 * Zod validation schema for Admin bootstrap input.
 */
export const adminBootstrapSchema = z.object({
  fullName: z
    .string()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name is too long"),
  phone: z
    .string()
    .regex(bdPhoneRegex, "Enter a valid Bangladesh phone number (e.g. 01712345678)"),
  email: z
    .string()
    .email("Enter a valid email address (e.g. admin@aponbond.com)"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long"),
});

export type AdminBootstrapInput = z.infer<typeof adminBootstrapSchema>;

/**
 * Validates and normalizes Admin bootstrap input data.
 */
export function validateBootstrapInput(data: unknown): {
  success: boolean;
  data?: AdminBootstrapInput;
  errors?: string[];
} {
  const result = adminBootstrapSchema.safeParse(data);
  if (!result.success) {
    return {
      success: false,
      errors: result.error.errors.map((e) => e.message),
    };
  }
  return {
    success: true,
    data: {
      fullName: result.data.fullName.trim(),
      email: result.data.email.toLowerCase().trim(),
      phone: normalizeBDPhone(result.data.phone),
      password: result.data.password,
    },
  };
}

/**
 * Verifies prerequisites before creating an Admin:
 * - Checks if an Admin already exists in the database.
 * - Checks for phone number conflicts with existing accounts.
 * - Checks for email address conflicts with existing accounts.
 */
export async function checkAdminPrerequisites(
  repo: IUserRepository,
  input: { phone: string; email: string },
): Promise<{
  canProceed: boolean;
  hasExistingAdmin: boolean;
  existingAdmins: User[];
  conflictReason?: string;
}> {
  const normalizedPhone = normalizeBDPhone(input.phone);
  const normalizedEmail = input.email.toLowerCase().trim();

  // 1. Check existing ADMIN accounts
  const existingAdmins = await repo.listByRole("ADMIN");
  const hasExistingAdmin = existingAdmins.length > 0;

  // 2. Check phone conflict with any existing user
  const phoneConflict = await repo.findByPhone(normalizedPhone);
  if (phoneConflict) {
    return {
      canProceed: false,
      hasExistingAdmin,
      existingAdmins,
      conflictReason: `Phone number '${normalizedPhone}' is already in use by '${phoneConflict.fullName}' (Role: ${phoneConflict.role}).`,
    };
  }

  // 3. Check email conflict with any existing user
  const emailConflict = await repo.findByEmail(normalizedEmail);
  if (emailConflict) {
    return {
      canProceed: false,
      hasExistingAdmin,
      existingAdmins,
      conflictReason: `Email address '${normalizedEmail}' is already in use by '${emailConflict.fullName}' (Role: ${emailConflict.role}).`,
    };
  }

  return {
    canProceed: true,
    hasExistingAdmin,
    existingAdmins,
  };
}

export interface BootstrapOptions {
  userRepository?: IUserRepository;
  activityLogRepository?: IActivityLogRepository;
  allowMultipleAdmins?: boolean;
}

/**
 * Core business logic to securely create an Admin user.
 */
export async function executeAdminBootstrap(
  input: AdminBootstrapInput,
  options?: BootstrapOptions,
): Promise<{
  success: boolean;
  user: Omit<User, "passwordHash">;
  message: string;
}> {
  // 1. Validate inputs
  const validation = validateBootstrapInput(input);
  if (!validation.success || !validation.data) {
    throw new Error(`Validation failed: ${validation.errors?.join(", ")}`);
  }
  const cleanData = validation.data;

  // 2. Select repository (default to PostgresUserRepository)
  const repo = options?.userRepository || new PostgresUserRepository();

  // 3. Check prerequisites
  const prereqs = await checkAdminPrerequisites(repo, {
    phone: cleanData.phone,
    email: cleanData.email,
  });

  if (!prereqs.canProceed) {
    throw new Error(`Prerequisite check failed: ${prereqs.conflictReason}`);
  }

  if (prereqs.hasExistingAdmin && !options?.allowMultipleAdmins) {
    throw new Error(
      `An Admin account already exists in the database (${prereqs.existingAdmins.length} existing admin account(s)). Explicit confirmation required.`,
    );
  }

  // 4. Hash password with bcrypt (salt rounds: 10)
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(cleanData.password, salt);

  // 5. Create user record with role strictly 'ADMIN'
  const createdUser = await repo.create({
    fullName: cleanData.fullName,
    phone: cleanData.phone,
    email: cleanData.email,
    passwordHash,
    role: "ADMIN",
    isActive: true,
  });

  // 6. Record activity audit log if repository available
  const logRepo = options?.activityLogRepository || activityLogRepository;
  try {
    await logRepo.create({
      actorId: createdUser.id,
      actorName: createdUser.fullName,
      action: "ADMIN_BOOTSTRAP_CREATED",
      targetType: "USER",
      targetId: createdUser.id,
      details: {
        phone: createdUser.phone,
        email: createdUser.email,
        role: "ADMIN",
      },
    });
  } catch (err: any) {
    console.warn("[WARN] Could not record activity log for admin bootstrap:", err.message);
  }

  // 7. Strip passwordHash from result
  const { passwordHash: _, ...safeUser } = createdUser;

  return {
    success: true,
    user: safeUser,
    message: "Admin user created successfully.",
  };
}

/**
 * Prompts user for standard text input via terminal.
 */
export function promptText(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/**
 * Securely prompts user for hidden password input without echoing characters.
 * Falls back safely to standard readline in non-TTY environments.
 */
export function promptPassword(query: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    // Non-interactive fallback (e.g. piped input or CI environments)
    if (!stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question(query, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
      return;
    }

    stdout.write(query);
    stdin.resume();
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");

    let password = "";

    const onData = (char: string) => {
      // Enter key (CR or LF)
      if (char === "\n" || char === "\r" || char === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(password);
      }
      // Ctrl+C (Abort)
      else if (char === "\u0003") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n\n[ABORTED] Operation cancelled by user.\n");
        process.exit(130);
      }
      // Backspace
      else if (char === "\u0008" || char === "\x7f") {
        if (password.length > 0) {
          password = password.slice(0, -1);
          stdout.write("\b \b");
        }
      }
      // Printable characters
      else {
        password += char;
        stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

/**
 * Interactive CLI runner.
 */
export async function main(): Promise<void> {
  console.log(`
=======================================================
  Apon Bond Healthcare — Admin Bootstrap Utility
=======================================================
  This utility safely creates the primary Admin account
  in your PostgreSQL database.
=======================================================
`);

  // Check database configuration
  if (!isDatabaseConfigured()) {
    console.error(`[ERROR] DATABASE_URL is not configured in your environment.`);
    console.error(`Please set DATABASE_URL in .env or provide it before running this script.`);
    console.error(`Example: DATABASE_URL=postgres://user:password@localhost:5432/apon_bond\n`);
    process.exit(1);
  }

  // Probe database connection
  console.log("Connecting to PostgreSQL database...");
  const connected = await testConnection();
  if (!connected) {
    console.error(`[ERROR] Could not connect to PostgreSQL database.`);
    console.error(`Please verify your DATABASE_URL credentials and database server status.\n`);
    process.exit(1);
  }

  // Ensure schema is initialized
  await initializeDatabase();
  console.log("Database schema verified.\n");

  const repo = new PostgresUserRepository();

  // Check existing admins
  const existingAdmins = await repo.listByRole("ADMIN");
  let allowMultiple = false;
  if (existingAdmins.length > 0) {
    console.log(`[WARNING] Found ${existingAdmins.length} existing ADMIN account(s) in the database:`);
    for (const admin of existingAdmins) {
      console.log(`  - ${admin.fullName} (Email: ${admin.email || "N/A"}, Phone: ${admin.phone})`);
    }
    console.log("");
    const proceed = await promptText("An Admin user already exists. Do you still wish to create another Admin account? (y/N): ");
    if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
      console.log("Bootstrap aborted. Existing database records remain unchanged.\n");
      await closePool();
      process.exit(0);
    }
    allowMultiple = true;
    console.log("");
  }

  // Prompt for full name
  const fullName = await promptText("Enter Admin Full Name: ");
  if (!fullName || fullName.length < 2) {
    console.error("[ERROR] Full name must be at least 2 characters.");
    await closePool();
    process.exit(1);
  }

  // Prompt for email
  const email = await promptText("Enter Admin Email (e.g. admin@aponbond.com): ");
  const emailCheck = z.string().email().safeParse(email);
  if (!emailCheck.success) {
    console.error("[ERROR] Invalid email address format.");
    await closePool();
    process.exit(1);
  }

  // Check email conflict immediately
  const existingEmail = await repo.findByEmail(email.toLowerCase().trim());
  if (existingEmail) {
    console.error(`[ERROR] A user with email '${email}' already exists (Role: ${existingEmail.role}).`);
    await closePool();
    process.exit(1);
  }

  // Prompt for phone
  const phone = await promptText("Enter Admin Phone Number (e.g. 01712345678): ");
  const phoneCheck = z.string().regex(bdPhoneRegex).safeParse(phone);
  if (!phoneCheck.success) {
    console.error("[ERROR] Invalid Bangladesh phone number. Expected format: 01[3-9]XXXXXXXX.");
    await closePool();
    process.exit(1);
  }

  // Check phone conflict immediately
  const normalizedPhone = normalizeBDPhone(phone);
  const existingPhone = await repo.findByPhone(normalizedPhone);
  if (existingPhone) {
    console.error(`[ERROR] A user with phone '${normalizedPhone}' already exists (Role: ${existingPhone.role}).`);
    await closePool();
    process.exit(1);
  }

  // Prompt for password securely (masked)
  const password = await promptPassword("Enter Admin Password (min 8 characters): ");
  if (!password || password.length < 8) {
    console.error("[ERROR] Password must be at least 8 characters long.");
    await closePool();
    process.exit(1);
  }

  // Prompt for password confirmation securely (masked)
  const confirmPassword = await promptPassword("Confirm Admin Password: ");
  if (password !== confirmPassword) {
    console.error("[ERROR] Passwords do not match. Aborting.");
    await closePool();
    process.exit(1);
  }

  // Summary before final confirmation (no password displayed)
  console.log(`
=======================================================
  Admin Account Details (Pending Creation):
  Full Name: ${fullName.trim()}
  Email:     ${email.toLowerCase().trim()}
  Phone:     ${normalizedPhone}
  Role:      ADMIN
  Status:    ACTIVE
=======================================================
`);

  const confirmCreate = await promptText("Proceed to create this Admin user in PostgreSQL? (y/N): ");
  if (confirmCreate.toLowerCase() !== "y" && confirmCreate.toLowerCase() !== "yes") {
    console.log("Operation cancelled by user. No database records were modified.\n");
    await closePool();
    process.exit(0);
  }

  try {
    const result = await executeAdminBootstrap(
      {
        fullName,
        email,
        phone,
        password,
      },
      {
        userRepository: repo,
        allowMultipleAdmins: allowMultiple,
      },
    );

    console.log(`
=======================================================
🎉 [SUCCESS] Admin account created successfully!
=======================================================
  User ID:    ${result.user.id}
  Full Name:  ${result.user.fullName}
  Role:       ${result.user.role}
  Email:      ${result.user.email}
  Phone:      ${result.user.phone}
  Created At: ${result.user.createdAt.toISOString()}

  You can now log in at the website using your email or
  phone number and password to access the Admin Portal.
=======================================================
`);
  } catch (err: any) {
    console.error(`[ERROR] Failed to bootstrap admin: ${err.message}`);
    process.exit(1);
  } finally {
    await closePool();
  }
}

// Detect direct CLI invocation
const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith("bootstrap-admin.ts") ||
    process.argv[1].endsWith("bootstrap-admin.js"));

if (isMain) {
  main().catch((err) => {
    console.error("Unhandled fatal error:", err);
    process.exit(1);
  });
}
