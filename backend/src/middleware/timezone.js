const config = require('../config');
const { isValidTimezone } = require('../utils/time');
const { badRequest } = require('../utils/errors');

/**
 * Resolves the caller's IANA time zone (e.g. "Asia/Kolkata") from, in order:
 * `X-Timezone` header, `tz` query parameter, then the server default (UTC).
 * Everything stored in the DB is UTC; this value only controls how times are shown/parsed.
 */
module.exports = (req, res, next) => {
  const tz = req.get('X-Timezone') || req.query.tz || config.defaultTimezone;
  if (!isValidTimezone(tz)) {
    return next(badRequest(`Invalid time zone "${tz}". Use an IANA name such as "Asia/Kolkata".`));
  }
  req.timezone = tz;
  return next();
};
