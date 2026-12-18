// Small localStorage cache with expiry. Values must be JSON-serialisable.
//
// Entries are kept after they expire: if fetching fresh data fails (offline, or the
// API is down), cached() falls back to the last saved copy and says it's stale.

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;

const PREFIX = 'iwp:';

function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value, ttlMs) {
  try {
    const now = Date.now();
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: now, expires: now + ttlMs, value }));
  } catch {
    // Storage full or disabled: carry on without caching.
  }
}

/**
 * The value for `key`: cached if still fresh, otherwise from `load()` (then cached).
 * If `load()` fails and an older copy exists, that copy is returned with stale: true.
 * @returns { value, savedAt: ms | null, stale: boolean }
 */
export async function cached(key, ttlMs, load, { force = false } = {}) {
  const hit = read(key);
  if (hit && !force && Date.now() < hit.expires) {
    return { value: hit.value, savedAt: hit.savedAt ?? null, stale: false };
  }
  try {
    const value = await load();
    write(key, value, ttlMs);
    return { value, savedAt: Date.now(), stale: false };
  } catch (err) {
    if (hit) return { value: hit.value, savedAt: hit.savedAt ?? null, stale: true };
    throw err;
  }
}

// Earlier versions kept one tide entry per station per day (iwp:tide:<station>:<date>).
// Those are never read now, so clear them out.
export function removeOldEntries() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^iwp:tide:.+:\d{4}-\d{2}-\d{2}$/.test(key)) localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable: nothing to clean.
  }
}
