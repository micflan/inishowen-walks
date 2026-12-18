import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreHour, tideScore } from '../js/score.js';

const calmDry = { precip: 0, precipProb: 0, wind: 0, gust: 5 };
const beach = { needsLowTide: true };
const hill = { needsLowTide: false };

test('dark scores zero', () => {
  assert.equal(scoreHour(hill, { light: false, weather: calmDry, lowTideMin: null }).score, 0);
});

test('strong gusts and heavy rain rule an hour out', () => {
  assert.equal(scoreHour(hill, { light: true, weather: { ...calmDry, gust: 60 }, lowTideMin: null }).score, 0);
  assert.equal(scoreHour(hill, { light: true, weather: { ...calmDry, precip: 2 }, lowTideMin: null }).score, 0);
});

test('perfect conditions score 100', () => {
  assert.equal(scoreHour(hill, { light: true, weather: calmDry, lowTideMin: null }).score, 100);
  assert.equal(scoreHour(beach, { light: true, weather: calmDry, lowTideMin: 0 }).score, 100);
});

test('beach walk is penalised away from low water', () => {
  const atLow = scoreHour(beach, { light: true, weather: calmDry, lowTideMin: 30 }).score;
  const atHigh = scoreHour(beach, { light: true, weather: calmDry, lowTideMin: 360 }).score;
  assert.ok(atLow > atHigh);
  assert.equal(atHigh, 70); // dry + calm only
});

test('tide score: full near low, zero far from it, linear between', () => {
  assert.equal(tideScore(60), 1);
  assert.equal(tideScore(180), 0.5);
  assert.equal(tideScore(300), 0);
});

test('a walk can set its own gust limit', () => {
  const gusty = { ...calmDry, gust: 55 };
  assert.equal(scoreHour(hill, { light: true, weather: gusty, lowTideMin: null }).score, 0); // default 50
  assert.ok(scoreHour({ ...hill, maxGustKmh: 60 }, { light: true, weather: gusty, lowTideMin: null }).score > 0);
  const strict = scoreHour({ ...hill, maxGustKmh: 40 }, { light: true, weather: { ...calmDry, gust: 45 }, lowTideMin: null });
  assert.equal(strict.score, 0);
  assert.deepEqual(strict.reasons, ['gusts 45 km/h (limit 40)']);
});
