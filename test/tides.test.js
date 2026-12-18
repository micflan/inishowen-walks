import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findExtremes, heightAt, nearestLow, shiftExtremes } from '../js/tides.js';

const MIN = 60e3;
const series = hs => hs.map((h, i) => ({ t: i * 10 * MIN, h }));

test('findExtremes finds a high and a low', () => {
  const ex = findExtremes(series([0, 1, 2, 1, 0, -1, 0, 1]));
  assert.deepEqual(ex.map(e => [e.type, e.h]), [['HIGH', 2], ['LOW', -1]]);
});

test('findExtremes counts a plateau once, at its middle', () => {
  const ex = findExtremes(series([0.1, 0.2, 0.22, 0.22, 0.22, 0.2, 0.1]));
  assert.equal(ex.length, 1);
  assert.equal(ex[0].type, 'HIGH');
  assert.equal(ex[0].t, 30 * MIN); // middle of samples 2–4
});

test('heightAt follows a cosine between extremes', () => {
  const ex = [{ t: 0, type: 'LOW', h: -1 }, { t: 360 * MIN, type: 'HIGH', h: 1 }];
  assert.equal(heightAt(ex, 0), -1);
  assert.ok(Math.abs(heightAt(ex, 180 * MIN)) < 1e-9); // halfway → mean level
  assert.equal(heightAt(ex, 400 * MIN), null);
});

test('nearestLow and shiftExtremes', () => {
  const ex = [{ t: 0, type: 'LOW', h: -1 }, { t: 360 * MIN, type: 'HIGH', h: 1 }, { t: 720 * MIN, type: 'LOW', h: -1 }];
  assert.equal(nearestLow(ex, 600 * MIN).t, 720 * MIN);
  assert.equal(shiftExtremes(ex, 45)[0].t, 45 * MIN);
});
