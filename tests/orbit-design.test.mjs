import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {deriveOrbitalDesign} from '../orbital-design.js';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {OrbitPlayback} from '../orbit-playback.js';
const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const meta=json('data/meta.json'),manifest=json('data/probability/manifest.json'),omm=json('data/probability/omm.json'),raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root))),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const hash=b=>createHash('sha256').update(new Uint8Array(b)).digest('hex');
const identity={schema:1,enabled:true,baseline_source_omm_sha256:manifest.source_omm_sha256,mean_anomaly_deg:omm.map(o=>o.MEAN_ANOMALY)};
test('Phase propagation with original phases reproduces baseline states and never mutates source data',()=>{
 const before=JSON.stringify({meta,manifest,omm}),d=deriveOrbitalDesign(meta,manifest,buffer,omm,identity),a=new Float64Array(buffer,manifest.arrays.pos_ecef.offset,manifest.arrays.pos_ecef.length),b=new Float64Array(d.buffer,manifest.arrays.pos_ecef.offset,manifest.arrays.pos_ecef.length);
 let error=0;for(let i=0;i<a.length;i+=3)error=Math.max(error,Math.hypot(...[0,1,2].map(j=>a[i+j]-b[i+j])));
 assert.ok(error<.002);assert.equal(hash(buffer),manifest.sha256);assert.equal(JSON.stringify({meta,manifest,omm}),before);
 assert.deepEqual(d.meta.radio,meta.radio);assert.deepEqual(d.meta.users,meta.users);
});
test('Reject source mismatch and invalid phase vectors before changing any orbital states',()=>{
 for(const invalid of [{...identity,baseline_source_omm_sha256:'invalid'},{...identity,baseline_probability_sha256:'invalid'},{...identity,mean_anomaly_deg:[]},{...identity,mean_anomaly_deg:Array(10).fill(NaN)},{...identity,mean_anomaly_deg:Array(10).fill(360)}])assert.throws(()=>deriveOrbitalDesign(meta,manifest,buffer,omm,invalid));
});
test('Optional RAAN design rotates physical planes while preserving the altitude, speed and all other source elements',()=>{
 const angle=20*Math.PI/180,nodes=omm.map(o=>(Number(o.RA_OF_ASC_NODE)+20)%360);
 for(const bad of [[],Array(10).fill(NaN),Array(10).fill(360)])assert.throws(()=>deriveOrbitalDesign(meta,manifest,buffer,omm,{...identity,raan_deg:bad}),/ascending nodes/);
 const base=deriveOrbitalDesign(meta,manifest,buffer,omm,identity),d=deriveOrbitalDesign(meta,manifest,buffer,omm,{...identity,raan_deg:nodes});
 for(const key of ['pos_teme','vel_teme']){
  const spec=manifest.arrays[key],a=new Float64Array(base.buffer,spec.offset,spec.length),b=new Float64Array(d.buffer,spec.offset,spec.length);
  for(let i=0;i<a.length;i+=3*233){
   const expected=[Math.cos(angle)*a[i]-Math.sin(angle)*a[i+1],Math.sin(angle)*a[i]+Math.cos(angle)*a[i+1],a[i+2]];
   assert.ok(Math.hypot(...expected.map((v,j)=>v-b[i+j]))<1e-7);
  }
 }
 for(let s=0;s<10;s++)for(const key of Object.keys(omm[s]))if(key!=='RA_OF_ASC_NODE')assert.equal(d.omm[s][key],omm[s][key]);
 assert.deepEqual(d.meta.satellites.map(s=>s.raan_deg),nodes);
 assert.equal(new Set(d.meta.satellites.map(s=>s.plane)).size,5);
 assert.deepEqual(d.meta.users,meta.users);assert.deepEqual(d.meta.radio,meta.radio);
 assert.equal(hash(buffer),manifest.sha256);
});
test('Optional inclination is propagated physically and keeps source users, mean motion and RF fixed',()=>{
 for(const inclination_deg of [[],Array(10).fill(NaN),Array(10).fill(91)])assert.throws(()=>deriveOrbitalDesign(meta,manifest,buffer,omm,{...identity,inclination_deg}),/inclinations/);
 const inclination_deg=omm.map((o,i)=>Number(o.INCLINATION)+(i===0?1:0)),d=deriveOrbitalDesign(meta,manifest,buffer,omm,{...identity,inclination_deg});
 assert.equal(d.omm[0].INCLINATION,inclination_deg[0]);
 assert.ok(Math.abs(d.meta.satellites[0].inclination_deg-inclination_deg[0])<.1);
 for(let s=0;s<10;s++)for(const key of Object.keys(omm[s]))if(key!=='INCLINATION')assert.equal(d.omm[s][key],omm[s][key]);
 assert.deepEqual(d.meta.radio,meta.radio);assert.deepEqual(d.meta.users,meta.users);assert.equal(hash(buffer),manifest.sha256);
 assert.notEqual(d.meta.satellites[0].plane,d.meta.satellites[1].plane);
});
// A separately propagated Python fixture audits the selected design once written.
test('Active physical design retains RF, fixed rendering, analysis duration and independent position checks',()=>{
 const design=json('data/orbit-design.json');assert.equal(design.enabled,true);
 const d=deriveOrbitalDesign(meta,manifest,buffer,omm,design),sim=new ProbabilitySimulation().loadData(d.meta,d.manifest,d.buffer,d.omm),replay=new OrbitPlayback(sim);
 assert.ok(d.manifest.design_crosscheck.samples>=4*d.omm.length);assert.ok(d.manifest.design_crosscheck.samples_per_satellite.every(n=>n>=4));assert.ok(d.manifest.design_crosscheck.maximum_position_error_km<.002);
 assert.throws(()=>deriveOrbitalDesign(meta,manifest,buffer,omm,{...design,crosscheck_samples:[{time_s:0,satellite_index:0,position_ecef_km:[0,0,0]}]}),/crosscheck/);
 assert.equal(replay.duration,6000);assert.equal(sim.meta.times.at(-1),86400);
 const provenance=sim.meta.provenance;
 assert.equal(provenance.start_utc,meta.epoch);
 assert.equal(Date.parse(provenance.end_utc)-Date.parse(provenance.start_utc),86400*1000);
 assert.equal(provenance.duration_s,86400);assert.equal(provenance.cadence_s,10);assert.equal(provenance.samples,8641);
 assert.match(provenance.propagator,/satellite\.js/);
 assert.deepEqual(provenance.replay,{start_s:0,end_s:6000,duration_s:6000,cadence_s:10,samples:601});
 assert.deepEqual(provenance.baseline_provenance,meta.provenance);
 assert.equal(provenance.baseline_omm_sha256,manifest.source_omm_sha256);
 assert.equal(provenance.baseline_probability_sha256,manifest.sha256);
 assert.deepEqual(provenance.orbital_design,design);
 assert.deepEqual(provenance.probability_dataset,d.manifest);
 assert.equal(provenance.omm_sha256,undefined,'The baseline OMM hash must not identify the active elements');
 assert.equal(provenance.generation_checks,undefined,'Baseline generation checks must remain historical');
 assert.doesNotMatch(JSON.stringify({...provenance,baseline_provenance:undefined}),/audited three-satellite Saudi opening pass|Three simultaneous Saudi passes are demonstrated|6001 samples at1s/);
 for(let s=0;s<10;s++)for(const key of Object.keys(omm[s]))if(!['MEAN_ANOMALY','RA_OF_ASC_NODE','INCLINATION'].includes(key))assert.equal(d.omm[s][key],omm[s][key]);
 assert.deepEqual(d.meta.radio,meta.radio);assert.deepEqual(d.meta.users,meta.users);
 assert.equal(hash(buffer),manifest.sha256);assert.notEqual(hash(d.buffer),manifest.sha256);
 for(const t of [0,123.4,1800,5999.9,6000])assert.strictEqual(replay.at(t).orbits,replay.orbits);
 assert.ok(design.crosscheck_samples?.length>=4*d.omm.length,'Require independent SGP4 fixtures for every satellite');
 for(const point of design.crosscheck_samples){
  const actual=sim.vec('pos_ecef',sim.idx(point.time_s),point.satellite_index);
  assert.ok(Math.hypot(...actual.map((v,i)=>v-point.position_ecef_km[i]))<.002);
 }
});
