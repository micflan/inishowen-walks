// Small localStorage cache with expiry. Values must be JSON-serialisable.

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

const PREFIX = 'iwp:';

export function cacheGet(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { expires, value } = JSON.parse(raw);
    if (Date.now() > expires) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function cacheSet(key, value, ttlMs) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ expires: Date.now() + ttlMs, value }));
  } catch {
    // Storage full or disabled: carry on without caching.
  }
}

// Return the cached value for `key`, or run `load()` and cache what it returns.
export async function cached(key, ttlMs, load) {
  const hit = cacheGet(key);
  if (hit !== null) return hit;
  const value = await load();
  cacheSet(key, value, ttlMs);
  return value;
}
