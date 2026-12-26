# Verification results

## Full review, 26 December 2026

npm test: 128 tests, 128 passed, on Node.js and a separate PostgreSQL test database. New tests cover Asia/Dhaka dates, finished time slots, camps with attendance, list order, unusual text and dates, district and phone formats, the district migration, contact privacy before verification, the daily acceptance limit, the verification queue, released commitments, deactivated accounts and password changes.

Browser checks on a copy of the site with its own database: registration, login, wrong and unreachable login, and every dashboard section for the four roles. All public pages at 1280, 768, 390 and 320 pixels, and all dashboard sections and their dialogs at 1280 and 390 pixels, were checked for text contrast, control size, labels, headings and sideways scrolling.

## First delivery

Executed on 27 November 2026 using Node.js 24.13.0 and PostgreSQL 18.1 on Windows.

## Automated tests

Command: npm test

- Tests: 101
- Passed: 101
- Failed: 0
- Skipped: 0
- Duration of final run: approximately 3.7 seconds
- Separate PostgreSQL test database: blood_network_test
- All 22 JavaScript source/test files passed node --check before formatting; Prettier also parsed/formatted all JavaScript files successfully.

The first run exposed a monthly SQL alias issue. The query was corrected and the full suite rerun successfully. Tests were actually executed against PostgreSQL, not simulated or replaced by mocks.

Coverage includes all 64 RBC group combinations; never/30/119/120/150-day eligibility; all recipient groups via SQL matching; wrong district/unavailable/ineligible/inactive filtering; authentication and role/ownership checks; request CRUD; duplicate response prevention; concurrent confirmation; last donation updates and completed request progress; verification/rejection/history; camp slots/overlap/capacity; simultaneous booking; cancellation; attendance without donation; actual camp donation recording; account status; report count reconciliation; password/logout token revocation; SQL injection search and invalid pagination.

## Browser checks actually performed

- Public landing and login pages loaded from the running Express server.
- Requester login showed live PostgreSQL statistics and request lists.
- Request details showed actual matching donors, responses and verification history.
- A synthetic seed donation was confirmed through the requester UI.
- Request fulfillment changed from 0/2 to 1/2 bags and status to in_progress.
- Donor login then showed the recorded donation, last donation date, zero matching requests and a 120-day wait.
- Donor donation history showed the confirmed request donation.

The synthetic local seed data has consequently been changed by this browser demonstration. A new database and seed start with the original demo records. Browser checks are manual automation of these paths; the project does not claim exhaustive automated responsive/browser coverage.

## Execution limitations

The user-requested D:\UIU\13th semester\Web Programming\project folder was readable, but this session denied writes there. Source was built in the writable workspace and packaged for extraction into that folder. No files were written to the requested target directory. Local verification used an isolated loopback PostgreSQL development instance on port 55432, separate from the existing service; the distributed .env.example documents normal PostgreSQL setup on port 5432. Runtime dependencies and database files are not included in the source archive.

## Local release audit

- 105 automated tests passed on PostgreSQL. Four regressions cover cookie persistence and revocation, cross-origin write rejection, access to request details and contact numbers, duplicate camp reservations and malformed JSON.
- Verified the donor, requester, organizer and admin browser session endpoints and dashboard APIs on port 3000. All seven HTML pages and 23 linked local routes or resources returned HTTP 200.
- Verified production settings return a Secure, HttpOnly, SameSite=Strict session cookie and HSTS. The production dependency audit reported zero known vulnerabilities.
- The browser connection was unavailable, so rendered desktop and mobile layouts, animations and browser interaction remain unverified. The production header check ran locally.

## Navigation and illustration update

108 automated tests passed. Coverage includes six short page addresses and their /pages equivalents, query preservation, linked assets, homepage fragments, and recovery from missing pages.

Live DOM interaction checks used the app on port 3000 and its PostgreSQL database. All 22 dashboard sections across four roles loaded. Direct profile navigation, browser history, mobile menu selection, all eight blood-group registration links, five pause/resume controls, twelve calendar positions and reduced motion passed. Pixel-level rendering and physical-device behavior remain unverified.
