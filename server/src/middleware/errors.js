module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ error: { message: "Invalid JSON request body." } });
  if (error.type === "entity.too.large")
    return res.status(413).json({ error: { message: "This is too much text to send at once." } });
  if (error instanceof require("zod").ZodError)
    return res
      .status(400)
      .json({
        error: {
          message: "Please check the form fields.",
          details: error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
      });
  const duplicates = {
    users_email_key: "An account with this email already exists.",
    donation_responses_request_id_donor_id_key: "You have already responded to this request.",
    donation_records_donor_id_donation_date_key: "This donor already has a donation recorded on that date.",
  };
  const codes = {
    23505: [409, duplicates[error.constraint] || "This record already exists."],
    23503: [409, "This record is referenced by existing history."],
    23514: [400, "Invalid data for this operation."],
    "22P02": [400, "Invalid identifier or value."],
    22001: [400, "One of the values is too long."],
    22007: [400, "Check the date."],
    22008: [400, "Check the date."],
    22021: [400, "The text contains characters that cannot be saved."],
    "40P01": [409, "Someone else changed this at the same moment. Please try again."],
  };
  const [status, message] = codes[error.code] || [
    error.status || 500,
    error.status ? error.message : "An unexpected server error occurred.",
  ];
  if (status === 500) console.error("Request failed:", error.message);
  res.status(status).json({ error: { message } });
};
