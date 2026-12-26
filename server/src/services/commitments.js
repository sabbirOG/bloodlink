const R = require("../repositories");
/* Frees the places a donor holds but can no longer use: after a donation (until the next eligible
   date) or when the account is deactivated (no date). Runs after the main change is saved, because
   other work locks these rows before the donor. The change itself stands even if this step fails. */
async function release(donorId, until = null) {
  try {
    await R.many(
      "UPDATE donation_responses s SET status='cancelled',updated_at=now() FROM blood_requests r WHERE r.id=s.request_id AND s.donor_id=$1 AND s.status IN ('pending','accepted') AND r.status IN ('pending','verified','in_progress')",
      [donorId],
    );
    await R.many(
      "UPDATE camp_bookings b SET status='cancelled',updated_at=now() FROM camp_slots s JOIN blood_camps c ON c.id=s.camp_id WHERE s.id=b.slot_id AND b.donor_id=$1 AND b.status='booked' AND c.status='upcoming' AND c.date>=CURRENT_DATE AND ($2::date IS NULL OR c.date<$2::date)",
      [donorId, until],
    );
  } catch (error) {
    console.error("Could not release a donor's other commitments:", error.message);
  }
}
module.exports = { release };
