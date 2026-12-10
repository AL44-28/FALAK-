import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BeamReplay,serviceAt,saudiClock} from '../enhancement-replay.js';
import {makeSceneSimulation} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';
import {recordedGroundTrails,regionTrackingLink} from '../pass-tracking.js';
import {ecef,geometry} from '../simulation.js';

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

test('Five added spacecraft enter the recalculated Riyadh schedule at verified 800 km access times',()=>{
 for(const craft of schedule.satellites.filter(s=>s.added)){
  const entry=schedule.service.Riyadh.find(e=>e.start>=0 && e.satellite===craft.index && e.basis==='two_way');
  assert.ok(entry,craft.name);
  assert.equal(serviceAt(schedule,'Riyadh',entry.start).satellite,entry.satellite);
  assert.ok(replay.snapshot(entry.start,'Riyadh',entry.satellite).satellites[entry.satellite].access_users>0);
 }
});

test('Both orbital curves contain all 8 and 7 spacecraft at the displayed instant on the same 800 km shell',async()=>{
 const sim=makeSceneSimulation(schedule,await replay.loadDay(),null);
 const playback=new OrbitPlayback(sim);
 assert.equal(schedule.beams_per_satellite,5);
 assert.ok(sim.meta.satellites.every(s=>s.altitude_km===800));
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
   for(const point of plane.points)assert.ok(Math.abs(Math.hypot(...point)-schedule.earth_radius_km-800)<30);
  }
 }
 assert.deepEqual(replay.overflightsAt(50000),[]);
 const [start,end]=audit.satellites[4].overflights.find(([a,b])=>b-a>60);
 const middle=start+2*Math.floor((end-start)/4);
 const snap=replay.snapshot(middle,'Madinah',4),passes=replay.overflightsAt(middle);
 assert.ok(passes.some(p=>p.index===4));
 const trail=replay.groundTrails(snap,passes).find(t=>t.satellite_index===4);
 assert.ok(trail.points.length>1);
 const satellite=snap.satellites[4];
 assert.deepEqual(trail.points.at(-1),ecef(satellite.lat,satellite.lon).map(v=>v*1.0008));
 assert.deepEqual(replay.groundTrails(snap,[]),[]);
});

test('A geometric tracking line requires both visibility from the region and beam alignment',()=>{
 const region=schedule.regions.find(r=>r.name==='Madinah'),center=replay.centers.get(region.name);
 let t=0,max=-90;
 for(let k=0;k<86400;k+=60){const el=geometry(replay.statesAt(k)[4].position,ecef(region.lat,region.lon),center).elevation;if(el>max){max=el;t=k}}
 const snap=replay.snapshot(t,region.name,4),limits={minElevation:10,beamwidth:schedule.beamwidth_deg};
 const [ray]=regionTrackingLink(snap,region,center,limits,[4]);
 assert.equal(ray.satellite_index,4);
 assert.deepEqual(ray.target_xyz_km,ecef(region.lat,region.lon));
 assert.ok(ray.elevation_deg>=limits.minElevation);
 assert.ok(ray.range_km>780 && ray.range_km<1500);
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

test('Both radio directions must qualify before a recent packet exchange can count as connected',()=>{
 const pass=schedule.service.Madinah.find(e=>e.basis==='two_way' && e.start>=0 && e.end-e.start>80);
 const time=pass.start+2*Math.floor((pass.end-pass.start)/4);
 for(const [ulBoost,dlBoost] of [[-30,-30],[0,-30],[-30,0],[0,0]]){
  const testRadio={...radio,sat_gt_dbk:radio.sat_gt_dbk+ulBoost,eirp_density_dbw_mhz:radio.eirp_density_dbw_mhz+dlBoost};
  const snap=new BeamReplay(schedule,catalog,testRadio,audit).snapshot(time,'Madinah',pass.satellite);
  const connected=ulBoost===0&&dlBoost===0;
  assert.equal(snap.counts.connected,snap.users.filter(u=>connected&&u.packets.exchanges>0).length);
  if(!connected)assert.equal(snap.counts.connected,0);
  assert.equal(snap.counts.beamOnly,snap.users.length-snap.counts.connected);
  for(const u of snap.users){
   assert.equal(u.assignedRadio.ul.pass,ulBoost===0);
   assert.equal(u.assignedRadio.dl.pass,dlBoost===0);
   assert.equal(u.packets.connected,connected&&u.packets.exchanges>0);
   assert.equal(u.status,u.packets.strong?'Good':u.packets.connected?'Weak':'Outage');
  }
 }
});

test('Visibility and the modelled two-way link remain separate at every demonstrated gap',()=>{
 for(const name of Object.keys(audit.regions)){
  const region=audit.regions[name];
  assert.equal(region.recovered_user_seconds+region.uncovered_user_seconds,region.baseline_gap_user_seconds);
  assert.ok(region.longest_new_gap_s>0 && region.longest_new_gap_s<=region.longest_baseline_gap_s);
  assert.ok(region.rf_passing_user_seconds>0 && region.rf_passing_user_seconds<86400*region.users-region.uncovered_user_seconds);
  assert.ok(region.plane_beam_access_seconds.every(t=>t>0 && t<86400));
 }
 const pass=schedule.service.Madinah.find(e=>e.start>0 && e.basis==='beam' && e.satellite!=null);
 const s=replay.snapshot(pass.start,'Madinah',pass.satellite),u=s.users.find(u=>u.visible);
 assert.ok(u);assert.ok(!u.assignedRadio.connected);
 assert.ok(!u.assignedRadio.ul.pass||!u.assignedRadio.dl.pass);
 assert.equal(radio.ul_hz,1.995e9);assert.equal(radio.dl_hz,2.185e9);
});

test('Both planes reach the Saudi grid and every national pointing fits alongside all assigned city beams',()=>{
 assert.deepEqual(schedule.satellites.map(s=>s.inclination_deg),Array(15).fill(35));
 assert.equal(schedule.satellites[8].raan_deg-schedule.satellites[0].raan_deg,10);
 const grid=audit.grid;
 assert.deepEqual(grid.ever_visible_by_plane,[grid.points,grid.points]);
 assert.equal(grid.ever_in_all_scheduled_beams,grid.points);
 assert.equal(grid.ever_in_scheduled_city_beams+schedule.national_sweeps.reduce((n,s)=>n+s.new_grid_points,0),grid.points);
 const seen=new Set();
 for(const sweep of schedule.national_sweeps){
  const key=sweep.start+'-'+sweep.satellite;
  assert.ok(!seen.has(key));seen.add(key);
  const cityBeams=schedule.regions.filter(r=>{
   const snap=replay.snapshot(sweep.start,r.name,sweep.satellite);
   return snap.serving===sweep.satellite||snap.users.some(u=>u.assigned===sweep.satellite);
  }).length;
  assert.equal(cityBeams,sweep.city_beams);
  assert.ok(cityBeams+1<=schedule.beams_per_satellite);
  assert.equal(sweep.end-sweep.start,schedule.decision_step_s);
  const target=ecef(sweep.lat,sweep.lon),sat=replay.statesAt(sweep.start)[sweep.satellite].position;
  assert.ok(geometry(sat,target,target).elevation>=30);
 }
});

test('All 75 RF pass series match two-way service and each city records a successor at its outgoing trigger',()=>{
 const curves=read('data/enhancement/timing-passes.json'),comparison=read('data/enhancement/timing-comparison.json');
 assert.equal(curves.design,schedule.id);assert.equal(comparison.design,schedule.id);
 for(const {name,user_count} of schedule.regions){
  const {passes,served}=curves.regions[name],entries=schedule.service[name];
  assert.equal(new Set(passes.map(p=>p.satellite)).size,15);
  assert.equal(new Set(entries.filter(e=>e.basis==='two_way').map(e=>e.satellite)).size,15);
  const total=served.reduce((sum,[start,count],i)=>sum+count*((served[i+1]?.[0]??86400)-start),0);
  assert.equal(total,audit.regions[name].rf_passing_user_seconds);
  const [before,after,beforeDay2,afterDay2]=comparison.regions[name].outage_pct;
  assert.ok(after<before && afterDay2<beforeDay2);
  assert.ok(Math.abs(after-(100-100*total/(86400*user_count)))<.000001);
  const index=entries.findIndex((e,i)=>i>0 && e.start>0 && e.basis==='two_way' && entries[i-1].basis==='two_way' &&
    e.satellite!==entries[i-1].satellite && e.start-entries[i-1].trigger>=0 && e.start-entries[i-1].trigger<2);
  assert.ok(index>0,name);
  const old=entries[index-1],next=entries[index],beforeRF=replay.snapshot(next.start,name,old.satellite);
  assert.ok(beforeRF.users.some(u=>u.inspectedRadio?.connected && u.assigned===next.satellite && u.assignedRadio?.connected));
  const p=passes.find(p=>p.satellite===old.satellite&&p.rise===old.rise);
  assert.ok(Math.abs(old.trigger-p.mu-p.sigma)<.002);
 }
});
