// The walk list: data/walks.json, with any tide offsets you've adjusted in the app
// laid over the top (kept in localStorage, so the JSON file stays as you wrote it).

const OFFSETS_KEY = 'iwp:offsets';

export async function loadWalks() {
  const res = await fetch('data/walks.json');
  if (!res.ok) throw new Error(`walks.json: HTTP ${res.status}`);
  const walks = await res.json();
  const overrides = readOffsets();
  return walks.map(w => (w.id in overrides ? { ...w, tideOffsetMin: overrides[w.id] } : w));
}

export function saveOffset(walkId, minutes) {
  const offsets = readOffsets();
  offsets[walkId] = minutes;
  localStorage.setItem(OFFSETS_KEY, JSON.stringify(offsets));
}

function readOffsets() {
  try {
    return JSON.parse(localStorage.getItem(OFFSETS_KEY)) ?? {};
  } catch {
    return {};
  }
}
