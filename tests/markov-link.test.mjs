import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {fitMarkovLink, forecastMarkovLink, forecastMarkovState, validateMarkovLink, rankMarkovCandidates} from '../markov-link.js';

const near = (a, b, epsilon = 1e-12) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`);
function history(status, elevation = status.map(() => 10), time = status.map((_, i) => i * 10)) {
 return {time_s: time, status, elevation, access: status.map(() => true)};
}

test('Training counts use only adjacent transitions strictly before the split', () => {
 const h = history([0, 1, 2, 1, 0, 2, 2, 0]), model = fitMarkovLink(h, {splitTime: 40, minSamples: 1});
 assert.deepEqual(model.counts, [[0, 1, 0], [0, 0, 1], [0, 1, 0]]);
 assert.equal(model.training.pairs, 3);
 assert.equal(model.validation.candidateTransitions, 3);
 for (const row of model.probabilities) near(row.reduce((a, b) => a + b), 1);
});

test('Held-out Brier and persistence baseline use the same supported observations', () => {
 const h = history([1, 1, 0, 1, 1, 1, 0, 1, 1, 1]);
 const model = fitMarkovLink(h, {splitTime: 50, minSamples: 1});
 assert.deepEqual(model.counts, [[0, 1, 0], [1, 2, 0], [0, 0, 0]]);
 assert.equal(model.probabilities[2], null);
 const v = model.validation;
 assert.equal(v.evaluated, 4); assert.equal(v.coverage, 1);
 near(v.brier, .1875); near(v.persistenceBrier, .5); near(v.baseRateBrier, .1875);
 near(v.observedEligibleProbability, .75); near(v.meanForecastEligibleProbability, .625);
 assert.equal(v.improvesPersistence, true);
 assert.deepEqual(v, validateMarkovLink(model, h));
 assert.deepEqual(forecastMarkovLink(model, h, 5).probabilities, [.5, .5, 0]);
});

test('No future leakage in a live fit or in its elevation trend', () => {
 const h = history([1, 1, 0, 1, 1, 1, 0, 1, 1, 1]);
 const futureChanged = structuredClone(h);
 for (let i = 5; i < h.status.length; i++) {futureChanged.status[i] = 2; futureChanged.elevation[i] = 70;}
 const a = fitMarkovLink(h, {splitTime: 50, minSamples: 1, validate: false});
 const b = fitMarkovLink(futureChanged, {splitTime: 50, minSamples: 1, validate: false});
 assert.deepEqual(a, b); assert.equal(a.validation, null);
 const point = {state: 1, access: true, time: 50, previousTime: 40, elevation: 10, previousElevation: 10};
 assert.deepEqual(forecastMarkovState(a, point), forecastMarkovState(b, point));
 assert.equal(forecastMarkovState(a, point).trend, 'flat');
 assert.equal(forecastMarkovState(a, point).evaluationPeriod, 'held-out');
 const initial = fitMarkovLink(h, {splitTime: 0, validate: false});
 const none = forecastMarkovLink(initial, h, 0);
 assert.equal(none.supported, false); assert.equal(none.eligibleProbability, null);
});

test('Elevation band and rising/setting features prevent blind use of a coarse matrix', () => {
 const h = history(Array(12).fill(2), Array.from({length: 12}, (_, i) => 10 + i));
 const m = fitMarkovLink(h, {splitTime: 70, minSamples: 2});
 const point = {state: 2, access: true, time: 80, previousTime: 70, elevation: 20, previousElevation: 19};
 assert.equal(forecastMarkovState(m, point).eligibleProbability, 1);
 const falling = forecastMarkovState(m, {...point, previousElevation: 21});
 assert.equal(falling.supported, false); assert.equal(falling.eligibleProbability, null);
 const high = forecastMarkovState(m, {...point, elevation: 65, previousElevation: 64});
 assert.equal(high.supported, false); assert.equal(high.band, 'high');
 const atMask = history(Array(12).fill(2), Array(12).fill(30));
 const mask30 = fitMarkovLink(atMask, {splitTime: 70, minSamples: 2, minElevation: 30});
 assert.equal(forecastMarkovLink(mask30, atMask, 8).band, 'mid');
});

test('A forecast worse than persistence is reported rather than suppressed', () => {
 const h = history([1, 1, 0, 1, 1, 1, 1, 1, 1, 1]);
 const v = fitMarkovLink(h, {splitTime: 50, minSamples: 1}).validation;
 near(v.brier, .25); near(v.persistenceBrier, 0);
 assert.equal(v.improvesPersistence, false); assert.equal(v.available, true);
});

test('No crossing gaps, split boundaries, or recording end; sparse rows are null', () => {
 const h = history([2, 2, 2, 2, 2, 2], [10, 10, 10, 10, 10, 10], [0, 10, 30, 40, 50, 60]);
 const m = fitMarkovLink(h, {splitTime: 50, minSamples: 20});
 assert.equal(m.training.pairs, 2); assert.equal(m.validation.candidateTransitions, 1);
 assert.equal(m.validation.evaluated, 0); assert.equal(m.validation.brier, null);
 const end = forecastMarkovLink(m, h, 5);
 assert.equal(end.supported, false); assert.equal(end.reason, 'Outside stored record');
 const missing = fitMarkovLink(history([]), {splitTime: 50});
 assert.deepEqual(missing.probabilities, [null, null, null]);
 assert.equal(missing.training.eligibleProbability, null); assert.equal(missing.validation.coverage, null);
 assert.throws(() => fitMarkovLink({...h, time_s: [0, 10, 10, 20, 30, 40]}));
 assert.throws(() => fitMarkovLink(h, {stepSeconds: 0}));
 assert.throws(() => fitMarkovLink(h, {minSamples: 0}));
});

test('Geometry masks only constrain forecasts; ranking never enables infeasible links', () => {
 const h = history(Array(12).fill(2)), m = fitMarkovLink(h, {splitTime: 70, minSamples: 2});
 const f = forecastMarkovLink(m, h, 8), masked = forecastMarkovLink(m, h, 8, {nextGeometry: false});
 assert.equal(f.eligibleProbability, 1); assert.equal(masked.eligibleProbability, 1);
 assert.equal(masked.constrainedEligibleProbability, 0); assert.equal(masked.geometryMasked, true);
 const ranked = rankMarkovCandidates([
  {satellite: 0, eligible: false, forecast: f},
  {satellite: 1, eligible: true, forecast: masked},
  {satellite: 2, eligible: true, forecast: {...f, supported: false}},
  {satellite: 3, eligible: true, forecast: f, pSuccess: .9},
  {satellite: 4, eligible: true, forecast: f, pSuccess: .95},
 ]);
 assert.deepEqual(ranked.map(x => x.satellite), [4, 3]);
});

test('Existing 24-hour SGP4 link history supplies actual transition counts and independent holdout', () => {
 const root = new URL('../', import.meta.url), json = path => JSON.parse(fs.readFileSync(new URL(path, root)));
 const raw = zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz', root)));
 const sim = new ProbabilitySimulation().loadData(json('data/meta.json'), json('data/probability/manifest.json'),
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), json('data/probability/omm.json'));
 const h = sim.history(2, 1, sim.users[sim.groups[2][0]].id), before = JSON.stringify(h);
 const model = fitMarkovLink(h, {minElevation: sim.config.minElevation});
 assert.equal(model.training.pairs, 4319);
 assert.equal(model.validation.candidateTransitions, 4320);
 assert.ok(model.validation.evaluated > 0);
 assert.ok(model.validation.brier >= 0 && model.validation.brier <= 1);
 assert.ok(model.validation.coverage > 0 && model.validation.coverage <= 1);
 for (const row of Object.values(model.buckets)) {assert.equal(sum(row.counts), row.total); near(sum(row.probabilities), 1);}
 assert.equal(JSON.stringify(h), before);
});

function sum(values) {return values.reduce((a, b) => a + b, 0);}
