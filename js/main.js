// Wires the modules together: load walks → fetch tides & weather → score every walk-hour → render.

import { loadWalks, saveOffset } from './walks.js';
import { fetchExtremes, shiftExtremes, nearestLow } from './tides.js';
import { fetchWeather } from './weather.js';
import { isLight } from './daylight.js';
import { scoreHour } from './score.js';
import { cached, HOUR, DAY } from './cache.js';
import { render, setStatus } from './ui.js';

const DAYS = 7;
const FIRST_HOUR = 7;  // Irish local time
const LAST_HOUR = 21;

async function plan() {
  const walks = await loadWalks();
  const today = startOfUtcDay(Date.now());

  // Tides: one fetch per station, cached for a week (predictions don't change).
  // Fetch a day either side so the first and last hours still have a low tide nearby.
  const stations = [...new Set(walks.map(w => w.tideStation).filter(Boolean))];
  const extremesByStation = {};
  await Promise.all(stations.map(async id => {
    const key = `tide:${id}:${new Date(today).toISOString().slice(0, 10)}`;
    extremesByStation[id] = await cached(key, 7 * DAY,
      () => fetchExtremes(id, new Date(today - DAY), new Date(today + (DAYS + 2) * DAY)));
  }));

  // Weather: one request for all walks, cached for an hour.
  const weather = await cached(`weather:${walks.map(w => w.id).join(',')}`, HOUR,
    () => fetchWeather(walks, DAYS + 1)); // +1: today may have no walking hours left

  const hours = walkingHours(today, DAYS);
  return walks.map(walk => {
    const extremes = walk.tideStation
      ? shiftExtremes(extremesByStation[walk.tideStation], walk.tideOffsetMin ?? 0)
      : [];
    const slots = hours.map(t => {
      const low = nearestLow(extremes, t);
      const result = scoreHour(walk, {
        light: isLight(t, walk.lat, walk.lon),
        weather: weather[walk.id]?.[t] ?? null,
        lowTideMin: low ? Math.abs(low.t - t) / 60e3 : null,
      });
      return { t, ...result, lowAt: low?.t ?? null };
    });
    return { walk, extremes, slots };
  });
}

// Every whole UTC hour from now on whose Irish local hour is a walking hour, over the next
// `days` days that have any left (late in the evening, today has none, so it's skipped).
function walkingHours(fromDay, days) {
  const dublinHour = new Intl.DateTimeFormat('en-IE',
    { timeZone: 'Europe/Dublin', hour: 'numeric', hourCycle: 'h23' });
  const dublinDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' });
  const now = Date.now() - HOUR;
  const out = [];
  const seenDays = new Set();
  for (let t = fromDay; t < fromDay + (days + 1) * DAY; t += HOUR) {
    const h = Number(dublinHour.format(t));
    if (t < now || h < FIRST_HOUR || h > LAST_HOUR) continue;
    seenDays.add(dublinDate.format(t));
    if (seenDays.size > days) break;
    out.push(t);
  }
  return out;
}

function startOfUtcDay(t) {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

async function run() {
  try {
    setStatus('Loading tides and forecast…');
    const results = await plan();
    render(results, {
      onOffsetChange(walkId, minutes) {
        saveOffset(walkId, minutes);
        run(); // tides are cached, so this is quick
      },
    });
    setStatus(`Updated ${new Date().toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' })}`);
  } catch (err) {
    console.error(err);
    setStatus(`Couldn't load: ${err.message}`);
  }
}

run();
