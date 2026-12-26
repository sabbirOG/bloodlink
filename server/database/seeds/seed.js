
const bcrypt = require("bcrypt");
const { pool, transaction } = require("../../src/config/db");
const { one } = require("../../src/repositories");
const { groups, daysFromToday: dateAfter } = require("../../src/utils/domain");
async function seed() {
  if (process.env.NODE_ENV === "production")
    throw Error(
      "Demo seeding is disabled in production. Use the separate admin seed.",
    );
  const host = new URL(process.env.DATABASE_URL).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host) && process.env.ALLOW_REMOTE_DEMO !== "yes")
    throw Error(
      "This database is not on this computer. Set ALLOW_REMOTE_DEMO=yes only if demo accounts belong there.",
    );
  const { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_PASSWORD } = process.env;
  if (
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD ||
    !DEMO_PASSWORD ||
    [ADMIN_PASSWORD, DEMO_PASSWORD].some(
      (x) => x.length < 10 || Buffer.byteLength(x) > 72,
    )
  )
    throw Error(
      "Set ADMIN_EMAIL, ADMIN_PASSWORD and DEMO_PASSWORD (10-72 bytes).",
    );
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12),
    adminHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(7366282)");
    if (
      await one(
        "SELECT 1 FROM users WHERE email='requester@example.test'",
        [],
        db,
      )
    )
      throw Error(
        "Demo data already exists. Seed skipped without overwriting any records.",
      );
    async function user(
      name,
      email,
      role,
      password_hash = hash,
      district = "Dhaka",
    ) {
      return one(
        "INSERT INTO users(name,email,password_hash,role,phone,district) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
        [name, email, password_hash, role, "01712345678", district],
        db,
      );
    }
    const admin =
      (await one(
        "INSERT INTO users(name,email,password_hash,role,phone,district) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(email) DO NOTHING RETURNING *",
        [
          "Network Admin",
          ADMIN_EMAIL.toLowerCase(),
          adminHash,
          "admin",
          "01712345678",
          "Dhaka",
        ],
        db,
      )) ||
      (await one(
        "SELECT * FROM users WHERE email=$1",
        [ADMIN_EMAIL.toLowerCase()],
        db,
      ));
    if (admin.role !== "admin")
      throw Error("Admin email belongs to a non-admin account.");
    const req = await user(
        "City Hospital Desk",
        "requester@example.test",
        "requester",
      ),
      org = await user(
        "UIU Volunteer Network",
        "organizer@example.test",
        "organizer",
      );
    const donors = [];
    for (let i = 0; i < groups.length; i++) {
      const u = await user(
        [
          "Ayesha",
          "Sabbir",
          "Nusrat",
          "Rafi",
          "Maliha",
          "Fahim",
          "Tania",
          "Imran",
        ][i] + " Ahmed",
        i === 0 ? "donor@example.test" : "donor" + (i + 1) + "@example.test",
        "donor",
      );
      await db.query(
        "INSERT INTO donor_profiles(user_id,blood_group,last_donation_date,available) VALUES($1,$2,$3,$4)",
        [
          u.id,
          groups[i],
          i === 2 ? dateAfter(-30) : i === 3 ? dateAfter(-150) : null,
          i !== 4,
        ],
      );
      donors.push(u);
    }
    for (const [email, district, active] of [
      ["donor-chattogram@example.test", "Chattogram", true],
      ["donor-inactive@example.test", "Dhaka", false],
    ]) {
      const u = await user("Community Donor", email, "donor", hash, district);
      await db.query(
        "INSERT INTO donor_profiles(user_id,blood_group) VALUES($1,'O-')",
        [u.id],
      );
      await db.query("UPDATE users SET is_active=$2 WHERE id=$1", [
        u.id,
        active,
      ]);
    }
    async function request(name, group, bags, urgency, days = 5) {
      return one(
        "INSERT INTO blood_requests(requester_id,patient_name,blood_group,bags,hospital_name,hospital_address,district,required_date,contact_phone,description,urgency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",
        [
          req.id,
          name,
          group,
          bags,
          "City General Hospital",
          "Badda, Dhaka",
          "Dhaka",
          dateAfter(days),
          "01812345678",
          "Development demonstration record. Coordinate with the hospital before travelling.",
          urgency,
        ],
        db,
      );
    }
    const r1 = await request("Patient Rahman", "A+", 2, "urgent"),
      r2 = await request("Patient Karim", "AB+", 3, "normal"),
      r3 = await request("Patient Akter", "O-", 1, "critical");
    await db.query(
      "INSERT INTO donation_responses(request_id,donor_id,status) VALUES($1,$2,'accepted'),($3,$4,'declined')",
      [r1.id, donors[0].id, r2.id, donors[7].id],
    );
    await db.query(
      "INSERT INTO request_verifications(request_id,admin_id,status) VALUES($1,$2,'verified')",
      [r1.id, admin.id],
    );
    await db.query(
      "UPDATE blood_requests SET status='verified',verification_status='verified' WHERE id=$1",
      [r1.id],
    );
    const old = await request(
      "Completed demo patient",
      "B-",
      1,
      "normal",
      -150,
    );
    await db.query(
      "UPDATE blood_requests SET created_at=$2::date WHERE id=$1",
      [old.id, dateAfter(-150)],
    );
    const response = await one(
      "INSERT INTO donation_responses(request_id,donor_id,status) VALUES($1,$2,'confirmed') RETURNING id",
      [old.id, donors[3].id],
      db,
    );
    await db.query(
      "INSERT INTO donation_records(donor_id,response_id,donation_date,blood_group,district,confirmed_by) VALUES($1,$2,$3,$4,$5,$6)",
      [donors[3].id, response.id, dateAfter(-150), "B-", "Dhaka", req.id],
    );
    await db.query(
      "UPDATE blood_requests SET fulfilled_bags=1,status='completed' WHERE id=$1",
      [old.id],
    );
    for (const [name, days] of [
      ["UIU Community Blood Drive", 7],
      ["Today: Community Donation Camp", 0],
    ]) {
      const c = await one(
        "INSERT INTO blood_camps(organizer_id,name,description,venue,district,date,start_time,end_time) VALUES($1,$2,$3,$4,'Dhaka',$5,'09:00','16:00') RETURNING id",
        [
          org.id,
          name,
          "A community blood donation event with professional screening.",
          "UIU Campus, Madani Avenue",
          dateAfter(days),
        ],
        db,
      );
      const s = await one(
        "INSERT INTO camp_slots(camp_id,start_time,end_time,capacity) VALUES($1,'09:00','10:00',5) RETURNING id",
        [c.id],
        db,
      );
      await db.query(
        "INSERT INTO camp_slots(camp_id,start_time,end_time,capacity) VALUES($1,'10:00','11:00',5)",
        [c.id],
      );
      await db.query(
        "INSERT INTO camp_bookings(slot_id,donor_id) VALUES($1,$2)",
        [s.id, donors[1].id],
      );
    }
  });
  const fs = require('node:fs'), path = require('node:path');
  const accounts = '# Development-only demo accounts\n\nThese synthetic accounts are for the local demonstration only. Fresh installations generate new passwords via setup-env and seed; this file is regenerated by the demo seed. Never use these credentials for production.\n\n| Role | Email | Password |\n| --- | --- | --- |\n| Admin | '+ADMIN_EMAIL+' | '+ADMIN_PASSWORD+' |\n| Donor | donor@example.test | '+DEMO_PASSWORD+' |\n| Requester | requester@example.test | '+DEMO_PASSWORD+' |\n| Organizer | organizer@example.test | '+DEMO_PASSWORD+' |\n';
  // Keep an existing file: its passwords may belong to another database or have been changed since.
  const file = path.resolve(__dirname, '../../../docs/DEMO_ACCOUNTS.md');
  if (fs.existsSync(file)) console.log("docs/DEMO_ACCOUNTS.md already exists and was not changed.");
  else fs.writeFileSync(file, accounts);
  console.log("Development accounts created:");
  console.log("Admin: " + ADMIN_EMAIL + " / " + ADMIN_PASSWORD);
  console.log("Donor: donor@example.test / " + DEMO_PASSWORD);
  console.log("Requester: requester@example.test / " + DEMO_PASSWORD);
  console.log("Organizer: organizer@example.test / " + DEMO_PASSWORD);
}
if (require.main === module)
  seed()
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
module.exports = seed;
