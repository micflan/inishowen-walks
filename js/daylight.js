// Daylight via SunCalc (vendor/suncalc.js, loaded as a classic script → globalThis.SunCalc).
// Uses civil twilight (dawn/dusk) rather than sunrise/sunset: there's usable light either side.

export function isLight(t, lat, lon) {
  const times = globalThis.SunCalc.getTimes(new Date(t), lat, lon);
  return t >= times.dawn.getTime() && t <= times.dusk.getTime();
}
