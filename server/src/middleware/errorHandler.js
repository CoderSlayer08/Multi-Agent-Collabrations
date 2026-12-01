export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || err.status || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(statusCode).json({
    error: err.code || 'INTERNAL_SERVER_ERROR',
    message: err.message || 'An unexpected error occurred.',
    ...(err.details ? { details: err.details } : {}),
    ...(!isProd && err.stack ? { stack: err.stack } : {}),
  });
}
