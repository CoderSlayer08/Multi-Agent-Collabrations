/**
 * Retries an async operation with exponential backoff on transient failures.
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @param {{ maxRetries?: number, baseDelayMs?: number, shouldRetry?: (err: unknown) => boolean, onRetry?: (attempt: number, err: unknown) => void }} [options]
 * @returns {Promise<T>}
 */
export async function withRetry(fn, options = {}) {
  const {
    maxRetries = 2,
    baseDelayMs = 600,
    shouldRetry = defaultShouldRetry,
    onRetry,
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !shouldRetry(err)) {
        throw err;
      }
      if (onRetry) {
        onRetry(attempt + 1, err);
      }
      const jitter = Math.floor(Math.random() * 150);
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

function defaultShouldRetry(err) {
  if (!err) return false;
  const status = err.status || err.statusCode || err.code;
  if (typeof status === 'number' && status >= 400 && status < 500 && status !== 429 && status !== 408) {
    return false;
  }
  const msg = String(err.message || '').toLowerCase();
  if (msg.includes('api key not valid') || msg.includes('invalid_argument') || msg.includes('permission_denied')) {
    return false;
  }
  return true;
}
