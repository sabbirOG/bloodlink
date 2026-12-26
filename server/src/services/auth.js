const bcrypt = require("bcrypt"),
  jwt = require("jsonwebtoken"),
  env = require("../config/env");
const { transaction } = require("../config/db");
const R = require("../repositories");
const { fail, eligibility } = require("../utils/domain");
async function register(v) {
  const hash = await bcrypt.hash(v.password, 12);
  return transaction(async (db) => {
    const user = await R.one(
      "INSERT INTO users(name,email,password_hash,role,phone,district) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
      [v.name, v.email, hash, v.role, v.phone, v.district],
      db,
    );
    if (v.role === "donor")
      await db.query(
        "INSERT INTO donor_profiles(user_id,blood_group,last_donation_date) VALUES($1,$2,$3)",
        [user.id, v.blood_group, v.last_donation_date || null],
      );
    return R.publicUser(user);
  });
}
async function login(v) {
  const u = await R.one("SELECT * FROM users WHERE email=$1", [v.email]);
  const valid = await bcrypt.compare(
    v.password,
    u?.password_hash ||
      "$2b$12$eImiTXuWVxfM37uY4JANjQ7EwfhH2DhuRO4bc5GH0QcP7JBrnDrMC",
  );
  fail(
    !u || !valid || !u.is_active,
    401,
    "Invalid credentials or inactive account.",
  );
  return {
    user: R.publicUser(u),
    token: jwt.sign({ version: u.token_version }, env.secret, {
      subject: u.id,
      expiresIn: "2h",
      algorithm: "HS256",
    }),
  };
}
async function logout(user) {
  await R.one(
    "UPDATE users SET token_version=token_version+1,updated_at=now() WHERE id=$1 RETURNING id",
    [user.id],
  );
  return { message: "Logged out. All current sessions have been revoked." };
}
async function me(user) {
  let u = R.publicUser(await R.userById(user.id));
  if (u.role === "donor") {
    const d = await R.donorById(u.id);
    u = {
      ...u,
      blood_group: d.blood_group,
      last_donation_date: d.last_donation_date,
      available: d.available,
      ...eligibility(d.last_donation_date, env.gap),
    };
  }
  return u;
}
async function profile(user, v) {
  return R.publicUser(
    await R.one(
      "UPDATE users SET name=$2,phone=$3,district=$4,updated_at=now() WHERE id=$1 RETURNING *",
      [user.id, v.name, v.phone, v.district],
    ),
  );
}
async function password(user, v) {
  // Hashing is slow on purpose, so it must not hold a database connection or a row lock.
  const u = await R.userById(user.id);
  fail(
    !(await bcrypt.compare(v.current_password, u.password_hash)),
    400,
    "Current password is incorrect.",
  );
  fail(
    v.current_password === v.new_password,
    400,
    "Choose a password that is different from the current one.",
  );
  const changed = await R.one(
    "UPDATE users SET password_hash=$2,token_version=token_version+1,updated_at=now() WHERE id=$1 AND password_hash=$3 RETURNING id",
    [u.id, await bcrypt.hash(v.new_password, 12), u.password_hash],
  );
  fail(!changed, 409, "Your password was changed at the same moment. Please log in again.");
  return { message: "Password changed. Please log in again." };
}
module.exports = { register, login, logout, me, profile, password };
