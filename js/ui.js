// Drawing: the "best windows" list, a 7-day colour strip per walk, and a detail panel.
// Plain DOM, built with a tiny h() helper. No framework.

const TZ = 'Europe/Dublin';
const fmtTime = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fmtDay = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, weekday: 'short', day: 'numeric' });
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t); // YYYY-MM-DD

const BEST_COUNT = 5;

let selected = null; // { walkId, day }

export function setStatus(text) {
  document.getElementById('status').textContent = text;
}

export function render(results, handlers) {
  renderBest(results);
  renderWeek(results, handlers);
  if (selected) renderDetail(results, handlers);
}

// Top-scoring windows, at most one per walk per day so the list isn't five hours of the same walk.
function renderBest(results) {
  const seen = new Set();
  const picks = results
    .flatMap(({ walk, slots }) => slots.map(s => ({ walk, ...s })))
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .filter(s => {
      const key = `${s.walk.id}|${dayKey(s.t)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, BEST_COUNT);

  const list = document.getElementById('best');
  list.replaceChildren(...(picks.length
    ? picks.map(s => h('li', {},
        h('strong', {}, s.walk.name), ` — ${fmtDay.format(s.t)} ${fmtTime.format(s.t)} `,
        h('span', { class: 'score' }, String(s.score)),
        h('div', { class: 'reasons' }, s.reasons.join(' · '))))
    : [h('li', {}, 'No good windows this week.')]));
}

// One row per walk; within it, one group of hourly cells per day.
function renderWeek(results, handlers) {
  const rows = results.map(({ walk, slots }) => {
    const days = groupBy(slots, s => dayKey(s.t));
    return h('div', { class: 'walk-row' },
      h('div', { class: 'walk-name' }, walk.name),
      h('div', { class: 'days' }, ...[...days].map(([day, daySlots]) =>
        h('button', {
          class: 'day' + (selected?.walkId === walk.id && selected?.day === day ? ' selected' : ''),
          title: fmtDay.format(daySlots[0].t),
          onclick: () => { selected = { walkId: walk.id, day }; render(results, handlers); },
        },
          h('span', { class: 'day-label' }, fmtDay.format(daySlots[0].t)),
          h('span', { class: 'cells' }, ...daySlots.map(s =>
            h('span', { class: 'cell', style: `background:${colour(s.score)}`,
              title: `${fmtTime.format(s.t)}: ${s.score} — ${s.reasons.join(', ')}` })))))));
  });
  document.getElementById('week').replaceChildren(...rows);
}

// Hour-by-hour table for the selected walk and day, plus the tide offset setting.
function renderDetail(results, { onOffsetChange }) {
  const panel = document.getElementById('detail');
  const result = results.find(r => r.walk.id === selected.walkId);
  if (!result) { panel.hidden = true; return; }
  const { walk, slots } = result;
  const daySlots = slots.filter(s => dayKey(s.t) === selected.day);

  const offsetInput = h('input', { type: 'number', step: '5', value: String(walk.tideOffsetMin ?? 0) });
  const offsetForm = walk.tideStation
    ? h('form', { onsubmit: e => { e.preventDefault(); onOffsetChange(walk.id, Number(offsetInput.value)); } },
        h('label', {}, 'Tide offset (minutes, + = later than station) ', offsetInput),
        h('button', { type: 'submit' }, 'Save'))
    : h('p', {}, 'No tide station: tide is ignored for this walk.');

  panel.replaceChildren(
    h('h2', {}, `${walk.name} — ${daySlots[0] ? fmtDay.format(daySlots[0].t) : ''}`),
    walk.notes ? h('p', { class: 'notes' }, walk.notes) : '',
    offsetForm,
    h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Time'), h('th', {}, 'Score'), h('th', {}, 'Low water'), h('th', {}, 'Why'))),
      h('tbody', {}, ...daySlots.map(s => h('tr', {},
        h('td', {}, fmtTime.format(s.t)),
        h('td', { style: `background:${colour(s.score)}` }, String(s.score)),
        h('td', {}, s.lowAt ? fmtTime.format(s.lowAt) : '—'),
        h('td', {}, s.reasons.join(', ')))))));
  panel.hidden = false;
}

// 0 → grey, then red → amber → green as the score rises.
function colour(score) {
  if (score === 0) return '#ddd';
  return `hsl(${Math.round(score * 1.2)}, 65%, 55%)`;
}

function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

// h('tag', {attrs, onclick…}, ...children): children may be strings or nodes.
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}
