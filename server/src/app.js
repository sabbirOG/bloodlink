const express = require("express"),
  helmet = require("helmet"),
  cors = require("cors"),
  path = require("node:path");
const env = require("./config/env");
const { pool } = require("./config/db");
const app = express();
app.disable("x-powered-by");
if (env.trustProxy) app.set("trust proxy", env.trustProxy);
app.use(
  helmet({
    strictTransportSecurity: env.production ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        "upgrade-insecure-requests": env.production ? [] : null,
      },
    },
  }),
);
app.use(
  cors({
    origin: env.origin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "32kb" }));
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ data: { status: "ok", database: "connected" } });
  } catch {
    res.status(503).json({ error: { message: "Database is temporarily unavailable." } });
  }
});
app.use("/api", require("./routes"));
app.use("/api", (req, res) =>
  res.status(404).json({ error: { message: "API route not found." } }),
);
const client = path.resolve(__dirname, "../../client");
app.get(/^\/(?:pages\/)?(about|camps|contact|dashboard|login|register|requests)\/?$/i, (req, res) => {
  const query = req.originalUrl.indexOf("?");
  res.redirect(308, "/pages/" + req.params[0].toLowerCase() + ".html" +
    (query < 0 ? "" : req.originalUrl.slice(query)));
});
app.use(express.static(client));
app.use((req, res) => res.status(404).format({
  html: () => res.sendFile(path.join(client, "404.html")),
  default: () => res.type("text").send("Page not found"),
}));
app.use(require("./middleware/errors"));
module.exports = app;
