export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const logger = {
  info(message, meta = {}) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), message, ...meta }));
    }
  },
  warn(message, meta = {}) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), message, ...meta }));
    }
  },
  error(message, meta = {}) {
    console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), message, ...meta }));
  },
};
