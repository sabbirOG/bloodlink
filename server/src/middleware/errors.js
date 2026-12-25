module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ error: { message: "Invalid JSON request body." } });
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
  const codes = {
    23505: [409, "This record already exists."],
    23503: [409, "This record is referenced by existing history."],
    23514: [400, "Invalid data for this operation."],
    "22P02": [400, "Invalid identifier or value."],
  };
  const [status, message] = codes[error.code] || [
    error.status || 500,
    error.status ? error.message : "An unexpected server error occurred.",
  ];
  if (status === 500) console.error("Request failed:", error.message);
  res.status(status).json({ error: { message } });
};
