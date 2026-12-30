const { AppError } = require('../utils/errors');

const notFoundHandler = (req, res) =>
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res
      .status(err.status)
      .json({ success: false, code: err.code, message: err.message, errors: err.details });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: 'Malformed JSON body' });
  }
  console.error(err);  
  return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: 'Something went wrong' });
};

module.exports = { notFoundHandler, errorHandler };
