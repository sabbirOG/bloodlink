const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const compatible = {
  "A+": ["A+", "A-", "O+", "O-"],
  "A-": ["A-", "O-"],
  "B+": ["B+", "B-", "O+", "O-"],
  "B-": ["B-", "O-"],
  "AB+": groups,
  "AB-": ["A-", "B-", "AB-", "O-"],
  "O+": ["O+", "O-"],
  "O-": ["O-"],
};
const today = () => new Date().toISOString().slice(0, 10);
function eligibility(last, gap = 120, on = today()) {
  if (!last)
    return {
      eligible: true,
      next_eligible_date: null,
      days_remaining: 0,
      message:
        "Eligible for preliminary matching. No previous donation recorded.",
    };
  const next = new Date(String(last).slice(0, 10) + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + gap);
  const days = Math.max(
    0,
    Math.ceil((next - new Date(on + "T00:00:00Z")) / 86400000),
  );
  return {
    eligible: days === 0,
    next_eligible_date: next.toISOString().slice(0, 10),
    days_remaining: days,
    message: days
      ? "You can match again in " + days + " day(s)."
      : "Eligible for preliminary matching.",
  };
}
function matches(d, r, gap = 120, on = today()) {
  return Boolean(
    d.is_active &&
      d.available &&
      eligibility(d.last_donation_date, gap, on).eligible &&
      d.district.toLowerCase() === r.district.toLowerCase() &&
      compatible[r.blood_group]?.includes(d.blood_group) &&
      ["pending", "verified", "in_progress"].includes(r.status) &&
      r.required_date >= on,
  );
}
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function fail(condition, status, message) {
  if (condition) throw new HttpError(status, message);
}
module.exports = {
  groups,
  compatible,
  today,
  eligibility,
  matches,
  HttpError,
  fail,
};
