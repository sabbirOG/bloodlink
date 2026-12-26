# Database design

Nine normalized domain tables use generated UUID primary keys, foreign keys, database checks, timestamps and indexes. schema_migrations tracks applied SQL files separately. PostgreSQL owns persistence; no business records are stored in browser storage.

| Table | Relationships and purpose |
| --- | --- |
| users | Shared identity, contact, role, active flag, bcrypt hash and session token version |
| donor_profiles | One-to-one users extension; blood group, last donation date and independent availability |
| blood_requests | Many requests per requester; patient/hospital details, required bags, fulfilled bags, progress and current verification state |
| donation_responses | Many responses per request, each linked to a donor; UNIQUE(request_id, donor_id) |
| blood_camps | Many camps per organizer; event schedule and status |
| camp_slots | Many nonoverlapping time windows per camp, each with a positive capacity |
| camp_bookings | Donor booking for a slot; UNIQUE(slot_id, donor_id); attendance stored separately from actual donation |
| donation_records | Permanent one-bag actual donation; exactly one response_id or booking_id, unique at source and per donor/date |
| request_verifications | Append-only verification decisions, responsible admin, timestamp and rejection reason |

## Constraints

Foreign keys preserve referential integrity. Deleting a request would cascade its response and verification children, but the service permits deletion only for a pending request without either history; donation_records uses restricting source foreign keys, so actual donation history cannot disappear. Accounts are deactivated rather than deleted. Blood groups and all statuses have CHECK constraints. Required bags range from 1 to 100; fulfilled bags must be between zero and the required count. Every donation record is exactly one bag.

Camp slots enforce positive capacity, unique start within the camp and end after start. Services additionally enforce camp boundaries and nonoverlap while holding the camp row lock. SQL constraints alone do not implement interval overlap or cross-table capacity. All application writes go through services and transactions.

Eligibility is **not stored**. It is calculated as last_donation_date IS NULL OR last_donation_date <= CURRENT_DATE - configured_gap. Availability and account active status are independent filters. Database sessions and application dates both use Asia/Dhaka (APP_TIME_ZONE); timestamps are stored as timestamptz.

## Transactions and locking

Request response and confirmation transactions lock the request row first. Confirmation then locks the response and donor rows. The request lock protects fulfilled_bags; the donor lock protects last_donation_date across multiple requests and camps. Source uniqueness and donor/date uniqueness provide additional duplicate guards.

Camp booking locks camp, then slot, then donor; counts all noncancelled bookings after acquiring the slot lock and inserts only below capacity. A second simultaneous booking waits and sees the committed first booking. Camp attendance uses camp/slot/booking/donor locks before recording donation and updating donor state. Both request and camp confirmations recheck the donation gap **on the actual donation date**; backdated dates cannot roll donor history backward.

Cross-module donor row locking prevents a request donation and a camp donation from both recording a donor as currently eligible. A booking is merely a scheduling record and never creates a donation automatically. A cancelled booking can be reactivated while capacity permits, reusing its unique identity.

## Indexes

Indexes cover lowercased district/role, request matching by district/group/status/date, donor responses, camp date/status, donor bookings, slot camp, verification request and donation date. UUID primary keys and unique constraints add their own indexes. PostgreSQL reporting uses grouped CTEs rather than joining raw one-to-many records together, preventing accidental multiplication of counts.

## Migration

server/database/migrations/001_initial.sql creates the schema in one transaction. A transaction-scoped advisory lock serializes migrations. A committed schema_migrations row prevents applying the same file twice. 002_district_names.sql gives every stored district its official spelling. To evolve the application, add a new numbered migration; do not edit an applied migration in a deployed environment.
