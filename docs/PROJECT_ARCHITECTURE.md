# Project architecture

The application is a single Express service serving static HTML/CSS/JavaScript and /api endpoints. This keeps installation simple for a Web Programming course. Frontend files use relative API URLs, so the design can be replaced without changing backend business logic.

## Request path

Express middleware -> JWT database-backed authentication -> role guard -> controller input parsing -> service authorization/business rules -> repository helpers -> parameterized PostgreSQL query -> consistent JSON.

Routes define HTTP endpoints and role permissions. Controller helpers parse request bodies, UUIDs, filters and pagination with Zod and handle responses. Services handle ownership, workflow transitions and transaction boundaries. Repository helpers are the sole reusable SQL execution/pagination layer; readable domain-specific SQL remains beside the service rules it implements. No ORM hides the database operations. Report services intentionally use SQL aggregation.

## Main modules

- auth.js: registration, bcrypt login, JWT issuance, current profile, profile edits, password changes and revocation.
- requests.js: request state, compatibility, donor matching, responses, transactional confirmations and verification history.
- camps.js: events, nonoverlapping slots, transaction-safe bookings, cancellation, attendance and actual donations.
- reports.js: system statistics, filtered administration lists, district/blood-group CTE aggregation and 12-month activity.
- commitments.js: frees a donor's other responses and bookings after a donation or deactivation.
- utils/domain.js: independently testable compatibility and donation eligibility rules, and the application calendar.
- utils/districts.js: the 64 districts and their alternative spellings.

## State decisions

Progress statuses: pending, verified, in_progress, completed, closed, rejected. Verification status is independently pending/verified/rejected, with separate append-only decision history. A fulfilled request remains verified even when its progress changes to completed. Editing before any responses resets current verification and keeps old verification records.

Response enum supports pending, accepted, declined, cancelled, donated, confirmed. This implementation confirms actual request donations directly from accepted to confirmed in one atomic operation. donated is reserved in the schema for future donor self-reporting; self-reporting does not authorize confirmation. Donor acceptance can be withdrawn before finalization. Cancelled responses remain for history and cannot be reopened; declined responses can be accepted after matching is rechecked.

Bookings transition booked -> cancelled/attended/donated. Attendance can be recorded without a donation; actual donation requires attendance and a valid actual donation date equal to the camp date. Organizers close completed camps explicitly after finishing records.

## Security rationale

Every protected API checks a verified JWT and looks up the active database user. JWT claims do not supply trusted roles; the database user supplies the current role. token_version revokes all outstanding sessions on logout, password change and status change. The browser receives the token through an HttpOnly session cookie. A same-origin check protects cookie-authenticated writes. API clients can use a bearer token.

Strict body schemas reject mass assignment, e.g. role, requester_id, eligibility, confirmed_by or fulfilled_bags supplied by the browser. Password hashes never appear in returned user JSON. SQL parameters protect user values, while any dynamic SQL identifiers are fixed application-controlled alternatives. Helmet and same-origin defaults complement escaped UI rendering. API errors hide raw database errors and secrets.

Login/registration rate limiting uses an in-memory store suitable for one process. Production multi-instance deployments need a shared limiter store. CORS restricts browser origin; it is not authentication. Deployment requires HTTPS and verified database TLS where applicable. Backups and real privacy/medical governance remain deployment responsibilities.

## Interface design

Public landing, about, contact, login, registration and camp entry pages use a consistent red/white medical-community design. Role dashboards share forms, cards, table patterns, modal details, pagination, filters, notifications, loading, validation and empty states. Medical disclaimers appear beside donor eligibility and matching workflows. Visitors can browse camps and verified requests; booking and responding need an account.

## Viva discussion points

Explain why eligibility is derived, why availability is separate, why a booking is not a donation, how row locks prevent overbooking/double counting, why verification history needs its own table, why JWT verification alone is insufficient after deactivation, and how SQL reports avoid count multiplication.
