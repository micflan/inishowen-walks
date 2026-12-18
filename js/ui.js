// Drawing the page: best windows, a week view per walk, and an hour-by-hour sheet.
// Plain DOM built with a tiny h() helper. Text always goes in as text, never as HTML.
// Colours live in css/app.css: elements just carry a score band in data-b (0–4).

import { TZ, FIRST_HOUR, LAST_HOUR } from './config.js';
import { makeSheet } from './sheet.js';

const fmtTime = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fmtWeekday = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, weekday: 'short' });
const fmtShort = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, weekday: 'short', day: 'numeric' });
const fmtLong = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const fmtHour = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' });
const fmtKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }); // YYYY-MM-DD
const dayKey = t => fmtKey.format(t);

const BEST_COUNT = 5;
const $ = id => document.getElementById(id);

let results = [];
let handlers = {};
let open = null; // { walkId, day } shown in the sheet
const sheet = makeSheet($('detail'));

// Score → colour band: 0 ruled out, then four steps.
const band = s => (s === 0 ? 0 : s < 40 ? 1 : s < 60 ? 2 : s < 80 ? 3 : 4);

// "Today", "Tomorrow" or "Sat 19".
function dayLabel(t) {
  const now = Date.now();
  if (dayKey(t) === dayKey(now)) return 'Today';
  if (dayKey(t) === dayKey(now + 864e5)) return 'Tomorrow';
  return fmtShort.format(t);
}

// "14:05" today, otherwise "Thu 14:05". Used for the status line.
export function describeTime(t) {
  return dayKey(t) === dayKey(Date.now()) ? fmtTime.format(t) : `${fmtWeekday.format(t)} ${fmtTime.format(t)}`;
}

export function setStatus(text, tone = '') {
  const el = $('status');
  el.textContent = text;
  el.dataset.tone = tone;
}

export function setBusy(busy) {
  $('refresh').classList.toggle('spinning', busy);
  $('refresh').disabled = busy;
}

export function render(newResults, newHandlers) {
  results = newResults;
  handlers = newHandlers;
  renderBest();
  renderWeek();
  if (open && $('detail').open) renderDetail();
}

// Top-scoring windows, at most one per walk per day.
function renderBest() {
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

  $('best').replaceChildren(...(picks.length
    ? picks.map(s => h('li', {},
        h('button', { class: 'window', onclick: () => openDetail(s.walk.id, dayKey(s.t)) },
          h('span', { class: 'when' },
            h('span', { class: 'day' }, dayLabel(s.t)),
            h('span', { class: 'time' }, fmtTime.format(s.t))),
          h('span', { class: 'what' },
            h('span', { class: 'name' }, s.walk.name),
            h('span', { class: 'why' }, s.reasons.join(' · '))),
          chip(s.score))))
    : [h('li', { class: 'empty' }, 'No good windows this week.')]));
}

// One card per walk: seven days, each with its best score and an hour-by-hour strip.
function renderWeek() {
  $('week').replaceChildren(...results.map(({ walk, slots }) => {
    const days = [...groupBy(slots, s => dayKey(s.t))];
    return h('article', { class: 'walk' },
      h('header', {},
        h('h3', {}, walk.name),
        h('span', { class: 'meta' }, walkMeta(walk))),
      h('div', { class: 'days' }, ...days.map(([day, daySlots]) => {
        const best = Math.max(...daySlots.map(s => s.score));
        return h('button', {
          class: 'day',
          'aria-label': `${walk.name}, ${fmtShort.format(daySlots[0].t)}: best ${best || 'none'}`,
          onclick: () => openDetail(walk.id, day),
        },
          h('span', { class: 'wd' }, fmtWeekday.format(daySlots[0].t)),
          h('span', { class: 'best', 'data-b': band(best) }, best ? String(best) : '–'),
          strip(daySlots));
      })));
  }));
}

// Hourly cells placed by hour of day, so a part day (today) lines up with the others.
function strip(daySlots) {
  return h('span', { class: 'strip', 'aria-hidden': 'true' }, ...daySlots.map(s =>
    h('i', { 'data-b': band(s.score), style: `grid-column:${Number(fmtHour.format(s.t)) - FIRST_HOUR + 1}` })));
}

function walkMeta(walk) {
  return [
    walk.needsLowTide ? 'Low tide' : walk.tideStation ? 'Any tide' : 'Inland',
    walk.maxGustKmh ? `gusts ≤ ${walk.maxGustKmh} km/h` : null,
  ].filter(Boolean).join(' · ');
}

function openDetail(walkId, day) {
  open = { walkId, day };
  renderDetail();
  sheet.open();
}

// The sheet: day picker, low water times, daylight hours with scores, notes, tide offset.
function renderDetail() {
  const dialog = $('detail');
  const result = results.find(r => r.walk.id === open.walkId);
  if (!result) { sheet.close(); return; }
  const { walk, slots, extremes } = result;

  const days = [...groupBy(slots, s => dayKey(s.t))];
  if (!days.some(([k]) => k === open.day)) open.day = days[0]?.[0];
  const daySlots = days.find(([k]) => k === open.day)?.[1] ?? [];
  const lit = daySlots.filter(s => s.reasons[0] !== 'dark');
  const lows = extremes.filter(e => e.type === 'LOW' && dayKey(e.t) === open.day);

  // Re-drawing the same day (e.g. after saving an offset) keeps the scroll position.
  const oldScroller = dialog.querySelector('.sheet-scroll');
  const keepScroll = dialog.dataset.day === open.day && dialog.dataset.walk === open.walkId
    ? oldScroller?.scrollTop ?? 0 : 0;
  dialog.dataset.day = open.day;
  dialog.dataset.walk = open.walkId;

  // Everything sits in .sheet-body, so a click on the <dialog> itself means the backdrop.
  // .sheet-top stays put; .sheet-scroll scrolls underneath it.
  const scroller = h('div', { class: 'sheet-scroll' },
    walk.tideStation
      ? h('p', { class: 'tide' }, lows.length
          ? `Low water ${lows.map(e => fmtTime.format(e.t)).join(' and ')}`
          : 'No low water this day')
      : '',
    lit.length
      ? h('ol', { class: 'hours' }, ...lit.map(s => h('li', {},
          h('span', { class: 'time' }, fmtTime.format(s.t)),
          chip(s.score),
          h('span', { class: 'why' }, s.reasons.join(' · ')))))
      : h('p', { class: 'muted' }, 'No daylight hours left this day.'),
    walk.notes ? h('p', { class: 'note' }, walk.notes) : '',
    walk.tideStation ? offsetControl(walk) : '');

  dialog.replaceChildren(h('div', { class: 'sheet-body', tabindex: '-1' },
    h('div', { class: 'sheet-top' },
    h('div', { class: 'grabber', 'aria-hidden': 'true' }),
    h('div', { class: 'sheet-head' },
      h('div', {},
        h('h2', { id: 'detail-title' }, walk.name),
        h('p', { class: 'muted' }, daySlots[0] ? fmtLong.format(daySlots[0].t) : '')),
      h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => sheet.close() }, '✕')),
    h('div', { class: 'day-picker' }, ...days.map(([k, ds]) =>
      h('button', { 'aria-pressed': String(k === open.day), onclick: () => { open.day = k; renderDetail(); } },
        fmtWeekday.format(ds[0].t))))),
    scroller));
  scroller.scrollTop = keepScroll;

  // Keep the chosen day visible in the picker.
  dialog.querySelector('.day-picker [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Tide offset stepper: ± 5 minutes, saved for this walk on this device.
function offsetControl(walk) {
  const saved = walk.tideOffsetMin ?? 0;
  let value = saved;
  const label = v => (v === 0 ? '0 min' : `${v > 0 ? '+' : '−'}${Math.abs(v)} min`);
  const out = h('output', {}, label(value));
  const save = h('button', { class: 'main', disabled: true, onclick: () => handlers.onOffsetChange(walk.id, value) }, 'Save');
  const step = delta => () => {
    value += delta;
    out.textContent = label(value);
    save.disabled = value === saved;
  };
  return h('div', { class: 'offset' },
    h('div', {},
      h('strong', {}, 'Tide offset'),
      h('p', { class: 'muted' }, 'Later (+) or earlier (−) here than at the tide station.')),
    h('div', { class: 'stepper' },
      h('button', { 'aria-label': '5 minutes earlier', onclick: step(-5) }, '−'),
      out,
      h('button', { 'aria-label': '5 minutes later', onclick: step(5) }, '+')),
    save);
}

// Slides the update notice up. Later hides it until the next check offers it again.
export function showUpdatePrompt(apply) {
  const toast = $('update');
  const reload = toast.querySelector('[data-reload]');
  const later = toast.querySelector('[data-later]');
  const setShown = shown => {
    toast.classList.toggle('show', shown);
    toast.setAttribute('aria-hidden', String(!shown));
    for (const b of [reload, later]) b.tabIndex = shown ? 0 : -1;
  };
  setShown(true);
  reload.onclick = () => {
    reload.disabled = true;
    reload.textContent = 'Updating…';
    apply();
  };
  later.onclick = () => setShown(false);
}

function chip(score) {
  return h('span', { class: 'chip', 'data-b': band(score) }, score ? String(score) : '–');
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

// h('tag', {attrs, onclick…}, ...children). Children may be strings or nodes; strings
// become text. Attributes set to false/null are left off.
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}

// Keep LAST_HOUR in the strip's column count (css uses --hours).
document.documentElement.style.setProperty('--hours', String(LAST_HOUR - FIRST_HOUR + 1));
