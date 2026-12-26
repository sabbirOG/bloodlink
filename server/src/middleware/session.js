const env = require("../config/env");

const name = env.production ? "__Host-bloodlink_session" : "bloodlink_session";
const options = { httpOnly: true, secure: env.production, sameSite: "strict", path: "/" };

function sessionToken(req) {
  const prefix = name + "=";
  const cookie = (req.get("Cookie") || "").split(";").map((item) => item.trim())
    .find((item) => item.startsWith(prefix));
  return cookie?.slice(prefix.length);
}

function browserOriginAllowed(req) {
  const origin = req.get("Origin");
  const site = req.get("Sec-Fetch-Site");
  return (!origin || env.origins.includes(origin)) && (!site || ["same-origin", "none"].includes(site));
}

function requireBrowserOrigin(req, res, next) {
  if (!browserOriginAllowed(req)) {
    return res.status(403).json({ error: { message: "This action requires a same-origin request." } });
  }
  next();
}

function setSession(res, token) {
  res.cookie(name, token, { ...options, maxAge: 2 * 60 * 60 * 1000 });
}

function clearSession(res) {
  res.clearCookie(name, options);
}

module.exports = { sessionToken, browserOriginAllowed, requireBrowserOrigin, setSession, clearSession };
