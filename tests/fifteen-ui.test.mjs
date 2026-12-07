import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Simulation} from '../simulation.js';
import {OrbitPlayback} from '../orbit-playback.js';
import {GlobeScene,toWorld} from '../scene.js';
import {ProbabilityDashboard} from '../probability-dashboard.js';
import * as THREE from '../vendor/three/build/three.module.js';

// Small indexing/rendering fixture; these vectors are not proposed mission data.
function fixture(){
 const count=15,N=3,U=2,original=JSON.parse(fs.readFileSync(new URL('../data/meta.json',import.meta.url)));
 const meta={...original,times:[0,1,2],regions:[{name:'Madinah',lat:24.47,lon:39.61,user_count:U}],users:[1,2].map(id=>({id,region_index:0,lat:24.47,lon:39.61})),satellites:Array.from({length:count},(_,index)=>({index,name:'Satellite '+index,color:'#649bd3',plane:index})),binary:{arrays:{}}};
 const vector=(k,s)=>[7000+10*s+k,20*s+2*k,30+k];
 const vectors=Array.from({length:N},(_,k)=>Array.from({length:count},(_,s)=>vector(k,s))).flat(2);
 const assignments=new Uint8Array(N*count).fill(255);for(let k=0;k<N;k++)assignments[k*count+14]=0;
 const arrays={pos_ecef:Float64Array.from(vectors),pos_teme:Float64Array.from(vectors),vel_teme:Float64Array.from(vectors,(_,i)=>[0,7.5,.1][i%3]),geodetic:new Float64Array(N*count*3),orbit_gcrs:Float64Array.from(vectors),rotation_itrs:Float64Array.from(Array.from({length:N},()=>[1,0,0,0,1,0,0,0,1]).flat()),packets:new Uint8Array(count*N*U).fill(7),beam_assignments:assignments,beam_user_choices:new Uint8Array(N*U).fill(14),beam_packets:new Uint8Array(N*U).fill(7)};
 let bytes=0;for(const [name,a] of Object.entries(arrays)){bytes=Math.ceil(bytes/8)*8;meta.binary.arrays[name]={dtype:a instanceof Uint8Array?'u1':'f8',offset:bytes,length:a.length,shape:name==='packets'?[count,N,U]:[a.length]};bytes+=a.byteLength}
 const buffer=new ArrayBuffer(bytes);for(const [name,a]of Object.entries(arrays))new a.constructor(buffer,meta.binary.arrays[name].offset,a.length).set(a);
 const sim=new Simulation().load(meta,buffer);sim.replayDuration=2;return{sim,vector};
}

test('All 15 satellites retain independent state strides and allocated service to index 14',()=>{
 const {sim,vector}=fixture();
 assert.equal(sim.satelliteCount,15);assert.equal(sim.regionCount,1);
 for(let k=0;k<3;k++)for(let s=0;s<15;s++)assert.deepEqual(sim.vec('pos_ecef',k,s),vector(k,s));
 assert.equal(sim.anyAccess.length,45);
 const view=sim.regionSnapshot(1,0);assert.deepEqual(view.allocated_satellites,[14]);assert.ok(view.users.every(u=>u.candidate_index===14));
 const snapshot=sim.snapshot(1,0,14);assert.equal(snapshot.satellites.length,15);assert.equal(snapshot.all_orbits_xyz_km.length,15);
 assert.equal(sim.access(0).values.length,15);
 const network=sim.network(1,14,12);assert.equal(network.edges.length,105);assert.deepEqual(network.path,[14,12]);assert.ok(Number.isFinite(network.path_propagation_ms));
});

test('15 recorded trajectories and spacecraft stay aligned without moving Earth or camera',()=>{
 const {sim}=fixture(),replay=new OrbitPlayback(sim),scene=Object.create(GlobeScene.prototype);
 Object.assign(scene,{sim,meta:sim.meta,mode:'earth',renderer:{domElement:{dataset:{}}},beamGroup:new THREE.Group(),userGroup:new THREE.Group(),camera:new THREE.PerspectiveCamera(),earth:new THREE.Group(),render(){}});
 scene.models=Array.from({length:15},()=>new THREE.Group());
 scene.orbits=scene.models.map(()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
 scene.labels=scene.models.map(()=>({style:{}}));scene.accents=scene.models.map(()=>({style:{}}));
 const earth=scene.earth.matrix.toArray(),camera=scene.camera.position.clone();let saved;
 for(const time of [0,.5,1.7,2,0]){
  const frame=replay.at(time),state={sat:14,region:0,page:'dashboard'};
  scene.update({...sim.snapshot(time,0,14),footprint:[],render_frame:frame},null,state);
  assert.equal(frame.positions.length,15);assert.equal(scene.orbits.filter(o=>o.visible).length,15);
  for(let i=0;i<15;i++){
   assert.ok(scene.models[i].position.distanceTo(toWorld(frame.positions[i]))<1e-12);
   assert.equal(scene.orbits[i].geometry.getAttribute('position').count,6);
   if(saved)assert.strictEqual(scene.orbits[i].geometry,saved[i]);
  }
  saved=scene.orbits.map(o=>o.geometry);assert.deepEqual(scene.earth.matrix.toArray(),earth);assert.deepEqual(scene.camera.position,camera);
 }
 scene.animate(replay.at(1.25));assert.ok(scene.models[14].position.distanceTo(toWorld(replay.at(1.25).positions[14]))<1e-12);
});

test('CSV exports all 15 satellites and labels the completed result selection',async()=>{
 const {sim}=fixture(),dashboard=Object.create(ProbabilityDashboard.prototype);
 Object.assign(dashboard,{sim,cb:{state:()=>({region:4,user:100})},result:{selection:{region:0,user:2,period:0},series:Array.from({length:15},()=>({time:[0,10],snr:[3,4],access:[true,true],eligible:[true,true]}))}});
 let blob;const originalURL=URL.createObjectURL,originalDocument=globalThis.document,originalRevoke=URL.revokeObjectURL;
 URL.createObjectURL=b=>{blob=b;return 'blob:test'};URL.revokeObjectURL=()=>{};globalThis.document={createElement:()=>({click(){}})};
 try{dashboard.exportCSV();const rows=(await blob.text()).split('\n');assert.equal(rows.length,31);assert.match(rows.at(-1),/^10,Madinah,2,Satellite 14,4,1,1$/)}
 finally{URL.createObjectURL=originalURL;URL.revokeObjectURL=originalRevoke;if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument}
});
