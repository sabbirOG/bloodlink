# REST API documentation

Base URL: http://localhost:3000/api . Send Content-Type: application/json. Protected routes require Authorization: Bearer YOUR_TOKEN. Tokens expire in two hours.

Single responses: {"data":{...}}. Paginated lists: {"data":[...],"pagination":{"page":1,"limit":20,"total":0,"pages":0}}. Aggregation reports use data arrays. Errors: {"error":{"message":"...","details":[{"field":"...","message":"..."}]}}; details are returned for validation errors.

HTTP statuses: 200 success, 201 created, 400 validation, 401 invalid/revoked/inactive session, 403 role/ownership, 404 missing, 409 duplicate/conflicting state, 429 authentication rate limit, 500 sanitized server error.

## Endpoint inventory

| Method | Endpoint |
| --- | --- |
| GET | /api/health |
| POST | /api/auth/register |
| POST | /api/auth/login |
| POST | /api/auth/session |
| POST | /api/auth/logout |
| GET | /api/auth/me |
| GET | /api/users/me |
| PUT | /api/users/me |
| PUT | /api/users/me/password |
| GET | /api/donors |
| GET | /api/donors/me |
| PUT | /api/donors/me/availability |
| GET | /api/donors/me/matching-requests |
| GET | /api/donors/me/donations |
| GET | /api/donors/me/responses |
| POST | /api/requests |
| GET | /api/requests |
| GET | /api/requests/:id/my-response |
| GET | /api/requests/:id |
| PUT | /api/requests/:id |
| DELETE | /api/requests/:id |
| PATCH | /api/requests/:id/close |
| GET | /api/requests/:id/matching-donors |
| POST | /api/requests/:id/responses |
| GET | /api/requests/:id/responses |
| PATCH | /api/responses/:id/accept |
| PATCH | /api/responses/:id/decline |
| PATCH | /api/responses/:id/cancel |
| PATCH | /api/responses/:id/confirm-donation |
| GET | /api/requests/:id/verifications |
| POST | /api/camps |
| GET | /api/camps |
| GET | /api/camps/:id |
| PUT | /api/camps/:id |
| PATCH | /api/camps/:id/cancel |
| PATCH | /api/camps/:id/complete |
| POST | /api/camps/:id/slots |
| GET | /api/camps/:id/slots |
| GET | /api/camps/:id/bookings |
| POST | /api/slots/:id/bookings |
| GET | /api/bookings/me |
| DELETE | /api/bookings/:id |
| PATCH | /api/bookings/:id/record-donation |
| GET | /api/dashboard |
| GET | /api/admin/dashboard |
| GET | /api/admin/overview |
| GET | /api/admin/users |
| POST | /api/admin/users |
| GET | /api/admin/users/:id |
| PUT | /api/admin/users/:id/password |
| PUT | /api/admin/users/:id/donor |
| PATCH | /api/admin/users/:id/status |
| PUT | /api/admin/users/:id |
| GET | /api/admin/requests |
| PATCH | /api/admin/requests/:id/verify |
| PATCH | /api/admin/requests/:id/reject |
| GET | /api/admin/reports/districts |
| GET | /api/admin/reports/blood-groups |
| GET | /api/admin/reports/monthly |
| GET | /api/admin/reports/donations |
| GET | /api/admin/camps |

## Bodies and examples

Only listed body fields are accepted. Unknown fields, including roles/ownership/eligibility/progress overrides, are rejected. Use the Postman collection for copyable requests. Dates below are examples; use appropriate current dates.

### POST /api/auth/register

```json
{
  "name": "Demo Donor",
  "email": "new@example.test",
  "password": "{{password}}",
  "role": "donor",
  "phone": "01712345678",
  "district": "Dhaka",
  "blood_group": "O-",
  "last_donation_date": null
}
```

### POST /api/auth/login

```json
{
  "email": "{{email}}",
  "password": "{{password}}"
}
```

### PUT /api/users/me

```json
{
  "name": "Updated Name",
  "phone": "01712345678",
  "district": "Dhaka"
}
```

### PUT /api/users/me/password

```json
{
  "current_password": "{{password}}",
  "new_password": "ReplaceWithNewPassword2026!"
}
```

### PUT /api/donors/me/availability

```json
{
  "available": true
}
```

### POST /api/requests

```json
{
  "patient_name": "Demo Patient",
  "blood_group": "A+",
  "bags": 2,
  "hospital_name": "City Hospital",
  "hospital_address": "Badda, Dhaka",
  "district": "Dhaka",
  "required_date": "2030-06-20",
  "contact_phone": "01812345678",
  "description": "Development demo",
  "urgency": "urgent"
}
```

### POST /api/requests/:id/responses

```json
{
  "status": "accepted"
}
```

### PATCH /api/responses/:id/confirm-donation

```json
{
  "donation_date": "2026-11-27"
}
```

### POST /api/camps

```json
{
  "name": "Community Blood Drive",
  "description": "Screening on site.",
  "venue": "UIU Campus",
  "district": "Dhaka",
  "date": "2030-06-21",
  "start_time": "09:00",
  "end_time": "16:00"
}
```

### POST /api/camps/:id/slots

```json
{
  "start_time": "09:00",
  "end_time": "10:00",
  "capacity": 5
}
```

### PATCH /api/bookings/:id/record-donation

```json
{
  "attended": true,
  "donated": false
}
```

### PATCH /api/admin/users/:id/status

```json
{
  "is_active": false
}
```

### PUT /api/admin/users/:id

```json
{
  "name": "Updated User",
  "phone": "01712345678",
  "district": "Dhaka"
}
```

### PATCH /api/admin/requests/:id/reject

```json
{
  "reason": "Hospital details could not be verified."
}
```

### PUT /api/requests/:id

```json
{
  "patient_name": "Demo Patient",
  "blood_group": "A+",
  "bags": 2,
  "hospital_name": "City Hospital",
  "hospital_address": "Badda, Dhaka",
  "district": "Dhaka",
  "required_date": "2030-06-20",
  "contact_phone": "01812345678",
  "description": "Development demo",
  "urgency": "urgent"
}
```

### PUT /api/camps/:id

```json
{
  "name": "Community Blood Drive",
  "description": "Screening on site.",
  "venue": "UIU Campus",
  "district": "Dhaka",
  "date": "2030-06-21",
  "start_time": "09:00",
  "end_time": "16:00"
}
```


## Authentication and profile rules

Registration roles are donor, requester and organizer only. Donors require blood_group; last_donation_date is optional/null or a nonfuture ISO date. Other roles omit donor fields. Passwords require 10-72 UTF-8 bytes. Names are trimmed. A district must be one of the 64 districts of Bangladesh; other spellings such as Chittagong are saved under the official name. Phone numbers must be Bangladeshi and are saved as digits, for example 01712345678. Admin creation uses the environment-backed seed only.

Login returns data.user and data.token. The current-user endpoints return public profile data; donors also receive derived eligible, next_eligible_date, days_remaining and message. Logout revokes every session for the account. Profile PUT accepts name, phone, district only. Password PUT revokes sessions. Arbitrary last-donation dates, blood groups, roles or active flags cannot be changed through self-service profile editing.

## Roles and resource ownership

- Request creation: requester only. Edit/close/delete: owner requester or admin. List and detail access follow the role and response rules below. Matching donors, all responses and verification history: owner requester/admin only. /my-response returns just the logged-in donor's response or null.
- Donor responses, acceptance/decline/cancellation, availability and personal history: donor only. Response mutations check the donor owns that response.
- Camp creation: organizer only. Edit/cancel/complete/slot creation/bookings/attendance: owning organizer/admin. Camp list/details/slots: authenticated users.
- Booking create/cancel and personal booking history: donor only; cancellation requires donor ownership.
- No login: GET /public/camps, /public/requests and /public/compatibility. Requests are listed only after verification and show blood group, bags needed, district, urgency and date, never patient, hospital or contact details.
- All /admin endpoints and full /donors directory: admin only. /dashboard returns role-specific SQL statistics.
- Admin status changes revoke tokens on both activation and deactivation. Deactivating a donor cancels their open responses and upcoming bookings. Admins cannot deactivate themselves or other admins through this API. Admin profile editing cannot modify roles or passwords.
- POST /admin/users takes the registration body and cannot create admins. PUT /admin/users/:id/password takes new_password and revokes the user's sessions. PUT /admin/users/:id/donor takes blood_group, last_donation_date (or null) and available; the date cannot be earlier than the donor's latest confirmed donation (409). Other admin accounts cannot be changed through these routes.

## Request workflow rules

Urgency normal/urgent/critical; required bags 1-100; blood groups A+, A-, B+, B-, AB+, AB-, O+, O-. Required date must be between today and one year ahead for create/edit. An account can hold at most 50 open requests (409). Matching excludes final/expired requests, incompatible groups, different districts, inactive/unavailable/ineligible donors, requests of deactivated accounts and requests whose response the donor cancelled. Donor names are null for the requester until an admin has verified the request. Matching is server-side preliminary red-cell compatibility.

Statuses: pending, verified, in_progress, completed, closed, rejected. Verification is separately pending/verified/rejected with append-only admin/time/reason history. Editing before any responses resets current verification, retaining historical decisions. Requests with responses cannot be edited. Delete is allowed only for untouched pending requests; records with history must be closed instead.

Response creation permits pending, accepted or declined. UNIQUE(request_id,donor_id) prevents duplicates. Declined/pending responses can be accepted after eligibility/matching is rechecked. A cancelled/confirmed response cannot be changed. A donor can accept at most five requests in 24 hours (409). Final requests do not accept new responses.

Only an accepted response on an open request can be confirmed by the request owner/admin, and the owner can confirm only after an admin has verified the request. Each confirmation is one actual bag. Donation date must be nonfuture, on/after request creation and eligible relative to the donor's last donation. One transaction inserts donation history, marks response confirmed, updates donor date and increments progress; the last bag completes the request. Duplicate confirmation returns 409. Afterwards the donor's other open responses, and bookings before the next eligible date, are cancelled.

## Camp workflow rules

Times use HH:MM. Camp end must exceed start. Slots have capacity 1-1000 and must fit inside camp hours without overlap. Schedule/district become locked after slots exist; camp name, venue and description can be edited. Lists/details expose organizer contact. status=upcoming excludes past calendar dates.

Only active, available, currently eligible donors can book. Transactions lock camp/slot/donor and count noncancelled bookings before insertion. Duplicate or full bookings return 409. Cancelled bookings can be reactivated if capacity permits. Cancelled/completed/past-date camps cannot accept bookings. A slot that has already ended today cannot be booked (409). Cancellation is allowed through the camp calendar date. A camp date can be at most one year ahead, and an organizer can hold at most 20 upcoming camps. Camps of a deactivated organizer are visible to admins only.

Attendance requires owning organizer/admin on/after camp date and before finalizing the camp. Attendance alone creates no donation. Actual donation requires attended=true, donated=true and donation_date equal to the camp date. It rechecks the donor's gap and inserts a uniquely source-linked record atomically with the donor date. Duplicate recording returns 409. Cancel camp propagates to still-booked visits; a camp that donors have already attended can only be completed (409). Complete camp explicitly after attendance/donation recording.

## Verification and reports

Verify accepts an optional body with seen, the updated_at value of the request the admin was reading; if the request has changed since, it returns 409. Reject requires reason (5-2000 characters). Both store admin identity/time. Final requests cannot be reverified/rejected. Report counts are calculated with PostgreSQL aggregations. District/blood-group reports show donor, active eligible, active available, request and actual donation counts. Eligibility and availability counts are separate. Monthly statistics cover the last twelve months (Asia/Dhaka) using request creation dates, actual donation dates and scheduled camp dates.

## Pagination and filters

page defaults to 1, limit to 20 (maximum 100). Every path id must be a UUID. Request lists: q, district, blood_group, status, urgency, scope, verification, mine=true. verification=pending lists open requests no admin has checked. Camps: q, district, date, status, scope, mine=true. scope=open means unfinished with a date from today; scope=overdue means unfinished with a past date. Admin users: q, role, active. Donor directory also: q, eligible, available. Donor directory and donation lists: district, blood_group. Donor matching requests: q. Matching donor/response/booking lists support page/limit.

Strict Zod schemas, SQL parameterization, role/ownership checks and safe error handling apply on the backend. JSON is capped at 32 KiB. Failed logins, registrations and password changes are rate-limited. CORS is not authentication. API documentation describes implemented behavior; see README for deployment and clinical limitations.

## Browser session and request privacy

POST /api/auth/session takes the same credentials as POST /api/auth/login and returns the user with an HttpOnly cookie. Browser mutations require the configured same-origin context. Logout and password changes clear the cookie and revoke previously issued sessions. The bearer login endpoint returns a token for API clients.

Requesters can list and read their own requests. Admins can read all requests. Eligible matching donors and donors with an existing response can read a limited summary. The patient name and free-text notes are private to the requester and admins. A donor gets the contact number after accepting an open request. A requester sees a donor phone number on an accepted response while the verified request is open.

A donor can hold one active booking per camp. Cancelling a booking allows the donor to pick another available slot.
