import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EnhancementDashboard} from '../enhancement-dashboard.js';
import {BeamReplay, saudiClock, serviceAt} from '../enhancement-replay.js';
import {makeSceneSimulation} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manifest=JSON.parse(read('data/enhancement/beam-schedule.json'));
const replay=new BeamReplay(manifest,JSON.parse(read('data/falak-15-satellites.omm.json')));
const day=await replay.loadDay();
const sim=makeSceneSimulation(manifest,day,null);

function panel(){
 const nodes=new Map();
 const get=name=>{
  if(!nodes.has(name)) nodes.set(name,{textContent:'',innerHTML:'',style:{},attributes:{},
   setAttribute(key,value){this.attributes[key]=value}, querySelectorAll(){return []}});
  return nodes.get(name);
 };
 const frames=[];
 const view=Object.create(EnhancementDashboard.prototype);
 Object.assign(view,{
  manifest,data:replay,dayData:day,sim,$:get,host:{hidden:false},
  state:{day:1,region:'Madinah',user:'U056',sat:0,time:0,speed:100,play:false},
  scene:{update:(snapshot,network,state)=>frames.push({kind:'scene',snapshot,state})},
  scope:{update:(snapshot,state)=>frames.push({kind:'scope',snapshot,state})},drawUsers(){}
 });
 return {view,frames};
}

test('Both mission views share a starfield and omit the decision strip and overview ratios',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 const original=read('index.html'),enhanced=view.host.innerHTML,theme=read('mission-theme.css');
 assert.match(original,/mission-theme.css/);assert.match(original,/class="mission-heading"/);
 assert.match(enhanced,/class="mission-heading"/);assert.match(enhanced,/enhancement-star[^>]*>★/);
 assert.match(theme,/background-image:var\(--stars\)/);
 assert.doesNotMatch(original+enhanced,/Probability engine|Model decisions|Worst-user geometric coverage|Longest sampled gap|Uniformity error reduction|Saudi territory · sampled|Satellite altitude/i);
 assert.doesNotMatch(enhanced,/Regional handovers · 10|regional-handovers\.png|Normal &amp; Uniform|ehAnalysisTitle|data-eh="user"/);
 assert.doesNotMatch(original,/id="userSelect"/);
 assert.match(enhanced,/data-eh="map"/);
});

test('Playback preserves the pause control and updates the elapsed clock',()=>{
 const {view}=panel(),button=view.$('play');let writes=0,html='';
 Object.defineProperty(button,'innerHTML',{get:()=>html,set:v=>{writes++;html=v}});
 view.state.play=true;view.playback();
 for(const t of [16,30,46,60]){view.state.time=t;view.playback()}
 assert.equal(writes,1);assert.equal(button.attributes['aria-label'],'Pause enhancement');
 assert.match(html,/>Pause</);assert.equal(view.$('time').textContent,'00:01:00');
 view.state.play=false;view.playback();view.playback();
 assert.equal(writes,2);assert.equal(button.attributes['aria-label'],'Play enhancement');
});

test('All 15 propagated spacecraft, velocities, and the scene clock agree late in the day',()=>{
 const {view,frames}=panel();Object.assign(view.state,{time:75930,sat:14});view.update();
 assert.equal(view.$('time').textContent,'21:05:30');assert.equal(view.$('period').value,'7');
 assert.equal(frames.length,2);assert.equal(view.$('uncovered-now').textContent,15);
 for(const {snapshot} of frames){
  assert.equal(snapshot.time_s,75930);assert.equal(snapshot.satellites.length,15);
  for(const [i,satellite] of snapshot.satellites.entries()){
   assert.ok(satellite.velocity_km_s>6 && satellite.velocity_km_s<8);
   const recorded=sim.vec('pos_ecef',7593,i);
   assert.ok(satellite.xyz_km.every((v,j)=>Math.abs(v-recorded[j])<.001));
  }
 }
 assert.match(view.$('velocity').textContent,/km\/s$/);
 const end=new OrbitPlayback(sim).at(sim.replayDuration);
 assert.equal(end.time_s,86398);
 assert.ok(end.positions[0].every((v,j)=>Math.abs(v-replay.statesAt(86398)[0].position[j])<.1));
});

test('Region view aggregates eligible satellites and keeps individual inspection on the map',()=>{
 const {view,frames}=panel();
 view.pause=()=>{};view.selectRegion('Madinah');
 assert.equal(view.state.user,null);
 assert.equal(view.$('visible-label').textContent,'Beam eligible · Madinah');
 assert.equal(view.$('user-readout').hidden,true);
 assert.match(view.$('selected-status').textContent,/of 15 users in beam/);
 assert.ok(frames[0].state.highlightSatellites.length>0);
 view.selectUser('U056');assert.equal(view.$('user-readout').hidden,false);
 assert.match(view.$('visible-label').textContent,/U056/);
});

test('Leaving the enhancement pauses it and suppresses stale renders while loading',()=>{
 const {view,frames}=panel(),oldCancel=globalThis.cancelAnimationFrame,oldRequest=globalThis.requestAnimationFrame;
 const cancelled=[];globalThis.cancelAnimationFrame=id=>cancelled.push(id);globalThis.requestAnimationFrame=()=>99;
 try {
  view.state.play=true;view.visible=true;view.raf=42;
  view.hide();assert.equal(view.host.hidden,true);assert.equal(view.state.play,false);assert.ok(cancelled.includes(42));
  view.show();assert.equal(view.visible,true);assert.equal(view.host.hidden,false);assert.equal(view.state.play,false);
  view.loading=true;view.update();assert.equal(frames.length,0);
 } finally { globalThis.cancelAnimationFrame=oldCancel;globalThis.requestAnimationFrame=oldRequest; }
});

test('Only the assigned link serves a user even when a higher satellite is eligible',()=>{
 const {view,frames}=panel();view.state.time=250;view.selectBestOnNextUpdate=true;view.update();
 assert.equal(view.state.sat,11);assert.equal(view.snapshot.satellites[11].name,'Hilal');
 assert.equal(view.$('serving').textContent,'Nasr');assert.match(view.$('selected-status').textContent,/Beam eligible/);
 assert.equal(view.$('elevation').textContent,'14.6°');assert.match(view.$('candidates').innerHTML,/Hilal/);
 assert.deepEqual(frames[0].state.highlightSatellites,[4,11]);
 const links=view.snapshot.geometric_links;assert.deepEqual(links.map(l=>l.satellite_index),[4]);assert.equal(links[0].user_id,'U056');
 view.state.time=778;view.update();assert.equal(view.$('serving').textContent,'Badr · added');
 assert.equal(view.$('takeover').textContent,'Visible 03:55:03 · Took over 03:58:43 KSA');
});

test('Manual inspection preserves the selection while all recorded tracks remain visible',()=>{
 const {view,frames}=panel();view.pause=()=>{view.state.play=false};view.selectBestOnNextUpdate=true;
 view.update();const positions=frames[0].snapshot.satellites.map(s=>s.xyz_km);
 view.selectSatellite(0);view.selectUser('U057');assert.equal(view.state.sat,11);
 view.selectSatellite(0);view.state.time=16;view.update();
 assert.equal(view.state.sat,0);assert.match(view.$('selected-status').textContent,/Outside beam/);
 for(const {snapshot,state} of frames.filter(f=>f.kind==='scene')){
  assert.equal(state.showOrbits,true);assert.equal(snapshot.satellites.length,15);
  if(snapshot.time_s===0)assert.deepEqual(snapshot.satellites.map(s=>s.xyz_km),positions);
 }
 assert.deepEqual(view.snapshot.geometric_links.map(l=>l.satellite_index),[11]);
});

test('The regional schedule follows the published handovers and identifies the five additions',()=>{
 assert.equal(manifest.beams_per_satellite,5);assert.equal(manifest.original_count,10);
 assert.deepEqual(sim.meta.planes.map(p=>p.index),[0,1]);
 assert.deepEqual(sim.meta.planes.map(p=>manifest.satellites.filter(s=>s.plane===p.index).length),[8,7]);
 assert.deepEqual(manifest.satellites.filter(s=>s.added).map(s=>s.name),['Badr','Hilal','Najm','Saqr','Sama']);
 for(const region of manifest.regions){
  const entries=manifest.service[region.name];
  assert.ok(entries.length>1);
  entries.forEach((e,i)=>{
   assert.ok(e.start<e.end);if(i)assert.ok(entries[i-1].end<=e.start);
   if(e.satellite!=null){assert.ok(e.start>=e.rise);assert.ok(Number.isInteger(e.start/manifest.decision_step_s));}
  });
 }
 const {view}=panel();
 view.state.time=776;view.update();assert.equal(view.$('serving').textContent,'Nasr');
 view.state.time=778;view.update();
 assert.equal(view.$('serving').textContent,'Badr · added');
 assert.equal(saudiClock(manifest,serviceAt(manifest,'Madinah',778).start),'03:58:43');
 assert.equal(view.snapshot.counts.covered,15);assert.deepEqual(view.snapshot.geometric_links.map(link=>link.satellite_index),[10]);
 assert.equal(serviceAt(manifest,'Madinah',-1000),null);
});
