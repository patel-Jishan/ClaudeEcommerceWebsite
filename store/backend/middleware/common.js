import { env } from '../config/env.js';
import { AppError } from '../utils/helpers.js';

export const validate = (schema) => (req, _res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) {
    const details = r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, `${details[0].field || 'Input'}: ${details[0].message}`, details));
  }
  req.body = r.data;
  next();
};
// CSRF defence: cookie-authenticated writes must carry a custom header, which cross-site forms cannot send
export const csrfGuard = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('x-requested-with') === 'vyra') return next();
  next(new AppError(403, 'Request blocked: missing security header'));
};
export const notFound = (req, _res, next) => next(new AppError(404, `No route for ${req.method} ${req.path}`));
export const errorHandler = (err, _req, res, _next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  if (err.name === 'ValidationError') status = 400;
  if (err.name === 'CastError') { status = 400; message = `Invalid ${err.path}`; }
  if (err.code === 11000) { status = 409; message = `${Object.keys(err.keyValue || {}).join(', ') || 'Value'} already exists`; }
  if (err.name === 'MulterError') status = 400;
  if (status >= 500) { console.error(err); if (env.prod && !(err instanceof AppError)) message = 'Something went wrong on our side. Please try again.'; }
  res.status(status).json({ message, details: err.details });
};
