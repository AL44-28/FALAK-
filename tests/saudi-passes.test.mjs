import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BeamReplay,serviceAt,saudiClock} from '../enhancement-replay.js';
import {makeSceneSimulation} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';
import {recordedGroundTrails,regionTrackingLink} from '../pass-tracking.js';
import {ecef} from '../simulation.js';

const read=path=>JSON.parse(fs.readFileSync(new URL('../'+path,import.meta.url)));
const schedule=read('data/enhancement/beam-schedule.json');
const audit=read('data/enhancement/saudi-pass-audit.json');
const radio=read('data/meta.json').radio;
const catalog=read('data/falak-15-satellites.omm.json');
const replay=new BeamReplay(schedule,catalog,radio,audit);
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

test('Both orbital curves contain all 8 and 7 spacecraft at the displayed instant on the same 1950 km shell',async()=>{
 const sim=makeSceneSimulation(schedule,await replay.loadDay(),null);
 const playback=new OrbitPlayback(sim);
 assert.equal(schedule.beams_per_satellite,5);
 assert.ok(sim.meta.satellites.every(s=>s.altitude_km===1950));
 for(const time of [0,668,10799.5,10800,43200,sim.replayDuration]){
  const frame=playback.at(time);
  assert.equal(frame.mode,'instantaneous-orbital-planes');
  assert.deepEqual(frame.planePaths.map(p=>p.members.length),[8,7]);
  assert.equal(new Set(frame.planePaths.flatMap(p=>p.members)).size,15);
  for(const plane of frame.planePaths){
   assert.deepEqual(plane.points[0],plane.points.at(-1));
   for(const i of plane.members){
    assert.equal(sim.meta.satellites[i].plane,plane.index);
    assert.ok(plane.points.includes(frame.positions[i]),sim.meta.satellites[i].name);
   }
   for(const point of plane.points)assert.ok(Math.abs(Math.hypot(...point)-schedule.earth_radius_km-1950)<30);
  }
 }
 assert.deepEqual(replay.overflightsAt(0),[]);
 const snap=replay.snapshot(668,'Madinah',4), passes=replay.overflightsAt(668);
 assert.deepEqual(passes.map(p=>p.index),[4]);
 const [trail]=replay.groundTrails(snap,passes);
 assert.ok(trail.points.length>1);
 const satellite=snap.satellites[4];
 assert.deepEqual(trail.points.at(-1),ecef(satellite.lat,satellite.lon).map(v=>v*1.0008));
 assert.deepEqual(replay.groundTrails(snap,[]),[]);
});

test('A geometric tracking line requires both visibility from the region and beam alignment',()=>{
 const region=schedule.regions.find(r=>r.name==='Madinah'),center=replay.centers.get(region.name);
 const snap=replay.snapshot(668,region.name,4),limits={minElevation:10,beamwidth:schedule.beamwidth_deg};
 const [ray]=regionTrackingLink(snap,region,center,limits,[4]);
 assert.equal(ray.satellite_index,4);
 assert.deepEqual(ray.target_xyz_km,ecef(region.lat,region.lon));
 assert.ok(ray.elevation_deg>=limits.minElevation);
 assert.ok(ray.range_km>1900);
 assert.deepEqual(regionTrackingLink(snap,region,center,{...limits,minElevation:90},[4]),[]);
 const wrongBoresight=center.map(v=>-v);
 assert.deepEqual(regionTrackingLink(snap,region,wrongBoresight,limits,[4]),[]);
});

test('The original country map and globe draw the same in-country samples, stopping at entry and exit',()=>{
 const route=[[27,25],[25,45],[24,44],[24,65]];
 const sim={meta:{step_s:10},idx:t=>Math.max(0,Math.floor(t/10)),vec:(_name,k)=>route[k]};
 const satellite={index:0,name:'Original test satellite',color:'white'};
 const at=k=>recordedGroundTrails(sim,{time_index:k,time_s:k*10,satellites:[satellite]},[ring]);
 assert.deepEqual(at(0),[]);
 const [track]=at(2);
 assert.deepEqual(track.coordinates,[[45,25],[44,24]]);
 assert.deepEqual(track.points,track.coordinates.map(([lon,lat])=>ecef(lat,lon).map(v=>v*1.0008)));
 assert.deepEqual(at(3),[]);
});

test('An assigned user becomes connected only when both radio directions meet the threshold',()=>{
 for(const [ulBoost,dlBoost] of [[0,0],[30,0],[0,30],[30,30]]){
  const testRadio={...radio,sat_gt_dbk:radio.sat_gt_dbk+ulBoost,eirp_density_dbw_mhz:radio.eirp_density_dbw_mhz+dlBoost};
  const snap=new BeamReplay(schedule,catalog,testRadio,audit).snapshot(668,'Madinah',4);
  const connected=ulBoost>0&&dlBoost>0;
  assert.equal(snap.counts.connected,connected?snap.users.length:0);
  assert.equal(snap.counts.beamOnly,snap.users.length-snap.counts.connected);
  for(const u of snap.users){
   assert.equal(u.assignedRadio.ul.pass,ulBoost>0);
   assert.equal(u.assignedRadio.dl.pass,dlBoost>0);
   assert.equal(u.status,connected?'Good':'Weak');
  }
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
