# Inishowen walk planner

Scores every walking hour (07:00–21:00, Irish time) of the next 7 days for each walk,
from tide, daylight and weather, and shows the best windows.

Plain HTML/CSS/JS modules, no build step, no framework. Installable as a web app
(Add to Home Screen on iPhone; Install button on Android/desktop Chrome), works offline
with the last saved tides and forecast, and offers a reload when a new version is deployed.

Live: https://micflan.github.io/inishowen-walks/

## Run

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

(ES modules and `fetch('data/walks.json')` need a web server; opening the file directly won't work.)

```bash
node --test                   # unit tests for scoring and tide maths
```

## Structure

| File | Does |
|---|---|
| `data/walks.json` | Your walks: location, tide station, tide offset, whether low tide matters, optional gust limit (`maxGustKmh`) |
| `js/config.js` | Days shown, walking hours, time zone |
| `js/main.js` | Wires it together: load → fetch → score → render; refresh, offline status |
| `js/walks.js` | Loads walks.json; offsets saved in the app override it (localStorage) |
| `js/tides.js` | Marine Institute ERDDAP → list of high/low extremes; offset, height, nearest low |
| `js/weather.js` | One Open-Meteo request for all walks → hourly rain/wind per walk |
| `js/daylight.js` | SunCalc: is it between civil dawn and dusk? |
| `js/score.js` | Pure scoring rules and weights (tweak `RULES` / `WEIGHTS` here) |
| `js/cache.js` | localStorage cache: tides kept for the day, weather an hour; falls back to the last copy when offline |
| `js/ui.js` | Best windows, a week card per walk, hour-by-hour sheet with tide offset |
| `js/pwa.js` | Registers the service worker, update prompt, Install button |
| `sw.js` | Service worker: keeps the app's own files on the device |
| `manifest.webmanifest`, `icons/` | App name, colours and icons for installing |

## Releasing a change

1. Change `VERSION` in `sw.js` (e.g. `2026-12-19.1`). Without this, installed copies won't notice the update.
2. If you added a file the app loads, add it to `SHELL` in `sw.js` too, or it won't work offline.
3. Push to `main`. GitHub Pages redeploys; open copies show "New version available" within the hour, or next time the app is brought to the front.

## Data sources

- **Tides:** `erddap.marine.ie`. Two datasets, normalised in `tides.js`:
  - `IMI_TidePrediction_HighLow`: high/low times (stations `Malin_Head`, `Buncranna` — sic).
  - `imiTidePredictionEpa`: heights every 10 min at EPA beach stations; extremes found locally.
  - Encode `<` `>` as `%3C` `%3E` in queries. Predictions run to end of 2028.
- **Weather:** Open-Meteo, free non-commercial tier, no key.
- **Daylight:** SunCalc 1.9.0 (BSD-2), vendored in `vendor/`.

## To check

- Walk coordinates in `walks.json` are approximate.
- Which EPA station is which beach is inferred from coordinates.
- No tide station inside Lough Foyle or on the Dunree–Malin coast: calibrate offsets by observation.
