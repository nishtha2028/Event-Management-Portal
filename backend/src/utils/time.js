const { DateTime, IANAZone } = require('luxon');

const isValidTimezone = (tz) => typeof tz === 'string' && tz.length > 0 && IANAZone.isValidZone(tz);

/**
 * Convert a wall-clock time ("2026-12-31T18:30") in the given IANA zone to a UTC Date.
 * If the string already carries an offset or "Z" it is honoured as-is.
 * Returns null when the input cannot be parsed.
 */
const toUtcDate = (value, timezone) => {
  if (typeof value !== 'string') return null;
  const dt = DateTime.fromISO(value.trim(), { zone: timezone });
  return dt.isValid ? dt.toUTC().toJSDate() : null;
};

/** Describe an instant (Date) in a user's time zone. */
const describeInZone = (date, timezone) => {
  const dt = DateTime.fromJSDate(date, { zone: timezone });
  return {
    utc: dt.toUTC().toISO(),
    local: dt.toISO(), // ISO-8601 with the zone's offset, e.g. 2026-12-31T18:30:00.000+05:30
    display: dt.toFormat('dd LLL yyyy, hh:mm a ZZZZ'),
    timezone,
    offset: dt.toFormat('ZZ'),
  };
};

module.exports = { isValidTimezone, toUtcDate, describeInZone };
