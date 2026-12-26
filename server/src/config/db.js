const { Pool, types } = require("pg");
const { attachDatabasePool } = require("@vercel/functions");
require("./load-env");
const { timeZone } = require("../utils/domain");
types.setTypeParser(1082, (v) => v);
const url =
  process.env.NODE_ENV === "test"
    ? process.env.TEST_DATABASE_URL
    : // The pooled address rejects the session settings below, so prefer the direct one.
      process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw Error("Database URL required (TEST_DATABASE_URL when testing)");
const pool = new Pool({
  connectionString: url,
  max: process.env.VERCEL ? 4 : 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  // CURRENT_DATE and monthly totals then agree with today() in the application.
  options: "-c timezone=" + timeZone,
});
// Lets Vercel close idle connections before pausing the function.
if (process.env.VERCEL) attachDatabasePool(pool);
pool.on("error", () => console.error("Idle database connection failed"));
async function transaction(work) {
  const db = await pool.connect();
  // Without a listener, a connection dropped by the database would stop the whole server.
  const dropped = () => console.error("Database connection dropped during a transaction");
  db.on("error", dropped);
  try {
    await db.query("BEGIN");
    const r = await work(db);
    await db.query("COMMIT");
    return r;
  } catch (e) {
    // A failed rollback must not hide the original error.
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.removeListener("error", dropped);
    db.release();
  }
}
module.exports = { pool, transaction };
