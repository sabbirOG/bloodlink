const express = require("express"),
  { rateLimit } = require("express-rate-limit");
const { auth, roles } = require("../middleware/auth");
const { requireBrowserOrigin, setSession, clearSession } = require("../middleware/session");
const {
  handle: H,
  body: B,
  id: I,
  paging: P,
  filters: F,
} = require("../controllers");
const V = require("../validators"),
  R = require("../repositories");
const A = require("../services/auth"),
  Q = require("../services/requests"),
  C = require("../services/camps"),
  T = require("../services/reports"),
  M = require("../services/admin"),
  W = require("../services/public");
const { transaction } = require("../config/db");
const { fail, eligibility } = require("../utils/domain"),
  env = require("../config/env");
const router = express.Router();
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: { message: "Too many authentication attempts. Try again later." },
  },
});
router.post(
  "/auth/register",
  authLimit,
  H((req) => A.register(B(V.register, req)), 201),
);
router.post(
  "/auth/login",
  authLimit,
  H((req) => A.login(B(V.login, req))),
);
router.post(
  "/auth/session",
  requireBrowserOrigin,
  authLimit,
  async (req, res) => {
    const { user, token } = await A.login(B(V.login, req));
    setSession(res, token);
    res.json({ data: { user } });
  },
);
// Readable without an account.
router.get(
  "/public/camps",
  H((req) => W.camps(F(req), P(req))),
);
router.get(
  "/public/requests",
  H((req) => W.requests(F(req), P(req))),
);
router.get(
  "/public/compatibility",
  H(() => W.compatibility()),
);
router.use(auth);
router.post(
  "/auth/logout",
  async (req, res) => {
    const result = await A.logout(req.user);
    clearSession(res);
    res.json({ data: result });
  },
);
router.get(
  "/auth/me",
  H((req) => A.me(req.user)),
);
router.get(
  "/users/me",
  H((req) => A.me(req.user)),
);
router.put(
  "/users/me",
  H((req) => A.profile(req.user, B(V.profile, req))),
);
router.put(
  "/users/me/password",
  async (req, res) => {
    const result = await A.password(req.user, B(V.changePassword, req));
    clearSession(res);
    res.json({ data: result });
  },
);
router.get(
  "/donors",
  roles("admin"),
  H((req) => {
    const f = F(req);
    let p = [env.gap],
      c = ["true"];
    if (f.district) {
      p.push(f.district);
      c.push("lower(u.district)=lower($" + p.length + ")");
    }
    if (f.blood_group) {
      p.push(f.blood_group);
      c.push("d.blood_group=$" + p.length);
    }
    if (f.q) {
      p.push("%" + f.q + "%");
      c.push("(u.name||' '||u.email||' '||u.phone) ILIKE $" + p.length);
    }
    if (f.available) c.push(f.available === "true" ? "d.available" : "NOT d.available");
    if (f.eligible)
      c.push(
        (f.eligible === "true" ? "" : "NOT ") +
          "(d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$1::int)",
      );
    return R.page(
      "SELECT u.id,u.name,u.phone,u.district,u.is_active,d.blood_group,d.available,d.last_donation_date,(d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$1::int) eligible FROM users u JOIN donor_profiles d ON d.user_id=u.id WHERE " +
        c.join(" AND ") +
        " ORDER BY u.name",
      p,
      P(req),
    );
  }),
);
router.get(
  "/donors/me",
  roles("donor"),
  H((req) => A.me(req.user)),
);
router.put(
  "/donors/me/availability",
  roles("donor"),
  H(async (req) => {
    const { available } = B(
      V.z.object({ available: V.z.boolean() }).strict(),
      req,
    );
    return R.one(
      "UPDATE donor_profiles SET available=$2,updated_at=now() WHERE user_id=$1 RETURNING available",
      [req.user.id, available],
    );
  }),
);
router.get(
  "/donors/me/matching-requests",
  roles("donor"),
  H((req) => Q.matchingRequests(req.user, F(req), P(req))),
);
router.get(
  "/donors/me/donations",
  roles("donor"),
  H((req) => T.donations(F(req), P(req), req.user.id)),
);
router.get(
  "/donors/me/responses",
  roles("donor"),
  H((req) =>
    R.page(
      "SELECT s.*,r.hospital_name,r.blood_group,r.district,r.required_date,r.status AS request_status FROM donation_responses s JOIN blood_requests r ON r.id=s.request_id WHERE s.donor_id=$1 ORDER BY s.created_at DESC",
      [req.user.id],
      P(req),
    ),
  ),
);
router.post(
  "/requests",
  roles("requester"),
  H((req) => Q.create(req.user, B(V.request, req)), 201),
);
router.get(
  "/requests",
  roles("requester", "admin"),
  H((req) => Q.list(req.user, F(req), P(req))),
);
router.get(
  "/requests/:id/my-response",
  roles("donor"),
  H(async (req) => {
    const id = I(req);
    await Q.view(req.user, id);
    return (
      (await R.one(
        "SELECT * FROM donation_responses WHERE request_id=$1 AND donor_id=$2",
        [id, req.user.id],
      )) || null
    );
  }),
);
router.get(
  "/requests/:id",
  H((req) => Q.view(req.user, I(req))),
);
router.put(
  "/requests/:id",
  roles("requester", "admin"),
  H((req) => Q.edit(req.user, I(req), B(V.request, req))),
);
router.delete(
  "/requests/:id",
  roles("requester", "admin"),
  H((req) => Q.remove(req.user, I(req))),
);
router.patch(
  "/requests/:id/close",
  roles("requester", "admin"),
  H((req) => Q.close(req.user, I(req))),
);
router.get(
  "/requests/:id/matching-donors",
  roles("requester", "admin"),
  H((req) => Q.matchingDonors(req.user, I(req), P(req))),
);
router.post(
  "/requests/:id/responses",
  roles("donor"),
  H((req) => Q.respond(req.user, I(req), B(V.response, req)), 201),
);
router.get(
  "/requests/:id/responses",
  roles("requester", "admin"),
  H((req) => Q.responses(req.user, I(req), P(req))),
);
router.patch(
  "/responses/:id/accept",
  roles("donor"),
  H((req) => Q.changeResponse(req.user, I(req), "accepted")),
);
router.patch(
  "/responses/:id/decline",
  roles("donor"),
  H((req) => Q.changeResponse(req.user, I(req), "declined")),
);
router.patch(
  "/responses/:id/cancel",
  roles("donor"),
  H((req) => Q.changeResponse(req.user, I(req), "cancelled")),
);
router.patch(
  "/responses/:id/confirm-donation",
  roles("requester", "admin"),
  H((req) => Q.confirm(req.user, I(req), B(V.confirmation, req))),
);
router.get(
  "/requests/:id/verifications",
  roles("requester", "admin"),
  H((req) => Q.history(req.user, I(req))),
);
router.post(
  "/camps",
  roles("organizer"),
  H((req) => C.create(req.user, B(V.camp, req)), 201),
);
router.get(
  "/camps",
  H((req) => C.list(req.user, F(req), P(req))),
);
router.get(
  "/camps/:id",
  H((req) => C.get(I(req))),
);
router.put(
  "/camps/:id",
  roles("organizer", "admin"),
  H((req) => C.edit(req.user, I(req), B(V.camp, req))),
);
router.patch(
  "/camps/:id/cancel",
  roles("organizer", "admin"),
  H((req) => C.changeStatus(req.user, I(req), "cancelled")),
);
router.patch(
  "/camps/:id/complete",
  roles("organizer", "admin"),
  H((req) => C.changeStatus(req.user, I(req), "completed")),
);
router.post(
  "/camps/:id/slots",
  roles("organizer", "admin"),
  H((req) => C.addSlot(req.user, I(req), B(V.slot, req)), 201),
);
router.get(
  "/camps/:id/slots",
  H((req) => C.slots(I(req))),
);
router.get(
  "/camps/:id/bookings",
  roles("organizer", "admin"),
  H((req) => C.bookings(req.user, I(req), P(req))),
);
router.post(
  "/slots/:id/bookings",
  roles("donor"),
  H((req) => C.book(req.user, I(req)), 201),
);
router.get(
  "/bookings/me",
  roles("donor"),
  H((req) => C.bookings(req.user, null, P(req))),
);
router.delete(
  "/bookings/:id",
  roles("donor"),
  H((req) => C.cancelBooking(req.user, I(req))),
);
router.patch(
  "/bookings/:id/record-donation",
  roles("organizer", "admin"),
  H((req) => C.record(req.user, I(req), B(V.attendance, req))),
);
router.get(
  "/dashboard",
  H(async (req) => {
    if (req.user.role === "admin") return T.dashboard();
    if (req.user.role === "requester")
      return R.one(
        "SELECT count(*)::int total_requests,count(*) FILTER(WHERE status='pending')::int pending_requests,count(*) FILTER(WHERE verification_status='verified')::int verified_requests,count(*) FILTER(WHERE status='completed')::int completed_requests FROM blood_requests WHERE requester_id=$1",
        [req.user.id],
      );
    if (req.user.role === "organizer")
      return R.one(
        "SELECT (SELECT count(*)::int FROM blood_camps WHERE organizer_id=$1) total_camps,(SELECT count(*)::int FROM blood_camps WHERE organizer_id=$1 AND date>=CURRENT_DATE AND status='upcoming') upcoming_camps,(SELECT count(*)::int FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id JOIN blood_camps c ON c.id=s.camp_id WHERE c.organizer_id=$1) total_bookings",
        [req.user.id],
      );
    const matching = await Q.matchingRequests(
      req.user,
      {},
      { page: 1, limit: 1 },
    );
    return R.one(
      "SELECT (SELECT count(*)::int FROM donation_records WHERE donor_id=$1) completed_donations,(SELECT count(*)::int FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id JOIN blood_camps c ON c.id=s.camp_id WHERE donor_id=$1 AND b.status='booked' AND c.status='upcoming' AND c.date>=CURRENT_DATE) upcoming_bookings,$2::int matching_requests",
      [req.user.id, matching.pagination.total],
    );
  }),
);
router.use("/admin", roles("admin"));
router.get(
  "/admin/dashboard",
  H(() => T.dashboard()),
);
router.get(
  "/admin/overview",
  H(() => M.overview()),
);
router.get(
  "/admin/users",
  H((req) => T.users(F(req), P(req))),
);
router.post(
  "/admin/users",
  H((req) => A.register(B(V.register, req)), 201),
);
router.get(
  "/admin/users/:id",
  H((req) => M.userDetail(I(req))),
);
router.put(
  "/admin/users/:id/password",
  H((req) => M.resetPassword(I(req), B(V.resetPassword, req).new_password)),
);
router.put(
  "/admin/users/:id/donor",
  H((req) => M.correctDonor(I(req), B(V.donorRecord, req))),
);
router.patch(
  "/admin/users/:id/status",
  H((req) =>
    transaction(async (db) => {
      const uid = I(req),
        { is_active } = B(
          V.z.object({ is_active: V.z.boolean() }).strict(),
          req,
        );
      fail(
        uid === req.user.id,
        400,
        "You cannot deactivate your own admin account.",
      );
      const user = await R.userById(uid, db, true);
      fail(!user, 404, "User not found.");
      fail(
        user.role === "admin",
        403,
        "Admin account status must be managed outside the public API.",
      );
      return R.publicUser(
        await R.one(
          "UPDATE users SET is_active=$2,token_version=token_version+1,updated_at=now() WHERE id=$1 RETURNING *",
          [uid, is_active],
          db,
        ),
      );
    }),
  ),
);
router.put(
  "/admin/users/:id",
  H(async (req) => {
    const uid = I(req),
      v = B(V.profile, req);
    const u = await R.userById(uid);
    fail(!u, 404, "User not found.");
    fail(
      u.role === "admin" && uid !== req.user.id,
      403,
      "Cannot modify another admin.",
    );
    return A.profile(u, v);
  }),
);
router.get(
  "/admin/requests",
  H((req) => Q.list(req.user, F(req), P(req))),
);
router.patch(
  "/admin/requests/:id/verify",
  H((req) => Q.verification(req.user, I(req), "verified")),
);
router.patch(
  "/admin/requests/:id/reject",
  H((req) => {
    const { reason } = B(
      V.z.object({ reason: V.z.string().trim().min(5).max(2000) }).strict(),
      req,
    );
    return Q.verification(req.user, I(req), "rejected", reason);
  }),
);
router.get(
  "/admin/reports/districts",
  H(() => T.grouped("districts")),
);
router.get(
  "/admin/reports/blood-groups",
  H(() => T.grouped("blood-groups")),
);
router.get(
  "/admin/reports/monthly",
  H(() => T.monthly()),
);
router.get(
  "/admin/reports/donations",
  H((req) => T.donations(F(req), P(req))),
);
router.get(
  "/admin/camps",
  H((req) => C.list(req.user, F(req), P(req))),
);
module.exports = router;
