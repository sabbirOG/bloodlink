process.env.NODE_ENV = "test";
require("../src/config/load-env");
const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  request = require("supertest"),
  bcrypt = require("bcrypt");
if (!process.env.TEST_DATABASE_URL)
  throw Error(
    "Set a separate TEST_DATABASE_URL. Integration tests do not silently skip.",
  );
const testUrl = new URL(process.env.TEST_DATABASE_URL);
if (
  !testUrl.pathname.endsWith("_test") ||
  process.env.TEST_DATABASE_URL === process.env.DATABASE_URL
)
  throw Error("Refusing to reset a database without a distinct _test name.");
const { pool } = require("../src/config/db"),
  migrate = require("../database/migrate"),
  app = require("../src/app"),
  R = require("../src/repositories");
const { groups, compatible, today, timeNow, daysFromToday } = require("../src/utils/domain");
const password = "TestPassword!2026",
  tokens = {},
  users = {};
let hash;
const api = (method, url, as, body) => {
  let req = request(app)[method]("/api" + url);
  if (as) req = req.set("Authorization", "Bearer " + (tokens[as] || as));
  return body === undefined ? req : req.send(body);
};
const offset = daysFromToday;
async function fixture(
  name,
  role = "donor",
  group = "O-",
  district = "Dhaka",
  last = null,
  available = true,
  active = true,
) {
  const u = await R.one(
    "INSERT INTO users(name,email,password_hash,role,phone,district,is_active) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
    [name, name + "@example.test", hash, role, "01712345678", district, active],
  );
  if (role === "donor")
    await pool.query(
      "INSERT INTO donor_profiles(user_id,blood_group,last_donation_date,available) VALUES($1,$2,$3,$4)",
      [u.id, group, last, available],
    );
  const jwt = require("jsonwebtoken");
  tokens[name] = jwt.sign({ version: 0 }, process.env.JWT_SECRET, {
    subject: u.id,
    expiresIn: "1h",
  });
  users[name] = u;
  return u;
}
const requestBody = (over = {}) => ({
  patient_name: "Test Patient",
  blood_group: "AB+",
  bags: 1,
  hospital_name: "Test Hospital",
  hospital_address: "Badda, Dhaka",
  district: "Dhaka",
  required_date: offset(5),
  contact_phone: "01712345678",
  description: "Test donation coordination",
  urgency: "urgent",
  ...over,
});
async function newRequest(over = {}) {
  const r = await api("post", "/requests", "requester", requestBody(over));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.data;
}
async function newCamp(over = {}) {
  const r = await api("post", "/camps", "organizer", {
    name: "Community Camp",
    description: "Test camp",
    venue: "UIU Campus",
    district: "Dhaka",
    date: today(),
    start_time: "09:00",
    end_time: "17:00",
    ...over,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.data;
}
async function newSlot(camp, capacity = 1, start = "09:00", end = "10:00") {
  const r = await api("post", "/camps/" + camp.id + "/slots", "organizer", {
    start_time: start,
    end_time: end,
    capacity,
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.data;
}
before(async () => {
  const db = (await pool.query("SELECT current_database() name")).rows[0].name;
  assert.ok(db.endsWith("_test"));
  await migrate();
  await pool.query(
    "TRUNCATE donation_records,request_verifications,camp_bookings,camp_slots,blood_camps,donation_responses,blood_requests,donor_profiles,users CASCADE",
  );
  hash = await bcrypt.hash(password, 10);
  await fixture("admin", "admin");
  await fixture("requester", "requester");
  await fixture("other", "requester");
  await fixture("organizer", "organizer");
  await fixture("otherorg", "organizer");
  for (let i = 0; i < groups.length; i++)
    await fixture("group" + i, "donor", groups[i]);
});
after(async () => {
  await pool.end();
});
test("Health and static frontend are served", async () => {
  assert.equal((await api("get", "/health")).body.data.database, "connected");
  const h = await request(app).get("/");
  assert.equal(h.status, 200);
  assert.match(h.text, /BloodLink/);
  assert.equal((await request(app).get("/assets/js/app.js")).status, 200);
});
test("Donor registration, duplicate email, validation and admin escalation", async () => {
  const body = {
    name: "New Donor",
    email: "new@example.test",
    password,
    role: "donor",
    phone: "01712345678",
    district: "Dhaka",
    blood_group: "O-",
  };
  const r = await api("post", "/auth/register", null, body);
  assert.equal(r.status, 201);
  assert.equal(r.body.data.password_hash, undefined);
  assert.equal((await api("post", "/auth/register", null, body)).status, 409);
  assert.equal(
    (
      await api("post", "/auth/register", null, {
        ...body,
        email: "admin-hack@example.test",
        role: "admin",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await api("post", "/auth/register", null, {
        ...body,
        email: "bad@example.test",
        blood_group: "Z+",
      })
    ).status,
    400,
  );
  const stored = await R.one("SELECT password_hash FROM users WHERE id=$1", [
    r.body.data.id,
  ]);
  assert.notEqual(stored.password_hash, password);
  assert.ok(await bcrypt.compare(password, stored.password_hash));
});
for (const role of ["requester", "organizer"])
  test(role + " public registration", async () => {
    assert.equal(
      (
        await api("post", "/auth/register", null, {
          name: "New " + role,
          email: "new-" + role + "@example.test",
          password,
          role,
          phone: "01712345678",
          district: "Sylhet",
        })
      ).status,
      201,
    );
  });
test("Login, bad password and protected routes", async () => {
  const r = await api("post", "/auth/login", null, {
    email: "new@example.test",
    password,
  });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.token);
  assert.equal(
    (
      await api("post", "/auth/login", null, {
        email: "new@example.test",
        password: "wrong",
      })
    ).status,
    401,
  );
  assert.equal((await api("get", "/auth/me")).status, 401);
  assert.equal((await api("get", "/admin/users", "group0")).status, 403);
  assert.equal(
    (await api("post", "/requests", "group0", requestBody())).status,
    403,
  );
});
test("Profiles cannot change role, donation date or ownership", async () => {
  assert.equal(
    (
      await api("put", "/users/me", "group0", {
        name: "Changed",
        phone: "01712345678",
        district: "Dhaka",
        role: "admin",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await api("put", "/users/me", "group0", {
        name: "Changed",
        phone: "01712345678",
        district: "Dhaka",
        last_donation_date: null,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await api("put", "/users/me", "group0", {
        name: "Donor Zero",
        phone: "01712345678",
        district: "Dhaka",
      })
    ).status,
    200,
  );
});
test("All eight recipient groups match the correct database donors", async () => {
  for (const group of groups) {
    const r = await newRequest({ blood_group: group });
    const result = await api(
      "get",
      "/requests/" + r.id + "/matching-donors?limit=100",
      "requester",
    );
    assert.equal(result.status, 200);
    const actual = new Set(result.body.data.map((d) => d.blood_group));
    assert.deepEqual([...actual].sort(), [...compatible[group]].sort());
  }
});
test("Matching excludes district, inactive, unavailable and 119-day donors; includes day 120", async () => {
  await fixture("wrongdistrict", "donor", "O-", "Sylhet");
  await fixture("inactive", "donor", "O-", "Dhaka", null, true, false);
  await fixture("unavailable", "donor", "O-", "Dhaka", null, false);
  await fixture("recent", "donor", "O-", "Dhaka", offset(-119));
  await fixture("boundary", "donor", "O-", "Dhaka", offset(-120));
  const r = await newRequest({ blood_group: "O-" });
  const result = await api(
    "get",
    "/requests/" + r.id + "/matching-donors?limit=100",
    "requester",
  );
  const ids = result.body.data.map((d) => d.id);
  assert.ok(ids.includes(users.boundary.id));
  for (const n of ["wrongdistrict", "inactive", "unavailable", "recent"])
    assert.ok(!ids.includes(users[n].id));
  assert.equal(
    (await api("get", "/donors/me/matching-requests", "recent")).body.pagination
      .total,
    0,
  );
  assert.equal((await api("get", "/auth/me", "inactive")).status, 401);
});
test("Availability is separate from eligibility", async () => {
  assert.equal(
    (
      await api("put", "/donors/me/availability", "unavailable", {
        available: true,
      })
    ).status,
    200,
  );
  assert.equal(
    (await api("get", "/donors/me", "unavailable")).body.data.eligible,
    true,
  );
  await api("put", "/donors/me/availability", "unavailable", {
    available: false,
  });
});
test("Request validation, ownership, editing, deletion and closing", async () => {
  assert.equal(
    (await api("post", "/requests", "requester", requestBody({ bags: 0 })))
      .status,
    400,
  );
  assert.equal(
    (
      await api(
        "post",
        "/requests",
        "requester",
        requestBody({ required_date: "2020-01-01" }),
      )
    ).status,
    400,
  );
  const r = await newRequest();
  assert.equal(
    (await api("put", "/requests/" + r.id, "other", requestBody())).status,
    403,
  );
  assert.equal(
    (await api("get", "/requests/" + r.id + "/matching-donors", "other"))
      .status,
    403,
  );
  assert.equal(
    (
      await api(
        "put",
        "/requests/" + r.id,
        "requester",
        requestBody({ patient_name: "Edited Patient" }),
      )
    ).body.data.patient_name,
    "Edited Patient",
  );
  assert.equal(
    (await api("delete", "/requests/" + r.id, "requester")).status,
    200,
  );
  const closed = await newRequest();
  assert.equal(
    (await api("patch", "/requests/" + closed.id + "/close", "requester"))
      .status,
    200,
  );
  assert.equal(
    (
      await api("post", "/requests/" + closed.id + "/responses", "group0", {
        status: "accepted",
      })
    ).status,
    409,
  );
  const matches = await api(
    "get",
    "/donors/me/matching-requests?limit=100",
    "group0",
  );
  assert.ok(!matches.body.data.some((r) => r.id === closed.id));
});
test("Acceptance, duplicate response, ownership and concurrent donation confirmation", async () => {
  await fixture("workflow");
  const r = await newRequest();
  const s = await api("post", "/requests/" + r.id + "/responses", "workflow", {
    status: "accepted",
  });
  assert.equal(s.status, 201);
  assert.equal(
    (
      await api("post", "/requests/" + r.id + "/responses", "workflow", {
        status: "accepted",
      })
    ).status,
    409,
  );
  assert.equal(
    (await api("put", "/requests/" + r.id, "requester", requestBody())).status,
    409,
  );
  assert.equal(
    (
      await api(
        "patch",
        "/responses/" + s.body.data.id + "/confirm-donation",
        "other",
        { donation_date: today() },
      )
    ).status,
    403,
  );
  assert.equal(
    (await api("get", "/donors/me", "workflow")).body.data.last_donation_date,
    null,
  );
  const early = await api("patch", "/responses/" + s.body.data.id + "/confirm-donation", "requester", { donation_date: today() });
  assert.equal(early.status, 409);
  assert.match(early.body.error.message, /admin must verify/);
  await api("patch", "/admin/requests/" + r.id + "/verify", "admin");
  const confirmations = await Promise.all([
    api(
      "patch",
      "/responses/" + s.body.data.id + "/confirm-donation",
      "requester",
      { donation_date: today() },
    ),
    api(
      "patch",
      "/responses/" + s.body.data.id + "/confirm-donation",
      "requester",
      { donation_date: today() },
    ),
  ]);
  assert.deepEqual(confirmations.map((r) => r.status).sort(), [200, 409]);
  const d = (await api("get", "/donors/me", "workflow")).body.data;
  assert.equal(d.last_donation_date, today());
  assert.equal(d.eligible, false);
  const done = (await api("get", "/requests/" + r.id, "requester")).body.data;
  assert.equal(done.fulfilled_bags, 1);
  assert.equal(done.status, "completed");
  assert.equal(
    (await api("get", "/donors/me/donations", "workflow")).body.pagination
      .total,
    1,
  );
});
test("Declined responses cannot be confirmed; acceptance is donor-only", async () => {
  const r = await newRequest();
  const s = await api("post", "/requests/" + r.id + "/responses", "group1", {
    status: "declined",
  });
  assert.equal(
    (
      await api(
        "patch",
        "/responses/" + s.body.data.id + "/confirm-donation",
        "requester",
        { donation_date: today() },
      )
    ).status,
    409,
  );
  assert.equal(
    (await api("patch", "/responses/" + s.body.data.id + "/accept", "group2"))
      .status,
    403,
  );
  assert.equal(
    (await api("patch", "/responses/" + s.body.data.id + "/accept", "group1"))
      .status,
    200,
  );
  assert.equal(
    (await api("patch", "/responses/" + s.body.data.id + "/decline", "group1"))
      .status,
    200,
  );
});
test("Ineligible and unavailable donors cannot accept", async () => {
  const r = await newRequest();
  for (const n of ["recent", "unavailable", "wrongdistrict"])
    assert.equal(
      (
        await api("post", "/requests/" + r.id + "/responses", n, {
          status: "accepted",
        })
      ).status,
      409,
    );
});
test("Verification history survives progress and edits reset current verification", async () => {
  const r = await newRequest();
  assert.equal(
    (await api("patch", "/admin/requests/" + r.id + "/verify", "admin")).body
      .data.verification_status,
    "verified",
  );
  await api(
    "put",
    "/requests/" + r.id,
    "requester",
    requestBody({ patient_name: "Changed evidence" }),
  );
  assert.equal(
    (await api("get", "/requests/" + r.id, "requester")).body.data
      .verification_status,
    "pending",
  );
  assert.equal(
    (await api("get", "/requests/" + r.id + "/verifications", "requester")).body
      .data.length,
    1,
  );
  assert.equal(
    (await api("delete", "/requests/" + r.id, "requester")).status,
    409,
  );
  await api("patch", "/admin/requests/" + r.id + "/verify", "admin");
  const s = await api("post", "/requests/" + r.id + "/responses", "boundary", {
    status: "accepted",
  });
  assert.equal(s.status, 201);
  assert.equal(
    (
      await api(
        "patch",
        "/responses/" + s.body.data.id + "/confirm-donation",
        "requester",
        { donation_date: today() },
      )
    ).status,
    200,
  );
  assert.equal(
    (await api("get", "/requests/" + r.id, "requester")).body.data
      .verification_status,
    "verified",
  );
});
test("Admin rejection requires reason and stops responses", async () => {
  const r = await newRequest();
  assert.equal(
    (
      await api("patch", "/admin/requests/" + r.id + "/reject", "admin", {
        reason: "",
      })
    ).status,
    400,
  );
  const result = await api(
    "patch",
    "/admin/requests/" + r.id + "/reject",
    "admin",
    { reason: "Unable to verify hospital details." },
  );
  assert.equal(result.body.data.status, "rejected");
  assert.equal(
    (
      await api("post", "/requests/" + r.id + "/responses", "group0", {
        status: "accepted",
      })
    ).status,
    409,
  );
  const history = await api(
    "get",
    "/requests/" + r.id + "/verifications",
    "requester",
  );
  assert.equal(history.body.data[0].admin_id, users.admin.id);
  assert.match(history.body.data[0].reason, /hospital/);
});
test("Camp and slot creation validates ownership, bounds and overlap", async () => {
  const c = await newCamp();
  assert.equal(
    (
      await api("post", "/camps/" + c.id + "/slots", "otherorg", {
        start_time: "09:00",
        end_time: "10:00",
        capacity: 1,
      })
    ).status,
    403,
  );
  await newSlot(c);
  assert.equal(
    (
      await api("post", "/camps/" + c.id + "/slots", "organizer", {
        start_time: "09:30",
        end_time: "10:30",
        capacity: 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await api("post", "/camps/" + c.id + "/slots", "organizer", {
        start_time: "08:00",
        end_time: "09:00",
        capacity: 1,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await api("put", "/camps/" + c.id, "organizer", {
        name: "Changed",
        description: "",
        venue: "Campus",
        district: "Dhaka",
        date: offset(1),
        start_time: "09:00",
        end_time: "17:00",
      })
    ).status,
    409,
  );
});
test("Simultaneous bookings enforce capacity, duplicates and cancellation", async () => {
  await fixture("booka");
  await fixture("bookb");
  const c = await newCamp({ date: offset(3) }),
    s = await newSlot(c);
  const results = await Promise.all([
    api("post", "/slots/" + s.id + "/bookings", "booka"),
    api("post", "/slots/" + s.id + "/bookings", "bookb"),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const winner = results[0].status === 201 ? "booka" : "bookb",
    loser = winner === "booka" ? "bookb" : "booka",
    booking = results.find((r) => r.status === 201).body.data;
  assert.equal(
    (await api("post", "/slots/" + s.id + "/bookings", winner)).status,
    409,
  );
  assert.equal(
    (await api("delete", "/bookings/" + booking.id, loser)).status,
    403,
  );
  assert.equal(
    (await api("delete", "/bookings/" + booking.id, winner)).status,
    200,
  );
  assert.equal(
    (await api("post", "/slots/" + s.id + "/bookings", loser)).status,
    201,
  );
  assert.equal(
    (await api("get", "/camps/" + c.id + "/slots", loser)).body.data[0]
      .remaining,
    0,
  );
});
test("Booking restrictions and cancelled camp propagation", async () => {
  const c = await newCamp({ date: offset(3) }),
    s = await newSlot(c, 5);
  for (const n of ["recent", "unavailable"])
    assert.equal(
      (await api("post", "/slots/" + s.id + "/bookings", n)).status,
      409,
    );
  const b = await api("post", "/slots/" + s.id + "/bookings", "group5");
  assert.equal(b.status, 201);
  assert.equal(
    (await api("patch", "/camps/" + c.id + "/cancel", "organizer")).status,
    200,
  );
  assert.equal(
    (await api("post", "/slots/" + s.id + "/bookings", "group6")).status,
    409,
  );
  assert.equal(
    (
      await R.one("SELECT status FROM camp_bookings WHERE id=$1", [
        b.body.data.id,
      ])
    ).status,
    "cancelled",
  );
});
test("Attendance alone is not a donation; actual recording updates history exactly once", async () => {
  await fixture("campdonor");
  // The last slot of the day is still open whenever the tests run.
  const c = await newCamp({ start_time: "00:00", end_time: "23:59" }),
    s = await newSlot(c, 1, "23:00", "23:59");
  const b = (await api("post", "/slots/" + s.id + "/bookings", "campdonor"))
    .body.data;
  assert.equal(
    (await api("get", "/donors/me/donations", "campdonor")).body.pagination
      .total,
    0,
  );
  assert.equal(
    (
      await api("patch", "/bookings/" + b.id + "/record-donation", "otherorg", {
        attended: true,
        donated: false,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        "patch",
        "/bookings/" + b.id + "/record-donation",
        "organizer",
        { attended: true, donated: false },
      )
    ).status,
    200,
  );
  assert.equal(
    (await api("get", "/donors/me", "campdonor")).body.data.last_donation_date,
    null,
  );
  assert.equal(
    (
      await api(
        "patch",
        "/bookings/" + b.id + "/record-donation",
        "organizer",
        { attended: true, donated: true, donation_date: today() },
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await api(
        "patch",
        "/bookings/" + b.id + "/record-donation",
        "organizer",
        { attended: true, donated: true, donation_date: today() },
      )
    ).status,
    409,
  );
  assert.equal(
    (await api("get", "/donors/me", "campdonor")).body.data.last_donation_date,
    today(),
  );
  assert.equal(
    (await api("get", "/donors/me", "campdonor")).body.data.eligible,
    false,
  );
  assert.equal(
    (await api("get", "/donors/me/donations", "campdonor")).body.pagination
      .total,
    1,
  );
  assert.equal(
    (await api("patch", "/camps/" + c.id + "/complete", "organizer")).status,
    200,
  );
  assert.equal(
    (await api("post", "/slots/" + s.id + "/bookings", "group0")).status,
    409,
  );
});
test("Admin activation, deactivation and report aggregates", async () => {
  assert.equal(
    (
      await api(
        "patch",
        "/admin/users/" + users.group6.id + "/status",
        "admin",
        { is_active: false },
      )
    ).status,
    200,
  );
  assert.equal((await api("get", "/auth/me", "group6")).status, 401);
  await api("patch", "/admin/users/" + users.group6.id + "/status", "admin", {
    is_active: true,
  });
  const login = await api("post", "/auth/login", null, {
    email: "group6@example.test",
    password,
  });
  assert.equal(login.status, 200);
  for (const path of [
    "/admin/dashboard",
    "/admin/users?role=donor",
    "/admin/requests",
    "/admin/reports/districts",
    "/admin/reports/blood-groups",
    "/admin/reports/monthly",
    "/admin/reports/donations",
    "/admin/camps",
  ])
    assert.equal((await api("get", path, "admin")).status, 200, path);
  const general = (await api("get", "/admin/dashboard", "admin")).body.data;
  const count = Number(
    (await R.one("SELECT count(*) FROM donation_records")).count,
  );
  assert.equal(general.completed_donations, count);
  const district = (await api("get", "/admin/reports/districts", "admin")).body
    .data;
  assert.equal(
    district.reduce((n, r) => n + r.completed_donations, 0),
    count,
  );
  const group = (await api("get", "/admin/reports/blood-groups", "admin")).body
    .data;
  assert.equal(
    group.reduce((n, r) => n + r.completed_donations, 0),
    count,
  );
  assert.equal(
    (await api("get", "/admin/reports/monthly", "admin")).body.data.length,
    12,
  );
});
test("Admin overview counts agree with the database and stay private", async () => {
  assert.equal((await api("get", "/admin/overview", "group0")).status, 403);
  const { counts, queue, supply, activity } = (
    await api("get", "/admin/overview", "admin")
  ).body.data;
  const expected = await R.one(
    "SELECT (SELECT count(*)::int FROM blood_requests WHERE status='pending') to_verify,(SELECT count(*)::int FROM users WHERE is_active) active_users",
  );
  assert.equal(counts.to_verify, expected.to_verify);
  assert.equal(counts.active_users, expected.active_users);
  assert.ok(queue.length <= 5);
  assert.deepEqual(supply.map((s) => s.label), groups);
  assert.equal(
    supply.reduce((n, s) => n + s.ready_donors, 0),
    counts.ready_donors,
  );
  assert.equal(
    supply.reduce((n, s) => n + s.open_requests, 0),
    counts.open_requests,
  );
  assert.ok(activity.length > 0);
  const ready = await api(
    "get",
    "/donors?eligible=true&available=true&limit=100",
    "admin",
  );
  assert.equal(
    ready.body.data.filter((d) => d.is_active).length,
    counts.ready_donors,
  );
});
test("Admin request and camp date filters separate open from overdue", async () => {
  const made = (await api("post", "/requests", "requester", requestBody({ urgency: "critical" }))).body.data;
  const ids = async (query) =>
    (await api("get", "/admin/requests?limit=100&" + query, "admin")).body.data.map((r) => r.id);
  assert.ok((await ids("scope=open&urgency=critical")).includes(made.id));
  assert.ok(!(await ids("scope=overdue")).includes(made.id));
  await pool.query("UPDATE blood_requests SET required_date=CURRENT_DATE-1 WHERE id=$1", [made.id]);
  assert.ok(!(await ids("scope=open")).includes(made.id));
  assert.ok((await ids("scope=overdue")).includes(made.id));
  await pool.query("DELETE FROM blood_requests WHERE id=$1", [made.id]);
  const past = (await api("get", "/admin/camps?scope=overdue&limit=100", "admin")).body.data;
  assert.ok(past.every((c) => c.status === "upcoming" && c.date < today()));
  assert.equal((await api("get", "/admin/requests?scope=unknown", "admin")).status, 400);
});
test("Admin creates users, resets passwords and corrects donor records", async () => {
  const person = {
    name: "Added Donor",
    email: "added-donor@example.test",
    phone: "01712345678",
    district: "Dhaka",
    password: "TemporaryPass26",
    role: "donor",
    blood_group: "A+",
    last_donation_date: null,
  };
  assert.equal((await api("post", "/admin/users", "group0", person)).status, 403);
  const created = await api("post", "/admin/users", "admin", person);
  assert.equal(created.status, 201);
  assert.equal(created.body.data.password_hash, undefined);
  assert.equal((await api("post", "/admin/users", "admin", person)).status, 409);
  assert.equal(
    (await api("post", "/admin/users", "admin", { ...person, email: "second-admin@example.test", role: "admin" })).status,
    400,
  );
  const url = "/admin/users/" + created.body.data.id;
  const login = (secret) =>
    api("post", "/auth/login", null, { email: person.email, password: secret });
  const session = (await login(person.password)).body.data.token;

  assert.equal((await api("put", url + "/password", "group0", { new_password: "AnotherPass2026" })).status, 403);
  assert.equal((await api("put", url + "/password", "admin", { new_password: "short" })).status, 400);
  assert.equal((await api("put", url + "/password", "admin", { new_password: "AnotherPass2026" })).status, 200);
  assert.equal((await api("get", "/auth/me", session)).status, 401);
  assert.equal((await login(person.password)).status, 401);
  assert.equal((await login("AnotherPass2026")).status, 200);

  const record = { blood_group: "B-", last_donation_date: offset(-10), available: false };
  assert.equal((await api("put", url + "/donor", "admin", record)).status, 200);
  const shown = (await api("get", url, "admin")).body.data;
  assert.equal(shown.blood_group, "B-");
  assert.equal(shown.eligible, false);
  assert.equal(shown.available, false);
  assert.equal(shown.password_hash, undefined);
  assert.equal(shown.token_version, undefined);
  assert.equal(shown.totals.confirmed_donations, 0);
  assert.equal((await api("get", url, "group0")).status, 403);
  assert.equal((await api("put", url + "/donor", "admin", { ...record, last_donation_date: offset(1) })).status, 400);
  assert.equal((await api("put", "/admin/users/" + users.requester.id + "/donor", "admin", record)).status, 409);
});
test("Admin corrections cannot contradict confirmed donations or change admins", async () => {
  const donated = await R.one(
    "SELECT donor_id,max(donation_date) latest FROM donation_records GROUP BY donor_id LIMIT 1",
  );
  const before = await R.donorById(donated.donor_id);
  const url = "/admin/users/" + donated.donor_id + "/donor";
  for (const last_donation_date of [null, "2020-01-01"])
    assert.equal(
      (await api("put", url, "admin", { blood_group: before.blood_group, last_donation_date, available: true })).status,
      409,
    );
  assert.equal(
    (await R.donorById(donated.donor_id)).last_donation_date,
    before.last_donation_date,
  );
  assert.equal(
    (await api("put", "/admin/users/" + users.admin.id + "/password", "admin", { new_password: "AnotherPass2026" })).status,
    403,
  );
  assert.equal((await api("get", "/admin/users/" + users.admin.id, "admin")).status, 200);
});
test("Visitors see camps and verified requests without private details", async () => {
  const create = async (over) =>
    (await api("post", "/requests", "requester", requestBody({ district: "Khulna", ...over }))).body.data;
  const shown = async (query = "") =>
    (await api("get", "/public/requests?district=khulna" + query)).body.data;
  const hidden = await create({ patient_name: "Private Patient" });
  assert.deepEqual(await shown(), []);
  await api("patch", "/admin/requests/" + hidden.id + "/verify", "admin");
  const rows = await shown();
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["bags_needed", "blood_group", "district", "required_date", "urgency"]);
  assert.equal((await shown("&blood_group=" + encodeURIComponent(hidden.blood_group))).length, 1);
  assert.equal((await shown("&blood_group=B-")).length, 0);
  await pool.query("UPDATE blood_requests SET required_date=CURRENT_DATE-1 WHERE id=$1", [hidden.id]);
  assert.deepEqual(await shown(), []);
  await pool.query("DELETE FROM blood_requests WHERE id=$1", [hidden.id]);

  const camp = (await api("post", "/camps", "organizer", {
    name: "Open Camp", description: "", venue: "Town Hall", district: "Khulna", date: offset(3), start_time: "09:00", end_time: "12:00",
  })).body.data;
  await api("post", "/camps/" + camp.id + "/slots", "organizer", { start_time: "09:00", end_time: "10:00", capacity: 4 });
  const camps = (await api("get", "/public/camps?district=Khulna")).body.data;
  assert.equal(camps.length, 1);
  assert.equal(camps[0].places_left, 4);
  assert.deepEqual(Object.keys(camps[0]).sort(), ["date", "description", "district", "end_time", "name", "places_left", "slots", "start_time", "venue"]);
  await api("patch", "/camps/" + camp.id + "/cancel", "organizer");
  assert.equal((await api("get", "/public/camps?district=Khulna")).body.data.length, 0);

  assert.deepEqual((await api("get", "/public/compatibility")).body.data, compatible);
  for (const path of ["/camps", "/requests", "/donors", "/admin/overview"])
    assert.equal((await api("get", path)).status, 401, path);
});
test("A finished time slot cannot be booked and is not counted as free", async () => {
  await fixture("lateslot");
  const c = await newCamp({ district: "Sylhet", start_time: "00:00", end_time: "23:59" });
  const over = await newSlot(c, 3, "00:00", "00:01"), open = await newSlot(c, 2, "23:00", "23:59");
  const late = await api("post", "/slots/" + over.id + "/bookings", "lateslot");
  if (timeNow() >= "00:01:00") {
    assert.equal(late.status, 409);
    assert.match(late.body.error.message, /already ended/);
    const [camp] = (await api("get", "/public/camps?district=sylhet")).body.data;
    assert.equal(camp.places_left, 2);
    assert.equal(camp.slots, 2);
  }
  assert.equal((await api("post", "/slots/" + open.id + "/bookings", "lateslot")).status, 201);
});
test("A camp that donors have attended can be completed but not cancelled", async () => {
  await fixture("visitor");
  const c = await newCamp({ start_time: "00:00", end_time: "23:59" }), s = await newSlot(c, 1, "23:00", "23:59");
  const b = (await api("post", "/slots/" + s.id + "/bookings", "visitor")).body.data;
  await api("patch", "/bookings/" + b.id + "/record-donation", "organizer", { attended: true, donated: true, donation_date: today() });
  assert.equal((await api("patch", "/camps/" + c.id + "/cancel", "organizer")).status, 409);
  assert.equal((await api("patch", "/camps/" + c.id + "/complete", "organizer")).status, 200);
});
test("Camps still to come are listed soonest first", async () => {
  await newCamp({ name: "Later camp", district: "Barishal", date: offset(9) });
  await newCamp({ name: "Sooner camp", district: "Barishal", date: offset(2) });
  const names = async (query) => (await api("get", "/camps?district=Barishal" + query, "group0")).body.data.map((c) => c.name);
  assert.deepEqual(await names("&status=upcoming"), ["Sooner camp", "Later camp"]);
  assert.deepEqual(await names(""), ["Later camp", "Sooner camp"]);
});
test("Unusual text and dates get a clear answer, never a server error", async () => {
  const profile = { name: "Bad\u0000name", phone: "01712345678", district: "Dhaka" };
  assert.equal((await api("put", "/users/me", "requester", profile)).status, 400);
  assert.equal((await api("get", "/admin/users?q=%00", "admin")).status, 400);
  assert.equal((await api("get", "/admin/users?q=%25", "admin")).body.pagination.total, 0);
  assert.equal((await api("get", "/admin/users?q=_", "admin")).body.pagination.total, 0);
  for (const required_date of [offset(-1), offset(366), "9999-12-31"])
    assert.equal((await api("post", "/requests", "requester", requestBody({ required_date }))).status, 400, required_date);
  const again = await api("post", "/auth/register", null, { name: "Again", email: "requester@example.test", password, role: "requester", phone: "01712345678", district: "Dhaka" });
  assert.equal(again.status, 409);
  assert.match(again.body.error.message, /email already exists/);
  const large = await api("post", "/auth/login", null, { email: "a@example.test", password: "x".repeat(40000) });
  assert.equal(large.status, 413);
});
test("District spellings and phone numbers are saved in one form", async () => {
  const saved = async (over) => api("put", "/users/me", "group7", { name: "Group Seven", phone: "01712345678", district: "Dhaka", ...over });
  assert.equal((await saved({ district: " chittagong " })).body.data.district, "Chattogram");
  assert.equal((await saved({ district: "Cox’s bazar" })).body.data.district, "Cox's Bazar");
  assert.equal((await saved({ phone: "+880 1812-345678" })).body.data.phone, "01812345678");
  assert.equal((await saved({ phone: "(02) 55668200" })).body.data.phone, "0255668200");
  for (const phone of ["0--------", "0171234567", "00000000"]) assert.equal((await saved({ phone })).status, 400, phone);
  const unknown = await saved({ district: "Atlantis" });
  assert.equal(unknown.status, 400);
  assert.match(unknown.body.error.details[0].message, /64 districts/);
  await saved({});
});
test("The district migration joins old spellings", async () => {
  const old = await fixture("oldspelling", "donor", "B+", "Chittagong");
  await fixture("oldcase", "donor", "B+", "cox's bazar");
  await pool.query("DELETE FROM schema_migrations WHERE name='002_district_names.sql'");
  await migrate();
  const rows = (await pool.query("SELECT name,district FROM users WHERE name LIKE 'old%' ORDER BY name")).rows;
  assert.deepEqual(rows.map((r) => r.district), ["Cox's Bazar", "Chattogram"]);
  assert.ok(old.id);
});
test("The browser suggests the same districts the server accepts", async () => {
  const { districts } = require("../src/utils/districts");
  const script = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../client/assets/js/app.js"), "utf8");
  const list = /const districts = (\[[^\]]*\]);/.exec(script)[1];
  assert.deepEqual(require("node:vm").runInNewContext(list + ".slice()").join(), districts.join());
});
test("Donor names and phone numbers wait for an admin's verification", async () => {
  const donor = await fixture("private", "donor", "O-", "Rangpur");
  const r = await newRequest({ district: "Rangpur" });
  const donors = async (as) => (await api("get", "/requests/" + r.id + "/matching-donors", as)).body.data;
  const phones = async () => (await api("get", "/requests/" + r.id + "/responses", "requester")).body.data.map((s) => s.phone);
  assert.deepEqual((await donors("requester")).map((d) => [d.id, d.name]), [[donor.id, null]]);
  assert.equal((await donors("admin"))[0].name, "private");
  await api("post", "/requests/" + r.id + "/responses", "private", { status: "accepted" });
  assert.deepEqual(await phones(), [null]);
  await api("patch", "/admin/requests/" + r.id + "/verify", "admin");
  assert.equal((await donors("requester"))[0].name, "private");
  assert.deepEqual(await phones(), ["01712345678"]);
  await api("patch", "/requests/" + r.id + "/close", "requester");
  assert.deepEqual(await phones(), [null]);
});
test("A donor cannot collect contact numbers by accepting many requests", async () => {
  await fixture("collector", "donor", "O-", "Rajshahi");
  const accept = (id) => api("post", "/requests/" + id + "/responses", "collector", { status: "accepted" });
  const made = [];
  for (let i = 0; i < 6; i++) made.push(await newRequest({ district: "Rajshahi" }));
  // Neither cancelling nor declining after reading the number makes room for more.
  for (const [i, r] of made.slice(0, 5).entries()) {
    const s = await accept(r.id);
    assert.equal(s.status, 201);
    await api("patch", "/responses/" + s.body.data.id + (i % 2 ? "/decline" : "/cancel"), "collector");
  }
  assert.equal((await accept(made[5].id)).status, 409);
  const declined = await api("post", "/requests/" + made[5].id + "/responses", "collector", { status: "declined" });
  assert.equal(declined.status, 201);
  assert.equal((await api("patch", "/responses/" + declined.body.data.id + "/accept", "collector")).status, 409);
  const shown = (await api("get", "/donors/me/matching-requests", "collector")).body.data;
  assert.deepEqual(shown.map((r) => r.id).sort(), [made[1].id, made[3].id, made[5].id].sort());
  for (const r of made) await api("patch", "/requests/" + r.id + "/close", "requester");
});
test("An open request stays in the verification queue until an admin has checked it", async () => {
  await fixture("firstbag", "donor", "O-", "Pabna");
  const r = await newRequest({ district: "Pabna", bags: 2 });
  const s = await api("post", "/requests/" + r.id + "/responses", "firstbag", { status: "accepted" });
  assert.equal((await api("patch", "/responses/" + s.body.data.id + "/confirm-donation", "admin", { donation_date: today() })).status, 200);
  const waiting = async () => (await api("get", "/admin/requests?verification=pending&limit=100", "admin")).body.data.find((x) => x.id === r.id);
  assert.equal((await waiting()).status, "in_progress");
  const seen = (await waiting()).updated_at;
  await pool.query("UPDATE blood_requests SET updated_at=now()+interval '1 second' WHERE id=$1", [r.id]);
  assert.equal((await api("patch", "/admin/requests/" + r.id + "/verify", "admin", { seen })).status, 409);
  assert.equal((await api("patch", "/admin/requests/" + r.id + "/verify", "admin", { seen: (await waiting()).updated_at })).status, 200);
  assert.equal(await waiting(), undefined);
});
test("A donation frees the donor's other commitments", async () => {
  await fixture("generous", "donor", "O-", "Natore");
  const first = await newRequest({ district: "Natore" }), second = await newRequest({ district: "Natore" });
  const soon = await newCamp({ district: "Natore", date: offset(20) }), later = await newCamp({ district: "Natore", date: offset(130) });
  const [a, b] = [await newSlot(soon), await newSlot(later)];
  for (const slot of [a, b]) assert.equal((await api("post", "/slots/" + slot.id + "/bookings", "generous")).status, 201);
  const accepted = await api("post", "/requests/" + first.id + "/responses", "generous", { status: "accepted" });
  await api("post", "/requests/" + second.id + "/responses", "generous", { status: "accepted" });
  await api("patch", "/admin/requests/" + first.id + "/verify", "admin");
  assert.equal((await api("patch", "/responses/" + accepted.body.data.id + "/confirm-donation", "requester", { donation_date: today() })).status, 200);
  const answers = (await api("get", "/donors/me/responses", "generous")).body.data;
  assert.equal(answers.find((s) => s.request_id === first.id).status, "confirmed");
  assert.equal(answers.find((s) => s.request_id === second.id).status, "cancelled");
  const visits = (await api("get", "/bookings/me", "generous")).body.data;
  assert.equal(visits.find((v) => v.slot_id === a.id).status, "cancelled");
  assert.equal(visits.find((v) => v.slot_id === b.id).status, "booked");
});
test("Deactivated accounts no longer reach other people", async () => {
  await fixture("gonerequester", "requester", null, "Feni");
  await fixture("goneorganizer", "organizer", null, "Feni");
  await fixture("gonedonor", "donor", "O-", "Feni");
  await fixture("fenidonor", "donor", "O-", "Feni");
  const setActive = (name, is_active) => api("patch", "/admin/users/" + users[name].id + "/status", "admin", { is_active });
  const r = (await api("post", "/requests", "gonerequester", requestBody({ district: "Feni" }))).body.data;
  await api("patch", "/admin/requests/" + r.id + "/verify", "admin");
  const camp = (await api("post", "/camps", "goneorganizer", { name: "Feni camp", venue: "Town hall", district: "Feni", date: offset(4), start_time: "09:00", end_time: "12:00" })).body.data;
  const slot = (await api("post", "/camps/" + camp.id + "/slots", "goneorganizer", { start_time: "09:00", end_time: "10:00", capacity: 1 })).body.data;
  const publicCount = async (kind) => (await api("get", "/public/" + kind + "?district=Feni")).body.pagination.total;
  assert.deepEqual([await publicCount("requests"), await publicCount("camps")], [1, 1]);

  assert.equal((await api("post", "/slots/" + slot.id + "/bookings", "gonedonor")).status, 201);
  assert.equal((await api("post", "/slots/" + slot.id + "/bookings", "fenidonor")).status, 409);
  await setActive("gonedonor", false);
  assert.equal((await api("post", "/slots/" + slot.id + "/bookings", "fenidonor")).status, 201);

  await setActive("gonerequester", false);
  await setActive("goneorganizer", false);
  assert.deepEqual([await publicCount("requests"), await publicCount("camps")], [0, 0]);
  assert.equal((await api("get", "/donors/me/matching-requests", "fenidonor")).body.pagination.total, 0);
  assert.equal((await api("post", "/requests/" + r.id + "/responses", "fenidonor", { status: "accepted" })).status, 409);
  assert.equal((await api("get", "/camps?district=Feni", "fenidonor")).body.pagination.total, 0);
  assert.equal((await api("get", "/camps?district=Feni", "admin")).body.pagination.total, 1);
  assert.equal((await setActive("admin", false)).status, 400);
});
test("A password change needs the right current password and a new one", async () => {
  await fixture("changer");
  const change = (current_password, new_password) => api("put", "/users/me/password", "changer", { current_password, new_password });
  assert.equal((await change("WrongPassword!1", "AnotherPassword!2")).status, 400);
  assert.equal((await change(password, password)).status, 400);
  assert.equal((await change(password, "AnotherPassword!2")).status, 200);
  assert.equal((await api("get", "/auth/me", "changer")).status, 401);
});
test("The database and the application agree on today", async () => {
  const { rows } = await pool.query("SELECT CURRENT_DATE AS date,to_char(LOCALTIME,'HH24:MI') AS time");
  assert.equal(rows[0].date, today());
  assert.equal(rows[0].time, timeNow().slice(0, 5));
});
test("Password change and logout revoke JWTs", async () => {
  await fixture("sessions");
  assert.equal(
    (
      await api("put", "/users/me/password", "sessions", {
        current_password: password,
        new_password: "ChangedPassword2026!",
      })
    ).status,
    200,
  );
  assert.equal((await api("get", "/auth/me", "sessions")).status, 401);
  const login = await api("post", "/auth/login", null, {
    email: "sessions@example.test",
    password: "ChangedPassword2026!",
  });
  assert.equal(login.status, 200);
  const t = login.body.data.token;
  assert.equal((await api("post", "/auth/logout", t)).status, 200);
  assert.equal((await api("get", "/auth/me", t)).status, 401);
});
test("Malformed identifiers, SQL injection search and pagination are safe", async () => {
  assert.equal(
    (await api("get", "/requests/not-a-uuid", "requester")).status,
    400,
  );
  assert.equal(
    (await api("get", "/requests?limit=1000", "requester")).status,
    400,
  );
  assert.equal(
    (
      await api(
        "get",
        "/requests?q=" + encodeURIComponent("'; DROP TABLE users;--"),
        "requester",
      )
    ).status,
    200,
  );
  assert.ok((await R.one("SELECT count(*) FROM users")).count > 0);
});

test("Browser session survives page requests, blocks cross-origin writes and is revoked on logout", async () => {
  const origin = require("../src/config/env").origin;
  const credentials = { email: "requester@example.test", password };
  const client = request.agent(app);
  await client.post("/api/auth/session").set("Origin", "https://elsewhere.example").send(credentials).expect(403);
  const login = await client.post("/api/auth/session").set("Origin", origin).send(credentials).expect(200);
  assert.equal(login.body.data.token, undefined);
  assert.match(login.headers["set-cookie"][0], /HttpOnly.*SameSite=Strict/i);
  const me = await client.get("/api/auth/me").expect(200);
  assert.equal(me.body.data.role, "requester");
  assert.equal(me.headers["cache-control"], "no-store");
  await client.get("/pages/dashboard.html").expect(200);
  await client.get("/api/dashboard").expect(200);
  await client.post("/api/auth/logout").set("Origin", "https://elsewhere.example").expect(403);
  const logout = await client.post("/api/auth/logout").set("Origin", origin).expect(200);
  assert.match(logout.headers["set-cookie"][0], /expires=/i);
  await client.get("/api/auth/me").expect(401);
  await request(app).get("/api/auth/me").set("Cookie", login.headers["set-cookie"][0].split(";")[0]).expect(401);
});

test("Request details and contact numbers follow ownership and donor response", async () => {
  const owner = await fixture("privacy-owner", "requester");
  await fixture("privacy-donor", "donor");
  await fixture("privacy-unmatched", "donor", "O-", "Sylhet");
  const create = await api("post", "/requests", "privacy-owner", requestBody({ patient_name: "Private Name" }));
  assert.equal(create.status, 201);
  const id = create.body.data.id;
  const route = "/requests/" + id;
  const list = await api("get", "/requests", "other");
  assert.ok(list.body.data.every((r) => r.requester_id !== owner.id));
  assert.equal((await api("get", route, "other")).status, 404);
  assert.equal((await api("get", route, "organizer")).status, 404);
  assert.equal((await api("get", route, "privacy-unmatched")).status, 404);
  assert.equal((await api("get", route + "/my-response", "privacy-unmatched")).status, 404);
  assert.equal((await api("get", "/requests", "privacy-donor")).status, 403);
  const detail = (await api("get", route, "privacy-donor")).body.data;
  assert.equal(detail.hospital_name, "Test Hospital");
  for (const field of ["patient_name", "contact_phone", "description"]) assert.equal(detail[field], undefined);
  const matches = (await api("get", "/donors/me/matching-requests?limit=100", "privacy-donor")).body.data;
  assert.ok(matches.some((r) => r.id === id));
  assert.ok(matches.every((r) => !("patient_name" in r) && !("contact_phone" in r)));
  const donors = (await api("get", route + "/matching-donors", "privacy-owner")).body.data;
  assert.ok(donors.every((d) => !("phone" in d)));
  assert.equal((await api("post", route + "/responses", "privacy-donor", { status: "accepted" })).status, 201);
  assert.equal((await api("get", route, "privacy-donor")).body.data.contact_phone, "01712345678");
  assert.equal((await api("patch", route + "/close", "privacy-owner")).status, 200);
  assert.equal((await api("get", route, "privacy-donor")).body.data.contact_phone, undefined);
});

test("Concurrent bookings for two slots in one camp reserve only one place per donor", async () => {
  await fixture("multiple-slots", "donor");
  const camp = await newCamp({ date: offset(3) });
  const first = await newSlot(camp);
  const second = await newSlot(camp, 1, "11:00", "12:00");
  const results = await Promise.all([first, second].map((s) =>
    api("post", "/slots/" + s.id + "/bookings", "multiple-slots"),
  ));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const winner = results.find((r) => r.status === 201).body.data;
  assert.equal((await api("delete", "/bookings/" + winner.id, "multiple-slots")).status, 200);
  const unused = winner.slot_id === first.id ? second.id : first.id;
  assert.equal((await api("post", "/slots/" + unused + "/bookings", "multiple-slots")).status, 201);
});

test("Malformed JSON returns a generic error response", async () => {
  const response = await request(app).post("/api/auth/session").type("json").send('{"broken"').expect(400);
  assert.equal(response.body.error.message, "Invalid JSON request body.");
});
