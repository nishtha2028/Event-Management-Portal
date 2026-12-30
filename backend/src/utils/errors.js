class AppError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new AppError(400, message, 'VALIDATION_ERROR', details);
const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED') =>
  new AppError(401, message, code);
const forbidden = (message = 'You do not have permission to do this') =>
  new AppError(403, message, 'FORBIDDEN');
const notFound = (message = 'Resource not found') => new AppError(404, message, 'NOT_FOUND');
const conflict = (message) => new AppError(409, message, 'CONFLICT');

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict };
