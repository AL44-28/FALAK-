import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalCDF,normalPDF,dailyDistribution,localThreePasses,aggregateThreeHourBins,geometricElevation,geometricSnapshot,geometricAccessLinks,makeSceneSimulation,EnhancementData} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';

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

test('Imported daily Normal mixtures reproduce supplied CDF-bin masses and three-hour TV',()=>{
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

test('Source orbit formula agrees with raw uploaded float32 trajectories at day boundaries',()=>{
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
 assert.equal(links.length,1);assert.equal(links[0].satellite_index,12);
 assert.equal(snap.satellites[12].name,'Najm');assert.equal(links[0].user_id,'U056');
 close(links[0].elevation_deg,50.964208203415204,1e-10);
 close(links[0].elevation_deg,user.elevations_deg[12],1e-12);
 assert.ok(!links.some(l=>l.satellite_index===0),'Suhail is not visible to this user');
 const r=6371,lat=user.lat*Math.PI/180,lon=user.lon*Math.PI/180;
 const target=[r*Math.cos(lat)*Math.cos(lon),r*Math.cos(lat)*Math.sin(lon),r*Math.sin(lat)];
 target.forEach((v,i)=>close(links[0].target_xyz_km[i],v));
 close(Math.hypot(...links[0].target_xyz_km),r,1e-9);
 close(links[0].range_km,Math.hypot(...snap.satellites[12].xyz_km.map((v,i)=>v-target[i])),1e-9);
 assert.equal(JSON.stringify(snap),before,'Rendering links must not modify positions or access results');
 assert.deepEqual(geometricAccessLinks(snap,'unknown'),[]);
 const stale=structuredClone(snap);stale.users[0].visible_satellites=[0];
 assert.deepEqual(geometricAccessLinks(stale,user.id),[],'An invisible stale candidate cannot create a ray');
 const none=structuredClone(snap);none.users[0].visible_satellites=[];
 assert.deepEqual(geometricAccessLinks(none,user.id),[]);
});

test('Day loading is lazy, deduplicated and refuses altered imported bytes',async()=>{
 assert.deepEqual(requests.sort(),['day-1.analysis.json.gz','day-1.positions.f32.gz','manifest.json'].sort());
 assert.strictEqual(await data.loadDay(1),day);assert.equal(requests.length,3);
 const altered=structuredClone(manifest);altered.days[0].positions_asset.sha256='0'.repeat(64);
 const broken=new EnhancementData(altered,'https://falak.test/data/enhancement/',fetcher);
 await assert.rejects(broken.loadDay(1),/checksum mismatch/);
 await assert.rejects(data.loadDay(8),/Unknown enhancement day/);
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
