import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BeamReplay,serviceAt,saudiClock} from '../enhancement-replay.js';

const read=path=>JSON.parse(fs.readFileSync(new URL('../'+path,import.meta.url)));
const schedule=read('data/enhancement/beam-schedule.json');
const audit=read('data/enhancement/saudi-pass-audit.json');
const radio=read('data/meta.json').radio;
const replay=new BeamReplay(schedule,read('data/falak-15-satellites.omm.json'),radio,audit);
const ring=read('assets/saudi.geojson').features[0].geometry.coordinates[0];

test('All fifteen satellites pass directly over Saudi land and serve a demonstrated gap in all five regions',()=>{
 for(const [index,sat] of audit.satellites.entries()){
  assert.equal(sat.name,schedule.satellites[index].name);
  assert.ok(sat.overflights.length);
  for(const [enter,leave] of sat.overflights){
   const [x,y,z]=replay.statesAt(enter+2*Math.floor((leave-enter)/4))[index].position;
   const k=6.69437999014e-3;
   let lat=Math.atan2(z,Math.hypot(x,y));
   for(let i=0;i<6;i++)lat=Math.atan2(z+6378.137*k*Math.sin(lat)/Math.sqrt(1-k*Math.sin(lat)**2),Math.hypot(x,y));
   lat*=180/Math.PI;const lon=Math.atan2(y,x)*180/Math.PI;
   const crossings=ring.slice(1).filter(([bx,by],i)=>{
    const [ax,ay]=ring[i];
    return (ay>lat)!==(by>lat)&&lon<ax+(bx-ax)*(lat-ay)/(by-ay);
   });
   assert.equal(crossings.length%2,1,sat.name);
  }
  for(const {name} of schedule.regions){
   const {sample,users}=sat.region_gaps[name],snap=replay.snapshot(sample,name,index);
   const recovered=snap.users.filter(u=>u.assigned===index && (index<10?u.visible_satellites.length===1:u.visible_satellites.every(s=>s>=10)));
   assert.equal(recovered.length,users);
   assert.ok(recovered.every(u=>u.visible&&u.assignedRadio===u.inspectedRadio));
   assert.ok(recovered.every(u=>Number.isFinite(u.assignedRadio.ul.snr)&&Number.isFinite(u.assignedRadio.dl.snr)));
  }
 }
});

test('Named Riyadh handovers reproduce the five times annotated in the final plot',()=>{
 for(const [name,clock] of [['Sama','13:11:39'],['Saqr','13:30:33'],['Najm','13:49:35'],['Hilal','14:08:39'],['Badr','14:27:51']]){
  const entry=schedule.service.Riyadh.find(e=>saudiClock(schedule,e.start)===clock);
  assert.equal(schedule.satellites[entry.satellite].name,name);
  assert.equal(serviceAt(schedule,'Riyadh',entry.start).satellite,entry.satellite);
  assert.ok(replay.snapshot(entry.start,'Riyadh',entry.satellite).satellites[entry.satellite].access_users>0);
 }
});

test('Visibility and the modelled two-way link remain separate at every demonstrated gap',()=>{
 for(const name of Object.keys(audit.regions)){
  const region=audit.regions[name];
  assert.equal(region.recovered_user_seconds,region.baseline_gap_user_seconds);
  assert.equal(region.longest_new_gap_s,0);assert.equal(region.rf_passing_user_seconds,0);
 }
 const s=replay.snapshot(38410,'Madinah',10);
 const u=s.users.find(v=>v.id==='U056');
 assert.equal(u.assigned,11);assert.equal(s.serving,10);
 assert.ok(u.visible);assert.ok(!u.assignedRadio.connected);
 assert.equal(u.assignedRadio.ul.goodput,0);assert.equal(u.assignedRadio.dl.goodput,0);
 assert.equal(radio.ul_hz,1.995e9);assert.equal(radio.dl_hz,2.185e9);
});
