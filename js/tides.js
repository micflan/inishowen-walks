// Tide predictions from the Marine Institute's ERDDAP server.
//
// Two kinds of station:
//   'highlow'  dataset IMI_TidePrediction_HighLow lists high/low times directly
//              (Malin_Head, Buncranna - sic - and other IMI ports)
//   'series'   dataset imiTidePredictionEpa gives a height every 10 minutes
//              (EPA bathing-beach stations, IDs like IENWBWC230_0000_0100_MODELLED)
//
// Both are normalised to a list of extremes: { t: ms since epoch, type: 'HIGH'|'LOW', h: metres }.
// Everything after that (offsets, heights, nearest low) works on that one shape.

const ERDDAP = 'https://erddap.marine.ie/erddap/tabledap';
const HIGHLOW_STATIONS = new Set(['Malin_Head', 'Buncranna']);

export function stationKind(stationId) {
  return HIGHLOW_STATIONS.has(stationId) ? 'highlow' : 'series';
}

export async function fetchExtremes(stationId, from, to) {
  if (stationKind(stationId) === 'highlow') {
    const rows = await fetchRows('IMI_TidePrediction_HighLow',
      ['time', 'tide_time_category', 'Water_Level_ODMalin'], stationId, from, to);
    return rows.map(([time, type, h]) => ({ t: Date.parse(time), type, h }));
  }
  const rows = await fetchRows('imiTidePredictionEpa',
    ['time', 'sea_surface_height'], stationId, from, to);
  return findExtremes(rows.map(([time, h]) => ({ t: Date.parse(time), h })));
}

// ERDDAP quirks: < and > must be percent-encoded, string values go in double quotes.
async function fetchRows(dataset, vars, stationId, from, to) {
  const query = [
    vars.join(','),
    `stationID=%22${encodeURIComponent(stationId)}%22`,
    `time%3E=${from.toISOString()}`,
    `time%3C=${to.toISOString()}`,
  ].join('&');
  const url = `${ERDDAP}/${dataset}.json?${query}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ERDDAP HTTP ${res.status} for ${stationId}`);
  const { table } = await res.json();
  return table.rows; // arrays, in the order of `vars`
}

// Turning points in a regular series [{t, h}]. The model often repeats a value at the
// turn (0.22, 0.22, 0.22…), so a plateau counts once, at its middle.
export function findExtremes(series) {
  const out = [];
  for (let i = 1; i < series.length - 1; i++) {
    const prev = series[i - 1].h;
    const cur = series[i].h;
    if (cur === prev) continue; // inside a plateau: already handled at its first sample

    let j = i + 1;
    while (j < series.length && series[j].h === cur) j++;
    if (j === series.length) break;
    const next = series[j].h;

    const t = (series[i].t + series[j - 1].t) / 2;
    if (cur > prev && cur > next) out.push({ t, type: 'HIGH', h: cur });
    else if (cur < prev && cur < next) out.push({ t, type: 'LOW', h: cur });
  }
  return out;
}

// A walk's tide offset: positive = tide turns later there than at the station.
export function shiftExtremes(extremes, offsetMin) {
  return extremes.map(e => ({ ...e, t: e.t + offsetMin * 60e3 }));
}

// Height at time t, by cosine interpolation between neighbouring extremes
// (the usual rough shape of a tide). null if t is outside the data.
export function heightAt(extremes, t) {
  for (let i = 0; i < extremes.length - 1; i++) {
    const a = extremes[i];
    const b = extremes[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / (b.t - a.t);
      return a.h + (b.h - a.h) * (1 - Math.cos(Math.PI * f)) / 2;
    }
  }
  return null;
}

// The LOW extreme closest in time to t, or null.
export function nearestLow(extremes, t) {
  let best = null;
  for (const e of extremes) {
    if (e.type !== 'LOW') continue;
    if (!best || Math.abs(e.t - t) < Math.abs(best.t - t)) best = e;
  }
  return best;
}
