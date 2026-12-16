import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enhancementMetadata} from '../enhancement-model.js';
import {fleetGroups, setSatelliteTrigger} from '../satellite-picker.js';

const read = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url)));
const original = read('meta.json').satellites;
const enhanced = enhancementMetadata(read('enhancement/beam-schedule.json')).satellites;

test('The two pickers use the same neutral Falak model independently of orbit color', () => {
  const [base] = fleetGroups(original, false);
  assert.equal(base.members.length, 10);
  assert.equal(base.textColor, null);
  const groups = fleetGroups(enhanced, true);
  assert.deepEqual(groups.map(g => [g.title, g.members.length, g.textColor]), [
    ['Orbit A', 8, '#72B9FF'], ['Orbit B', 7, '#89E3B5']
  ]);
  const names = new Map(base.members.map(m => [m.name, m.image]));
  const views = new Set();
  for (const m of groups.flatMap(g => g.members)) {
    assert.equal(enhanced[m.index].name, m.name);
    if (names.has(m.name)) assert.equal(m.image, names.get(m.name));
    views.add(m.image);
  }
  assert.equal(views.size, 5);
  for (const path of views) assert.equal(readFileSync(new URL(path)).toString('ascii', 8, 12), 'WEBP');
  const moved = enhanced.map(s => ({...s, plane: 1 - s.plane, orbit_color: '#ffffff'}));
  assert.deepEqual(fleetGroups(moved, true).map(g => g.members), groups.map(g => g.members));
});

test('Selection keeps the simulation index, name and orbit text color in sync', () => {
  const button = {style: {}, setAttribute(key, value) { this[key] = value; }};
  for (const n of [6, 14, 0, 8, 7]) {
    const sat = enhanced[n];
    setSatelliteTrigger(button, sat, sat.orbit_color);
    assert.equal(button.value, String(n));
    assert.equal(button.textContent, sat.name);
    assert.ok(button['aria-label'].includes(sat.name));
    assert.equal(button.style.color, sat.orbit_color);
  }
});
