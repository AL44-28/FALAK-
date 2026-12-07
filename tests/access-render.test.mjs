import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/build/three.module.js';
import {GlobeScene,toWorld} from '../scene.js';
import {SoftwareScene} from '../software-scene.js';

function fixture(){
 const meta={times:[0,10,20],regions:[],satellites:[{index:0,name:'Inspected',color:'#649bd3',plane:0},{index:1,name:'Visible',color:'#55d6a0',plane:1}]};
 const sim={meta,N:3,replayDuration:20,idx:t=>Math.max(0,Math.min(2,Math.floor(t/10))),vec:(name,k,s)=>[8000+s*100,k*100,3000+s*10]};
 const target=[4500,3500,2800];
 const snapshot=t=>({time_s:t,satellites:meta.satellites.map((s,i)=>({...s,xyz_km:sim.vec('pos_ecef',sim.idx(t),i)})),users:[],footprint:[],geometric_links:[{satellite_index:1,user_id:'U056',target_xyz_km:target,color:'#55d6a0',elevation_deg:50.964,range_km:2408}]});
 return {sim,meta,target,snapshot};
}

test('WebGL line of sight follows the true recorded satellite endpoint and retains the exact user endpoint',()=>{
 const {sim,meta,target,snapshot}=fixture(),scene=Object.create(GlobeScene.prototype);
 Object.assign(scene,{sim,meta,mode:'earth',renderer:{domElement:{dataset:{}}},beamGroup:new THREE.Group(),userGroup:new THREE.Group(),render(){}});
 scene.models=meta.satellites.map(()=>new THREE.Group());
 scene.orbits=meta.satellites.map(()=>new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},width:{value:0}}})));
 scene.labels=meta.satellites.map(()=>({style:{}}));scene.accents=meta.satellites.map(()=>({style:{}}));
 scene.update(snapshot(0),null,{sat:0,region:0,page:'enhancement',highlightSatellites:[1]});
 assert.equal(scene.beamGroup.children.length,1);const ray=scene.beamGroup.children[0];
 assert.equal(ray.userData.geometricAccess,true);assert.equal(ray.userData.satelliteIndex,1);assert.equal(ray.userData.userId,'U056');
 const targetWorld=toWorld(target),points=ray.geometry.getAttribute('position');
 const point=i=>new THREE.Vector3().fromBufferAttribute(points,i);
 assert.ok(point(1).distanceTo(targetWorld)<1e-7);
 scene.animate({time_s:5});
 assert.ok(point(0).distanceTo(toWorld([8100,50,3010]))<1e-7);
 assert.ok(point(1).distanceTo(targetWorld)<1e-7);
 assert.equal(scene.labels[1].textContent,'Visible · 51.0°');
 assert.equal(scene.renderer.domElement.dataset.geometricLinks,'1');
 const paths=scene.orbits.map(o=>o.geometry);
 scene.update(snapshot(10),null,{sat:0,region:0,page:'enhancement',highlightSatellites:[1],orbitIndices:[1]});
 assert.deepEqual(scene.orbits.map(o=>o.visible),[false,true]);
 assert.equal(scene.renderer.domElement.dataset.displayedOrbitIndices,'1');
 scene.models.forEach((model,i)=>assert.ok(model.position.distanceTo(toWorld(sim.vec('pos_ecef',1,i)))<1e-12));
 scene.update(snapshot(10),null,{sat:0,region:0,page:'enhancement',highlightSatellites:[1],orbitIndices:[]});
 assert.deepEqual(scene.orbits.map(o=>o.visible),[false,false]);
 scene.update(snapshot(10),null,{sat:0,region:0,page:'enhancement',highlightSatellites:[1]});
 assert.deepEqual(scene.orbits.map(o=>o.visible),[true,true]);
 scene.orbits.forEach((o,i)=>assert.strictEqual(o.geometry,paths[i]));
 assert.equal(scene.renderer.domElement.dataset.orbitPathGeneration,'1');
 scene.update(snapshot(10),null,{sat:0,region:0,page:'enhancement',highlightSatellites:[]});
 assert.equal(scene.orbits[0].material.uniforms.width.value,2.3);
 assert.equal(scene.orbits[1].material.uniforms.width.value,1);
 assert.equal(scene.orbits[1].material.uniforms.opacity.value,.42);
 // A normal Mission Control snapshot produces none of these extra access rays.
 scene.update({...snapshot(10),geometric_links:undefined},null,{sat:0,region:0,page:'dashboard'});
 assert.equal(scene.beamGroup.children.length,0);assert.equal(scene.labels[1].textContent,'Visible');
 assert.equal(scene.orbits[1].material.uniforms.opacity.value,.66);
});

test('Compatibility renderer draws the same exact ECEF ray and labels visible satellites even when another one is selected',()=>{
 const {meta,target,snapshot}=fixture(),scene=Object.create(SoftwareScene.prototype),rays=[],labels=[],ships=[];
 const ctx={clearRect(){},setLineDash(){},beginPath(){},arc(){},fill(){},stroke(){},fillRect(){},moveTo(){},lineTo(){}};
 Object.assign(scene,{meta,small:false,mode:'earth',lon:44,lat:24,zoom:1,pan:[0,0],w:900,h:600,el:{clientWidth:900,clientHeight:600},ctx,canvas:{dataset:{}},snap:snapshot(0),state:{sat:0,region:0,highlightSatellites:[1]},displayFrame:{positions:[[8000,0,3000],[8100,50,3010]],orbits:[[[8000,0,3000]],[[8100,0,3010]]]},stars(){},earth(){},ship(...args){ships.push(args)},project(p){return{x:p[0]/20,y:p[1]/20,z:p[2],visible:true}},line(points,color,width){rays.push({points,color,width})},drawLabels(){labels.push(...this.labels)}});
 scene.draw();
 const ray=rays.find(r=>r.width===1.7);assert.ok(ray);assert.equal(ray.points.length,33);
 assert.deepEqual(ray.points[0],[8100,50,3010]);assert.deepEqual(ray.points.at(-1),target);
 assert.ok(labels.some(l=>l.text==='Visible · 51.0°'));
 assert.ok(labels.some(l=>l.text==='Inspected'));
 const paths=scene.displayFrame.orbits;
 rays.length=0;ships.length=0;scene.state.orbitIndices=[1];scene.draw();
 assert.ok(!rays.some(r=>r.points===paths[0]));assert.ok(rays.some(r=>r.points===paths[1]));
 assert.equal(ships.length,2);assert.equal(scene.canvas.dataset.displayedOrbitIndices,'1');
 rays.length=0;scene.state.orbitIndices=[];scene.draw();
 assert.ok(!rays.some(r=>paths.includes(r.points)));
 rays.length=0;delete scene.state.orbitIndices;scene.draw();
 assert.ok(paths.every(path=>rays.some(r=>r.points===path)));
 assert.strictEqual(scene.displayFrame.orbits,paths);
 rays.length=0;ships.length=0;scene.state.highlightSatellites=[];scene.draw();
 const background=rays.find(r=>r.points===paths[1]);assert.equal(background.color,'#55d6a06b');assert.equal(background.width,1);
 assert.equal(ships[1][2],3.5);assert.equal(ships[0][2],5.3);
 delete scene.state.highlightSatellites;rays.length=0;ships.length=0;scene.draw();
 assert.equal(rays.find(r=>r.points===paths[1]).color,'#55d6a0aa');assert.equal(ships[1][2],5.3);
});
