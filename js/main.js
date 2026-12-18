// Wires the modules together: load walks → fetch tides & weather → score every walk-hour → render.

import { loadWalks, saveOffset } from './walks.js';
import { fetchExtremes, shiftExtremes, nearestLow } from './tides.js';
import { fetchWeather } from './weather.js';
import { isLight } from './daylight.js';
import { scoreHour } from './score.js';
import { cached, removeOldEntries, HOUR, DAY } from './cache.js';
import { render, setStatus, setBusy, showUpdatePrompt, describeTime } from './ui.js';
import { registerServiceWorker, setupInstallButton } from './pwa.js';
import { TZ, DAYS, FIRST_HOUR, LAST_HOUR } from './config.js';

async function plan({ force }) {
  const walks = await loadWalks();
  const today = startOfUtcDay(Date.now());

  // Tides: one fetch per station, covering yesterday to a couple of days past the week,
  // so the first and last hours still have a low tide nearby. Kept until the end of the
  // day; when offline, an older copy still covers most of the week.
  const untilTomorrow = today + DAY - Date.now();
  const stations = [...new Set(walks.map(w => w.tideStation).filter(Boolean))];
  const extremesByStation = {};
  await Promise.all(stations.map(async id => {
    const { value } = await cached(`tide:${id}`, untilTomorrow,
      () => fetchExtremes(id, new Date(today - DAY), new Date(today + (DAYS + 2) * DAY)));
    extremesByStation[id] = value;
  }));

  // Weather: one request for all walks, kept for an hour (or until you refresh).
  const weather = await cached(`weather:${walks.map(w => w.id).join(',')}`, HOUR,
    () => fetchWeather(walks, DAYS + 1), // +1: today may have no walking hours left
    { force });

  const hours = walkingHours(today, DAYS);
  const results = walks.map(walk => {
    const extremes = walk.tideStation
      ? shiftExtremes(extremesByStation[walk.tideStation], walk.tideOffsetMin ?? 0)
      : [];
    const slots = hours.map(t => {
      const low = nearestLow(extremes, t);
      const result = scoreHour(walk, {
        light: isLight(t, walk.lat, walk.lon),
        weather: weather.value[walk.id]?.[t] ?? null,
        lowTideMin: low ? Math.abs(low.t - t) / 60e3 : null,
      });
      return { t, ...result, lowAt: low?.t ?? null };
    });
    return { walk, extremes, slots };
  });
  return { results, weather };
}

// Every whole UTC hour from now on whose Irish local hour is a walking hour, over the next
// `days` days that have any left (late in the evening, today has none, so it's skipped).
function walkingHours(fromDay, days) {
  const localHour = new Intl.DateTimeFormat('en-IE', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' });
  const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
  const now = Date.now() - HOUR;
  const out = [];
  const seenDays = new Set();
  for (let t = fromDay; t < fromDay + (days + 1) * DAY; t += HOUR) {
    const h = Number(localHour.format(t));
    if (t < now || h < FIRST_HOUR || h > LAST_HOUR) continue;
    seenDays.add(localDate.format(t));
    if (seenDays.size > days) break;
    out.push(t);
  }
  return out;
}

function startOfUtcDay(t) {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

let lastRun = 0;

async function run({ force = false } = {}) {
  lastRun = Date.now();
  setBusy(true);
  try {
    const { results, weather } = await plan({ force });
    render(results, {
      onOffsetChange(walkId, minutes) {
        saveOffset(walkId, minutes);
        run(); // data is cached, so this is quick
      },
    });
    const when = weather.savedAt ? describeTime(weather.savedAt) : null;
    if (weather.stale) {
      setStatus(when ? `Offline · forecast from ${when}` : 'Offline · saved forecast', 'warn');
    } else {
      setStatus(`Forecast updated ${when}`);
    }
  } catch (err) {
    console.error(err);
    setStatus(navigator.onLine ? `Couldn't load: ${err.message}` : 'Offline, and no saved data yet', 'warn');
  } finally {
    setBusy(false);
  }
}

document.getElementById('refresh').addEventListener('click', () => run({ force: true }));

// Coming back to the app after a while: re-plan (the cache decides what to fetch).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastRun > 10 * 60e3) run();
});
addEventListener('online', () => run());

removeOldEntries();
registerServiceWorker(showUpdatePrompt);
setupInstallButton(document.getElementById('install'));
run();
