const app = require("./app"),
  env = require("./config/env"),
  { pool } = require("./config/db");
const server = app.listen(env.port, env.host, () =>
  console.log("Blood Donation Network: http://localhost:" + env.port),
);
const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
