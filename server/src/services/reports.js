const { districtName } = require("../utils/districts");
const R = require("../repositories"),
  env = require("../config/env");
async function dashboard() {
  return R.one(`SELECT
 (SELECT count(*)::int FROM users) total_users,(SELECT count(*)::int FROM users WHERE role='donor') total_donors,
 (SELECT count(*)::int FROM users WHERE role='requester') total_requesters,(SELECT count(*)::int FROM users WHERE role='organizer') total_organizers,
 (SELECT count(*)::int FROM blood_requests) total_requests,(SELECT count(*)::int FROM blood_requests WHERE status='pending') pending_requests,
 (SELECT count(*)::int FROM blood_requests WHERE verification_status='verified') verified_requests,
 (SELECT count(*)::int FROM blood_requests WHERE status='rejected') rejected_requests,(SELECT count(*)::int FROM blood_requests WHERE status='completed') completed_requests,
 (SELECT count(*)::int FROM donation_records) completed_donations,(SELECT count(*)::int FROM blood_camps WHERE status='upcoming' AND date>=CURRENT_DATE) upcoming_camps,
 (SELECT count(*)::int FROM camp_bookings WHERE status<>'cancelled') total_bookings`);
}
async function grouped(type) {
  const district = type === "districts";
  const userKey = district ? "lower(u.district)" : "d.blood_group",
    reqKey = district ? "lower(district)" : "blood_group";
  const rows = await R.many(
    `WITH donors AS (
 SELECT ` +
      userKey +
      ` AS label,count(*)::int total_donors,count(*) FILTER(WHERE u.is_active AND (d.last_donation_date IS NULL OR d.last_donation_date<=CURRENT_DATE-$1::int))::int eligible_donors,
 count(*) FILTER(WHERE u.is_active AND d.available)::int available_donors FROM donor_profiles d JOIN users u ON u.id=d.user_id GROUP BY 1
 ),requests AS(SELECT ` +
      reqKey +
      ` AS label,count(*)::int blood_requests FROM blood_requests GROUP BY 1),
 donations AS(SELECT ` +
      reqKey +
      ` AS label,count(*)::int completed_donations FROM donation_records GROUP BY 1),
 labels AS(SELECT label FROM donors UNION SELECT label FROM requests UNION SELECT label FROM donations)
 SELECT l.label,coalesce(d.total_donors,0) total_donors,coalesce(d.eligible_donors,0) eligible_donors,coalesce(d.available_donors,0) available_donors,
 coalesce(r.blood_requests,0) blood_requests,coalesce(n.completed_donations,0) completed_donations FROM labels l LEFT JOIN donors d USING(label) LEFT JOIN requests r USING(label) LEFT JOIN donations n USING(label) ORDER BY l.label`,
    [env.gap],
  );
  return district
    ? rows.map((r) => ({ ...r, label: districtName(r.label) || r.label }))
    : rows;
}
async function monthly() {
  return R.many(`WITH months AS (SELECT generate_series(date_trunc('month',CURRENT_DATE)-interval '11 months',date_trunc('month',CURRENT_DATE),interval '1 month') AS bucket),
 r AS(SELECT date_trunc('month',created_at) AS bucket,count(*)::int AS requests FROM blood_requests GROUP BY 1),
 d AS(SELECT date_trunc('month',donation_date) AS bucket,count(*)::int AS donations FROM donation_records GROUP BY 1),
 c AS(SELECT date_trunc('month',date) AS bucket,count(*)::int AS camps FROM blood_camps WHERE status<>'cancelled' GROUP BY 1)
 SELECT to_char(m.bucket,'YYYY-MM') AS "month",coalesce(r.requests,0) AS requests,coalesce(d.donations,0) AS donations,coalesce(c.camps,0) AS camps FROM months m LEFT JOIN r USING(bucket) LEFT JOIN d USING(bucket) LEFT JOIN c USING(bucket) ORDER BY m.bucket`);
}
async function users(f, paging) {
  let p = [],
    c = ["true"];
  if (f.role) {
    p.push(f.role);
    c.push("u.role=$" + p.length);
  }
  if (f.active) {
    p.push(f.active === "true");
    c.push("u.is_active=$" + p.length);
  }
  if (f.q) {
    p.push(R.contains(f.q));
    c.push("(u.name||' '||u.email) ILIKE $" + p.length);
  }
  return R.page(
    "SELECT u.id,u.name,u.email,u.role,u.phone,u.district,u.is_active,u.created_at FROM users u WHERE " +
      c.join(" AND ") +
      " ORDER BY u.created_at DESC,u.id",
    p,
    paging,
  );
}
async function donations(f, paging, donorId) {
  let p = [],
    c = ["true"];
  if (donorId) {
    p.push(donorId);
    c.push("d.donor_id=$" + p.length);
  }
  if (f.district) {
    p.push(f.district);
    c.push("lower(d.district)=lower($" + p.length + ")");
  }
  if (f.blood_group) {
    p.push(f.blood_group);
    c.push("d.blood_group=$" + p.length);
  }
  return R.page(
    "SELECT d.*,u.name AS donor_name,CASE WHEN response_id IS NOT NULL THEN 'request' ELSE 'camp' END source FROM donation_records d JOIN users u ON u.id=d.donor_id WHERE " +
      c.join(" AND ") +
      " ORDER BY d.donation_date DESC,d.id",
    p,
    paging,
  );
}
module.exports = { dashboard, grouped, monthly, users, donations };
