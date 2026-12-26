const { pool } = require("../config/db");
const one = async (sql, p = [], db = pool) => (await db.query(sql, p)).rows[0];
const many = async (sql, p = [], db = pool) => (await db.query(sql, p)).rows;
// A search term is plain text: % and _ must not act as wildcards.
const contains = (q) => "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
const publicUser = (u) => {
  if (!u) return u;
  const { password_hash, token_version, ...safe } = u;
  return safe;
};
const userById = (id, db = pool, lock = false) =>
  one(
    "SELECT * FROM users WHERE id=$1" + (lock ? " FOR UPDATE" : ""),
    [id],
    db,
  );
const donorById = (id, db = pool, lock = false) =>
  one(
    "SELECT u.id,u.name,u.email,u.phone,u.district,u.is_active,d.* FROM users u JOIN donor_profiles d ON d.user_id=u.id WHERE u.id=$1" +
      (lock ? " FOR UPDATE OF u,d" : ""),
    [id],
    db,
  );
async function page(sql, p = [], paging = { page: 1, limit: 20 }, db = pool) {
  const count = await one(
    "SELECT count(*)::int AS total FROM (" + sql + ") q",
    p,
    db,
  );
  const data = await many(
    sql + " LIMIT $" + (p.length + 1) + " OFFSET $" + (p.length + 2),
    [...p, paging.limit, (paging.page - 1) * paging.limit],
    db,
  );
  return {
    data,
    pagination: {
      ...paging,
      total: count.total,
      pages: Math.ceil(count.total / paging.limit),
    },
  };
}
module.exports = { one, many, contains, publicUser, userById, donorById, page };
