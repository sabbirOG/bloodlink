const { Pool, types } = require("pg");
require("./load-env");
types.setTypeParser(1082, (v) => v);
const url =
  process.env.NODE_ENV === "test"
    ? process.env.TEST_DATABASE_URL
    : process.env.DATABASE_URL;
if (!url) throw Error("Database URL required (TEST_DATABASE_URL when testing)");
const pool = new Pool({
  connectionString: url,
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  options: "-c timezone=UTC",
});
pool.on("error", () => console.error("Idle database connection failed"));
async function transaction(work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const r = await work(db);
    await db.query("COMMIT");
    return r;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
module.exports = { pool, transaction };
