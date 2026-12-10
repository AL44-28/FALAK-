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

// A scheduled shell has one orbital curve per plane at the displayed instant.
// Interpolate short arcs between neighbouring spacecraft, preserving each measured
// radius and every position at an arc boundary. Never join samples at different times.
function planeCurve(members, positions) {
  const points = [];
  const subdivisions = Math.ceil(144 / members.length);
  for (let i=0; i<members.length; i++) {
    const a=positions[members[i]], b=positions[members[(i+1)%members.length]];
    const ra=Math.hypot(...a), rb=Math.hypot(...b);
    points.push(a);
    for (let j=1; j<subdivisions; j++) {
      const f=j/subdivisions;
      const direction=a.map((v,k)=>(1-f)*v/ra+f*b[k]/rb);
      const radius=ra+(rb-ra)*f;
      const scale=radius/Math.hypot(...direction);
      points.push(direction.map(v=>v*scale));
    }
  }
  points.push(points[0]);
  return points;
}

export class OrbitPlayback {
  constructor(simulation) {
    this.sim = simulation;
    this.duration = simulation.replayDuration;
    const lastSample = simulation.idx(this.duration);
    this.endIndex = simulation.meta.times[lastSample] < this.duration && lastSample + 1 < simulation.meta.times.length
      ? lastSample + 1 : lastSample;
    if (simulation.sharedPlanes) return;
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
    if (sim.sharedPlanes) {
      const positions=sim.meta.satellites.map((_,i)=>{
        const a=sim.vec('pos_ecef',k,i), b=sim.vec('pos_ecef',next,i);
        return a.map((v,j)=>v+u*(b[j]-v));
      });
      const planePaths=sim.sharedPlanes.map(plane=>({...plane,points:planeCurve(plane.members,positions)}));
      return {time_s:t, positions, planePaths, mode:'instantaneous-orbital-planes'};
    }
    const positions = this.orbits.map(points => points[k].map((x, j) => x + u * (points[next][j] - x)));
    return {time_s: t, positions, orbits: this.tracksAt(k), mode: 'recorded-replay-tracks'};
  }
}
