const R = require("../repositories"),
  { transaction, pool } = require("../config/db"),
  env = require("../config/env");
const { release } = require("./commitments");
const { fail, compatible, eligibility, matches, today, localDate } = require("../utils/domain");
// Limits that keep one account from flooding the network or collecting contact details.
const MAX_OPEN_REQUESTS = 50,
  MAX_ACCEPTED_PER_DAY = 5;
const open = (r) => ["pending", "verified", "in_progress"].includes(r.status);
function owner(u, r) {
  fail(
    u.role !== "admin" && r.requester_id !== u.id,
    403,
    "Only the request owner can manage this request.",
  );
}
async function get(id, db = pool, lock = false) {
  const r = await R.one(
    "SELECT * FROM blood_requests WHERE id=$1" + (lock ? " FOR UPDATE" : ""),
    [id],
    db,
  );
  fail(!r, 404, "Request not found.");
  return r;
}
function conditions(f, u) {
  let p = [],
    c = ["true"];
  const add = (sql, v) => {
    p.push(v);
    c.push(sql.replace("?", "$" + p.length));
  };
  if (u.role !== "admin" || f.mine === "true") add("r.requester_id=?", u.id);
  if (f.district) add("lower(r.district)=lower(?)", f.district);
  if (f.blood_group) add("r.blood_group=?", f.blood_group);
  if (f.status) add("r.status=?", f.status);
  if (f.urgency) add("r.urgency=?", f.urgency);
  // The admin queue: every open request nobody has checked yet, even if a donation was already confirmed.
  if (f.verification) {
    add("r.verification_status=?", f.verification);
    if (f.verification === "pending")
      c.push("r.status IN ('pending','verified','in_progress')");
  }
  if (f.scope)
    c.push(
      "r.status IN ('pending','verified','in_progress') AND r.required_date" +
        (f.scope === "open" ? ">=" : "<") +
        "CURRENT_DATE",
    );
  if (f.q)
    add("(r.patient_name||' '||r.hospital_name) ILIKE ?", R.contains(f.q));
  return { p, c };
}
async function list(u, f, paging) {
  const { p, c } = conditions(f, u);
  return R.page(
    "SELECT r.* FROM blood_requests r WHERE " +
      c.join(" AND ") +
      " ORDER BY r.created_at DESC,r.id",
    p,
    paging,
  );
}
async function view(u, id) {
  const r = await get(id);
  if (u.role === "admin" || r.requester_id === u.id) return r;
  fail(u.role !== "donor", 404, "Request not found.");

  const response = await R.one(
    "SELECT status FROM donation_responses WHERE request_id=$1 AND donor_id=$2",
    [id, u.id],
  );
  if (!response) {
    const d = await R.donorById(u.id);
    fail(!d || !matches(d, r, env.gap), 404, "Request not found.");
  }

  const { patient_name, description, contact_phone, ...summary } = r;
  // Share the coordination number only while the donor's accepted request is open.
  if (
    response?.status === "accepted" &&
    open(r) &&
    r.required_date >= today() &&
    (await requesterActive(r))
  )
    summary.contact_phone = contact_phone;
  return summary;
}

// Requests of a deactivated account stay in the records but no longer reach donors.
const requesterActive = async (r, db = pool) =>
  (await R.userById(r.requester_id, db)).is_active;
async function create(u, v) {
  const { n } = await R.one(
    "SELECT count(*)::int n FROM blood_requests WHERE requester_id=$1 AND status IN ('pending','verified','in_progress') AND required_date>=CURRENT_DATE",
    [u.id],
  );
  fail(
    n >= MAX_OPEN_REQUESTS,
    409,
    "You already have " + n + " open requests. Close some before adding another.",
  );
  return R.one(
    "INSERT INTO blood_requests(requester_id,patient_name,blood_group,bags,hospital_name,hospital_address,district,required_date,contact_phone,description,urgency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",
    [
      u.id,
      v.patient_name,
      v.blood_group,
      v.bags,
      v.hospital_name,
      v.hospital_address,
      v.district,
      v.required_date,
      v.contact_phone,
      v.description,
      v.urgency,
    ],
  );
}
async function edit(u, id, v) {
  return transaction(async (db) => {
    const r = await get(id, db, true);
    owner(u, r);
    fail(
      !open(r) || r.fulfilled_bags > 0,
      409,
      "This request can no longer be edited.",
    );
    fail(
      (
        await R.one(
          "SELECT count(*)::int n FROM donation_responses WHERE request_id=$1",
          [id],
          db,
        )
      ).n > 0,
      409,
      "Close this request and create a new one to preserve donor responses.",
    );
    return R.one(
      "UPDATE blood_requests SET patient_name=$2,blood_group=$3,bags=$4,hospital_name=$5,hospital_address=$6,district=$7,required_date=$8,contact_phone=$9,description=$10,urgency=$11,status='pending',verification_status='pending',updated_at=now() WHERE id=$1 RETURNING *",
      [
        id,
        v.patient_name,
        v.blood_group,
        v.bags,
        v.hospital_name,
        v.hospital_address,
        v.district,
        v.required_date,
        v.contact_phone,
        v.description,
        v.urgency,
      ],
      db,
    );
  });
}
async function close(u, id) {
  return transaction(async (db) => {
    const r = await get(id, db, true);
    owner(u, r);
    fail(!open(r), 409, "Request is already final.");
    return R.one(
      "UPDATE blood_requests SET status='closed',updated_at=now() WHERE id=$1 RETURNING *",
      [id],
      db,
    );
  });
}
async function remove(u, id) {
  return transaction(async (db) => {
    const r = await get(id, db, true);
    owner(u, r);
    fail(
      r.status !== "pending" || r.verification_status !== "pending",
      409,
      "Only untouched pending requests may be deleted.",
    );
    const counts = await R.one(
      "SELECT (SELECT count(*) FROM donation_responses WHERE request_id=$1)+(SELECT count(*) FROM request_verifications WHERE request_id=$1) AS n",
      [id],
      db,
    );
    fail(
      Number(counts.n) > 0,
      409,
      "Requests with response or verification history must be closed instead.",
    );
    await db.query("DELETE FROM blood_requests WHERE id=$1", [id]);
    return { message: "Request deleted." };
  });
}
const contactsVisible = (u, r) =>
  u.role === "admin" || r.verification_status === "verified";
async function matchingDonors(u, id, paging) {
  const r = await get(id);
  owner(u, r);
  if (!open(r) || r.required_date < today())
    return { data: [], pagination: { ...paging, total: 0, pages: 0 } };
  return R.page(
    // Anyone can register as a requester, so names stay hidden until an admin has verified the request.
    "SELECT u.id,CASE WHEN $4::boolean THEN u.name END AS name,u.district,d.blood_group FROM users u JOIN donor_profiles d ON d.user_id=u.id WHERE u.is_active AND d.available AND lower(u.district)=lower($1) AND d.blood_group=ANY($2::text[]) AND (d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$3::int) ORDER BY u.name,u.id",
    [r.district, compatible[r.blood_group], env.gap, contactsVisible(u, r)],
    paging,
  );
}
async function matchingRequests(u, f, paging) {
  const d = await R.donorById(u.id);
  if (!d.available || !eligibility(d.last_donation_date, env.gap).eligible)
    return { data: [], pagination: { ...paging, total: 0, pages: 0 } };
  const recipient = Object.keys(compatible).filter((g) =>
    compatible[g].includes(d.blood_group),
  );
  const p = [d.district, recipient, u.id];
  // A cancelled response is final, so the donor cannot answer that request again.
  let condition = f.unanswered ? " AND s.id IS NULL" : " AND s.status IS DISTINCT FROM 'cancelled'";
  if (f.q) {
    p.push(R.contains(f.q));
    condition += " AND r.hospital_name ILIKE $4";
  }
  return R.page(
    "SELECT r.id,r.hospital_name,r.blood_group,r.district,r.required_date,r.status,r.urgency,r.bags,r.fulfilled_bags,s.id AS response_id,s.status AS response_status FROM blood_requests r JOIN users o ON o.id=r.requester_id AND o.is_active LEFT JOIN donation_responses s ON s.request_id=r.id AND s.donor_id=$3 WHERE r.status IN ('pending','verified','in_progress') AND r.required_date>=CURRENT_DATE AND lower(r.district)=lower($1) AND r.blood_group=ANY($2::text[])" +
      condition +
      " ORDER BY r.required_date,r.created_at DESC,r.id",
    p,
    paging,
  );
}
async function checkDonor(db, donorId, r) {
  const d = await R.donorById(donorId, db, true);
  fail(
    !d ||
      !d.is_active ||
      !d.available ||
      !eligibility(d.last_donation_date, env.gap).eligible,
    409,
    "Donor must be active, eligible and available.",
  );
  fail(
    d.district.toLowerCase() !== r.district.toLowerCase() ||
      !compatible[r.blood_group].includes(d.blood_group),
    409,
    "Donor does not match this request.",
  );
  return d;
}
// checkDonor has locked the donor, so two requests at once cannot both pass.
async function checkAcceptances(db, donorId, responseId = null) {
  // Changing the answer afterwards does not help: only responses left as first declined do not count.
  const { n } = await R.one(
    "SELECT count(*)::int n FROM donation_responses WHERE donor_id=$1 AND id IS DISTINCT FROM $2::uuid AND updated_at>now()-interval '24 hours' AND NOT (status IN ('pending','declined') AND updated_at=created_at)",
    [donorId, responseId],
    db,
  );
  fail(
    n >= MAX_ACCEPTED_PER_DAY,
    409,
    "You have accepted " + n + " requests in the last 24 hours. Please see one through before accepting more.",
  );
}
async function respond(u, id, v) {
  return transaction(async (db) => {
    const r = await get(id, db, true);
    fail(
      !open(r) || r.required_date < today(),
      409,
      "Request is no longer accepting responses.",
    );
    fail(!(await requesterActive(r, db)), 409, "Request is no longer accepting responses.");
    await checkDonor(db, u.id, r);
    if (v.status === "accepted") await checkAcceptances(db, u.id);
    return R.one(
      "INSERT INTO donation_responses(request_id,donor_id,status) VALUES($1,$2,$3) RETURNING *",
      [id, u.id, v.status],
      db,
    );
  });
}
async function changeResponse(u, id, status) {
  return transaction(async (db) => {
    const initial = await R.one(
      "SELECT * FROM donation_responses WHERE id=$1",
      [id],
      db,
    );
    fail(!initial, 404, "Response not found.");
    const r = await get(initial.request_id, db, true);
    const s = await R.one(
      "SELECT * FROM donation_responses WHERE id=$1 FOR UPDATE",
      [id],
      db,
    );
    fail(s.donor_id !== u.id, 403, "Only this donor can change the response.");
    fail(
      !open(r) ||
        r.required_date < today() ||
        ["confirmed", "donated", "cancelled"].includes(s.status),
      409,
      "Response cannot be changed.",
    );
    fail(s.status === status, 409, "Your response is already " + status + ".");
    if (status === "accepted") {
      fail(!(await requesterActive(r, db)), 409, "Request is no longer accepting responses.");
      await checkDonor(db, u.id, r);
      await checkAcceptances(db, u.id, id);
    }
    return R.one(
      "UPDATE donation_responses SET status=$2,updated_at=now() WHERE id=$1 RETURNING *",
      [id, status],
      db,
    );
  });
}
async function responses(u, id, paging) {
  const r = await get(id);
  owner(u, r);
  return R.page(
    "SELECT s.*,u.name,CASE WHEN s.status='accepted' AND $2::boolean THEN u.phone END AS phone,d.blood_group FROM donation_responses s JOIN users u ON u.id=s.donor_id JOIN donor_profiles d ON d.user_id=u.id WHERE s.request_id=$1 ORDER BY s.created_at DESC,s.id",
    [id, contactsVisible(u, r) && open(r)],
    paging,
  );
}
async function confirm(u, id, v) {
  const record = await transaction(async (db) => {
    const initial = await R.one(
      "SELECT * FROM donation_responses WHERE id=$1",
      [id],
      db,
    );
    fail(!initial, 404, "Response not found.");
    const r = await get(initial.request_id, db, true);
    owner(u, r);
    const s = await R.one(
      "SELECT * FROM donation_responses WHERE id=$1 FOR UPDATE",
      [id],
      db,
    );
    fail(
      !open(r) || s.status !== "accepted",
      409,
      "Only an accepted response on an open request can be confirmed.",
    );
    fail(
      !contactsVisible(u, r),
      409,
      "An admin must verify this request before a donation can be confirmed.",
    );
    const d = await R.donorById(s.donor_id, db, true);
    fail(
      v.donation_date < localDate(r.created_at),
      400,
      "Donation predates this request.",
    );
    fail(
      !eligibility(d.last_donation_date, env.gap, v.donation_date).eligible,
      409,
      "Donation date violates the minimum donation gap.",
    );
    const record = await R.one(
      "INSERT INTO donation_records(donor_id,response_id,donation_date,blood_group,district,confirmed_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [d.user_id, id, v.donation_date, d.blood_group, r.district, u.id],
      db,
    );
    await db.query(
      "UPDATE donor_profiles SET last_donation_date=$2,updated_at=now() WHERE user_id=$1",
      [d.user_id, v.donation_date],
    );
    await db.query(
      "UPDATE donation_responses SET status='confirmed',updated_at=now() WHERE id=$1",
      [id],
    );
    await db.query(
      "UPDATE blood_requests SET fulfilled_bags=fulfilled_bags+1,status=CASE WHEN fulfilled_bags+1>=bags THEN 'completed' ELSE 'in_progress' END,updated_at=now() WHERE id=$1",
      [r.id],
    );
    return record;
  });
  await release(record.donor_id, eligibility(record.donation_date, env.gap).next_eligible_date);
  return record;
}
async function verification(u, id, status, reason = "", seen) {
  return transaction(async (db) => {
    const r = await get(id, db, true);
    fail(!open(r), 409, "Final requests cannot be verified or rejected.");
    fail(
      r.verification_status === status,
      409,
      "This verification decision is already current.",
    );
    fail(
      seen && seen !== r.updated_at.toISOString(),
      409,
      "This request has changed since you opened it. Please read it again before deciding.",
    );
    await db.query(
      "INSERT INTO request_verifications(request_id,admin_id,status,reason) VALUES($1,$2,$3,$4)",
      [id, u.id, status, reason],
    );
    return R.one(
      "UPDATE blood_requests SET verification_status=$2,status=CASE WHEN $2='rejected' THEN 'rejected' WHEN fulfilled_bags>0 THEN 'in_progress' ELSE 'verified' END,updated_at=now() WHERE id=$1 RETURNING *",
      [id, status],
      db,
    );
  });
}
async function history(u, id) {
  const r = await get(id);
  owner(u, r);
  return R.many(
    "SELECT v.*,u.name AS admin_name FROM request_verifications v JOIN users u ON u.id=v.admin_id WHERE request_id=$1 ORDER BY v.created_at DESC",
    [id],
  );
}
module.exports = {
  get,
  view,
  list,
  create,
  edit,
  close,
  remove,
  matchingDonors,
  matchingRequests,
  respond,
  changeResponse,
  responses,
  confirm,
  verification,
  history,
  owner,
};
