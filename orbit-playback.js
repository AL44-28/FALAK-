// Fixed Earth-relative tracks for the ORIGINAL replay interval. These are
// sampled trajectories, not closed decorative rings or time-zero guide lines.
// Probability summaries keep the separate propagated 24-hour record.
// Spacecraft sharing mean orbital elements can have different Earth-fixed
// tracks when their phases differ. Preserve each recorded track; projecting
// one spacecraft onto its parent's ECEF line would falsify its ground position.
export function frameDelta(now, previous) {
  // A queued animation frame can predate the click/visibility event that
  // reset the clock. Long suspended frames must not teleport the scene.
  return Math.max(0, Math.min((now - previous) / 1000, .25));
}

export function cameraClipping(distance) {
  return {near: Math.max(.00005, Math.min(.05, distance * .02)), far: 30};
}

export class OrbitPlayback {
  constructor(simulation) {
    this.sim = simulation;
    this.duration = simulation.replayDuration;
    const lastSample = simulation.idx(this.duration);
    this.endIndex = simulation.meta.times[lastSample] < this.duration && lastSample + 1 < simulation.meta.times.length
      ? lastSample + 1 : lastSample;
    this.orbits = Object.freeze(simulation.meta.satellites.map((_, s) =>
      Object.freeze(Array.from({length: this.endIndex + 1}, (_, k) =>
        Object.freeze(simulation.vec('pos_ecef', k, s))))));
  }

  // Keep one immutable three-hour trace visible while the daily clock runs.
  // Include the next boundary point so the last segment stays on the trace.
  tracksAt(k) {
    const size = this.sim.trackSamples;
    if (!size || size >= this.endIndex + 1) return this.orbits;
    const start = Math.floor(k / size) * size;
    if (this.trackStart !== start) {
      this.trackStart = start;
      this.tracks = Object.freeze(this.orbits.map(path =>
        Object.freeze(path.slice(start, start + size + 1))));
    }
    return this.tracks;
  }

  at(time) {
    const sim = this.sim, t = Math.max(0, Math.min(this.duration, time));
    const k = Math.min(this.endIndex, sim.idx(t)), next = Math.min(k + 1, this.endIndex);
    const dt = sim.meta.times[next] - sim.meta.times[k];
    const u = dt ? (t - sim.meta.times[k]) / dt : 0;
    // Linear interpolation stays exactly on the recorded polyline. It only
    // smooths presentation between samples; it never feeds RF calculations.
    const positions = this.orbits.map(points => points[k].map((x, j) => x + u * (points[next][j] - x)));
    return {time_s: t, positions, orbits: this.tracksAt(k), mode: 'recorded-replay-tracks'};
  }
}
