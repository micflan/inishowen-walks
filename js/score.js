// Scoring one walk at one hour. Pure functions: no fetching, no DOM, so easy to test and tweak.
//
// Hard rules first (dark, too gusty, too wet → 0), then a weighted 0–100 score from
// dryness, calm and, for walks that need it, closeness to low water.
// Every result carries short reasons, so you can see why an hour scored as it did.

export const RULES = {
  maxGustKmh: 50,      // default gust limit; a walk can set its own maxGustKmh in walks.json
  calmScaleKmh: 50,    // mean wind at which calm marks reach zero (same for every walk)
  maxRainMmPerHour: 1,
  lowTideFullMin: 120, // within this many minutes of low water: full tide marks
  lowTideZeroMin: 240, // tide marks fall to zero by this distance
};

const WEIGHTS = { dry: 0.4, calm: 0.3, tide: 0.3 };

/**
 * @param walk   { needsLowTide: boolean, maxGustKmh?: number }
 * @param input  { light: boolean,
 *                 weather: { precip, precipProb, wind, gust } | null,
 *                 lowTideMin: minutes to nearest low water | null }
 * @returns      { score: 0–100, reasons: string[] }
 */
export function scoreHour(walk, { light, weather, lowTideMin }) {
  if (!light) return { score: 0, reasons: ['dark'] };
  if (!weather) return { score: 0, reasons: ['no forecast'] };
  const gustLimit = walk.maxGustKmh ?? RULES.maxGustKmh;
  if (weather.gust > gustLimit) {
    return { score: 0, reasons: [`gusts ${Math.round(weather.gust)} km/h (limit ${gustLimit})`] };
  }
  if (weather.precip > RULES.maxRainMmPerHour) {
    return { score: 0, reasons: [`rain ${weather.precip} mm/h`] };
  }

  const dry = 1 - (weather.precipProb ?? 0) / 100;
  const calm = clamp01(1 - weather.wind / RULES.calmScaleKmh);
  const reasons = [`${weather.precipProb ?? '?'}% chance of rain`, `wind ${Math.round(weather.wind)} km/h`];

  if (!walk.needsLowTide) {
    const score = (dry * WEIGHTS.dry + calm * WEIGHTS.calm) / (WEIGHTS.dry + WEIGHTS.calm);
    return { score: Math.round(score * 100), reasons };
  }

  if (lowTideMin == null) return { score: 0, reasons: [...reasons, 'no tide data'] };
  const tide = tideScore(lowTideMin);
  reasons.push(`${Math.round(lowTideMin)} min from low water`);
  const score = dry * WEIGHTS.dry + calm * WEIGHTS.calm + tide * WEIGHTS.tide;
  return { score: Math.round(score * 100), reasons };
}

export function tideScore(lowTideMin) {
  const { lowTideFullMin: full, lowTideZeroMin: zero } = RULES;
  if (lowTideMin <= full) return 1;
  return clamp01(1 - (lowTideMin - full) / (zero - full));
}

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}
