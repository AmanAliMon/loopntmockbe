exports.ok = (data, message = 'Operation completed successfully') => ({
  success: true,
  message,
  data,
});

exports.fail = (message, code = 'ERROR', details = null) => ({
  success: false,
  message,
  error: { code, details },
});

exports.HttpError = class HttpError extends Error {
  constructor(status, message, code = 'ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
};