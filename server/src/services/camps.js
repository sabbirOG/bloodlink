const R = require("../repositories"),
  { transaction, pool } = require("../config/db"),
  env = require("../config/env");
const { release } = require("./commitments");
const { fail, eligibility, today, timeNow } = require("../utils/domain");
function owner(u, c) {
  fail(
    u.role !== "admin" && c.organizer_id !== u.id,
    403,
    "Only this camp organizer can manage the camp.",
  );
}
async function get(id, db = pool, lock = false) {
  const c = await R.one(
    "SELECT c.*,(SELECT name FROM users WHERE id=c.organizer_id) AS organizer_name,(SELECT phone FROM users WHERE id=c.organizer_id) AS organizer_phone FROM blood_camps c WHERE c.id=$1" +
      (lock ? " FOR UPDATE" : ""),
    [id],
    db,
  );
  fail(!c, 404, "Camp not found.");
  return c;
}
async function list(u, f, paging) {
  let p = [],
    c = ["true"];
  function add(sql, v) {
    p.push(v);
    c.push(sql.replace("?", "$" + p.length));
  }
  if (f.mine === "true") add("c.organizer_id=?", u.id);
  // Camps of a deactivated organizer are shown to admins only.
  else if (u.role !== "admin") c.push("u.is_active");
  if (f.district) add("lower(c.district)=lower(?)", f.district);
  if (f.date) add("c.date=?", f.date);
  if (f.status) {
    add("c.status=?", f.status);
    if (f.status === "upcoming" && !f.scope) c.push("c.date>=CURRENT_DATE");
  }
  if (f.scope)
    c.push(
      "c.status='upcoming' AND c.date" +
        (f.scope === "open" ? ">=" : "<") +
        "CURRENT_DATE",
    );
  if (f.q) add("(c.name||' '||c.venue) ILIKE ?", R.contains(f.q));
  return R.page(
    "SELECT c.*,u.name AS organizer_name,u.phone AS organizer_phone FROM blood_camps c JOIN users u ON u.id=c.organizer_id WHERE " +
      c.join(" AND ") +
      // Camps still to come are listed soonest first, the rest latest first.
      (f.status === "upcoming" || f.scope === "open"
        ? " ORDER BY c.date,c.start_time,c.id"
        : " ORDER BY c.date DESC,c.start_time,c.id"),
    p,
    paging,
  );
}
const MAX_UPCOMING_CAMPS = 20;
async function create(u, v) {
  const { n } = await R.one(
    "SELECT count(*)::int n FROM blood_camps WHERE organizer_id=$1 AND status='upcoming' AND date>=CURRENT_DATE",
    [u.id],
  );
  fail(
    n >= MAX_UPCOMING_CAMPS,
    409,
    "You already have " + n + " upcoming camps. Complete or cancel some before adding another.",
  );
  return R.one(
    "INSERT INTO blood_camps(organizer_id,name,description,venue,district,date,start_time,end_time) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
    [
      u.id,
      v.name,
      v.description,
      v.venue,
      v.district,
      v.date,
      v.start_time,
      v.end_time,
    ],
  );
}
async function edit(u, id, v) {
  return transaction(async (db) => {
    const c = await get(id, db, true);
    owner(u, c);
    fail(c.status !== "upcoming", 409, "Only upcoming camps may be edited.");
    const n = await R.one(
      "SELECT count(*)::int n FROM camp_slots WHERE camp_id=$1",
      [id],
      db,
    );
    fail(
      n.n > 0 &&
        (c.date !== v.date ||
          c.start_time.slice(0, 5) !== v.start_time ||
          c.end_time.slice(0, 5) !== v.end_time ||
          c.district.toLowerCase() !== v.district.toLowerCase()),
      409,
      "Schedule and district are locked after slots exist.",
    );
    return R.one(
      "UPDATE blood_camps SET name=$2,description=$3,venue=$4,district=$5,date=$6,start_time=$7,end_time=$8,updated_at=now() WHERE id=$1 RETURNING *",
      [
        id,
        v.name,
        v.description,
        v.venue,
        v.district,
        v.date,
        v.start_time,
        v.end_time,
      ],
      db,
    );
  });
}
async function changeStatus(u, id, status) {
  return transaction(async (db) => {
    const c = await get(id, db, true);
    owner(u, c);
    fail(c.status !== "upcoming", 409, "Camp is already final.");
    fail(
      status === "completed" && c.date > today(),
      400,
      "A future camp cannot be completed.",
    );
    if (status === "cancelled") {
      const visited = await R.one(
        "SELECT count(*)::int n FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id WHERE s.camp_id=$1 AND b.status IN ('attended','donated')",
        [id],
        db,
      );
      fail(
        visited.n > 0,
        409,
        "Donors have already attended this camp. Complete it instead.",
      );
    }
    await db.query(
      "UPDATE blood_camps SET status=$2,updated_at=now() WHERE id=$1",
      [id, status],
    );
    if (status === "cancelled")
      await db.query(
        "UPDATE camp_bookings b SET status='cancelled',updated_at=now() FROM camp_slots s WHERE b.slot_id=s.id AND s.camp_id=$1 AND b.status='booked'",
        [id],
      );
    return { message: "Camp " + status + "." };
  });
}
async function slots(id) {
  await get(id);
  return R.many(
    "SELECT s.*,count(b.id) FILTER(WHERE b.status<>'cancelled')::int AS booked,s.capacity-count(b.id) FILTER(WHERE b.status<>'cancelled')::int AS remaining FROM camp_slots s LEFT JOIN camp_bookings b ON b.slot_id=s.id WHERE s.camp_id=$1 GROUP BY s.id ORDER BY s.start_time",
    [id],
  );
}
async function addSlot(u, id, v) {
  return transaction(async (db) => {
    const c = await get(id, db, true);
    owner(u, c);
    fail(c.status !== "upcoming" || c.date < today(), 409, "Camp is not open.");
    fail(
      v.start_time < c.start_time.slice(0, 5) ||
        v.end_time > c.end_time.slice(0, 5),
      400,
      "Slot must be inside camp hours.",
    );
    const overlap = await R.one(
      "SELECT id FROM camp_slots WHERE camp_id=$1 AND start_time<$3::time AND end_time>$2::time",
      [id, v.start_time, v.end_time],
      db,
    );
    fail(overlap, 409, "Slots must not overlap.");
    return R.one(
      "INSERT INTO camp_slots(camp_id,start_time,end_time,capacity) VALUES($1,$2,$3,$4) RETURNING *",
      [id, v.start_time, v.end_time, v.capacity],
      db,
    );
  });
}
async function lockSlot(db, id) {
  const initial = await R.one(
    "SELECT camp_id FROM camp_slots WHERE id=$1",
    [id],
    db,
  );
  fail(!initial, 404, "Slot not found.");
  const c = await get(initial.camp_id, db, true);
  const s = await R.one(
    "SELECT * FROM camp_slots WHERE id=$1 FOR UPDATE",
    [id],
    db,
  );
  return { c, s };
}
async function book(u, id) {
  return transaction(async (db) => {
    const { c, s } = await lockSlot(db, id);
    fail(
      c.status !== "upcoming" || c.date < today(),
      409,
      "Camp is not accepting bookings.",
    );
    fail(
      !(await R.userById(c.organizer_id, db)).is_active,
      409,
      "Camp is not accepting bookings.",
    );
    fail(
      c.date === today() && s.end_time <= timeNow(),
      409,
      "This time slot has already ended.",
    );
    const d = await R.donorById(u.id, db, true);
    fail(
      !d.available ||
        !d.is_active ||
        !eligibility(d.last_donation_date, env.gap).eligible,
      409,
      "Only eligible and available donors may book.",
    );
    fail(
      !eligibility(d.last_donation_date, env.gap, c.date).eligible,
      409,
      "Not eligible on the camp date.",
    );
    const old = await R.one(
      "SELECT * FROM camp_bookings WHERE slot_id=$1 AND donor_id=$2",
      [id, u.id],
      db,
    );
    fail(
      old && old.status !== "cancelled",
      409,
      "You already booked this slot.",
    );
    const otherSlot = await R.one(
      "SELECT 1 FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id WHERE s.camp_id=$1 AND b.donor_id=$2 AND b.slot_id<>$3 AND b.status<>'cancelled'",
      [c.id, u.id, id],
      db,
    );
    fail(otherSlot, 409, "You already have a booking for this camp. Cancel it before choosing another slot.");
    const n = await R.one(
      "SELECT count(*)::int n FROM camp_bookings WHERE slot_id=$1 AND status<>'cancelled'",
      [id],
      db,
    );
    fail(n.n >= s.capacity, 409, "This slot is full.");
    if (old)
      return R.one(
        "UPDATE camp_bookings SET status='booked',attended=false,updated_at=now() WHERE id=$1 RETURNING *",
        [old.id],
        db,
      );
    return R.one(
      "INSERT INTO camp_bookings(slot_id,donor_id) VALUES($1,$2) RETURNING *",
      [id, u.id],
      db,
    );
  });
}
async function bookings(u, campId, paging) {
  if (campId) {
    const c = await get(campId);
    owner(u, c);
  }
  const p = [campId || u.id];
  return R.page(
    "SELECT b.*,s.start_time,s.end_time,c.name AS camp_name,c.date,c.status AS camp_status,c.venue,c.district,u.name AS donor_name,CASE WHEN b.status<>'cancelled' THEN u.phone END AS phone,d.blood_group FROM camp_bookings b JOIN camp_slots s ON s.id=b.slot_id JOIN blood_camps c ON c.id=s.camp_id JOIN users u ON u.id=b.donor_id JOIN donor_profiles d ON d.user_id=u.id WHERE " +
      (campId ? "c.id=$1" : "b.donor_id=$1") +
      " ORDER BY c.date DESC,b.created_at DESC,b.id",
    p,
    paging,
  );
}
async function cancelBooking(u, id) {
  return transaction(async (db) => {
    const initial = await R.one(
      "SELECT * FROM camp_bookings WHERE id=$1",
      [id],
      db,
    );
    fail(!initial, 404, "Booking not found.");
    const { c } = await lockSlot(db, initial.slot_id);
    const b = await R.one(
      "SELECT * FROM camp_bookings WHERE id=$1 FOR UPDATE",
      [id],
      db,
    );
    fail(b.donor_id !== u.id, 403, "Only the donor may cancel this booking.");
    fail(
      b.status !== "booked" || c.status !== "upcoming" || c.date < today(),
      409,
      "This booking can no longer be cancelled.",
    );
    return R.one(
      "UPDATE camp_bookings SET status='cancelled',updated_at=now() WHERE id=$1 RETURNING *",
      [id],
      db,
    );
  });
}
async function record(u, id, v) {
  const booking = await transaction(async (db) => {
    const initial = await R.one(
      "SELECT * FROM camp_bookings WHERE id=$1",
      [id],
      db,
    );
    fail(!initial, 404, "Booking not found.");
    const { c } = await lockSlot(db, initial.slot_id);
    owner(u, c);
    const b = await R.one(
      "SELECT * FROM camp_bookings WHERE id=$1 FOR UPDATE",
      [id],
      db,
    );
    fail(
      c.status === "cancelled" ||
        c.date > today() ||
        b.status === "cancelled" ||
        b.status === "donated",
      409,
      "Attendance or donation cannot be recorded for this booking.",
    );
    fail(c.status === "completed", 409, "Camp is already completed.");
    if (v.donated) {
      fail(
        v.donation_date !== c.date,
        400,
        "Donation date must equal the camp date.",
      );
      const d = await R.donorById(b.donor_id, db, true);
      fail(
        !eligibility(d.last_donation_date, env.gap, v.donation_date).eligible,
        409,
        "Donation violates the minimum donation gap.",
      );
      await db.query(
        "INSERT INTO donation_records(donor_id,booking_id,donation_date,blood_group,district,confirmed_by) VALUES($1,$2,$3,$4,$5,$6)",
        [b.donor_id, b.id, v.donation_date, d.blood_group, c.district, u.id],
      );
      await db.query(
        "UPDATE donor_profiles SET last_donation_date=$2,updated_at=now() WHERE user_id=$1",
        [b.donor_id, v.donation_date],
      );
    }
    return R.one(
      "UPDATE camp_bookings SET status=$2,attended=$3,recorded_by=$4,recorded_at=now(),updated_at=now() WHERE id=$1 RETURNING *",
      [
        id,
        v.donated ? "donated" : v.attended ? "attended" : "booked",
        v.attended,
        u.id,
      ],
      db,
    );
  });
  if (v.donated)
    await release(booking.donor_id, eligibility(v.donation_date, env.gap).next_eligible_date);
  return booking;
}
module.exports = {
  get,
  list,
  create,
  edit,
  changeStatus,
  slots,
  addSlot,
  book,
  bookings,
  cancelBooking,
  record,
  owner,
};
