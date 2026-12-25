# SCOLIVRA

**Simplifying Academic Excellence** — a multi-school, results-first academic management platform.

## Interactive preview\n\nThe public landing page links to `/preview.html`, which provides sample Platform Owner, School Administrator and Teacher workspaces. It is a demonstration only and is not an authenticated or production environment.\n\n## Implemented foundation

- Independent Node.js/Express application with a dedicated MySQL-compatible database.
- School registration with unique tenant slug and platform-owner approval.
- bcrypt password hashing and expiring JWT authentication.
- Platform-owner school approval, subscription history, manual subscription activation/renewal and suspension.
- School-scoped sessions, classes, subjects, students, teacher accounts and teacher assignments.
- Teacher result drafts and submissions; school-admin approval and publication.
- Score validation, assignment checks, school ownership checks and role restrictions.
- Dashboard entry point at `/dashboard.html`, with role-aware platform-owner, school-admin and teacher views.
- School- and platform-level audit history for sensitive administrative and academic mutations.\n- Node's built-in test runner and baseline static security/tenant-isolation checks.

## Database-free preview (do this first)\n\nThe interface can be inspected before creating a database. From the repository folder, run:\n\n```powershell\nnpm install\n$env:PREVIEW_ONLY=\"true\"\nnpm start\n```\n\nOpen `http://localhost:3000/` for the public landing page and `http://localhost:3000/preview.html` for the interactive sample workspaces. Switch between Platform Owner, School Administrator and Teacher using the workspace selector. Student additions and CSV imports are temporary browser-preview actions; refresh resets them. No database is required or contacted in this mode.\n\n## Database setup (after preview approval)\n\nOnly after the interface and workflows have been reviewed, create a **new, dedicated** MySQL-compatible database for SCOLIVRA. Never reuse Korecome's production database or credentials. Then copy `.env.example` to `.env`, configure the database connection and a random `JWT_SECRET` of at least 32 characters, run `npm install`, apply `database/schema.sql` to the dedicated SCOLIVRA database, create the first platform-owner account with `npm run create-platform-owner` using secure environment variables, and start with `npm run dev`. Check `/api/health` and run baseline checks with `npm test`.

## Platform-owner API

- `POST /api/platform/register` — register a school and pending school-admin account.
- `POST /api/platform/login` — authenticate an active account.
- `GET /api/platform/me` — authenticated account details.
- `GET /api/platform/owner/schools` — list schools.
- `PATCH /api/platform/owner/schools/:id/approve` — approve a pending school.
- `GET /api/platform/owner/subscriptions` — subscription history.
- `POST /api/platform/owner/schools/:id/subscriptions/activate` — manually activate or renew an approved school. Billing cycles are four months (termly) or twelve months (annual). Amounts are stored as minor currency units (kobo). Verify payment independently before activation; no payment gateway is connected.
- `PATCH /api/platform/owner/schools/:id/suspend` — suspend access without deleting records.\n- `PATCH /api/platform/owner/schools/:id/reactivate` — restore an approved school's status; school access returns only when its existing subscription has not expired. Otherwise, renew the subscription first.\n- `GET /api/platform/owner/audit` — platform-owner audit history.

## School API

All `/api/school` routes require an authenticated user, approved school and active, unexpired subscription.

- Sessions: `GET/POST /sessions`; `PATCH /sessions/:id/activate`.
- Classes and subjects: `GET/POST /classes`, `GET/POST /subjects`.
- Students: `GET/POST /students`.
- Teachers and assignments: `GET/POST /teachers`, `POST /assignments`, `GET /my-assignments`.
- Results: `GET/POST /results`; teachers can save drafts or submit results. School administrators can approve submitted records and publish approved records.\n- Audit: `GET /audit` (school administrators only) returns the latest 300 events for that school.
- Teacher result entry verifies that the teacher is assigned to the selected class and subject, and that the student and academic session belong to the same school.
- CA and exam scores must be between 0 and 100; their combined score cannot exceed 100. Both scores are required for submission.
- Submitted results cannot be overwritten through the teacher endpoint.

## Dashboard

Sign in at `/login.html`. Successful login redirects to `/dashboard.html`.

- Platform owner: school application review, subscription history, manual activation/renewal and suspension.
- School administrator: session, class, subject, student and teacher setup; teacher assignment; result approval and publication.
- Teacher: assigned classes/subjects, student result entry and draft/submission workflow.

The dashboard is an initial operational interface. Printable result sheets, parent PIN delivery, bulk import and payment-gateway integration are not implemented yet. Audit logging currently covers key platform approval/subscription actions and school setup/result workflow mutations; audit writes are best-effort and require production monitoring.

## Security and data boundaries

Every school-owned record is associated with a `school_id`. Server queries must derive tenant identity from the verified session and validate related records against that tenant; never trust a client-supplied school ID. Database constraints supplement, but do not replace, application authorization.

Authentication reloads account, school approval and subscription state from the database. Expired or suspended subscriptions block school operations; they do not delete student, result or historical records. Platform-owner dashboard access does not expose student scores by default.

## Production readiness

This repository is under active development and is **not yet production-ready**. The baseline tests are not a substitute for integration tests against a disposable database, independent security review, migration strategy, backups, monitoring, payment verification and end-to-end acceptance testing. Do not accept real school data or payments until these are complete.

SCOLIVRA must use its own database, secrets and deployment environment. Never run this schema or migrations against the live Korecome database.


## Parent result-check preview

Open `/result-check.html` to inspect the planned parent/student result-access journey. The interactive sample accepts Oakfield College, admission number `OFC/26/014`, and demo PIN `123456`. It renders a clearly watermarked sample report with subject scores, average, grades and comments, and supports browser print / Save as PDF. This is static demonstration data only: it does not authenticate a PIN, query student records, or expose real results. The production parent result-verification API, PIN issuance and usage controls, and school-specific report templates remain to be implemented before database integration.


## Academic assessment and grading preview

The school administrator preview includes a configurable assessment structure (continuous assessment and examination maxima, required to total 100), editable grade thresholds, performance descriptions, and grade calculation in the result register. These settings and sample records are held in browser memory only and reset on refresh. Production persistence, per-school/per-session grading policies, and server-side score validation will be completed during the database integration stage.


## Teacher result-entry preview

The teacher workspace now provides assignment-scoped class/subject result entry, CA and examination score validation against the configured maxima, automatic totals, per-student draft saving, a live class completeness tracker (complete scores, saved drafts, outstanding students and percentage progress) and final class submission. Submission is blocked until every student in the selected class has both valid scores. The school administrator preview includes a review queue to approve and publish submitted teacher records. All of this uses in-memory sample data only; records reset on refresh and do not write to a database. The production API and database remain deferred to the final integration stage.


## Student report-sheet preview

The administrator and teacher workspaces include a Report Sheets area. It selects a student, academic session and term; displays only published subject results; calculates the average and overall grade; and provides a class-teacher comment field plus an automatic principal comment based on the average. Teacher access is restricted to students in assigned classes. The print layout is formatted for A4 and the Print / Save as PDF action uses the browser print dialog. Sample comments and report selections are temporary in-memory preview data and reset on refresh. Production report aggregation, comment permissions, branding per school and PDF generation will be implemented and tested during final database integration.


## School result PIN management preview

The school administrator preview includes a PIN Access area to issue a six-digit demonstration PIN for an individual student or every student in a selected class. Each record is bound to an academic session and term, has a configurable successful-use limit and expiry date, displays current use count and status, and can be revoked. Issuing a replacement for the same student and result period revokes the prior active preview PIN. All PIN records are in-memory demonstration data and reset on refresh; this is not a production authentication mechanism. The separate public result-check page still uses its own fixed sample credentials and is not yet connected to this register.

Before production, PINs must be stored only as salted hashes, checked server-side with school/period scoping and rate limiting, and usage limits enforced atomically. Raw PINs must not be persisted in browser storage or exposed in a register. Database schema, migrations and integration remain deferred until the final pre-deployment stage.


## Shared parent PIN and result-check preview

The school administrator PIN register and public result checker now use the same browser-local demonstration store (`scolivra.preview.resultPins`). A PIN issued or revoked in the administrator preview is therefore reflected by the public checker when both pages are opened in the same browser and origin. The checker validates school slug, admission number, PIN, session, term, status, expiry and remaining uses before displaying the sample result. Successful uses are written back to the shared demo store.

This browser-local integration is strictly for interface testing. Local storage is editable by the browser user, is not a secure credential store, and does not coordinate across devices. Production must replace it with authenticated server endpoints, salted PIN hashes, school-scoped authorization, request throttling and atomic usage enforcement. Result data is still a static demonstration fixture; no real student result is queried. Database setup and integration remain deferred until the final pre-deployment stage.


## School identity and branding preview

The school administrator workspace includes a School Profile page for the school name, URL slug, official contact details, address, website, motto, principal identity/title, report footer, primary/accent colours and logo. Logo files are limited to PNG/JPG/WebP and 1 MB in the preview. Settings are stored in browser local storage under `scolivra.preview.schoolSettings` and reflected in the administrator report sheet and public parent result-check report on the same browser and origin. Reset restores demo defaults. This is a single-school browser preview, not tenant provisioning: a client-editable slug does not create a school URL or isolate tenants. Production must load each profile from the authenticated tenant, validate and store logos in managed object storage, and persist settings server-side. Database setup and integration remain deferred until the final pre-deployment stage.


## School onboarding and tenant portal routing

The public school registration form has two paths. Normal submissions call \`POST /api/platform/register\`, which creates a pending school and a pending school-administrator account using a bcrypt password hash. Demo registration (\`/?preview=1#register\`) stores only the school name, chosen slug and administrator contact in browser local storage; it never stores the submitted password or creates an account. Demo applications appear in the Platform Owner preview directory.

The Platform Owner preview demonstrates the lifecycle: approve a pending application, activate a demonstration annual subscription, then open the school's \`/<slug>\` portal path. Demo approval and activation are local browser actions, not payment verification or real account provisioning.

In the Express application, \`GET /:schoolSlug\` resolves a school portal only when the school is approved and its subscription is active and unexpired. \`GET /api/platform/public/schools/:slug\` returns only the public school name, slug and contact email for an active portal. The tenant shell is separate from the school workspace; sign-in still uses the authenticated account and school-scoped API middleware. Unknown, pending, suspended or expired school portals are not served.

The preview tenant route uses local browser demo records. Database-backed tenant resolution and the public profile endpoint require the dedicated SCOLIVRA database at the final integration stage. This routing implementation does not connect to Korecome's database and does not provision a Vercel rewrite or custom domain by itself.

## School-isolated operational preview

The School Administrator and Teacher preview now includes a school workspace selector. Only schools marked approved with an active demo subscription are selectable. Each selected school receives a separate browser-local workspace for its academic structure, students, teachers, assignments, result records, grading settings, report comments, PIN records and school profile. New demo workspaces receive their own sample admission-number prefix and do not inherit Korecome's seeded PIN.

This is a front-end demonstration boundary only. Browser local storage is editable and is not an authentication or security boundary; the sample data is not stored on a server and does not establish production tenant isolation. The production API must continue to derive the school identity from the authenticated account and scope every database query by that verified school. Do not use this preview for real student records or real result PINs.


## School administration workspace

The school preview includes session and term management, student registration and editing, guarded student removal, CSV import with required-header and duplicate checks, class and subject maintenance, teacher directory updates, and teacher/class/subject allocations. Class deletion is blocked while students or allocations reference it; subject deletion is blocked while allocations or result records reference it; student removal is blocked when result history exists. Academic session and term selectors feed the result-entry and report-sheet preview. All actions are school-scoped browser-local demonstrations. No database or production student data is used. Production must implement these operations through authenticated school-scoped APIs, audit events, transactional validation and appropriate record-retention rules.
\n\n## Account security and session management\n\nSign-in is rate-limited separately from the general API. Password changes require the current password and a new password of at least 12 characters. A successful change increments the account's token version, revoking every previously issued bearer token for that account, and returns a fresh eight-hour token for the current browser. The dashboard exposes this action to all authenticated roles. The `users.token_version` column is part of the SCOLIVRA schema definition and must be present when the dedicated database is first created. No migration has been executed in this development stage.\n\n\n## Production parent result access

Parent result access uses school-issued six-digit PINs. School administrators can issue a PIN only for a student, session and term with at least one published subject result, set an expiry date and choose a maximum of one to three successful uses. Issuing a replacement revokes any earlier active PIN for that student and result period. PINs are stored as bcrypt hashes; the plaintext PIN is returned once to the administrator and must be shared with the parent through the school's chosen channel. Administrators can list PIN metadata and revoke active PINs.

The public result checker submits the school portal slug, admission number, PIN, academic session and term to `POST /api/platform/public/result-check`. The endpoint checks that the school is approved and has an active subscription, verifies the PIN hash, locks the PIN record during use, returns published results only, and increments usage atomically. The endpoint has a separate IP-based rate limit of eight attempts per 15 minutes. It does not expose drafts, submitted results or approved-but-unpublished results.

The `result_access_pins` table is part of `database/schema.sql`. No migration has been executed in this development stage. The production PIN flow must not be treated as live until the schema is applied to a dedicated SCOLIVRA database and tested end-to-end.

## Teacher and student administration APIs\n\nSchool administrators can update teacher names, activate or disable teacher accounts, and issue a one-time temporary password reset. Teacher updates and password resets increment the account token version to revoke existing sessions; disabling a teacher retains their assignments and academic history. Student records can be updated and marked active, inactive or graduated. A class change is rejected whenever the student already has result history; historical records are not rewritten.\n\nBulk student import accepts up to 500 rows per request, validates school-owned classes, skips malformed rows and duplicate admission numbers, and records an audit event with created/skipped totals. The dashboard includes a CSV template and import feedback. These endpoints require the dedicated SCOLIVRA database at the final integration stage. No database connection, migration or live deployment was performed.\n

Teacher allocations can also be listed, reassigned to another active teacher in the same school, or removed by a school administrator. Removing an allocation does not delete or rewrite previously submitted results. Reassignment is protected by the school-scoped teacher/class/subject foreign keys and duplicate-allocation constraint.


## School academic configuration and report administration

The dedicated schema now defines school-specific CA/examination maxima, grading bands, compulsory/elective subject rules by class, class-teacher assignments, per-student term comments, and report-sheet branding. School administrators manage these settings from the authenticated workspace. Teacher score submission validates each component against that school's configured assessment maximum, while the combined assessment remains capped at 100. Grade thresholds must be strictly descending and include a lowest threshold of zero. Report branding accepts HTTPS logo URLs and validated hexadecimal colours. No database has been created or connected; these schema additions are for the final dedicated SCOLIVRA database setup only.


## Student promotion and academic progression

School administrators can load eligible active students from a source academic session and apply individual decisions into a later destination session. Decisions are promoted, repeated, or graduated. Promotion requires a different class in the same school; repetition retains the student's class; graduation marks the student as graduated and preserves their last class placement. Bulk execution accepts up to 500 selected students and runs in one database transaction, so a failed decision rolls back the batch. Students already processed for the destination session are excluded from the candidate list.

The `student_enrollments` table records each student's class placement and enrollment status by academic session. The `student_progression` table retains the source and destination sessions/classes, decision, optional note, administrator and timestamp. Historical report sheets resolve the student's class from the enrollment for the selected session rather than their current class. Results are never deleted or rewritten during progression. A student's progression history and session enrollment history are available from the student register. These schema changes have not been executed; database setup remains reserved for the final integration stage.


## School finance module (implementation in progress)

The school administrator workspace includes a finance area for:
- School-defined fee categories and class/session/term fee schedules.
- Generating student charges from a class fee schedule without duplicating existing charges.
- Tracking each student's amount charged, payments received and outstanding balance.
- Recording staff-entered payments with payment date, channel, optional transfer reference and a unique receipt number.
- Partial payments, with server-side balance checks under a database transaction.
- Payment history and audited reversals. A recorded payment is never deleted; reversal changes its status and recalculates the outstanding balance.
- Finance records and queries scoped to the authenticated school. Teachers do not have access to finance routes.

All amounts are stored as integer kobo (NGN minor units). The current payment channels are cash, bank transfer, POS and cheque. A gateway channel is reserved in the data model, but no Nigerian payment gateway, checkout, webhook or automatic bank-transfer verification is connected. Staff must verify transfers independently before recording them. Gateway integration will be a separate implementation and security review.

The finance schema is appended to database/schema.sql and has **not** been executed. No database has been created or connected. Finance workflows still require database integration tests, browser acceptance testing, receipt-print layout, and independent security review before live school financial records are accepted.
