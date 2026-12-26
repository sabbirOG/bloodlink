require("./load-env");
const gap = Number(process.env.DONATION_GAP_DAYS || 120);
if (!Number.isInteger(gap) || gap < 1) throw Error("Invalid DONATION_GAP_DAYS");
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw Error("JWT_SECRET must have at least 32 characters");
const production = process.env.NODE_ENV === "production";
// Vercel supplies the site's own address, so CLIENT_ORIGIN is only needed for a custom setup there.
const vercelHost =
  process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_URL;
const origin =
  process.env.CLIENT_ORIGIN ||
  (vercelHost ? "https://" + vercelHost : "http://localhost:3000");
// A Vercel deployment also answers on its own and its branch address.
const origins = [
  origin,
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .filter(Boolean)
    .map((host) => "https://" + host),
];
const port = Number(process.env.PORT || 3000);
const trustProxy = Number(process.env.TRUST_PROXY_HOPS || (process.env.VERCEL ? 1 : 0));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid PORT");
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5)
  throw Error("Invalid TRUST_PROXY_HOPS");
if (!/^https?:/.test(origin) || new URL(origin).origin !== origin)
  throw Error("CLIENT_ORIGIN must be an exact HTTP or HTTPS origin");
if (production && (!origin.startsWith("https://") || process.env.JWT_SECRET.startsWith("replace-with-")))
  throw Error("Production requires an HTTPS CLIENT_ORIGIN and a unique JWT_SECRET");

module.exports = {
  gap,
  port,
  host: process.env.HOST || "127.0.0.1",
  trustProxy,
  secret: process.env.JWT_SECRET,
  origin,
  origins,
  production,
};
