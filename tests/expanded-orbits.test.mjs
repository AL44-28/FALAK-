import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {deriveOrbitalDesign} from '../orbital-design.js';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {OrbitPlayback} from '../orbit-playback.js';
import {buildAllocationSchedule,decodeAllocationFrame} from '../allocation-schedule.js';
import {analyzeWindow} from '../probability-core.js';

const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const meta=json('data/meta.json'),manifest=json('data/probability/manifest.json'),omm=json('data/probability/omm.json');
const raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root))),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const names=['Badr','Hilal','Najm','Saqr','Sama'],arabic=['بدر','هلال','نجم','صقر','سماء'];
const original={schema:1,enabled:true,source_omm_sha256:manifest.source_omm_sha256,mean_anomaly_deg:omm.map(o=>o.MEAN_ANOMALY)};
const additional_satellites=names.map((name,i)=>({id:1001+i,name,arabic:arabic[i],color:['#f0b86e','#79b5ed','#ea8fa7','#c5dd77','#65d6c2'][i],omm:{...omm[0],NORAD_CAT_ID:1001+i,RA_OF_ASC_NODE:180+i*20,MEAN_ANOMALY:i*72}}));
const expanded={...original,additional_satellites};
const hash=b=>createHash('sha256').update(new Uint8Array(b)).digest('hex');

test('Five appended satellites resize physical state arrays while preserving every original spacecraft and user',()=>{
 const before=JSON.stringify({meta,manifest,omm,expanded}),base=deriveOrbitalDesign(meta,manifest,buffer,omm,original),d=deriveOrbitalDesign(meta,manifest,buffer,omm,expanded);
 assert.equal(d.omm.length,15);assert.equal(d.meta.satellites.length,15);assert.equal(d.manifest.satellite_count,15);
 assert.equal(d.buffer.byteLength,d.manifest.bytes);assert.equal(d.manifest.samples,8641);assert.equal(d.manifest.step_s,10);assert.equal(d.manifest.duration_s,86400);
 for(const name of ['pos_ecef','pos_teme','vel_teme','geodetic']){
  const a=base.manifest.arrays[name],b=d.manifest.arrays[name],old=new Float64Array(base.buffer,a.offset,a.length),all=new Float64Array(d.buffer,b.offset,b.length);
  assert.deepEqual(b.shape,[8641,15,3]);assert.ok(all.every(Number.isFinite));
  for(let k=0;k<8641;k++)for(let s=0;s<10;s++)for(let axis=0;axis<3;axis++)assert.equal(all[(k*15+s)*3+axis],old[(k*10+s)*3+axis]);
 }
 const rot=manifest.arrays.teme_to_itrs,newRot=d.manifest.arrays.teme_to_itrs;
 assert.deepEqual(new Float64Array(d.buffer,newRot.offset,newRot.length),new Float64Array(buffer,rot.offset,rot.length));
 assert.deepEqual(d.meta.users,meta.users);assert.deepEqual(d.meta.radio,meta.radio);
 assert.deepEqual(d.meta.satellites.slice(10).map(s=>s.name),names);
 assert.deepEqual(d.meta.satellites.map(s=>s.index),Array.from({length:15},(_,i)=>i));
 assert.deepEqual(d.meta.satellites.slice(0,10).map(s=>s.orbit_color),base.meta.satellites.map(s=>s.orbit_color));
 for(const s of d.meta.satellites)assert.equal(s.orbit_color,d.meta.planes.find(p=>p.index===s.plane).color);
 for(const o of d.omm){assert.equal(o.MEAN_MOTION,14.8);assert.equal(o.ECCENTRICITY,omm[0].ECCENTRICITY)}
 assert.equal(JSON.stringify({meta,manifest,omm,expanded}),before);assert.equal(hash(buffer),manifest.sha256);
});

test('Appended identities and physical constraints reject invalid additions before propagation',()=>{
 for(const bad of [null,{},[{...additional_satellites[0],id:meta.satellites[0].id}],[additional_satellites[0],additional_satellites[0]],[{...additional_satellites[0],name:meta.satellites[0].name}],[{...additional_satellites[0],omm:{...additional_satellites[0].omm,MEAN_MOTION:15}}],[{...additional_satellites[0],omm:{...additional_satellites[0].omm,MEAN_ANOMALY:360}}]]){
  if(bad===null)continue;
  assert.throws(()=>deriveOrbitalDesign(meta,manifest,buffer,omm,{...original,additional_satellites:bad}));
 }
});

test('Fifteen-satellite simulation snapshots, fixed replay paths and protected schedules retain correct strides',()=>{
 const d=deriveOrbitalDesign(meta,manifest,buffer,omm,expanded),sim=new ProbabilitySimulation().loadData(d.meta,d.manifest,d.buffer,d.omm),replay=new OrbitPlayback(sim);
 assert.equal(replay.orbits.length,15);assert.equal(replay.duration,6000);
 const snapshot=sim.snapshot(1230,0,14);assert.equal(snapshot.satellites.length,15);assert.equal(snapshot.all_orbits_xyz_km.length,15);assert.equal(snapshot.satellites[14].name,'Sama');
 const descriptor=d.manifest.arrays.pos_ecef,pos=new Float64Array(d.buffer,descriptor.offset,descriptor.length),k=123;
 assert.deepEqual(sim.vec('pos_ecef',k,14),Array.from(pos.subarray((k*15+14)*3,(k*15+14)*3+3)));
 assert.deepEqual(replay.at(1230).positions[14],sim.vec('pos_ecef',123,14));
 const shortMeta={...sim.meta,times:sim.meta.times.slice(0,6)},schedule=buildAllocationSchedule(shortMeta,sim.arr,sim.config,{protectedSatelliteCount:10});
 assert.equal(schedule.assignments.length,6*15);assert.equal(schedule.protectedSatelliteCount,10);
 sim.enableFairAllocation({protectedSatelliteCount:10});
 for(let frame=0;frame<6;frame++)assert.deepEqual(sim.frameAt(frame).allocated,decodeAllocationFrame(schedule.assignments,frame,15,5));
});

test('Probability analysis includes the five added satellites and matches their actual link geometry',()=>{
 const design=json('data/orbit-design.json'),d=deriveOrbitalDesign(meta,manifest,buffer,omm,design),sim=new ProbabilitySimulation().loadData(d.meta,d.manifest,d.buffer,d.omm);
 const selection={region:0,user:sim.meta.users[0].id,period:0,triple:[10,12,14]};
 const result=analyzeWindow(sim.meta,sim.arr,selection,sim.config);
 assert.equal(result.series.length,15);assert.equal(result.allStats.length,15);
 for(let sat=10;sat<15;sat++)for(const k of [0,120,600,1079]){
  const direct=sim.cell(k,0,sat,0);
  assert.equal(result.series[sat].snr[k],direct.snr);
  assert.equal(result.series[sat].eligible[k],direct.eligible);
  assert.equal(result.series[sat].elevation[k],direct.elevation);
 }
 assert.throws(()=>analyzeWindow(sim.meta,sim.arr,{...selection,triple:[10,12,15]},sim.config),/Invalid analysis selection/);
});
