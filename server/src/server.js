const app = require("./app"),
  env = require("./config/env"),
  { pool } = require("./config/db");
const server = app.listen(env.port, env.host, (error) => {
  if (error) {
    console.error(
      error.code === "EADDRINUSE"
        ? "Port " + env.port + " is already in use. Stop the other program or change PORT and CLIENT_ORIGIN."
        : "The server could not start: " + error.message,
    );
    process.exit(1);
  }
  console.log("Blood Donation Network: http://localhost:" + env.port);
});
const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
