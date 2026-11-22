# Apon Bond Healthcare

**Care that feels like home.**

Apon Bond is a Bangladesh-focused healthcare and home-care service platform. It is being developed as a bilingual (English and Bangla) web application that connects clients and care recipients with nurses, while giving operations staff and administrators tools to manage service delivery.

> **Project status:** Active development. This repository contains application source, database/schema work, design references, and deployment configuration. Feature availability and production readiness must be verified against the current local working tree and deployment environment. This README distinguishes product goals from third-party integrations that still require live credentials or operational setup.

---

## 1. Product at a glance

Apon Bond is designed around four main user areas:

| Area | Primary purpose |
| --- | --- |
| **Public website** | Introduce Apon Bond, explain services, and let visitors contact the team or start a service request. |
| **Client Portal** | Let the account holder manage their profile, care recipients, and care-service journey. |
| **Nurse Portal** | Let approved nurses manage their professional profile, availability, assigned work, and relevant service information. |
| **Employee & Admin Portals** | Operate bookings, nurse recruitment, staffing, permissions, finance, service configuration, and oversight. |

The platform uses the term **Client** for the account holder. A **Care Recipient** is the person receiving care; the Client may manage care for themselves or for a family member.

### Product goals
- Make it easier for families to request reliable home-care services.
- Maintain a structured nurse application, review, approval, and directory process.
- Coordinate care requests, nurse assignments, shifts, and service records.
- Give administrators controlled oversight of accounts, staff permissions, and operations.
- Keep sensitive client, care-recipient, nurse, and financial data access-controlled.
- Provide a consistent, accessible, responsive experience in English and Bangla.

---

## 2. User roles and portals

### Public / Guest
- Browse the public website and service information.
- Read About and Contact content.
- Submit a contact message or service request where the relevant workflow is enabled.
- View the public nurse directory subject to publication rules.

### Client
The Client is the registered account holder, not necessarily the person receiving care.

Product areas include:
- Client profile and contact information.
- Care Recipient management for family members or other people receiving care.
- Service and care booking history.
- Booking and service-request workflows.
- Support and account-related information.
- Client-side rating and feedback after an eligible completed service, according to configured business rules.

### Nurse
The Nurse Portal is for nurse accounts. Public directory publication is intended to show only nurses approved by the administration.

Product areas include:
- Nurse profile and application information.
- Education, professional experience, and documents.
- Application status and requests for additional information.
- Care schedule and job-related workflows.
- Weekly availability.
- Attendance and payroll-related views where access is permitted.
- Support and notifications.

Nurse access is subject to application approval and server-side authorization. A nurse's permitted actions depend on the application/account state and assigned permissions.

### Employee
Employees support day-to-day operations. The intended model uses administrator-managed, granular permissions rather than assuming every employee can access every operational area.

Potential permission domains include:
- Bookings and service operations.
- Nurse reading, management, assignment, and reassignment.
- Client and care-recipient operations.
- Services and pricing.
- Finance and reports.
- Notifications and communications.
- Reviews and operational support.

The backend must enforce permissions. Hiding a menu item in the frontend is not an authorization boundary.

### Admin / Super Admin
The Admin Portal is the central operations and management area. It is intended to provide oversight and configuration for:
- Dashboard and operational summaries.
- Nurse applications and directory.
- Client directory and care recipients.
- Employee directory and custom permissions.
- Services, categories, and pricing.
- Shift templates and nurse restrictions.
- Care bookings and nurse assignments.
- Attendance, payroll, and payouts.
- Nurse reviews and quality monitoring.
- Finance, payments, invoices, and refunds.
- Notifications, support, and communication operations.
- Account status, security, and audit history.

Available navigation and actions may depend on the current build and the acting user's permissions.

---

## 3. Core workflows

### 3.1 Nurse recruitment and approval

1. A nurse creates an account and submits an application.
2. The application captures identity/contact details and professional information.
3. The applicant can provide education, experience, and supporting documents.
4. Admin reviews the submission and its documents.
5. Admin may approve, reject, or request revisions/additional information, according to the implemented workflow.
6. A nurse who resubmits requested information returns to the review process.
7. Only approved nurses should be presented as approved/publicly listed nurses.

**Design states to account for:** Draft, Submitted, Under Review, Revisions Requested / More Information Required, Resubmitted, Approved, Rejected, and Withdrawn. Exact canonical status values must come from current backend types and database constraints.

### 3.2 Client and Care Recipient management

- A Client account represents the person responsible for arranging or managing care.
- A Client may have one or more Care Recipients.
- Care Recipient details should remain separate from the Client's login identity.
- Booking and historical service information should retain the correct Client and Care Recipient relationships.
- Changes to Client account credentials must not silently alter care-recipient or historical booking data.

### 3.3 Care request and nurse assignment

The target operational journey is:

1. Client or guest submits a care request.
2. The request is reviewed in the operations queue.
3. Staff checks service, schedule, location, and nurse eligibility.
4. An eligible nurse is assigned.
5. The nurse receives the assignment notification through the configured notification channel.
6. The nurse responds to the request.
7. Staff manages acceptance, reassignment, visit confirmation, and service progress according to business rules.
8. Completed service information is retained for history, finance, and eligible review workflows.

Before a nurse accepts a request, client-facing information should follow product privacy rules. Do not expose full nurse contact or personal details prematurely.

### 3.4 Shift, availability, and attendance

- Shift templates define reusable shift patterns and working hours.
- Nurses maintain availability subject to eligibility and account status.
- Assignment logic should prevent conflicting assignments and honor operational restrictions.
- Attendance records support service operations and payroll.
- Historical attendance must remain traceable to the nurse identity that generated it.

### 3.5 Ratings and quality

The intended review policy is:
- A Client may rate a nurse only after an eligible completed service.
- Ratings use a 1–5 scale.
- Public nurse aggregates may show rating information.
- Written review comments are restricted to authorized administrative review/moderation workflows.

### 3.6 Account administration and security

The product includes administrative account-management workflows for nurse and client identities. These workflows are intended to support authorized profile/contact updates, password reset, session control, account status management, and auditable administrative actions.

Security requirements:
- Backend authorization for every sensitive operation.
- Secure password hashing; never store or return plaintext passwords.
- Session/token revocation where supported by the authentication design.
- Administrative reasons for sensitive changes where required.
- Audit events that do not contain passwords, hashes, OTPs, or access tokens.
- Duplicate email/phone checks before identity changes.
- Clear separation between account identity, profile data, and Care Recipient data.

The exact status of each account-management screen and API must be verified in the current branch before treating all workflows as production-ready.

---

## 4. Technology stack

The checked-in project configuration identifies the following stack:

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 and project CSS |
| Backend | Node.js, Express 4, TypeScript |
| Database access | PostgreSQL driver (pg) and project repository/schema layer |
| Validation | Zod |
| Authentication utilities | JSON Web Token (jsonwebtoken) and bcryptjs |
| Image processing | Sharp |
| Development process | tsx, Vite, and concurrently |
| Design handoff | Figma Make / Code Layers support files under .figma/ |

The database code includes PostgreSQL schema initialization and migrations. The environment template also documents a local in-memory fallback when DATABASE_URL is not configured. Confirm which storage mode is active before testing or deploying; do not assume local data is persisted when using in-memory mode.

---

## 5. Repository structure

A simplified map of the repository:

```text
apon-bond/
├── .figma/                  # Figma Make / Code Layers integration files
├── public/
│   ├── fonts/               # Locally bundled font assets and licenses
│   └── images/              # Public service and care imagery
├── server/
│   ├── config/              # Backend environment configuration
│   ├── controllers/         # HTTP request handlers
│   ├── db/                  # PostgreSQL client, schema, migrations
│   ├── data/                # Service/category seed data
│   ├── repositories/        # Data-access abstractions
│   ├── routes/              # API route definitions
│   ├── services/            # Business logic
│   └── ...                  # Middleware, tests, and supporting modules
├── src/
│   ├── components/
│   │   ├── admin/            # Admin Portal and management components
│   │   ├── common/           # Shared UI components
│   │   ├── employee/         # Employee Portal components
│   │   ├── nurse/            # Nurse Portal and directory components
│   │   ├── patient/          # Client Portal and Care Recipient components
│   │   └── verification/     # Identity verification UI
│   ├── hooks/                # Shared React hooks
│   ├── services/             # Frontend API clients
│   ├── constants/            # Shared UI and upload constants
│   └── utils/                # Frontend utilities
├── .env.example              # Environment variable template
├── DESIGN.md                 # Existing visual design notes
├── DEPLOYMENT.md             # Existing deployment notes
├── package.json
├── render.yaml
├── vercel.json
├── tsconfig.json
└── tsconfig.server.json
```

Names and folders may evolve; inspect the repository tree when making implementation changes.

---

## 6. Local development

### Requirements
- Node.js version compatible with the repository's Vite/TypeScript toolchain.
- npm.
- PostgreSQL 17 for database-backed local development.
- Git.

### Setup

```bash
git clone https://github.com/SHAKIL9515/apon-bond.git
cd apon-bond
npm install
```

Create a local environment file from the template:

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux**
```bash
cp .env.example .env
```

Set required values in .env. For PostgreSQL-backed development, configure DATABASE_URL for your local database and use a strong, private JWT_SECRET. Never commit the real .env file.

Start frontend and backend together:

```bash
npm run dev
```

The repository configuration documents these local addresses:
- Frontend: http://localhost:5173
- Backend API: http://localhost:5000/api

The Vite development proxy forwards /api/* requests to the backend in the documented local setup.

### Useful scripts

| Command | Purpose |
| --- | --- |
| npm run dev | Start frontend and backend development processes together |
| npm run client:dev | Start Vite frontend only |
| npm run server:dev | Start Express backend in watch mode |
| npm test | Run the repository's server/test-unit.ts test runner |
| npm run client:build | Build the frontend |
| npm run server:build | Type-check/compile the backend |
| npm run build | Run frontend and backend builds |
| npm run server:start | Start the compiled backend |

Use a disposable/test database for integration tests that write data. Do not run destructive cleanup scripts against a production database.

---

## 7. Environment configuration

See [.env.example](./.env.example) and [DEPLOYMENT.md](./DEPLOYMENT.md).

Key variables documented by the project:

| Variable | Purpose |
| --- | --- |
| PORT | Express backend port |
| NODE_ENV | Runtime environment |
| CORS_ORIGIN | Comma-separated allowed frontend origins |
| JWT_SECRET | Private JWT signing secret |
| DATABASE_URL | PostgreSQL connection string |
| VITE_API_URL | Optional frontend API base URL |
| ADMIN_KEY | Optional administrative diagnostics key |

Use unique production secrets. Do not copy example secrets into production. Do not add credentials, database dumps, backups, uploaded private documents, or user data to Git.

---

## 8. UI/UX and Figma design reference

This section is intended as a product and visual reference for Figma UI design. It describes the product structure and design direction; it is not an assertion that a Figma Design file already exists.

### Brand and visual direction

The existing design notes define a light, calm, healthcare-oriented visual language:

| Token | Value |
| --- | --- |
| Primary sky blue | #38BDF8 |
| Deep blue | #0284C7 |
| Light blue | #E0F2FE |
| Page background | #F0F9FF |
| Main text | #0F172A |
| Secondary text | #64748B |
| Surface | #FFFFFF |

Design characteristics:
- Clean, reassuring, professional healthcare interface.
- Spacious cards and clear information hierarchy.
- Teal/blue accents for operational status and primary actions.
- Consistent buttons, form controls, badges, dialogs, and table/card layouts.
- Restrained glass/transparency effects rather than excessive blur.
- English and Bangla typography with locally bundled Inter and Noto Sans Bengali fonts.
- Light and dark theme support in the public design system.
- Accessible contrast, keyboard operation, focus states, and reduced-motion support.

### Existing homepage layout reference

The checked-in DESIGN.md describes:
1. Header and navigation.
2. Image-left hero section.
3. Service category carousel.
4. Service details.
5. Company information and booking area.
6. Footer.

Responsive reference widths in the design notes:
- Desktop: 1440 px.
- Tablet: 768 px.
- Mobile: 390 px.
- Documented breakpoints: 1200 px, 1000 px, and 640 px.

The homepage hero is intended to use an image on the left and explanatory text/actions on the right on desktop, with a stacked mobile layout.

### Figma screen inventory

Use the following as a Figma page/frame planning guide.

**A. Public website**
- Home
- About
- Contact
- Service category and service detail
- Public Nurse Directory
- Login / Register
- Guest service request

**B. Client Portal**
- Client dashboard
- Profile
- Care Recipient directory/list
- Add/edit Care Recipient
- Service browsing and request
- Booking history and booking details
- Support
- Account and security states

**C. Nurse Portal**
- Nurse dashboard
- Application/profile status
- Personal and professional profile
- Education and experience
- Documents
- Care schedule / assigned jobs
- Availability
- Attendance
- Payroll
- Find My Jobs
- Support
- Notifications
- First-login password update state

**D. Employee Portal**
- Employee dashboard
- Assigned operational queues
- Booking and nurse assignment workflows
- Client / Nurse operational records
- Permission-limited views
- Support and notifications

**E. Admin Portal**
- Executive dashboard
- Nurse Applications review desk
- Nurse Directory
- Nurse Account & Security Management
- Client Directory
- Client Account & Security Management
- Care Recipients
- Employee Directory
- Custom Permissions
- Service and category management
- Shift Templates
- Nurse Restrictions
- Care Bookings
- Nurse Job Assignments
- Attendance
- Payroll & Payouts
- Finance & Payments
- Nurse Reviews & quality monitoring
- Notifications, support, and audit history

### Reusable Figma components

Create shared components and variants for:
- Public / portal headers.
- Admin sidebar navigation and collapsible sections.
- Summary metric cards.
- Search and filter toolbars.
- Directory rows/cards and profile avatars.
- Status badges (Pending, Under Review, Approved, Rejected, Active, Suspended, Completed).
- Primary, secondary, outline, danger, and icon buttons.
- Form fields, selects, text areas, file upload, image preview.
- Responsive modal/dialog layouts.
- Tab/grid navigation for account management.
- Empty, loading, error, and success states.
- Confirmation dialogs and administrative reason fields.
- Audit history timeline.
- Booking and assignment cards.
- Responsive tables that do not require page-level horizontal scrolling.

### UX rules for design handoff

- Keep Client and Care Recipient identities visually distinct.
- Make the primary action clear on every operational screen.
- Use status labels with text, not color alone.
- Show loading and error feedback for API-driven content.
- Design empty states for a clean database with few or no records.
- Keep account-management navigation visible without horizontal tab scrolling.
- Directory pages should fit their content to the viewport; on narrow screens switch to stacked cards rather than hiding essential columns or actions.
- Keep destructive actions visually distinct and require explicit confirmation.
- Separate public/client-visible information from private admin-only notes and audit information.

---

## 9. Data model overview

The project schema and migrations cover core identity and care-management concepts, including:
- Users and role identity (PATIENT/Client, Nurse, Employee, Admin).
- Custom employee permissions.
- Bookings and service references/snapshots.
- Nurse profiles.
- Nurse education and experience.
- Nurse documents.
- Care Recipients.
- Service categories and services.
- Account deactivation request workflows.
- Additional operational, notification, finance, attendance, payroll, and audit modules as they are implemented.

The database schema is the source of truth for exact table definitions, constraints, and migration order. Do not infer that every table or relationship described in product discussions has already been migrated into every environment.

---

## 10. Security, privacy, and data handling

A healthcare platform can handle sensitive personal and care-related information. Development and design must follow least-privilege principles.

- Enforce role and permission checks on the server.
- Validate all external input.
- Hash passwords using the established password-hashing library.
- Keep secrets in environment variables.
- Do not expose private documents or protected profile information through public URLs.
- Restrict uploads by file type and size; validate file contents server-side.
- Use safe generated storage names.
- Avoid writing passwords, password hashes, OTPs, tokens, or secrets to logs.
- Audit sensitive administrative operations.
- Preserve financial and service history according to explicit retention rules.
- Use test data and isolated databases for destructive tests.
- Use HTTPS and production-grade secret management in deployment.

**Production readiness is not implied by a successful local build.** Live payment, SMS, WhatsApp, cloud file storage, backups, and other third-party services require provider configuration, credentials, webhook verification, monitoring, and operational testing.

---

## 11. Deployment references

The repository includes [DEPLOYMENT.md](./DEPLOYMENT.md), [render.yaml](./render.yaml), and [vercel.json](./vercel.json).

The checked-in deployment guide describes:
- Vite frontend deployment on Vercel.
- Express backend deployment on Render.
- Environment-variable configuration.
- Local frontend/backend development.

Review and update deployment settings against the actual hosting accounts, current environment variables, PostgreSQL configuration, storage strategy, and provider integrations before a production release.

---

## 12. Current implementation and open verification

This repository is under active development. Screens and workflows may be implemented at different levels: visual UI, frontend interactions, API integration, database persistence, or production integration.

Before marking a feature as complete, verify all of the following:
1. The UI is present and responsive.
2. The frontend calls the correct API.
3. The backend route and authorization are implemented.
4. Data is correctly persisted and validated.
5. Failure, loading, and empty states are handled.
6. Relevant automated tests pass.
7. Sensitive operations are audited.
8. The feature has been tested in the intended environment.

Known production integration areas to verify before launch include payment-provider integration and webhook authenticity, live SMS/WhatsApp delivery, durable private file storage, automated database backups and restore drills, production CORS/HTTPS/secrets, monitoring, and privacy/retention policies.

---

## 13. Working with Figma Make / Code Layers

The repository contains a .figma/ directory used by Figma Make / Code Layers. Keep its required configuration and scripts in the repository when using that workflow.

Suggested workflow:
1. Import or connect this GitHub repository in Figma Make / Code Layers.
2. Use the **Figma screen inventory** and **reusable component list** above as the design brief.
3. Start with the design tokens and responsive rules in [DESIGN.md](./DESIGN.md).
4. Create a consistent component library before designing each portal.
5. Design desktop, tablet, and mobile variants.
6. Include loading, empty, error, disabled, and success states.
7. Keep Figma component names aligned with the React component/domain terminology where practical.
8. Review generated code against the repository's existing React and TypeScript architecture before integrating it.

This README is a design brief and product map. It does not replace detailed screen-by-screen acceptance criteria or an editable Figma Design document.

---

## 14. Contributing and Git safety

- Work on a feature branch when practical.
- Keep commits focused and descriptive.
- Do not commit .env, secrets, database backups, local uploads, or real client/nurse records.
- Review git status and staged diffs before committing.
- Run relevant tests and builds before opening a pull request.
- Never use destructive Git commands to discard another contributor's work.

---

## 15. Project links

- **GitHub repository:** https://github.com/SHAKIL9515/apon-bond
- **Design reference:** [DESIGN.md](./DESIGN.md)
- **Deployment guide:** [DEPLOYMENT.md](./DEPLOYMENT.md)
- **Figma Make configuration:** [.figma/](./.figma/)

---

*Apon Bond — Care that feels like home.*
