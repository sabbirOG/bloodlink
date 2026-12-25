# Acceptance checklist

| Faculty module | Implemented features | Verification |
| --- | --- | --- |
| Registration/login | Three public roles, seeded admin, JWT, bcrypt, profile/password/status | PostgreSQL integration tests for registration/login/escalation/ownership/session revocation |
| Donor eligibility | Dynamic configurable interval and independent availability | Never/30/119/120/150-day unit tests; database boundary tests; donor UI |
| Blood requests | Create/edit/close/restricted delete, urgency and separate verification | API validation/ownership tests; requester list/details browser check |
| Matching | All ABO/Rh groups, district, account/availability/eligibility/status/date filters | 64 compatibility tests; database matching for all recipient groups |
| Donation workflow | Response, owner confirmation, source record, donor date and request progress | Concurrent duplicate confirmation test; browser progress/history/eligibility verification |
| Camps | Camp/slots, capacity-safe booking, cancellation, attendance and actual donation | Ownership/overlap/capacity/concurrent booking/attendance/history tests |
| Admin/reports | Users/status, verify/reject/history, donors/donations/camps and SQL reports | Activation and report aggregate consistency tests |

All seven modules use PostgreSQL persistence and real frontend APIs. Browser testing covers the requester confirmation and resulting donor history/eligibility, rather than claiming an exhaustive browser test suite. Calendar-day booking cutoffs, memory-only sessions and protected post-registration donor dates are documented in README. Actual clinical screening/crossmatching remains outside this coordination application.
