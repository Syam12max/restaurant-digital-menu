class AppError extends Error {
  constructor(message, statusCode = 500, errors = [], code) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    if (code) this.code = code;
  }
}

module.exports = AppError;
