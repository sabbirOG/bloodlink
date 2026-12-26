# Blood Donation and Emergency Request Network

BloodLink is a complete university Web Programming application connecting donors, requesters (patients/hospitals), camp organizers and administrators. It uses HTML, CSS, vanilla JavaScript and Fetch on the frontend; CommonJS Node.js/Express on the backend; and PostgreSQL through pg. There is no frontend framework, ORM, or mock backend.

## Problem and objectives

Blood donation coordination is often fragmented across calls and social posts. This project brings preliminary local matching, urgent request verification, donor responses, confirmed donations and camp scheduling into a single auditable workflow. Objectives are to make compatible local donors easier to find, distinguish willingness from medical eligibility, prevent capacity races and duplicate donation counting, and provide SQL-based reports.

## Features

- Without an account: upcoming camps, verified blood requests (no private details) and a blood group compatibility checker.
- Four roles: donor, requester, camp organizer and admin. Public registration cannot create an admin.
- bcrypt passwords, two-hour JWT sessions, role and ownership authorization, session revocation on logout/password changes/deactivation.
- Dynamic configurable donation interval (120 days by default); independent availability switch.
- Request CRUD with history-preserving deletion/edit restrictions; urgency, status, separate verification state and immutable verification history.
- ABO/Rh preliminary red-cell matching, active accounts, availability, donation interval and same-district filtering.
- Donor responses, requester confirmation, source-linked permanent donation records and atomic fulfillment updates.
- Camp creation, nonoverlapping slots, capacity-safe bookings/cancellation, attendance and actual donation recording.
- Admin panel with an attention overview, verification queue, charts, account creation, password resets, donor record corrections, activation, filters, and district, blood-group and monthly SQL reports with CSV download.
- Responsive public pages and role dashboards with loading, empty, validation, success and error states.

## Requirements

Install Node.js 22 or later (tested on Node 24), npm, PostgreSQL 14+ (tested on PostgreSQL 18), and Git. Postman and VS Code are optional development tools. PostgreSQL must be running. This project does not modify an existing PostgreSQL installation or guess its password.

## Local installation (Windows PowerShell)

Extract the project into your chosen folder, for example:

    D:\UIU\13th semester\Web Programming\project\blood-donation-network

Open a terminal in that folder, then run:

    npm install
    node scripts/setup-env.js

The setup command generates a random JWT secret, admin password and development demo password in .env. It never overwrites an existing .env. Edit only the database URLs and any desired settings in that file.

### PostgreSQL setup

Open SQL Shell (psql) or pgAdmin as your local PostgreSQL administrator. Supply your own administrator password. Execute these statements once, replacing the example password with your own:

    CREATE ROLE blood_app WITH LOGIN PASSWORD 'replace-with-your-local-database-password';
    CREATE DATABASE blood_network OWNER blood_app;
    CREATE DATABASE blood_network_test OWNER blood_app;

Then configure .env (URL-encode any special characters in the database password):

    DATABASE_URL=postgresql://blood_app:YOUR_PASSWORD@localhost:5432/blood_network
    TEST_DATABASE_URL=postgresql://blood_app:YOUR_PASSWORD@localhost:5432/blood_network_test

Only the dedicated test database is reset by integration tests. Its name must end with _test, and its URL must differ from DATABASE_URL. Never point tests at a valuable database.

### Migrate, seed and run

    npm run db:migrate
    npm run db:seed
    npm start

Open http://localhost:3000 . The client and API share the same Express server. For automatic restart during development use npm run dev.

The demo seed prints the generated development credentials from .env. It creates all eight blood groups, multiple districts, active/inactive users, eligible/ineligible and available/unavailable donors, urgent/normal requests, responses, upcoming/today camps, slots, bookings and a historical completed donation. Re-running migration is safe. Re-running the seed after demo accounts exist stops without changing records.

| Development account | Email | Password |
| --- | --- | --- |
| Admin | ADMIN_EMAIL in .env (default admin@example.test) | ADMIN_PASSWORD in .env |
| Donor | donor@example.test | DEMO_PASSWORD in .env |
| Requester | requester@example.test | DEMO_PASSWORD in .env |
| Organizer | organizer@example.test | DEMO_PASSWORD in .env |

Additional donors: donor2@example.test through donor8@example.test, donor-chattogram@example.test and donor-inactive@example.test (inactive login deliberately fails). The same development demo password applies. These are synthetic demonstration records, not actual patients or clinical histories.

Create an admin without demo data:

    node server/database/seeds/admin.js

Admin credentials come only from environment variables; an existing account is never silently promoted or overwritten. Optional ADMIN_PHONE and ADMIN_DISTRICT customize the admin contact information. Demo seeding is disabled in production.

### Deploy to Vercel

vercel.json serves client/ as static pages and runs the Express API from api/index.js. Connect a PostgreSQL database such as Neon and set JWT_SECRET for Production. Each deployment applies new migrations before it goes live. Then create the first admin from your own computer with DATABASE_URL (the direct address, not the pooled one), ADMIN_EMAIL and ADMIN_PASSWORD set for that database:

    node server/database/seeds/admin.js

### Tests

    npm test

Node's test runner and Supertest run against a separate real PostgreSQL test database. Tests cover all 64 compatibility combinations, eligibility boundaries, authentication, roles, ownership, request editing/closing/deletion, donor responses, concurrent confirmation, concurrent booking capacity, attendance, camp donations, verification history, account status, SQL report totals, SQL injection search and session revocation. Missing TEST_DATABASE_URL is an error, not a silently skipped integration suite. See docs/TEST_RESULTS.md for actual verification from this delivery.

### Postman

Import docs/BloodLink.postman_collection.json. Set base_url to http://localhost:3000, email and password to a seeded account. Send Login to capture its token. Change accounts through Login to exercise the appropriate role. Set request_id, response_id, camp_id, slot_id, booking_id and user_id from real responses. Protected requests use the collection's Bearer token variable. Examples must be adapted to the current date.

## Demonstration walkthrough

1. Log in as requester; open an urgent request and inspect matching donors and verification history.
2. Log out; log in as a compatible donor in the same district; accept a matching open request. Availability and eligibility must both permit acceptance.
3. Log out; log in as the requester; open donor responses and confirm a donation **only as a synthetic demonstration of a donation that occurred**. The frontend will show updated fulfillment.
4. Reopen the donor account: history contains the donation, last donation date updates, and eligibility becomes false for the configured interval.
5. Log in as organizer; create a camp and multiple nonoverlapping slots. Book as an eligible donor. Organizers can record attendance and an actual donation on the camp date; attendance alone has no effect on donation history.
6. Log in as admin; verify/reject requests, deactivate a donor and inspect all reporting tabs.

Each response and camp donation represents one donor and one bag. Requests requiring multiple bags are fulfilled by multiple confirmed donor responses. Bookings do not reserve a donor's eligibility permanently: eligibility is checked again when a donation is recorded.

## Architecture and files

    client/
      index.html
      pages/                 Public pages and dashboard document
      assets/css/            Responsive design
      assets/js/app.js       Fetch client and role dashboards
      assets/js/admin.js     Admin panel screens and charts
      assets/images/         Local SVG favicon
    server/
      src/config/            Environment validation and pg pool
      src/routes/            Express routes and role guards
      src/controllers/       HTTP validation and response helpers
      src/services/          Authentication, request/camp workflows, SQL reports
      src/repositories/      Parameterized query and pagination helpers
      src/middleware/        JWT authorization and safe errors
      src/validators/        Zod schemas
      src/utils/             Eligibility and compatibility rules
      database/migrations/   Versioned SQL schema
      database/seeds/        Secure admin and development seed
      tests/                 Domain and PostgreSQL integration tests
    scripts/setup-env.js
    docs/                    API, schema, architecture, tests, acceptance and Postman
    .env.example
    package-lock.json

See docs/DATABASE_DESIGN.md, docs/API_DOCUMENTATION.md and docs/PROJECT_ARCHITECTURE.md for viva-ready explanations.

## Important behavior and security

- The browser signs in with an HttpOnly session cookie. Dashboard refresh and new tabs stay signed in for up to two hours. Logout and password changes revoke all sessions. API clients can continue to use bearer tokens.
- A pending request can be deleted only before any response or verification history. Once responses exist, edit is blocked and the requester should close it and create a corrected request. History is retained. Editing an otherwise editable verified request resets current verification to pending and retains previous verification events.
- Donor last-donation dates and blood groups cannot be arbitrarily edited through the profile API. Initial self-reported dates are accepted at registration; later dates come from confirmations. Production medical record correction requires an audited process.
- Request status, verification status, response status and availability are distinct. Final requests cannot accept responses or confirmations. Past required dates are excluded from new matching/acceptance.
- "Today", eligibility and camp times follow the calendar in Bangladesh (Asia/Dhaka) on the server, in the database and in the browser. Set APP_TIME_ZONE to use another zone. A time slot can be booked until it ends.
- Districts are saved under one of the 64 official names. Older spellings such as Chittagong or Comilla are converted, so donors and requests in the same place always match. Phone numbers must be Bangladeshi and are saved as plain digits.
- A new request shows requesters no donor names or phone numbers, and no donation can be confirmed on it, until an admin has verified it. A donor can accept at most five requests in 24 hours. An account can hold at most 50 open requests or 20 upcoming camps.
- After a confirmed donation the donor's other open responses, and bookings inside the waiting period, are cancelled. Deactivating an account does the same for a donor and hides a requester's requests and an organizer's camps.
- Inactive users cannot log in or use existing tokens. Reactivating does not restore old tokens.
- Patient names and notes are visible to the request owner and admins. Donors see contact numbers after accepting an open request. Request owners can see phone numbers on accepted responses while a verified request is open.
- For production, set NODE_ENV=production, a unique JWT_SECRET and the exact HTTPS CLIENT_ORIGIN. The app defaults to the loopback interface. Set HOST to the appropriate private interface for your proxy or hosting environment. Set TRUST_PROXY_HOPS only when the network path and trusted proxy count are known. Run migrations before serving traffic. Use a separate production database with TLS, backups and monitoring.
- Primary matching is preliminary **red-cell** compatibility, not plasma/platelet matching or a clinical decision. The supplied prompt contained an inconsistent AB− row; implementation correctly uses A−, B−, AB− and O−, excluding O+.

## Troubleshooting

- ECONNREFUSED: start PostgreSQL and verify host/port.
- Password authentication failed: use your real database username/password; URL-encode special characters.
- Database URL required: run from the project directory and create .env first.
- JWT_SECRET error: run setup-env or use a random secret of at least 32 characters.
- Permission denied for schema public: create databases owned by blood_app, or grant that role appropriate schema rights in those dedicated databases.
- The browser sign-in origin must match CLIENT_ORIGIN exactly. The local default is http://localhost:3000.
- No matches: check district, donor account status, blood group, availability, donation date and open request date/status.
- Port already in use: change PORT and CLIENT_ORIGIN together.
- Seed already exists: this is deliberate; use existing demo records or create a new dedicated development database. Do not delete valuable records to reseed.

## Git and submission

The source archive excludes .env, node_modules and database files. Keep package-lock.json for reproducible installs. Create your own GitHub repository and push only after inspecting git status and ensuring no credentials are staged. Do not publish .env, demonstration databases or private medical data.

## Restart the local demo

Double-click START_BLOODLINK.cmd (or run node scripts/start-local.js). It checks health and starts the application in the background if needed. Node.js, dependencies, .env and an accessible PostgreSQL database are required. It does not migrate or seed automatically.

For an optional locally managed PostgreSQL cluster, set LOCAL_PG_DATA to its absolute data-directory path and LOCAL_PG_BIN to its bin folder in .env. The launcher can then start that local cluster on the host/port configured in DATABASE_URL. Omit these variables for a normal PostgreSQL service or hosted database. The launcher never changes an existing database configuration.

## Local navigation

Open `http://localhost:3000/` for the homepage, `/login` to sign in, or `/dashboard` to return to your session. The short paths `/register`, `/camps`, `/about`, and `/contact` also resolve. A dashboard section link such as `/dashboard#profile` resumes after sign-in when available to that account. Browser Back and Forward navigate between dashboard sections.

The eight blood-group links on the homepage preselect the donor registration form. The hand-to-bag illustration, community, calendar, giving hands, and heart panels provide motion controls and respect the system's reduced-motion preference.
