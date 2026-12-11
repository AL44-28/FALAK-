// Shared by canvas, SVG and DOM indicators in both mission views.
export const GREEN = '#75E4AE', AMBER = '#F1C66E', RED = '#FF7288', BLUE = '#74ACFF';
export const serviceColors = Object.freeze({Good: GREEN, Weak: AMBER, Outage: RED});

// Vary lightness within the two Enhancement hues to distinguish the original tracks.
const tracks = [BLUE, GREEN, '#B2DFFF', '#40BCA5', '#519AE8',
                '#ABF5D7', '#57C9E6', '#59D197', '#91C3F2', '#8AE5DC'];
export function missionColors(meta) {
  const track = plane => tracks[(plane.index - 1) % tracks.length];
  const planes = meta.planes.map(p => ({...p, color: track(p)}));
  const colors = new Map(planes.map(p => [p.index, p.color]));
  const satellites = meta.satellites.map(s => ({
    ...s, color: colors.get(s.plane) ?? s.color, orbit_color: colors.get(s.plane) ?? s.orbit_color
  }));
  const regions = meta.regions.map((r, i) => ({...r, color: tracks[i % tracks.length]}));
  return {...meta, planes, satellites, regions};
}
