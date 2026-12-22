# SCOLIVRA

**Simplifying Academic Excellence** — a multi-school, results-first academic management platform.

## Implemented foundation

- Independent Node.js/Express application with a dedicated MySQL-compatible database.
- School registration with unique tenant slug and platform-owner approval.
- bcrypt password hashing and expiring JWT authentication.
- Platform-owner school approval, subscription history, manual subscription activation/renewal and suspension.
- School-scoped sessions, classes, subjects, students, teacher accounts and teacher assignments.
- Teacher result drafts and submissions; school-admin approval and publication.
- Score validation, assignment checks, school ownership checks and role restrictions.
- Dashboard entry point at `/dashboard.html`, with role-aware platform-owner, school-admin and teacher views.
- School- and platform-level audit history for sensitive administrative and academic mutations.\n- Node's built-in test runner and baseline static security/tenant-isolation checks.

## Local setup

1. Create a **new, dedicated** MySQL-compatible database for SCOLIVRA. Never reuse Korecome's production database or credentials.
2. Copy `.env.example` to `.env` and configure database connection values and a random `JWT_SECRET` of at least 32 characters.
3. Run `npm install`.
4. Run `database/schema.sql` once against the dedicated SCOLIVRA database.
5. Create the first platform-owner account using `npm run create-platform-owner`. Set `OWNER_NAME`, `OWNER_EMAIL` and `OWNER_PASSWORD` securely in the environment; never commit these values.
6. Start with `npm run dev` and check `/api/health`.
7. Run baseline checks with `npm test`.

## Platform-owner API

- `POST /api/platform/register` — register a school and pending school-admin account.
- `POST /api/platform/login` — authenticate an active account.
- `GET /api/platform/me` — authenticated account details.
- `GET /api/platform/owner/schools` — list schools.
- `PATCH /api/platform/owner/schools/:id/approve` — approve a pending school.
- `GET /api/platform/owner/subscriptions` — subscription history.
- `POST /api/platform/owner/schools/:id/subscriptions/activate` — manually activate or renew an approved school. Billing cycles are four months (termly) or twelve months (annual). Amounts are stored as minor currency units (kobo). Verify payment independently before activation; no payment gateway is connected.
- `PATCH /api/platform/owner/schools/:id/suspend` — suspend access without deleting records.\n- `GET /api/platform/owner/audit` — platform-owner audit history.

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
