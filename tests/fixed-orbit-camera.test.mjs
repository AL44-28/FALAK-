import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/build/three.module.js';
import {GlobeScene,toWorld} from '../scene.js';
import {SoftwareScene} from '../software-scene.js';
import {OrbitPlayback} from '../orbit-playback.js';

// Deliberately small rendering fixture, not proposed orbital data.
function fixture(){
 const meta={times:[0,10,20],satellites:Array.from({length:15},(_,index)=>({index,name:'Satellite '+index,plane:index%10,color:'#649bd3'}))};
 const sim={meta,N:3,replayDuration:20,idx:t=>Math.max(0,Math.min(2,Math.floor(t/10))),vec:(name,k,s)=>[7000+s*20,k*100,100+s*10+k*5]};
 const snapshot=t=>({time_s:t,satellites:meta.satellites.map((s,i)=>({...s,xyz_km:sim.vec('pos_ecef',sim.idx(t),i)})),footprint:[],users:[],all_orbits_xyz_km:meta.satellites.map(()=>[[t,0,0],[0,t,0]])});
 return{sim,meta,snapshot};
}

test('One-time satellite focus never follows the spacecraft or changes fixed geometry on later updates',()=>{
 const {sim,meta,snapshot}=fixture(),scene=Object.create(GlobeScene.prototype),replay=new OrbitPlayback(sim);
 Object.assign(scene,{sim,meta,mode:'earth',renderer:{domElement:{dataset:{}}},camera:new THREE.PerspectiveCamera(),earth:new THREE.Group(),controls:{target:new THREE.Vector3(),update(){}},beamGroup:new THREE.Group(),userGroup:new THREE.Group(),render(){}});
 scene.models=meta.satellites.map(()=>new THREE.Group());
 scene.orbits=meta.satellites.map(()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
 scene.labels=meta.satellites.map(()=>({style:{}}));scene.accents=meta.satellites.map(()=>({style:{}}));
 scene.update(snapshot(0),null,{sat:14,region:0,page:'dashboard'});
 scene.satellite(14);
 assert.equal(scene.mode,'satellite-focus');
 const camera=scene.camera.position.clone(),target=scene.controls.target.clone(),earth=scene.earth.matrix.toArray(),geometry=scene.orbits.map(o=>o.geometry);
 for(const [time,sat]of [[6.25,14],[20,3],[0,12],[12.75,10]]){
  // A legacy caller supplies changing osculating guide lines and no render frame.
  // The scene must recover its immutable, recorded path rather than use them.
  scene.update(snapshot(time),null,{sat,region:0,page:'dashboard'});
  assert.deepEqual(scene.camera.position,camera);assert.deepEqual(scene.controls.target,target);
  scene.animate({time_s:time,positions:meta.satellites.map(()=>[0,0,0]),orbits:[]});
  scene.models.forEach((m,s)=>assert.ok(m.position.distanceTo(toWorld(replay.at(time).positions[s]))<1e-12));
  scene.orbits.forEach((o,i)=>assert.strictEqual(o.geometry,geometry[i]));
  assert.deepEqual(scene.camera.position,camera);assert.deepEqual(scene.controls.target,target);assert.deepEqual(scene.earth.matrix.toArray(),earth);
  assert.equal(scene.renderer.domElement.dataset.orbitPathGeneration,'1');
  assert.equal(scene.renderer.domElement.dataset.orbitFrame,'earth-fixed-ecef');
 }
});

test('Compatibility renderer also rejects changing guide lines and uses the same immutable recorded positions',()=>{
 const {sim,meta,snapshot}=fixture(),scene=Object.create(SoftwareScene.prototype),replay=new OrbitPlayback(sim);
 Object.assign(scene,{sim,meta,canvas:{dataset:{}},mode:'earth',lon:44,lat:24,zoom:1,pan:[0,0],draw(){}});
 scene.update(snapshot(0),null,{sat:10,region:0});const paths=scene.displayFrame.orbits;
 for(const time of [4.5,20,0,11.25]){
  scene.update(snapshot(time),null,{sat:14,region:0});scene.animate({time_s:time,orbits:[],positions:[]});
  assert.strictEqual(scene.displayFrame.orbits,paths);assert.deepEqual(scene.displayFrame.positions,replay.at(time).positions);
  assert.deepEqual([scene.lon,scene.lat,scene.zoom,scene.pan],[44,24,1,[0,0]]);
  assert.equal(scene.canvas.dataset.orbitPathGeneration,'1');
 }
});
