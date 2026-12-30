const { badRequest } = require('../utils/errors');

/** Validate req[source] against a Joi schema and replace it with the sanitised value. */
const validate = (schema, source = 'body') => (req, res, next) => {
  const { value, error } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });
  if (error) {
    return next(
      badRequest(
        'Validation failed',
        error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/"/g, '') })),
      ),
    );
  }
  // Express 5 exposes req.query as a getter-only property, so redefine it instead of assigning.
  Object.defineProperty(req, source, { value, writable: true, configurable: true, enumerable: true });
  return next();
};

module.exports = validate;
