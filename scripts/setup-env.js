const fs = require("node:fs"),
  crypto = require("node:crypto"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  file = path.join(root, ".env");
if (fs.existsSync(file)) {
  console.log(".env already exists; no changes made.");
  process.exit(0);
}
let text = fs.readFileSync(path.join(root, ".env.example"), "utf8");
text = text
  .replace(
    "replace-with-at-least-32-random-characters",
    crypto.randomBytes(48).toString("hex"),
  )
  .replace(
    "replace-with-a-strong-admin-password",
    crypto.randomBytes(12).toString("base64url"),
  )
  .replace(
    "replace-with-a-development-demo-password",
    crypto.randomBytes(12).toString("base64url"),
  );
fs.writeFileSync(file, text, { mode: 0o600 });
console.log(
  ".env created with random secrets. Set your database URLs, then migrate and seed.",
);
