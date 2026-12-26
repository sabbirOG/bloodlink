const bcrypt = require("bcrypt"),
  env = require("../config/env");
const { transaction } = require("../config/db");
const R = require("../repositories"),
  A = require("./auth");
const { fail } = require("../utils/domain");
const { release } = require("./commitments");

const OPEN = "status IN ('pending','verified','in_progress')";
// Not yet checked by an admin, whatever the progress of the request.
const UNCHECKED = OPEN + " AND verification_status='pending'";

async function overview() {
  const [counts, queue, camps, supply, activity] = await Promise.all([
    R.one(
      `SELECT
 (SELECT count(*)::int FROM blood_requests WHERE ${UNCHECKED}) to_verify,
 (SELECT count(*)::int FROM blood_requests WHERE ${OPEN} AND urgency='critical' AND required_date>=CURRENT_DATE) critical_open,
 (SELECT count(*)::int FROM blood_requests WHERE ${OPEN} AND required_date<CURRENT_DATE) overdue_requests,
 (SELECT count(*)::int FROM blood_camps WHERE status='upcoming' AND date<CURRENT_DATE) camps_to_close,
 (SELECT count(*)::int FROM blood_requests WHERE ${OPEN} AND required_date>=CURRENT_DATE) open_requests,
 (SELECT count(*)::int FROM users WHERE is_active) active_users,
 (SELECT count(*)::int FROM users WHERE created_at>=date_trunc('month',now())) new_users,
 (SELECT count(*)::int FROM users u JOIN donor_profiles d ON d.user_id=u.id WHERE u.is_active) active_donors,
 (SELECT count(*)::int FROM users u JOIN donor_profiles d ON d.user_id=u.id WHERE u.is_active AND d.available
   AND (d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$1::int)) ready_donors,
 (SELECT count(*)::int FROM donation_records WHERE donation_date>=date_trunc('month',CURRENT_DATE)) donations_this_month,
 (SELECT count(*)::int FROM donation_records WHERE donation_date>=date_trunc('month',CURRENT_DATE)-interval '1 month'
   AND donation_date<date_trunc('month',CURRENT_DATE)) donations_last_month,
 (SELECT count(*)::int FROM blood_camps WHERE status='upcoming' AND date>=CURRENT_DATE) upcoming_camps`,
      [env.gap],
    ),
    // Requests that can still be met come first, then the most urgent and soonest.
    R.many(`SELECT id,patient_name,hospital_name,blood_group,bags,district,required_date,urgency,updated_at,required_date<CURRENT_DATE overdue
 FROM blood_requests WHERE ${UNCHECKED}
 ORDER BY required_date<CURRENT_DATE,array_position(ARRAY['critical','urgent','normal'],urgency),required_date,created_at LIMIT 5`),
    R.many(`SELECT c.id,c.name,c.venue,c.district,c.date,
 (SELECT coalesce(sum(s.capacity),0)::int FROM camp_slots s WHERE s.camp_id=c.id) capacity,
 (SELECT count(*)::int FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id WHERE s.camp_id=c.id AND b.status<>'cancelled') booked
 FROM blood_camps c WHERE c.status='upcoming' AND c.date>=CURRENT_DATE ORDER BY c.date,c.start_time LIMIT 4`),
    R.many(
      `SELECT g.label,
 (SELECT count(*)::int FROM donor_profiles d JOIN users u ON u.id=d.user_id WHERE d.blood_group=g.label AND u.is_active AND d.available
   AND (d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$1::int)) ready_donors,
 (SELECT count(*)::int FROM blood_requests r WHERE r.blood_group=g.label AND ${OPEN} AND r.required_date>=CURRENT_DATE) open_requests
 FROM unnest(ARRAY['A+','A-','B+','B-','AB+','AB-','O+','O-']) WITH ORDINALITY AS g(label,position) ORDER BY g.position`,
      [env.gap],
    ),
    R.many(`SELECT * FROM (
 SELECT 'user' AS kind,name AS subject,role AS note,created_at AS at FROM users
 UNION ALL SELECT 'request',hospital_name,blood_group,created_at FROM blood_requests
 UNION ALL SELECT v.status,r.hospital_name,u.name,v.created_at FROM request_verifications v JOIN blood_requests r ON r.id=v.request_id JOIN users u ON u.id=v.admin_id
 UNION ALL SELECT 'donation',u.name,d.blood_group,d.confirmed_at FROM donation_records d JOIN users u ON u.id=d.donor_id
 UNION ALL SELECT 'camp',name,district,created_at FROM blood_camps
 ) activity ORDER BY at DESC LIMIT 8`),
  ]);
  return { counts, queue, camps, supply, activity };
}

async function userDetail(id) {
  const found = await R.userById(id);
  fail(!found, 404, "User not found.");
  const user = await A.me(found);
  const totals = {
    donor: `SELECT (SELECT count(*)::int FROM donation_records WHERE donor_id=$1) confirmed_donations,
 (SELECT count(*)::int FROM donation_responses WHERE donor_id=$1) request_responses,
 (SELECT count(*)::int FROM camp_bookings WHERE donor_id=$1 AND status<>'cancelled') camp_bookings`,
    requester: `SELECT count(*)::int blood_requests,count(*) FILTER(WHERE ${OPEN})::int open_requests,
 count(*) FILTER(WHERE status='completed')::int completed_requests FROM blood_requests WHERE requester_id=$1`,
    organizer: `SELECT count(*)::int donation_camps,count(*) FILTER(WHERE status='upcoming')::int not_yet_closed,
 count(*) FILTER(WHERE status='completed')::int completed_camps FROM blood_camps WHERE organizer_id=$1`,
  }[user.role];
  return { ...user, totals: totals ? await R.one(totals, [id]) : {} };
}

async function manageable(id, db) {
  const user = await R.userById(id, db, true);
  fail(!user, 404, "User not found.");
  fail(user.role === "admin", 403, "Admin accounts cannot be changed here.");
  return user;
}

async function setActive(admin, id, active) {
  fail(id === admin.id, 400, "You cannot deactivate your own admin account.");
  const user = await transaction(async (db) => {
    const found = await R.userById(id, db, true);
    fail(!found, 404, "User not found.");
    fail(
      found.role === "admin",
      403,
      "Admin account status must be managed outside the public API.",
    );
    return R.one(
      "UPDATE users SET is_active=$2,token_version=token_version+1,updated_at=now() WHERE id=$1 RETURNING *",
      [id, active],
      db,
    );
  });
  // Otherwise the donor keeps a camp place that nobody else can book.
  if (!active && user.role === "donor") await release(id);
  return R.publicUser(user);
}

async function resetPassword(id, password) {
  const hash = await bcrypt.hash(password, 12);
  return transaction(async (db) => {
    await manageable(id, db);
    await db.query(
      "UPDATE users SET password_hash=$2,token_version=token_version+1,updated_at=now() WHERE id=$1",
      [id, hash],
    );
    return { message: "Password reset. The user has been logged out." };
  });
}

async function correctDonor(id, v) {
  return transaction(async (db) => {
    const user = await manageable(id, db);
    fail(user.role !== "donor", 409, "Only donor accounts have a donor record.");
    // A correction can never contradict a donation already confirmed on the platform.
    const { latest } = await R.one(
      "SELECT max(donation_date) latest FROM donation_records WHERE donor_id=$1",
      [id],
      db,
    );
    fail(
      latest && (!v.last_donation_date || v.last_donation_date < latest),
      409,
      "The last donation cannot be before the confirmed donation on " + latest + ".",
    );
    return R.one(
      "UPDATE donor_profiles SET blood_group=$2,last_donation_date=$3,available=$4,updated_at=now() WHERE user_id=$1 RETURNING blood_group,last_donation_date,available",
      [id, v.blood_group, v.last_donation_date, v.available],
      db,
    );
  });
}

module.exports = { overview, userDetail, setActive, resetPassword, correctDonor };
