const { test } = require("node:test"),
  assert = require("node:assert/strict");
const {
  groups,
  compatible,
  eligibility,
  matches,
} = require("../src/utils/domain");
const on = "2026-11-27",
  ago = (n) => {
    const d = new Date(on + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
for (const [days, expected] of [
  [null, true],
  [30, false],
  [119, false],
  [120, true],
  [150, true],
])
  test(
    "Eligibility: " + (days === null ? "never donated" : days + " days"),
    () =>
      assert.equal(
        eligibility(days === null ? null : ago(days), 120, on).eligible,
        expected,
      ),
  );
test("Configurable donation gap", () =>
  assert.equal(eligibility(ago(90), 90, on).eligible, true));
// Independent ABO antigen and Rh rules validate all 64 combinations.
for (const recipient of groups)
  for (const donor of groups)
    test("RBC " + donor + " -> " + recipient, () => {
      const r = recipient.slice(0, -1),
        d = donor.slice(0, -1);
      const abo = d === "O" || r === "AB" || d === r;
      const rh = donor.endsWith("-") || recipient.endsWith("+");
      assert.equal(compatible[recipient].includes(donor), abo && rh);
    });
const d = {
  is_active: true,
  available: true,
  last_donation_date: null,
  district: "Dhaka",
  blood_group: "O-",
};
const r = {
  district: "Dhaka",
  blood_group: "AB-",
  status: "pending",
  required_date: on,
};
test("Compatible district match", () =>
  assert.equal(matches(d, r, 120, on), true));
for (const [name, patch] of [
  ["different district", { district: "Sylhet" }],
  ["unavailable", { available: false }],
  ["inactive", { is_active: false }],
  ["ineligible", { last_donation_date: ago(30) }],
])
  test("Exclude " + name, () =>
    assert.equal(matches({ ...d, ...patch }, r, 120, on), false),
  );
for (const status of ["closed", "rejected", "completed"])
  test("Exclude " + status + " request", () =>
    assert.equal(matches(d, { ...r, status }, 120, on), false),
  );
test("Exclude expired request", () =>
  assert.equal(matches(d, { ...r, required_date: ago(1) }, 120, on), false));
