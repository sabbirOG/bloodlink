
const fs = require("node:fs"),
  path = require("node:path");
const { pool, transaction } = require("../src/config/db");
async function migrate() {
  await transaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(7366281)");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const name of fs
      .readdirSync(path.join(__dirname, "migrations"))
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      if (
        !(
          await db.query("SELECT 1 FROM schema_migrations WHERE name=$1", [
            name,
          ])
        ).rowCount
      ) {
        await db.query(
          fs.readFileSync(path.join(__dirname, "migrations", name), "utf8"),
        );
        await db.query("INSERT INTO schema_migrations(name) VALUES($1)", [
          name,
        ]);
        console.log("Applied " + name);
      }
    }
  });
}
if (require.main === module)
  migrate()
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
module.exports = migrate;
