const jwt = require("jsonwebtoken"),
  env = require("../config/env");
const { userById, publicUser } = require("../repositories");
const { fail } = require("../utils/domain");
const { sessionToken, browserOriginAllowed } = require("./session");
async function auth(req, res, next) {
  try {
    const authorization = req.get("Authorization");
    const bearer = /^Bearer (\S+)$/i.exec(authorization || "")?.[1];
    const token = authorization ? bearer : sessionToken(req);
    fail(
      !authorization && token && !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        !browserOriginAllowed(req),
      403,
      "This action requires a same-origin request.",
    );
    let claims;
    try {
      claims = jwt.verify(
        token,
        env.secret,
        { algorithms: ["HS256"] },
      );
    } catch {
      return res
        .status(401)
        .json({ error: { message: "Please log in to continue." } });
    }
    const user = await userById(claims.sub);
    fail(
      !user || !user.is_active || user.token_version !== claims.version,
      401,
      "Session expired or account inactive.",
    );
    req.user = publicUser(user);
    next();
  } catch (e) {
    next(e);
  }
}
const roles =
  (...allowed) =>
  (req, res, next) =>
    allowed.includes(req.user.role)
      ? next()
      : res
          .status(403)
          .json({
            error: { message: "This action is not available for your role." },
          });
module.exports = { auth, roles };
