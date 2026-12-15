import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalData} from '../presentation/original-data.js';
import {originalStats,evidencePlots,limitations} from '../presentation/original.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const snapshot=JSON.parse(read('presentation/index.html').match(/const assets=.*?,data=(.*);\n/)[1]);
const d=originalStats(snapshot),plots=evidencePlots(d);

test('Slide 3 measures original service, visibility and assignments on one replay clock',()=>{
 assert.deepEqual(snapshot.replay,JSON.parse(read('phase2/replay.json')));
 assert.deepEqual(snapshot.report,JSON.parse(read('data/enhancement/timing-comparison.json')));
 assert.deepEqual([d.satellites,d.users,d.duration,d.geometryStep,d.window,d.seed],[10,100,6000,10,10,27]);
 assert.deepEqual([d.visible,d.assigned,d.connected,d.total],[380690,126300,102337,600000]);
 assert.equal(d.uptime.toFixed(2),'17.06');
 assert.equal(d.interrupted,100);
 assert.equal(d.minimum,0);
 assert.equal(d.longest,6000);
 assert.equal(d.minutes.length,100);
 assert.ok(d.minutes.every(n=>n>=0&&n<=60*d.users));
 assert.throws(()=>originalStats(snapshot,{...originalData,seed:28}));
});

test('City means, minima and longest outage intervals reproduce the five original city figures',()=>{
 for(const c of d.cities){
  const map=snapshot.cities.find(r=>r.name===c.name),ref=snapshot.report.regions[c.name];
  assert.equal(map.n,c.users);
  assert.equal((100*c.connected/c.total).toFixed(2),map.time.toFixed(2));
  assert.equal(c.minimum,ref.original.least_connected_s);
  assert.equal(c.gap.seconds,ref.original.longest_outage_s);
  assert.ok(c.connected<=c.assigned&&c.assigned<=c.visible&&c.visible<=c.total);
  assert.ok(c.periods.every(([a,b])=>a<b&&a>=0&&b<=d.duration&&(a>=c.gap.end||b<=c.gap.start)));
 }
 const abha=d.cities.find(c=>c.name==='Abha');
 assert.deepEqual([abha.users,abha.connected,abha.gap.start,abha.gap.end],[10,0,0,6000]);
});

test('Each claim opens a corresponding plot with its own downloadable observations',()=>{
 const [,intro]=limitations(d,plots,0);
 assert.match(intro,/17\.06/);
 assert.match(intro,/63\.45%/);
 assert.deepEqual(plots.map(p=>p.tab),['Uptime','Visibility','Cities','Outages']);
 assert.deepEqual(plots.map(p=>p.table.length),[101,4,6,6]);
 for(const [i,p] of plots.entries()){
  assert.ok(intro.includes('data-evidence="'+(i+1)+'"'));
  const [,part]=limitations(d,plots,i+1);
  assert.ok(part.includes(p.title)&&part.includes(p.caption));
  assert.doesNotMatch(part,/NaN|Infinity|undefined/);
  const csv=decodeURIComponent(part.match(/data:text\/csv;charset=utf-8,([^"]+)/)[1]).trim().split('\r\n');
  assert.equal(csv.length,p.table.length);
  for(const [n,row] of p.table.entries()){
   assert.equal(csv[n].split(',').length,p.table[0].length+5);
   assert.ok(csv[n].startsWith(row.join(',')+','));
   if(n)assert.ok(csv[n].endsWith(',Original,10,100,6000,27'));
  }
 }
});
