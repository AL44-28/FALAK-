import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalCDF,normalPDF,dailyDistribution,localThreePasses,aggregateThreeHourBins,geometricElevation,geometricSnapshot,geometricAccessLinks,makeSceneSimulation,EnhancementData} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';
import * as THREE from '../vendor/three/build/three.module.js';
import {GlobeScene,toWorld} from '../scene.js';
import {SoftwareScene} from '../software-scene.js';

const root=fileURLToPath(new URL('../data/enhancement/',import.meta.url));
const close=(actual,expected,tolerance=1e-12)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const integral=(times,y)=>times.slice(1).reduce((s,x,i)=>s+(x-times[i])*(y[i]+y[i+1])/2,0);
const manifest=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));
const requests=[];
const fetcher=async url=>{
 const name=path.basename(new URL(url).pathname);requests.push(name);
 return new Response(await fs.readFile(path.join(root,name)),{status:200});
};
const data=await EnhancementData.load('https://falak.test/data/enhancement/',fetcher);
const day=await data.loadDay(1);

test('Normal CDF resolves centre and tail probabilities accurately',()=>{
 for(const [x,p]of [[-10,7.61985302416047e-24],[-3,.0013498980316300945],[-1,.15865525393145707],[0,.5],[1,.8413447460685429],[1.96,.9750021048517795],[3,.9986501019683699]])close(normalCDF(x),p,Math.max(1e-35,p*2e-14));
 close(normalPDF(0),1/Math.sqrt(2*Math.PI));
 assert.throws(()=>normalPDF(0,0,0));assert.throws(()=>normalCDF(NaN));
});

test('Recorded daily Normal mixtures reproduce CDF-bin masses and three-hour TV',()=>{
 for(const uid of ['U001','U031','U056','U076','U096'])for(const design of ['before','candidate']){
  const u=day.analysis.users[uid][design],edges=Array.from({length:97},(_,i)=>i/4),d=dailyDistribution(u.components,edges);
  close(d.cdf[0],0);close(d.cdf.at(-1),1,2e-12);
  assert.ok(d.pdf.every(x=>x>=0));assert.ok(d.cdf.slice(1).every((x,i)=>x>=d.cdf[i]-1e-14));
  const bins=[...u.bins].sort((a,b)=>a.bin_start_h-b.bin_start_h);
  bins.forEach((b,i)=>close(d.cdf[i+1]-d.cdf[i],b.normal_mass,2e-12));
  const three=aggregateThreeHourBins(bins);
  close(three.reduce((s,b)=>s+b.normal_mass,0),1,2e-12);
  close(three.reduce((s,b)=>s+b.empirical_mass,0),1,2e-12);
  close(.5*three.reduce((s,b)=>s+Math.abs(b.normal_mass-1/8),0),u.daily.normal_uniform_tv_3h,2e-12);
 }
});

test('Three distinct actual passes form a normalized conditional mixture, including day edges',()=>{
 const components=day.analysis.users.U001.candidate.components;
 for(const hour of [0,12,24]){
  const local=localThreePasses(components,hour,3001);
  assert.equal(new Set(local.components.map(c=>c.satellite)).size,3);
  assert.ok(local.components.every(c=>components.some(original=>original.satellite===c.satellite&&original.access_start_h===c.access_start_h&&original.access_end_h===c.access_end_h)));
  close(integral(local.times,local.pdf),1,2e-6);
  close(local.uniform_pdf*(local.end_h-local.start_h),1);
  for(let i=0;i<local.times.length;i++)close(local.pdf[i],local.components.reduce((s,c)=>s+c.pdf[i],0));
 }
 assert.throws(()=>localThreePasses(components.filter(c=>c.satellite===1),12),/Fewer than three/);
 assert.throws(()=>aggregateThreeHourBins(day.analysis.users.U001.candidate.bins.slice(1)),/complete day/);
});

test('Geometric access uses the supplied spherical Earth and exact elevation threshold',()=>{
 const R=6371,user={lat:0,lon:0};
 close(geometricElevation([R+1950,0,0],user),90);
 close(geometricElevation([-R-1950,0,0],user),-90);
 close(geometricElevation([R,1000,0],user),0);
 const altitude=10*Math.PI/180,position=[R+1000*Math.sin(altitude),1000*Math.cos(altitude),0];
 close(geometricElevation(position,user),10,1e-12);
});

test('All eight replay windows retain recorded positions and fixed paths without changing the original dataset',()=>{
 const ns=manifest.satellites.length,first=Array.from(day.positions.slice(0,12));
 for(let period=0;period<8;period++){
  const sim=makeSceneSimulation(manifest,day,period),playback=new OrbitPlayback(sim);
  assert.equal(sim.N,720);assert.equal(sim.replayDuration,10785);assert.equal(sim.periodStartSeconds,period*10800);
  for(const k of [0,1,719])for(const sat of [0,7,14]){
   const offset=((period*720+k)*ns+sat)*3;
   assert.deepEqual(sim.vec('pos_ecef',k,sat),Array.from(day.positions.slice(offset,offset+3)));
   assert.deepEqual(playback.at(k*15).positions[sat],sim.vec('pos_ecef',k,sat));
  }
  const paths=playback.at(0).orbits;
  assert.strictEqual(playback.at(5000).orbits,paths);assert.strictEqual(playback.at(10785).orbits,paths);
  assert.equal(sim.meta.satellites.length,15);assert.equal(sim.meta.users.length,100);
 }
 assert.deepEqual(Array.from(day.positions.slice(0,12)),first);
 assert.throws(()=>makeSceneSimulation(manifest,day,8));
});

test('Every enhancement spacecraft stays on its own immutable recorded segment at fractional playback times',()=>{
 const pointSegmentDistance=(p,a,b)=>{
  const d=b.map((x,j)=>x-a[j]),q=p.map((x,j)=>x-a[j]);
  const u=q.reduce((s,x,j)=>s+x*d[j],0)/d.reduce((s,x)=>s+x*x,0);
  assert.ok(u>=-1e-12&&u<=1+1e-12,'The position must stay between its recorded endpoints');
  return Math.hypot(...q.map((x,j)=>x-u*d[j]));
 };
 let checked=0;
 for(let period=0;period<8;period++){
  const sim=makeSceneSimulation(manifest,day,period),playback=new OrbitPlayback(sim),paths=playback.orbits;
  assert.ok(Object.isFrozen(paths));
  for(let sat=0;sat<15;sat++){
   assert.ok(Object.isFrozen(paths[sat]));
   for(let k=0;k<sim.N;k++){
    assert.ok(Object.isFrozen(paths[sat][k]));
    assert.deepEqual(paths[sat][k],sim.vec('pos_ecef',k,sat));
   }
  }
  // Cover every segment, not only exact stored samples; alternate time order
  // to include seeking and ensure no frame-dependent guide reconstruction.
  for(let k=sim.N-2;k>=0;k--)for(const fraction of [.125,.5,.875]){
   const frame=playback.at((k+fraction)*15);
   assert.strictEqual(frame.orbits,paths);
   frame.positions.forEach((p,sat)=>{
    assert.ok(pointSegmentDistance(p,paths[sat][k],paths[sat][k+1])<1e-9,'Spacecraft left its own recorded track');
    checked++;
   });
  }
  assert.strictEqual(playback.at(0).orbits,paths);
  assert.strictEqual(playback.at(sim.replayDuration).orbits,paths);
 }
 assert.equal(checked,8*719*3*15);
});

test('Real enhancement paths remain cached in both renderers despite changing external guides and selected satellites',()=>{
 for(let period=0;period<8;period++){
  const sim=makeSceneSimulation(manifest,day,period),meta=sim.meta,playback=new OrbitPlayback(sim);
  const globe=Object.create(GlobeScene.prototype),cpu=Object.create(SoftwareScene.prototype);
  Object.assign(globe,{sim,meta,mode:'earth',renderer:{domElement:{dataset:{}}},camera:new THREE.PerspectiveCamera(),controls:{target:new THREE.Vector3(),update(){}},beamGroup:new THREE.Group(),userGroup:new THREE.Group(),render(){}});
  globe.models=meta.satellites.map(()=>new THREE.Group());
  globe.orbits=meta.satellites.map(()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
  globe.labels=meta.satellites.map(()=>({style:{}}));globe.accents=meta.satellites.map(()=>({style:{}}));
  Object.assign(cpu,{sim,meta,canvas:{dataset:{}},mode:'earth',lon:44,lat:24,zoom:1,pan:[0,0],draw(){}});
  let geometry,paths;
  for(const [t,selected]of [[0,0],[10784.25,14],[1.875,12],[6437.5,7],[0,4]]){
   const recorded=geometricSnapshot(manifest,day,sim.periodStartSeconds+t,'Madinah',selected);
   const snap={...recorded,time_s:t,all_orbits_xyz_km:meta.satellites.map(()=>[[t,0,0],[0,t,0]])};
   const state={sat:selected,region:meta.regions.findIndex(r=>r.name==='Madinah'),page:'dashboard',highlightSatellites:[selected]};
   globe.update(snap,null,state);cpu.update(snap,null,state);
   assert.ok(globe.orbits.every(o=>o.visible),'Highlighting one satellite must not hide the other spacecraft tracks');
   geometry??=globe.orbits.map(o=>o.geometry);paths??=cpu.displayFrame.orbits;
   // Deliberately invalid caller coordinates must never replace the saved data.
   const foreign={time_s:t,positions:meta.satellites.map(()=>[0,0,0]),orbits:[]};
   globe.animate(foreign);cpu.animate(foreign);
   const expected=playback.at(t);
   globe.models.forEach((m,sat)=>assert.ok(m.position.distanceTo(toWorld(expected.positions[sat]))<1e-12));
   globe.orbits.forEach((o,sat)=>assert.strictEqual(o.geometry,geometry[sat]));
   assert.deepEqual(cpu.displayFrame.positions,expected.positions);assert.strictEqual(cpu.displayFrame.orbits,paths);
   assert.equal(globe.renderer.domElement.dataset.orbitPathGeneration,'1');
   assert.equal(cpu.canvas.dataset.orbitPathGeneration,'1');
  }
  globe.orbits.forEach(o=>{o.geometry.dispose();o.material.dispose()});
 }
});

test('Loaded snapshots preserve all five user groups and distinguish geometry from RF service',()=>{
 const counts={Riyadh:30,Madinah:15,Jeddah:25,Dammam:20,Abha:10};
 for(const seconds of [0,10785,10800,43185,86385])for(const [region,count]of Object.entries(counts)){
  const snap=geometricSnapshot(manifest,day,seconds,region,14);
  assert.equal(snap.users.length,count);assert.deepEqual(snap.counts,{covered:count,uncovered:0,total:count});
  assert.equal(snap.coverage_basis,'geometric');assert.equal(snap.threshold_deg,10);
  for(const u of snap.users){
   assert.ok(u.visible_satellites.length>=1);assert.ok(u.elevation_deg>=10);
   assert.equal(u.snr_db,undefined);assert.equal(u.ber,undefined);
  }
  snap.satellites.forEach((s,i)=>assert.equal(s.access_users,snap.users.filter(u=>u.visible_satellites.includes(i)).length));
 }
});

test('Adopted orbit formula agrees with recorded float32 trajectories at day boundaries',()=>{
 const R=6371,GM=398600.4418,W=7.2921159e-5,rad=Math.PI/180;
 for(const k of [0,719,720,5759])for(const [i,s]of manifest.satellites.entries()){
  const t=day.definition.start_time_s+k*15,a=R+s.altitude_km,z=s.initial_phase_deg*rad+Math.sqrt(GM/a**3)*t,O=s.raan_deg*rad-W*t,I=s.inclination_deg*rad;
  const expected=[a*(Math.cos(O)*Math.cos(z)-Math.sin(O)*Math.sin(z)*Math.cos(I)),a*(Math.sin(O)*Math.cos(z)+Math.cos(O)*Math.sin(z)*Math.cos(I)),a*Math.sin(z)*Math.sin(I)];
  expected.forEach((v,j)=>close(day.positions[(k*15+i)*3+j],v,.0005));
 }
});

test('Selected-user access rays use the actual visible satellite and saved spherical ground point',()=>{
 const snap=geometricSnapshot(manifest,day,0,'Madinah',0),user=snap.users.find(u=>u.id==='U056');
 assert.equal(user.elevations_deg.length,15);
 const before=JSON.stringify(snap),links=geometricAccessLinks(snap,user.id);
 // Independently evaluated from the adopted 33-degree CSV using Python's
 // circular-orbit formula at simulation day 24, then rounded to float32.
 const expected=[{index:11,name:'Hilal',elevation:10.912940019727746},{index:12,name:'Najm',elevation:17.30955871111507}];
 assert.equal(links.length,2);assert.deepEqual(links.map(l=>l.satellite_index),expected.map(e=>e.index));
 for(const [i,e]of expected.entries()){
  assert.equal(snap.satellites[e.index].name,e.name);assert.equal(links[i].user_id,'U056');
  close(links[i].elevation_deg,e.elevation,1e-10);
  close(links[i].elevation_deg,user.elevations_deg[e.index],1e-12);
 }
 assert.equal(user.best_satellite_name,'Najm');assert.equal(user.best_satellite_index,12);
 assert.ok(!links.some(l=>l.satellite_index===0),'Suhail is not visible to this user');
 const r=6371,lat=user.lat*Math.PI/180,lon=user.lon*Math.PI/180;
 const target=[r*Math.cos(lat)*Math.cos(lon),r*Math.cos(lat)*Math.sin(lon),r*Math.sin(lat)];
 for(const link of links){
  target.forEach((v,i)=>close(link.target_xyz_km[i],v));
  close(Math.hypot(...link.target_xyz_km),r,1e-9);
  close(link.range_km,Math.hypot(...snap.satellites[link.satellite_index].xyz_km.map((v,i)=>v-target[i])),1e-9);
 }
 assert.equal(JSON.stringify(snap),before,'Rendering links must not modify positions or access results');
 assert.deepEqual(geometricAccessLinks(snap,'unknown'),[]);
 const stale=structuredClone(snap);stale.users[0].visible_satellites=[0];
 assert.deepEqual(geometricAccessLinks(stale,user.id),[],'An invisible stale candidate cannot create a ray');
 const none=structuredClone(snap);none.users[0].visible_satellites=[];
 assert.deepEqual(geometricAccessLinks(none,user.id),[]);
});

test('Day loading is lazy, deduplicated and refuses altered asset bytes',async()=>{
 assert.deepEqual(requests.sort(),[day.definition.analysis,day.definition.positions,'manifest.json'].sort());
 assert.strictEqual(await data.loadDay(1),day);assert.equal(requests.length,3);
 const altered=structuredClone(manifest);altered.days[0].positions_asset.sha256='0'.repeat(64);
 const broken=new EnhancementData(altered,'https://falak.test/data/enhancement/',fetcher);
 await assert.rejects(broken.loadDay(1),/checksum mismatch/);
 await assert.rejects(data.loadDay(8),/Unknown enhancement day/);
});

test('A versioned model fetches the manifest with the same release version',async()=>{
 const {EnhancementData:VersionedData}=await import('../enhancement-model.js?v=manifest-cache-regression');
 const seen=[];
 const reader=async url=>{
  const parsed=new URL(url);seen.push(parsed);
  return new Response(await fs.readFile(path.join(root,path.basename(parsed.pathname))),{status:200});
 };
 const versioned=await VersionedData.load('https://falak.test/data/enhancement/',reader);
 assert.equal(seen[0].href,'https://falak.test/data/enhancement/manifest.json?v=manifest-cache-regression');
 await versioned.loadDay(1);
 assert.equal(seen.length,3);
 assert.equal(seen[1].origin,'https://falak.test');assert.equal(seen[2].origin,'https://falak.test');
 assert.equal(seen[1].pathname,'/data/enhancement/'+day.definition.positions);
 assert.equal(seen[2].pathname,'/data/enhancement/'+day.definition.analysis);
});

test('Native fetch retains its global receiver while injected readers stay unbound',async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async function(url){
  assert.strictEqual(this,globalThis,'A native-like fetch must receive the browser global');
  const name=path.basename(new URL(url).pathname);calls.push(name);
  return new Response(await fs.readFile(path.join(root,name)),{status:200});
 };
 try{
  const native=await EnhancementData.load('https://falak.test/data/enhancement/');
  await native.loadDay(1);
  assert.equal(calls.length,3);
 }finally{globalThis.fetch=original;}
 async function injected(url){
  assert.strictEqual(this,undefined,'An injected callback must not receive a loader receiver');
  return new Response(await fs.readFile(path.join(root,path.basename(new URL(url).pathname))),{status:200});
 }
 const custom=await EnhancementData.load('https://falak.test/data/enhancement/',injected);
 const loaded=await custom.loadDay(1);
 assert.equal(loaded.positions.length,5760*15*3);
});

test('Daily view requests only day one, with daily statistics, not the study averages',async()=>{
 const files=[];
 const live=await EnhancementData.loadDaily('https://falak.test/data/enhancement/',async url=>{
  const file=path.basename(url.pathname);files.push(file);
  return new Response(await fs.readFile(path.join(root,file)));
 });
 const m=live.manifest, first=await live.loadDay(1);
 await assert.rejects(live.loadDay(2),/Unknown enhancement day/);
 assert.deepEqual(files.sort(),['manifest-day-1.json',day.definition.positions,day.definition.analysis].sort());
 assert.equal(m.frame_count,5760);assert.equal(m.summaries.users.length,200);
 for(const row of m.summaries.users) {
  const record=first.analysis.users[row.user_id][row.design].daily;
  assert.equal(row.normal_uniform_tv_3h,record.normal_uniform_tv_3h);
  assert.equal(row.geometric_availability,record.geometric_availability);
 }
 const audit=JSON.parse(await fs.readFile(path.join(root,m.country_audit.file),'utf8'));
 assert.equal(audit.samples,5760);assert.equal(audit.end_sample_time_s-audit.start_time_s,86385);
 assert.equal(audit.positions_sha256,day.definition.positions_asset.sha256);
 assert.equal(audit.worst_grid_availability,m.country_audit.worst_grid_availability);
});

test('Daily clock crosses all eight trace segments on the same recorded trajectories',()=>{
 const sim=makeSceneSimulation(manifest,day,null), replay=new OrbitPlayback(sim);
 assert.equal(sim.N,5760);assert.equal(sim.replayDuration,86385);
 for(let part=0;part<8;part++){
  const begin=part*10800, start=replay.at(begin);
  const end=replay.at(Math.min(begin+10799,86385));
  assert.equal(end.orbits,start.orbits);
  assert.equal(start.orbits[0].length,part===7?720:721);
  for(let s=0;s<15;s++){
   assert.deepEqual(start.positions[s],sim.vec('pos_ecef',part*720,s));
   assert.deepEqual(start.positions[s],start.orbits[s][0]);
   if(part<7)assert.deepEqual(end.orbits[s].at(-1),sim.vec('pos_ecef',(part+1)*720,s));
  }
 }
 assert.deepEqual(replay.at(86400).positions[0],sim.vec('pos_ecef',5759,0));
});
