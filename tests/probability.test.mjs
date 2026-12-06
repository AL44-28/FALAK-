import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {advancePlayback} from '../playback.js';
import {OrbitPlayback,cameraClipping,frameDelta} from '../orbit-playback.js';
import {ProbabilityDashboard} from '../probability-dashboard.js';
import * as THREE from '../vendor/three/build/three.module.js';
import {GlobeScene,toWorld,surface} from '../scene.js';
import {settings,radioFor,empirical,jointAvailability,autocorrelation,shadowing,binomial,exchange,recommendedCopies,estimateRemaining,crossingProbability,fitWeibull,random,analyzeWindow} from '../probability-core.js';
const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root))),raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root)));
const manifest=json('data/probability/manifest.json'),meta=json('data/meta.json'),omm=json('data/probability/omm.json');
const sim=new ProbabilitySimulation().loadData(meta,manifest,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),omm);
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<t,`${a} differs from ${b}`);
test('24 hours, checksum, source OMM and exact 3-hour windows',()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),manifest.sha256);
 assert.equal(createHash('sha256').update(fs.readFileSync(new URL('data/omm.csv',root))).digest('hex'),manifest.source_omm_sha256);
 assert.equal(sim.N,8641);assert.equal(sim.meta.times.at(-1),86400);assert.deepEqual(sim.regionCounts,[30,25,15,20,10]);
 for(let p=0;p<8;p++){const r=analyzeWindow({...sim.meta,radio:sim.baseRadio},sim.arr,{period:p,region:4,user:91,triple:[1,4,6]},sim.config);assert.equal(r.samples,1080);assert.equal(r.end-r.start,10800);assert.equal(r.joint.total,10800);assert.equal(r.series[0].time.at(-1),r.end-10)}
});
test('Original 100-minute positions preserved; current physical curves cross each spacecraft',()=>{
 const old=zlib.gunzipSync(fs.readFileSync(new URL('data/simulation.bin.gz',root))),d=meta.binary.arrays.pos_ecef,a=new Float64Array(old.buffer.slice(old.byteOffset,old.byteOffset+old.byteLength),d.offset,d.length);let error=0,orbitError=0;
 for(let k=0;k<=600;k++)for(let s=0;s<10;s++){const i=(k*10*10+s)*3,p=sim.vec('pos_ecef',k,s);error=Math.max(error,Math.hypot(...p.map((v,j)=>v-a[i+j])))}assert.ok(error<.002);
 for(const k of [0,60,600,8639])for(let s=0;s<10;s++){const p=sim.orbitPoints(s,k)[90],actual=sim.vec('pos_ecef',k,s);orbitError=Math.max(orbitError,Math.hypot(...p.map((v,i)=>v-actual[i])))}assert.ok(orbitError<.002);
});
test('Broader geometry does not increase transmitter power or alter orbital elements',()=>{
 const narrow=settings({minElevation:10}),broad=settings({minElevation:5}),r=radioFor(sim.baseRadio,broad),wide=radioFor(sim.baseRadio,settings({beamwidth:16}));
 assert.equal(r.sat_gt_dbk,sim.baseRadio.sat_gt_dbk);assert.equal(r.eirp_density_dbw_mhz,sim.baseRadio.eirp_density_dbw_mhz);assert.ok(wide.sat_gt_dbk<r.sat_gt_dbk);assert.ok(wide.eirp_density_dbw_mhz<r.eirp_density_dbw_mhz);
 for(const config of[narrow,broad]){const x=analyzeWindow({...sim.meta,radio:sim.baseRadio},sim.arr,{period:0,region:2,user:56,triple:[1,4,6]},config);for(const s of x.allStats)assert.ok(s.geometry>=s.baselineGeometry)}
});
test('Fixed replay paths use every recorded position, preserve the end and stay independent of RF choices',()=>{
 const replay=new OrbitPlayback(sim),paths=replay.orbits,before=JSON.stringify(paths);
 assert.equal(replay.duration,6000);assert.equal(replay.endIndex,600);assert.equal(paths.length,10);
 for(let sat=0;sat<10;sat++){
  assert.equal(paths[sat].length,601);
  for(let k=0;k<=600;k++)assert.deepEqual(paths[sat][k],sim.vec('pos_ecef',k,sat));
  assert.notDeepEqual(paths[sat][0],paths[sat].at(-1),'Do not create a fake closed segment');
  assert.ok(Object.isFrozen(paths[sat][0]));
 }
 for(const t of [-100,0,123.4,600,3001.25,5999.9,6000,10800]){
  const frame=replay.at(t);assert.strictEqual(frame.orbits,paths);
  assert.equal(frame.time_s,Math.max(0,Math.min(6000,t)));
  const k=sim.idx(frame.time_s),u=(frame.time_s-sim.meta.times[k])/10;
  for(let sat=0;sat<10;sat++){
   const p=frame.positions[sat],a=paths[sat][k],b=paths[sat][Math.min(k+1,600)];
   // The marker lies on its own rendered segment, with no orbital relocation.
   const ab=b.map((v,j)=>v-a[j]),ap=p.map((v,j)=>v-a[j]);
   near(Math.hypot(...ap),u*Math.hypot(...ab),1e-9);
   near(Math.hypot(...p.map((v,j)=>v-b[j])),(1-u)*Math.hypot(...ab),1e-9);
   if(!u)assert.deepEqual(p,sim.vec('pos_ecef',k,sat));
  }
 }
 const config={...sim.config};sim.configure({minElevation:10});assert.strictEqual(replay.at(120).orbits,paths);sim.configure(config);
 assert.equal(JSON.stringify(paths),before);
 assert.equal(createHash('sha256').update(new Uint8Array(sim.buffer)).digest('hex'),manifest.sha256);
});
test('Playback clock handles a queued frame before a button click and a long suspended frame',()=>{
 assert.equal(frameDelta(1000,1005),0);
 assert.equal(frameDelta(1000,1000),0);
 near(frameDelta(1016,1000),.016);
 assert.equal(frameDelta(10000,1000),.25);
});
test('Constant 100x playback completes the original recording in 60 seconds without regional slowdown',()=>{
 const duration=new OrbitPlayback(sim).duration,before=JSON.stringify(sim.regionSnapshot(3600,2));
 // Includes the initial Saudi pass and times away from Saudi Arabia.
 for(const start of [0,30,500,1500,3000,5500])for(const speed of [1,10,25,50,100]){
  near(advancePlayback(start,1,speed,duration),start+speed);
 }
 let t=0;for(let i=0;i<3600;i++)t=advancePlayback(t,1/60,100,duration);
 near(t,6000,1e-8);assert.equal(advancePlayback(0,60,100,duration),6000);
 near(advancePlayback(123.4,0,100,duration),123.4);
 near(advancePlayback(123.4,1,0,duration),123.4);
 assert.equal(advancePlayback(5999,1,100,duration),6000);
 assert.equal(advancePlayback(6000,1,100,duration),6000);
 for(const bad of [-1,NaN,Infinity])assert.throws(()=>advancePlayback(0,bad,100,duration));
 assert.equal(JSON.stringify(sim.regionSnapshot(3600,2)),before);
});
test('Scene keeps all tracks fixed and every spacecraft on its track across playback and selection',()=>{
 const replay=new OrbitPlayback(sim),scene=Object.create(GlobeScene.prototype);
 Object.assign(scene,{sim,meta:sim.meta,mode:'earth',renderer:{domElement:{dataset:{}}},beamGroup:new THREE.Group(),userGroup:new THREE.Group(),camera:new THREE.PerspectiveCamera(),render(){}});
 scene.camera.position.copy(surface(44,24).normalize().multiplyScalar(3.12));
 scene.models=Array.from({length:10},()=>new THREE.Group());
 scene.orbits=Array.from({length:10},()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
 scene.labels=scene.models.map(()=>({style:{}}));scene.accents=scene.models.map(()=>({style:{}}));
 const earth=scene.earth=new THREE.Group(),earthMatrix=earth.matrix.toArray(),camera=scene.camera.position.clone();
 const state={sat:6,region:0,page:'dashboard'};let saved;
 for(const [t,sat] of [[0,6],[123.4,3],[600,4],[1500,6],[5700,1],[5999.9,0],[6000,6],[0,6]]){
  state.sat=sat;const frame=replay.at(t),snap={...sim.snapshot(t,0,sat),footprint:[],render_frame:frame};scene.update(snap,null,state);
  assert.equal(scene.orbits.filter(o=>o.visible).length,10);
  const current=scene.orbits.map(o=>o.geometry);if(saved)current.forEach((g,i)=>assert.strictEqual(g,saved[i]));saved=current;
  scene.models.forEach((m,s)=>near(m.position.distanceTo(toWorld(frame.positions[s])),0,1e-10));
  for(const [i,o] of scene.orbits.entries()){
   const positions=o.geometry.getAttribute('position');assert.equal(positions.count,601*2);
   for(let j=0;j<601;j++)near(new THREE.Vector3().fromBufferAttribute(positions,j*2).distanceTo(toWorld(replay.orbits[i][j])),0,1e-6);
   assert.equal(o.geometry.index.count,600*6,'Only join adjacent recorded points');
  }
  assert.deepEqual(earth.matrix.toArray(),earthMatrix);assert.deepEqual(scene.camera.position,camera);
  assert.equal(scene.renderer.domElement.dataset.orbitMode,'recorded-replay-tracks');
 }
 // Animation between data refreshes shares exactly the same rendered path.
 for(const t of [321.123,321.456,321.456,321.8]){
  const frame=replay.at(t);scene.animate(frame);
  scene.models.forEach((m,i)=>near(m.position.distanceTo(toWorld(frame.positions[i])),0,1e-10));
  scene.orbits.forEach((o,i)=>assert.strictEqual(o.geometry,saved[i]));
  assert.deepEqual(earth.matrix.toArray(),earthMatrix);assert.deepEqual(scene.camera.position,camera);
 }
});
test('Camera depth distinguishes the cloud shell from Earth while allowing close regional views',()=>{
 const depth=(z,near,far)=>far/(far-near)-far*near/((far-near)*z),cloud=11/6378.137;
 for(const distance of [1.06,3.12,12]){
  const {near,far}=cameraClipping(distance),front=distance-1;
  assert.ok(near>0&&near<front&&far>distance+1);
  const steps=(depth(front,near,far)-depth(front-cloud,near,far))*(2**24-1);
  assert.ok(steps>10,`Cloud/Earth separation only ${steps} depth steps`);
 }
 for(const distance of [.001,.024,.045]){const c=cameraClipping(distance);assert.ok(c.near<distance*.1)}
});
test('Three-hour reporting windows remain independent of the original replay clock',()=>{
 const elements=new Map(),host={querySelector(id){if(!elements.has(id))elements.set(id,{setAttribute(){}});return elements.get(id)}};
 const state={time:0,region:2,user:56,sat:1},messages=[];
 const dashboard=new ProbabilityDashboard(host,sim,{state:()=>state});
 Object.assign(dashboard,{worker:{postMessage:m=>messages.push(m)},renderEstimate(){},renderPackets(){},renderDistribution(){},renderSignal(){},renderSpectrum(){}});
 dashboard.period=4;dashboard.sync();assert.equal(messages.at(-1).selection.period,4);
 state.time=6000;dashboard.sync();assert.equal(messages.length,1);assert.equal(dashboard.period,4);
 dashboard.period=7;dashboard.sync();assert.equal(messages.length,2);assert.equal(messages.at(-1).selection.period,7);assert.equal(state.time,6000);
 assert.equal(sim.meta.times.at(-1),86400);assert.equal(new OrbitPlayback(sim).duration,6000);
});
test('Joint events, conditional union, third-satellite gain and zero denominator',()=>{
 const rows=Array.from({length:8},(_,i)=>[!!(i&4),!!(i&2),!!(i&1)]),r=jointAvailability(rows);near(r.b,.5);near(r.c,.5);near(r.either,.75);near(r.gain,.25);near(r.two,.75);near(r.three,.875);near(r.probability.reduce((a,b)=>a+b),1);
 assert.equal(jointAvailability([[1,1,1]]).b,null);assert.equal(jointAvailability([]).two,null);assert.equal(jointAvailability([[0,0,0]]).three,0);
});
test('Empirical density area, monotonic CDF, constants and unavailable samples',()=>{
 for(const values of [[1,2,2,3,4],[3,3,3]]){const e=empirical(values);near(e.density.reduce((a,b)=>a+b)*e.width,1);assert.equal(e.cdf.at(-1),1);assert.ok(e.cdf.every((x,i)=>!i||x>=e.cdf[i-1]));assert.equal(e.count,values.length)}assert.equal(empirical([NaN,null,Infinity]).count,0);
});
test('Residual correlation normalizes lag zero and preserves the seeded AR(1) model',()=>{
 const c=settings(),s=shadowing(10000,10,c),a=autocorrelation(s,3);near(a[0],1);near(a[1],Math.exp(-10/c.tau),.03);assert.deepEqual(shadowing(20,10,c),shadowing(20,10,c));assert.deepEqual(autocorrelation([4,4,4]),[]);
});
test('Binomial PMF and independent two-direction packet exchange',()=>{
 for(const p of[0,.1,.65,1])for(let n=1;n<=8;n++){const pmf=binomial(n,p);near(pmf.reduce((a,b)=>a+b),1);near(pmf.reduce((a,b,i)=>a+b*i,0),n*p)}near(exchange(.2,.7,2),(1-.8**2)*(1-.3**2));assert.equal(recommendedCopies(1,1,.95),1);assert.equal(recommendedCopies(0,.9,.95),null);
 for(let n=1;n<8;n++)assert.ok(exchange(.2,.6,n+1)>=exchange(.2,.6,n));
});
test('Monte Carlo censoring, deterministic geometry loss, reproducibility and unavailable links',()=>{
 const c=settings({sigma:0}),trend=Array(31).fill(10),geo=Array(31).fill(true),r=estimateRemaining(trend,geo,10,c);assert.equal(r.trials,2000);assert.equal(r.censored,2000);assert.equal(r.fit,null);assert.equal(crossingProbability(r,60),0);assert.equal(crossingProbability(r,360),null);
 geo[10]=false;const cut=estimateRemaining(trend,geo,10,c);assert.equal(cut.geometryEnd,100);assert.equal(crossingProbability(cut,120),1);
 const p=Array.from({length:31},(_,i)=>6-i*.12),q=estimateRemaining(p,Array(31).fill(true),10,settings());assert.equal(q.failures+q.censored,2000);assert.deepEqual(q,estimateRemaining(p,Array(31).fill(true),10,settings()));assert.ok(q.fit);assert.ok(q.fit.mean>0);assert.equal(estimateRemaining([0,0],[true,true],10,c).available,false);
});
test('Censored Weibull MLE recovers known synthetic parameters',()=>{
 const rng=random(984),records=Array.from({length:20000},()=>{const t=80*(-Math.log(1-rng()))**(1/2);return{t:Math.min(t,100),event:t<=100}}),f=fitWeibull(records);near(f.shape,2,.06);near(f.scale,80,1.2);
});
test('Allocation assigns each satellite once and regional counts remain consistent',()=>{
 for(const t of[0,300,3600,10800,43200,86390]){const frame=sim.frameAt(sim.idx(t)),assigned=frame.allocated.flat();assert.equal(new Set(assigned).size,assigned.length);for(let r=0;r<5;r++){const snap=sim.regionSnapshot(t,r);assert.equal(snap.users.length,sim.regionCounts[r]);assert.equal(Object.values(snap.counts).reduce((a,b)=>a+b),sim.regionCounts[r]);for(const u of snap.users){assert.ok(u.p_success>=0&&u.p_success<=1);if(u.serving_index!==null)assert.ok(frame.allocated[r].includes(u.serving_index))}}assert.equal(sim.network(t,0,1,false).time_s,t)}
});
