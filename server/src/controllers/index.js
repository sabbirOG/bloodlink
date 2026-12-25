const V = require("../validators");
// Controllers parse the HTTP boundary; services own all business decisions.
const handle =
  (work, status = 200) =>
  async (req, res, next) => {
    try {
      const result = await work(req);
      res
        .status(status)
        .json(result && Array.isArray(result.data) ? result : { data: result });
    } catch (e) {
      next(e);
    }
  };
const body = (schema, req) => schema.parse(req.body);
const id = (req) => V.uuid.parse(req.params.id);
const paging = (req) => V.paging(req.query);
const filters = (req) => V.filters(req.query);
module.exports = { handle, body, id, paging, filters };
