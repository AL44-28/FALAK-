/** Presentation clock only: geography never changes the selected speed. */
export function advancePlayback(time, wallDeltaSeconds, speed, duration) {
  for (const [name, value] of Object.entries({time, wallDeltaSeconds, speed, duration})) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(`${name} must be finite.`);
    }
  }
  if (wallDeltaSeconds < 0 || speed < 0 || duration < 0) {
    throw new RangeError('Playback duration and speed cannot be negative.');
  }
  const current = Math.max(0, Math.min(duration, time));
  return Math.min(duration, current + wallDeltaSeconds * speed);
}
