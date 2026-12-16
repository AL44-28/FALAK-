// The presenter controls when the recorded handover is shown. Playback speed
// affects only the illustration, never the two times recorded by the simulator.
export function handoverFrame(chart, mode = 'trigger', elapsed = 0, reduced = false) {
  const {mean, trigger, second} = chart;
  const switching = mode === 'switch';
  const duration = switching ? .68 : mode === 'replay' ? 2.1 : 0;
  const progress = reduced || !duration ? 1 : Math.max(0, Math.min(1, elapsed / duration));
  const from = switching ? trigger : mean;
  const to = switching ? second : trigger;
  const u = progress * progress * (3 - 2 * progress);
  // Snap to the unrounded endpoint, including after a resize or a long pause.
  const time = progress === 1 ? to : from + (to - from) * u;
  return {time, moving: progress < 1, switched: switching && progress === 1};
}
