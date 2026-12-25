const R = require("../repositories");
const { compatible } = require("../utils/domain");

// Visitors are not logged in. Select only what is safe for anyone to read:
// no names, hospitals, phone numbers, notes or record ids.
function filters(f, alias) {
  const p = [],
    c = [];
  if (f.district) {
    p.push(f.district.trim());
    c.push(`lower(${alias}.district)=lower($${p.length})`);
  }
  if (f.blood_group && alias === "r") {
    p.push(f.blood_group);
    c.push(`r.blood_group=$${p.length}`);
  }
  return { p, where: c.map((x) => " AND " + x).join("") };
}
function camps(f, paging) {
  const { p, where } = filters(f, "c");
  return R.page(
    `SELECT c.name,c.description,c.venue,c.district,c.date,c.start_time,c.end_time,
 (SELECT coalesce(sum(s.capacity),0)::int FROM camp_slots s WHERE s.camp_id=c.id)
 -(SELECT count(*)::int FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id WHERE s.camp_id=c.id AND b.status<>'cancelled') places_left
 FROM blood_camps c WHERE c.status='upcoming' AND c.date>=CURRENT_DATE${where} ORDER BY c.date,c.start_time,c.id`,
    p,
    paging,
  );
}
// Only requests an admin has verified are shown.
function requests(f, paging) {
  const { p, where } = filters(f, "r");
  return R.page(
    `SELECT r.blood_group,r.district,r.urgency,r.required_date,r.bags-r.fulfilled_bags bags_needed
 FROM blood_requests r WHERE r.status IN ('verified','in_progress') AND r.verification_status='verified' AND r.required_date>=CURRENT_DATE${where}
 ORDER BY array_position(ARRAY['critical','urgent','normal'],r.urgency),r.required_date,r.id`,
    p,
    paging,
  );
}
module.exports = { camps, requests, compatibility: () => compatible };
