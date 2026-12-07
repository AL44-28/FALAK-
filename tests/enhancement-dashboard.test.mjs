import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {EnhancementDashboard} from '../enhancement-dashboard.js';
import {makeSceneSimulation} from '../enhancement-model.js';

const root=new URL('../data/enhancement/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root)));
function dayData(day){
 const definition=manifest.days.find(d=>d.day===day);
 const raw=zlib.gunzipSync(fs.readFileSync(new URL(definition.positions,root)));
 return {day,definition,positions:new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),analysis:JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(definition.analysis,root))))};
}
function panel(){
 const nodes=new Map();const get=name=>{if(!nodes.has(name))nodes.set(name,{textContent:'',innerHTML:'',style:{},attributes:{},setAttribute(name,value){this.attributes[name]=value},querySelectorAll(){return[]}});return nodes.get(name)};
 const view=Object.create(EnhancementDashboard.prototype);Object.assign(view,{manifest,$:get,state:{day:1,period:0,region:'Madinah',user:'U056',sat:0,time:0,speed:100,play:false,allPaths:false}});
 return {view,nodes};
}
test('Enhancement KPI summary uses all one hundred imported users, not equal regional weights',()=>{
 const {view}=panel();view.summary();
 assert.equal(view.$('coverage').textContent,'100%');assert.equal(view.$('gap').textContent,'0 s');
 assert.equal(view.$('improvement').textContent,'15.24%');
 assert.ok(Math.abs(manifest.summaries.uniformity_error_reduction_percent-15.2429275443)<1e-8);
});
test('Enhancement scene and scope receive local window time while map geometry uses full day time',()=>{
 const {view}=panel();const day=dayData(7);view.dayData=day;Object.assign(view.state,{day:7,period:7,time:330,sat:14});
 view.sim=makeSceneSimulation(manifest,day,7);const captured=[];
 view.scene={update:s=>captured.push(s)};view.scope={update:s=>captured.push(s)};view.drawUsers=()=>{};
 view.update();
 assert.equal(view.snapshot.time_s,75930);assert.equal(captured.length,2);
 for(const snap of captured){assert.equal(snap.time_s,330);assert.deepEqual(snap.satellites[14].xyz_km,view.sim.vec('pos_ecef',22,14))}
 assert.equal(view.$('covered-now').textContent,15);assert.equal(view.$('uncovered-now').textContent,0);
});
test('Enhancement renders both lecture-style daily distributions and actual three-pass data without relabeling RF results',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.renderAnalysis();
 assert.match(view.$('pdf').innerHTML,/Daily access-time PDF/);assert.match(view.$('cdf').innerHTML,/Daily access-time CDF/);
 assert.match(view.$('pdf').innerHTML,/Package reference/);assert.match(view.$('three').innerHTML,/Three actual geometric pass windows/);
 assert.match(view.$('bins').innerHTML,/Probability mass/);assert.match(view.$('moments').innerHTML,/Sampled geometric coverage/);
 assert.match(view.$('regions').innerHTML,/Madinah/);assert.match(view.$('regions').innerHTML,/Dammam/);
 assert.doesNotMatch(view.$('moments').innerHTML,/SNR|Strong|packet success/);
});
test('Leaving enhancement stops playback and reopening never resumes the hidden simulation',()=>{
 const oldCancel=globalThis.cancelAnimationFrame,oldRequest=globalThis.requestAnimationFrame;
 const cancelled=[];globalThis.cancelAnimationFrame=id=>cancelled.push(id);globalThis.requestAnimationFrame=()=>99;
 try{
  const {view}=panel();view.host={hidden:false};let closed=0;view.$('dialog').close=()=>closed++;
  view.state.play=true;view.visible=true;view.raf=42;view.hide();
  assert.equal(view.state.play,false);assert.equal(view.visible,false);assert.equal(view.host.hidden,true);assert.ok(cancelled.includes(42));assert.equal(closed,1);
  view.show();assert.equal(view.visible,true);assert.equal(view.host.hidden,false);assert.equal(view.state.play,false);
 }finally{globalThis.cancelAnimationFrame=oldCancel;globalThis.requestAnimationFrame=oldRequest}
});
test('Unfinished or failed day loading cannot display the previous day as the new selection',()=>{
 const {view}=panel();view.loading=true;view.sim={};view.dayData={};view.scene={update(){throw Error('Stale data rendered')}};
 assert.doesNotThrow(()=>view.update());
});
test('Initial Madinah inspection selects the actual visible satellite and draws only valid user access links',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.selectBestOnNextUpdate=true;view.drawUsers=()=>{};
 let rendered,state;view.scene={update:(s,n,st)=>{rendered=s;state=st}};view.scope={update(){}};view.update();
 assert.equal(view.state.sat,12);assert.equal(view.snapshot.satellites[12].name,'Najm');
 assert.match(view.$('selected-status').textContent,/In view/);assert.equal(view.$('elevation').textContent,'51°');
 assert.match(view.$('candidates').innerHTML,/Najm/);assert.doesNotMatch(view.$('candidates').innerHTML,/Suhail/);
 assert.deepEqual(state.highlightSatellites,[12]);assert.deepEqual(rendered.geometric_links.map(l=>l.satellite_index),[12]);
 assert.equal(rendered.geometric_links[0].user_id,'U056');assert.ok(rendered.geometric_links[0].elevation_deg>50);
});
test('Manual satellite inspection persists through playback while visible candidates remain correct',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.drawUsers=()=>{};view.scene={update(){}};view.scope={update(){}};view.pause=()=>{view.state.play=false};view.selectBestOnNextUpdate=true;
 view.update();view.selectSatellite(0);view.state.time=15;view.update();
 assert.equal(view.state.sat,0);assert.match(view.$('selected-status').textContent,/Below 10°/);assert.match(view.$('candidates').innerHTML,/Najm/);
 assert.deepEqual(view.snapshot.geometric_links.map(l=>l.satellite_index),[12]);
 view.selectUser('U057');assert.equal(view.state.sat,12);assert.match(view.$('selected-status').textContent,/In view/);
});

test('Focused paths retain selected and visible satellites without changing geometry; All paths persists across users',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.drawUsers=()=>{};
 let rendered,state;view.scene={update:(s,n,st)=>{rendered=s;state=st}};view.scope={update(){}};view.pause=()=>{view.state.play=false};
 view.update();const positions=rendered.satellites.map(s=>s.xyz_km);
 assert.deepEqual(state.orbitIndices,[0,12]);assert.equal(rendered.satellites.length,15);
 assert.equal(view.$('all-paths').attributes['aria-pressed'],'false');assert.equal(view.$('path-caption').textContent,'Selected + visible paths');
 view.toggleAllPaths();assert.equal(state.orbitIndices,undefined);assert.equal(view.$('all-paths').attributes['aria-pressed'],'true');assert.equal(view.$('path-caption').textContent,'All recorded paths');
 assert.deepEqual(rendered.satellites.map(s=>s.xyz_km),positions);assert.equal(rendered.satellites.length,15);
 view.selectUser('U057');assert.equal(view.state.allPaths,true);assert.equal(state.orbitIndices,undefined);
 view.toggleAllPaths();assert.deepEqual(state.orbitIndices,[12]);assert.equal(rendered.satellites.length,15);
});

test('Dragging the timeline retains its requested time when pausing playback updates the control',()=>{
 const {view}=panel();view.bind();let rendered;view.update=()=>{rendered=view.state.time};
 view.pause=()=>{view.state.play=false;view.playback()};view.state.play=true;
 view.$('timeline').value='225';view.$('timeline').oninput({target:view.$('timeline')});
 assert.equal(view.state.time,225);assert.equal(rendered,225);assert.equal(view.state.play,false);
});
