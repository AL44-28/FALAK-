import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {rotate,transpose} from '../orbit-view.js';
import {advancePlayback,buildSaudiPlaybackProfile} from '../playback.js';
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
test('Original 100-minute positions preserved; rendered orbital paths cross each spacecraft',()=>{
 const old=zlib.gunzipSync(fs.readFileSync(new URL('data/simulation.bin.gz',root))),d=meta.binary.arrays.pos_ecef,a=new Float64Array(old.buffer.slice(old.byteOffset,old.byteOffset+old.byteLength),d.offset,d.length);let error=0,orbitError=0;
 for(let k=0;k<=600;k++)for(let s=0;s<10;s++){const i=(k*10*10+s)*3,p=sim.vec('pos_ecef',k,s);error=Math.max(error,Math.hypot(...p.map((v,j)=>v-a[i+j])))}assert.ok(error<.002);
 for(const k of [0,60,600,8639])for(let s=0;s<10;s++){const p=sim.orbitPoints(s,k)[90],actual=sim.vec('pos_ecef',k,s);orbitError=Math.max(orbitError,Math.hypot(...p.map((v,i)=>v-actual[i])))}assert.ok(orbitError<.002);
});
test('Broader geometry does not increase transmitter power or alter orbital elements',()=>{
 const narrow=settings({minElevation:10}),broad=settings({minElevation:5}),r=radioFor(sim.baseRadio,broad),wide=radioFor(sim.baseRadio,settings({beamwidth:16}));
 assert.equal(r.sat_gt_dbk,sim.baseRadio.sat_gt_dbk);assert.equal(r.eirp_density_dbw_mhz,sim.baseRadio.eirp_density_dbw_mhz);assert.ok(wide.sat_gt_dbk<r.sat_gt_dbk);assert.ok(wide.eirp_density_dbw_mhz<r.eirp_density_dbw_mhz);
 for(const config of[narrow,broad]){const x=analyzeWindow({...sim.meta,radio:sim.baseRadio},sim.arr,{period:0,region:2,user:56,triple:[1,4,6]},config);for(const s of x.allStats)assert.ok(s.geometry>=s.baselineGeometry)}
});
test('Fixed orbit guides do not move; one rigid display transform preserves physical geometry',()=>{
 const reference=sim.orbitView.at(0).orbits_xyz_km,original=JSON.stringify(reference);
 const distance=(p,a,b)=>{const d=b.map((v,i)=>v-a[i]),u=Math.max(0,Math.min(1,d.reduce((n,v,i)=>n+v*(p[i]-a[i]),0)/d.reduce((n,v)=>n+v*v,0)));return Math.hypot(...p.map((v,i)=>v-a[i]-u*d[i]))};
 let maxError=0;
 for(let k=0;k<sim.N;k+=30){
  const view=sim.orbitView.at(k),m=view.ecef_to_view;
  assert.strictEqual(view.orbits_xyz_km,reference);
  for(let s=0;s<10;s++){
   const physical=sim.vec('pos_ecef',k,s),p=rotate(m,physical),back=rotate(transpose(m),p),curve=reference[s];
   physical.forEach((v,i)=>near(v,back[i],1e-8));
   near(Math.hypot(...physical.map((v,i)=>v-sim.ground[0][i])),Math.hypot(...p.map((v,i)=>v-rotate(m,sim.ground[0])[i])),1e-8);
   let gap=Infinity;for(let i=1;i<curve.length;i++)gap=Math.min(gap,distance(p,curve[i-1],curve[i]));maxError=Math.max(maxError,gap);
  }
 }
 assert.equal(JSON.stringify(reference),original);assert.ok(maxError<.5,`Reference-guide residual: ${maxError} km`);
 assert.notDeepEqual(sim.orbitView.at(0).ecef_to_view,sim.orbitView.at(1080).ecef_to_view);
});
test('Faster playback changes only wall time; Saudi half-speed and sample geometry are retained',()=>{
 const profile=buildSaudiPlaybackProfile(sim,json('assets/saudi.geojson'));
 const before=JSON.stringify(sim.regionSnapshot(3600,2));
 for(const speed of[600,1200,3600]){
  near(advancePlayback(0,1,speed,profile),advancePlayback(0,speed/100,100,profile));
  const all=advancePlayback(0,100000,speed,profile);assert.equal(all,86400);
 }
 const k=Array.from(profile.passes).findIndex((x,i)=>x&&profile.passes[i+1]);assert.ok(k>=0);
 near(advancePlayback(profile.times[k],.01,600,profile),profile.times[k]+3);
 assert.equal(JSON.stringify(sim.regionSnapshot(3600,2)),before);
});
test('WebGL scene transforms Earth and craft together, caches guides and keeps region camera above ground',()=>{
 // Exercise the actual update path without requiring a GPU or a browser DOM.
 const scene=Object.create(GlobeScene.prototype);
 Object.assign(scene,{sim,meta:sim.meta,mode:'earth',renderer:{domElement:{dataset:{}}},layers:new THREE.Group(),beamGroup:new THREE.Group(),userGroup:new THREE.Group(),camera:new THREE.PerspectiveCamera(),controls:{target:new THREE.Vector3(),update(){}},render(){}});
 scene.layers.add(scene.beamGroup,scene.userGroup);
 scene.models=Array.from({length:10},()=>new THREE.Group());scene.layers.add(...scene.models);
 scene.orbits=Array.from({length:10},()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
 scene.labels=scene.models.map(()=>({style:{}}));scene.accents=scene.models.map(()=>({style:{}}));
 const state={sat:6,region:0,page:'dashboard'};let saved;
 for(const k of[0,600,1080,8639]){
  scene.update({...sim.snapshot(sim.meta.times[k],0,6),footprint:[]},null,state);
  const curves=scene.orbits.map(x=>x.geometry);if(saved)curves.forEach((v,i)=>assert.strictEqual(v,saved[i]));saved=curves;
  scene.models.forEach((m,s)=>near(m.getWorldPosition(new THREE.Vector3()).distanceTo(toWorld(rotate(sim.orbitView.at(k).ecef_to_view,sim.vec('pos_ecef',k,s)))),0,1e-10));
 }
 scene.mode='region';const ground=surface(46.6753,24.7136),camera=ground.clone().normalize().multiplyScalar(ground.length()+.024);
 scene.controls.target.copy(ground).applyMatrix4(scene.layers.matrix);scene.camera.position.copy(camera).applyMatrix4(scene.layers.matrix);
 scene.update({...sim.snapshot(3600,0,6),footprint:[]},null,state);
 near(scene.camera.position.clone().applyMatrix4(scene.inverseFrame).distanceTo(camera),0,1e-10);
 near(scene.controls.target.clone().applyMatrix4(scene.inverseFrame).distanceTo(ground),0,1e-10);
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
