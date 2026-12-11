// An error we throw on purpose. The error handler turns it into the
// contract's error shape: { success: false, error: { code, message, fields } }
class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

module.exports = AppError;
