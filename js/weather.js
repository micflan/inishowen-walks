// Hourly forecast from Open-Meteo: one request for every walk's location.
// Returns { [walkId]: { [ms since epoch]: { precip, precipProb, wind, gust, temp } } }
// (plain objects rather than Maps, so the result can go straight into the cache).

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';

export async function fetchWeather(walks, days = 7) {
  const params = new URLSearchParams({
    latitude: walks.map(w => w.lat).join(','),
    longitude: walks.map(w => w.lon).join(','),
    hourly: 'precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,temperature_2m',
    wind_speed_unit: 'kmh',
    timezone: 'UTC',          // keep everything in UTC internally; ui.js shows Irish time
    timeformat: 'unixtime',
    forecast_days: String(days),
  });
  const res = await fetch(`${OPEN_METEO}?${params}`);
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(`Open-Meteo: ${body.reason ?? `HTTP ${res.status}`}`);

  // Several locations come back as an array, in request order; one comes back as an object.
  const locations = Array.isArray(body) ? body : [body];

  const byWalk = {};
  walks.forEach((walk, i) => {
    const h = locations[i].hourly;
    const hours = {};
    h.time.forEach((sec, k) => {
      hours[sec * 1000] = {
        precip: h.precipitation[k],
        precipProb: h.precipitation_probability[k],
        wind: h.wind_speed_10m[k],
        gust: h.wind_gusts_10m[k],
        temp: h.temperature_2m[k],
      };
    });
    byWalk[walk.id] = hours;
  });
  return byWalk;
}
