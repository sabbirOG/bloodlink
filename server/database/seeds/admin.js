
const bcrypt = require("bcrypt");
const { pool } = require("../../src/config/db");
(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD ||
    ADMIN_PASSWORD.length < 10 ||
    Buffer.byteLength(ADMIN_PASSWORD) > 72
  )
    throw Error("Set ADMIN_EMAIL and a 10-72 byte ADMIN_PASSWORD");
  const r = await pool.query(
    "INSERT INTO users(name,email,password_hash,role,phone,district) VALUES('Network Admin',$1,$2,'admin',$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id",
    [
      ADMIN_EMAIL.toLowerCase(),
      await bcrypt.hash(ADMIN_PASSWORD, 12),
      process.env.ADMIN_PHONE || "01700000000",
      process.env.ADMIN_DISTRICT || "Dhaka",
    ],
  );
  console.log(
    r.rowCount
      ? "Admin created."
      : "Email already exists; no account was changed.",
  );
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
