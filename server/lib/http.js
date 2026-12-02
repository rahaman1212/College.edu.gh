import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Wrap async route handlers so rejected promises reach the error middleware. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Consistent success envelope: { ok: true, data } */
export const ok = (res, data = null, status = 200) => res.status(status).json({ ok: true, data });

/** Parse and validate input with a zod schema; throws a 422 AppError with field messages. */
export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] = issue.message;
    throw new AppError(422, 'Please check the highlighted fields.', fields);
  }
  return result.data;
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(422).json({ ok: false, error: { message: 'Invalid input.', fields: err.flatten().fieldErrors } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ ok: false, error: { message: err.message, fields: err.details } });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ ok: false, error: { message: 'That file is too large.' } });
  }
  if (err?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ ok: false, error: { message: 'That record already exists.' } });
  }
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(500).json({ ok: false, error: { message: 'Something went wrong on our side. Please try again.' } });
}

export const notFound = (_req, res) =>
  res.status(404).json({ ok: false, error: { message: 'Resource not found.' } });
