/**
 * One-step empirical link-state transitions from the stored link budget.
 * This is a conditional transition model, not proof of the Markov property,
 * an orbit propagator, or a complete handover protocol. No synthetic samples,
 * row smoothing, stationary distribution, or powers of a fixed matrix are used.
 */
export const MARKOV_STATES = Object.freeze(['Outage', 'Weak', 'Strong']);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const sum = values => values.reduce((a, b) => a + b, 0);
const emptyCounts = () => Array.from({length: 3}, () => [0, 0, 0]);
const probabilities = counts => sum(counts) ? counts.map(n => n / sum(counts)) : null;

function optionsFor(options = {}) {
 const value = {stepSeconds: 10, splitTime: 43200, minSamples: 20, minElevation: 5, ...options};
 if (!finite(value.stepSeconds) || value.stepSeconds <= 0) throw Error('Invalid transition step');
 if (!finite(value.splitTime)) throw Error('Invalid training/validation split');
 if (!Number.isInteger(value.minSamples) || value.minSamples < 1) throw Error('Invalid minimum transition count');
 if (!finite(value.minElevation) || value.minElevation < 0 || value.minElevation > 30) throw Error('Invalid elevation mask');
 return value;
}

function columns(history) {
 const time = history.time_s ?? history.time;
 if (!Array.isArray(time) && !ArrayBuffer.isView(time)) throw Error('Link history needs sample times');
 for (const name of ['status', 'access', 'elevation']) {
  if (!history[name] || history[name].length !== time.length) throw Error('Mismatched link history: ' + name);
 }
 for (let i = 0; i < time.length; i++) {
  if (!finite(time[i]) || (i && time[i] <= time[i - 1])) throw Error('Sample times must be finite and increasing');
 }
 return time;
}

function stateIndex(value, access) {
 if (access === false || access === 0) return 0;
 const aliases = {Outage: 0, Weak: 1, Strong: 2, Good: 2};
 const state = typeof value === 'string' ? aliases[value] : value;
 return Number.isInteger(state) && state >= 0 && state <= 2 ? state : null;
}

function consecutive(a, b, step) {
 return finite(a) && finite(b) && Math.abs(b - a - step) < Math.max(1e-7, step * 1e-8);
}

function bucketFor(point, model) {
 const state = stateIndex(point.state ?? point.status, point.access), elevation = point.elevation;
 if (state === null || !finite(elevation) || !finite(point.time)) return null;
 const band = elevation < model.options.minElevation ? 'below-mask' : elevation < 30 ? 'low' : elevation < 60 ? 'mid' : 'high';
 let trend = 'unknown';
 // Only the previous sample is used; the target sample never supplies a feature.
 if (finite(point.previousElevation) && consecutive(point.previousTime, point.time, model.options.stepSeconds)) {
  const difference = elevation - point.previousElevation;
  trend = Math.abs(difference) <= 1e-7 ? 'flat' : difference > 0 ? 'rising' : 'setting';
 }
 return {key: `${state}|${band}|${trend}`, state, band, trend};
}

function pointAt(history, time, index) {
 return {state: history.status[index], access: history.access[index], elevation: history.elevation[index],
  time: time[index], previousTime: index > 0 ? time[index - 1] : null,
  previousElevation: index > 0 ? history.elevation[index - 1] : null};
}

/** Fit only transitions whose two endpoints are strictly before splitTime. */
export function fitMarkovLink(history, options = {}) {
 const config = optionsFor(options), time = columns(history);
 const model = {
  version: 1, states: [...MARKOV_STATES], options: config,
  horizon_s: config.stepSeconds, counts: emptyCounts(), probabilities: [], buckets: {},
  training: {startTime: time[0] ?? null, endTime: config.splitTime, pairs: 0, eligibleTargets: 0, eligibleProbability: null},
  record: {startTime: time[0] ?? null, endTime: time.at(-1) ?? null, samples: time.length},
  basis: 'Empirical candidate-link states; not allocated service or a recorded handover protocol',
 };
 for (let i = 0; i + 1 < time.length; i++) {
  if (time[i + 1] >= config.splitTime || !consecutive(time[i], time[i + 1], config.stepSeconds)) continue;
  const bucket = bucketFor(pointAt(history, time, i), model);
  const next = stateIndex(history.status[i + 1], history.access[i + 1]);
  if (!bucket || next === null) continue;
  model.counts[bucket.state][next]++;
  const row = model.buckets[bucket.key] ??= {state: MARKOV_STATES[bucket.state], band: bucket.band, trend: bucket.trend, counts: [0, 0, 0], total: 0, probabilities: null};
  row.counts[next]++; row.total++;
  model.training.pairs++; model.training.eligibleTargets += +(next > 0);
 }
 model.probabilities = model.counts.map(probabilities);
 for (const row of Object.values(model.buckets)) row.probabilities = probabilities(row.counts);
 model.training.eligibleProbability = model.training.pairs ? model.training.eligibleTargets / model.training.pairs : null;
 model.validation = config.validate === false ? null : validateMarkovLink(model, history);
 return model;
}

/**
 * Forecast from a current point and its previous elevation. Known next-step
 * geometry may veto a link, but a positive geometry mask never creates service.
 */
export function forecastMarkovState(model, point, options = {}) {
 const bucket = bucketFor(point, model), row = bucket ? model.buckets[bucket.key] : null;
 const count = row?.total ?? 0, recordEnd = options.recordEndTime ?? model.record.endTime;
 const withinRecord = finite(point.time) && finite(recordEnd) && point.time + model.horizon_s <= recordEnd + 1e-7;
 const supported = !!bucket && withinRecord && count >= model.options.minSamples;
 const raw = supported ? [...row.probabilities] : null;
 const masked = withinRecord && options.nextGeometry === false;
 const result = {
  state: bucket ? MARKOV_STATES[bucket.state] : null, stateIndex: bucket?.state ?? null,
  bucket: bucket?.key ?? null, band: bucket?.band ?? null, trend: bucket?.trend ?? null,
  count, horizon_s: model.horizon_s, supported, probabilities: raw,
  eligibleProbability: raw ? raw[1] + raw[2] : null,
  outageProbability: raw ? raw[0] : null,
  geometryMasked: masked, constrainedEligibleProbability: masked ? 0 : raw ? raw[1] + raw[2] : null,
  evaluationPeriod: point.time < model.options.splitTime ? 'training-replay' : 'held-out',
  reason: !bucket ? 'Incomplete current state' : !withinRecord ? 'Outside stored record' : !supported ? 'Insufficient training transitions' : null,
 };
 return result;
}

/** The input history can be the full recording or a contiguous local slice. */
export function forecastMarkovLink(model, history, index, options = {}) {
 const time = columns(history);
 if (!Number.isInteger(index) || index < 0 || index >= time.length) throw Error('Invalid forecast sample index');
 return forecastMarkovState(model, pointAt(history, time, index), options);
}

/**
 * Held-out next-step eligibility Brier scores. Persistence and the training
 * base rate are evaluated on exactly the same supported target samples.
 * No training/validation boundary pair, gap, or end-to-start wrap is counted.
 */
export function validateMarkovLink(model, history, options = {}) {
 const time = columns(history), start = Math.max(model.options.splitTime, options.startTime ?? model.options.splitTime);
 const end = options.endTime ?? time.at(-1) ?? start;
 let possible = 0, evaluated = 0, brier = 0, persistenceBrier = 0, baseRateBrier = 0, observed = 0, predicted = 0;
 const counts = emptyCounts();
 const byState = MARKOV_STATES.map(state => ({state, evaluated: 0, brier: null, sumSquaredError: 0}));
 for (let i = 0; i + 1 < time.length; i++) {
  if (time[i] < start || time[i + 1] > end || !consecutive(time[i], time[i + 1], model.options.stepSeconds)) continue;
  const point = pointAt(history, time, i), current = stateIndex(point.state, point.access), next = stateIndex(history.status[i + 1], history.access[i + 1]);
  if (current === null || next === null || !finite(point.elevation)) continue;
  possible++; counts[current][next]++;
  const forecast = forecastMarkovState(model, point);
  if (!forecast.supported) continue;
  const y = +(next > 0), p = forecast.eligibleProbability, error = (p - y) ** 2;
  evaluated++; brier += error; persistenceBrier += (+(current > 0) - y) ** 2;
  baseRateBrier += (model.training.eligibleProbability - y) ** 2;
  observed += y; predicted += p;
  byState[current].evaluated++; byState[current].sumSquaredError += error;
 }
 for (const row of byState) {row.brier = row.evaluated ? row.sumSquaredError / row.evaluated : null; delete row.sumSquaredError;}
 const enough = evaluated >= model.options.minSamples;
 return {startTime: start, endTime: end, horizon_s: model.horizon_s,
  available: evaluated > 0, sufficient: enough, candidateTransitions: possible, evaluated, unsupported: possible - evaluated,
  coverage: possible ? evaluated / possible : null, counts, probabilities: counts.map(probabilities),
  brier: evaluated ? brier / evaluated : null,
  persistenceBrier: evaluated ? persistenceBrier / evaluated : null,
  baseRateBrier: evaluated ? baseRateBrier / evaluated : null,
  improvesPersistence: enough ? brier < persistenceBrier - 1e-12 : null,
  observedEligibleProbability: evaluated ? observed / evaluated : null,
  meanForecastEligibleProbability: evaluated ? predicted / evaluated : null,
  byState, basis: 'Held-out candidate-link eligibility; correlated samples, no independence confidence interval'};
}

/** Advisory ranking only. Physical feasibility and allocation remain mandatory. */
export function rankMarkovCandidates(candidates) {
 return candidates.filter(candidate => candidate.eligible === true && candidate.forecast?.supported && !candidate.forecast.geometryMasked)
  .slice().sort((a, b) => b.forecast.eligibleProbability - a.forecast.eligibleProbability ||
   (b.pSuccess ?? 0) - (a.pSuccess ?? 0) || (a.satellite ?? 0) - (b.satellite ?? 0));
}
