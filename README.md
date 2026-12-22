# SCOLIVRA

**Simplifying Academic Excellence** — a multi-school academic results management platform.

## Current foundation (v0.1.0)
- Independent Node.js/Express application; no dependency on the Korecome production service.
- School registration with unique school slug and pending platform-owner approval.
- School administrator account created in pending state; approval activates the account.
- Email/password authentication using bcrypt and signed, expiring JWTs.
- Platform-owner-only school listing and approval endpoints.
- Dedicated tenant-aware schema for schools, users, subscriptions, sessions, classes, subjects, students, teacher assignments, results and audit logs.
- Subscription status is separate from school approval. Expiry must never delete school records.
- Helmet, restricted CORS, JSON size limit and API rate limiting.

## Setup
1. Create a new, dedicated MySQL-compatible database for SCOLIVRA. Do not reuse the Korecome database or credentials.
2. Copy .env.example to .env and set database connection values plus a random JWT_SECRET of at least 32 characters.
3. Install dependencies with npm install.
4. Run database/schema.sql once against the new SCOLIVRA database.
5. Create the first platform-owner account using the secure bootstrap procedure (to be added before production use). Do not expose credentials in source control.
6. Start locally with npm run dev; check /api/health.

## API routes currently present
- POST /api/platform/register — submit a school registration.
- POST /api/platform/login — authenticate an active account.
- GET /api/platform/me — return the authenticated account.
- GET /api/platform/owner/schools — platform-owner school listing.
- PATCH /api/platform/owner/schools/:id/approve — approve a pending school and activate its school-admin account.\n\n### School workspace (`/api/school`, authenticated + approved + active subscription)\n- GET/POST `/sessions`; PATCH `/sessions/:id/activate` (school admin writes).\n- GET/POST `/classes` and `/subjects` (school admin writes).\n- GET/POST `/students` (school admin writes; class ownership validated).\n- GET/POST `/teachers` (school admin only; teacher passwords hashed).\n- GET/POST `/assignments` (school admin creates assignments; teacher/class/subject ownership validated).\n- GET `/my-assignments` (teacher's own assignments).\n\nAuthentication now reloads the account, school approval and subscription dates from the database on every request. School workspace requests are denied when the subscription is not active or has expired; no records are deleted.


### Platform owner subscription controls
- GET `/api/platform/owner/subscriptions` lists subscription history.
- POST `/api/platform/owner/schools/:id/subscriptions/activate` activates or renews an approved school for four months (termly) or twelve months (annual). `amountMinor` is stored in minor currency units (kobo). No payment gateway is connected; activation is manual after independent payment verification.
- PATCH `/api/platform/owner/schools/:id/suspend` suspends access without deleting records.

### Dashboard
- `/dashboard.html` routes platform owners to school/subscription administration and school users to their role-limited workspace. Login redirects to the dashboard.


### Result workflow (/api/school, active approved school subscription)
- Teachers: GET /results (own records), POST /results (save draft or submit with submit: true).
- Teacher result entry requires a matching teacher/class/subject assignment and a student in that assigned class.
- School administrators: GET /results (school records), PATCH /results/:id/approve (submitted to approved), PATCH /results/:id/publish (approved to published).
- Scores are validated between 0 and 100; CA + exam cannot exceed 100. Submitted records cannot be overwritten through the teacher endpoint.
- Results are unique per school, student, subject, session and term.

## Current development boundary
The result API is implemented, but a complete browser dashboard, printable result sheets, parent PIN delivery, bulk import, audit-event coverage and automated integration tests are still pending. Review all routes and run tests against a disposable SCOLIVRA database before accepting production traffic.

## Important implementation status
This is the initial platform foundation, not a production-ready result portal. Student/result CRUD, tenant-scoped service layer, platform-owner bootstrap, subscription payment/renewal, role dashboards, audit-event writing, automated tests, migrations and deployment configuration remain to be implemented and reviewed. No real school data is included. Do not deploy with real users or accept payments until those stages are complete.

## Tenant isolation rule
Every school-owned record carries a school_id. All future data queries and mutations must derive that identifier from the verified session, never trust a client-supplied school ID, and verify that related records belong to the same school. Database constraints are additional safeguards, not a replacement for application authorization.

## Data safety
Never run this schema against the live Korecome database. SCOLIVRA must use its own database, credentials and deployment environment. Subscription expiry must disable operations without deleting historical student or result records.
