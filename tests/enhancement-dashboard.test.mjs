import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {EnhancementDashboard} from '../enhancement-dashboard.js';
import {makeSceneSimulation} from '../enhancement-model.js';

const root=new URL('../data/enhancement/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest-day-1.json',root)));
function dayData(day){
 const definition=manifest.days.find(d=>d.day===day);
 const raw=zlib.gunzipSync(fs.readFileSync(new URL(definition.positions,root)));
 return {day,definition,positions:new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),analysis:JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(definition.analysis,root))))};
}
function panel(){
 const nodes=new Map();const get=name=>{if(!nodes.has(name))nodes.set(name,{textContent:'',innerHTML:'',style:{},attributes:{},setAttribute(name,value){this.attributes[name]=value},querySelectorAll(){return[]}});return nodes.get(name)};
 const view=Object.create(EnhancementDashboard.prototype);Object.assign(view,{manifest,$:get,state:{day:1,period:0,region:'Madinah',user:'U056',sat:0,time:0,speed:100,play:false}});
 return {view,nodes};
}
test('Playback ticks preserve the pause button pointer target while updating the clock',()=>{
 const {view}=panel(),button=view.$('play');let replacements=0,html='';
 Object.defineProperty(button,'innerHTML',{get:()=>html,set:value=>{replacements++;html=value}});
 view.state.play=true;view.playback();
 for(const time of [15,30,45,60]){view.state.time=time;view.playback()}
 assert.equal(replacements,1);assert.equal(button.attributes['aria-label'],'Pause enhancement');
 assert.match(html,/>Pause</);assert.equal(view.$('time').textContent,'00:01:00');
 view.state.play=false;view.playback();view.playback();
 assert.equal(replacements,2);assert.equal(button.attributes['aria-label'],'Play enhancement');assert.match(html,/>Play</);
});
test('Enhancement KPI summary uses all one hundred imported users, not equal regional weights',()=>{
 const {view}=panel();view.summary();
 assert.equal(view.$('coverage').textContent,'100%');assert.equal(view.$('gap').textContent,'0 s');
 assert.equal(view.$('improvement').textContent,'2.88%');assert.equal(view.$('improvement-label').textContent,'Uniformity error reduction');assert.equal(view.$('improvement').style.color,'#75E4AE');
 assert.equal(view.$('country-coverage').textContent,'99.913%');
});
test('Enhancement scene, scope and time slider agree near the end of day one',()=>{
 const {view}=panel();const day=dayData(1);view.dayData=day;Object.assign(view.state,{time:75930,sat:14});
 view.sim=makeSceneSimulation(manifest,day,null);const captured=[];
 view.scene={update:s=>captured.push(s)};view.scope={update:s=>captured.push(s)};view.drawUsers=()=>{};
 view.update();
 assert.equal(view.snapshot.time_s,75930);assert.equal(view.$('time').textContent,'21:05:30');assert.equal(view.$('period').value,'7');assert.equal(captured.length,2);
 for(const snap of captured){assert.equal(snap.time_s,75930);assert.deepEqual(snap.satellites[14].xyz_km,view.sim.vec('pos_ecef',5062,14))}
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
 assert.match(view.$('selected-status').textContent,/In view/);assert.equal(view.$('elevation').textContent,'17.3°');
 assert.match(view.$('candidates').innerHTML,/Najm/);assert.match(view.$('candidates').innerHTML,/Hilal/);assert.doesNotMatch(view.$('candidates').innerHTML,/Suhail/);
 assert.deepEqual(state.highlightSatellites,[11,12]);assert.deepEqual(rendered.geometric_links.map(l=>l.satellite_index),[11,12]);
 assert.equal(rendered.geometric_links[0].user_id,'U056');assert.ok(Math.abs(rendered.geometric_links[0].elevation_deg-10.912940019727746)<1e-9);assert.ok(Math.abs(rendered.geometric_links[1].elevation_deg-17.30955871111507)<1e-9);
});
test('Manual satellite inspection persists through playback while visible candidates remain correct',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.drawUsers=()=>{};view.scene={update(){}};view.scope={update(){}};view.pause=()=>{view.state.play=false};view.selectBestOnNextUpdate=true;
 view.update();view.selectSatellite(0);view.state.time=15;view.update();
 assert.equal(view.state.sat,0);assert.match(view.$('selected-status').textContent,/Below 10°/);assert.match(view.$('candidates').innerHTML,/Najm/);
 assert.deepEqual(view.snapshot.geometric_links.map(l=>l.satellite_index),[11,12]);
 view.selectUser('U057');assert.equal(view.state.sat,12);assert.match(view.$('selected-status').textContent,/In view/);
});

test('Every enhancement render shows all recorded paths and preserves every satellite across selection changes',()=>{
 const {view}=panel();view.dayData=dayData(1);view.sim=makeSceneSimulation(manifest,view.dayData,0);view.drawUsers=()=>{};
 const frames=[];view.scene={update:(snapshot,n,state)=>frames.push({snapshot,state})};view.scope={update(){}};view.pause=()=>{view.state.play=false};
 view.update();const positions=frames[0].snapshot.satellites.map(s=>s.xyz_km);
 view.selectSatellite(12);view.selectUser('U057');view.selectSatellite(0);
 for(const {snapshot,state} of frames){
  assert.equal(state.showOrbits,true);assert.equal(Object.hasOwn(state,'orbitIndices'),false);
  assert.equal(snapshot.satellites.length,15);assert.deepEqual(snapshot.satellites.map(s=>s.xyz_km),positions);
 }
 const source=fs.readFileSync(new URL('../enhancement-dashboard.js',import.meta.url),'utf8');
 assert.match(source,/Recorded paths · 3 h/);assert.doesNotMatch(source,/all-paths|toggleAllPaths|orbitIndices/);
});

test('Saudi audit reports the worst territory-grid location separately from the 100 saved users',()=>{
 const {view}=panel();view.manifest={...manifest,country_audit:{grid_points:432,worst_grid_availability:.9987654,mean_grid_availability:.9999,maximum_grid_gap_s:45}};view.summary();
 assert.equal(view.$('country-coverage').textContent,'99.877%');assert.equal(view.$('country-scope').textContent,'432 locations · max gap 45 s');
 assert.equal(view.$('coverage').textContent,'100%');assert.equal(view.$('gap').textContent,'0 s');
});
test('Worse uniformity is labeled as an increase with caution color',()=>{
 const {view}=panel();view.manifest={summaries:{users:[{design:'before',normal_uniform_tv_3h:.02},{design:'candidate',normal_uniform_tv_3h:.025,geometric_availability:1,max_gap_s:0}]}};view.summary();assert.equal(view.$('improvement').textContent,'25%');assert.equal(view.$('improvement-label').textContent,'Uniformity error increase');assert.equal(view.$('improvement').style.color,'#E8CA65');
});

test('Better uniformity is labeled as a reduction with mint color',()=>{
 const {view}=panel();view.manifest={summaries:{users:[{design:'before',normal_uniform_tv_3h:.02},{design:'candidate',normal_uniform_tv_3h:.015,geometric_availability:1,max_gap_s:0}]}};view.summary();assert.equal(view.$('improvement').textContent,'25%');assert.equal(view.$('improvement-label').textContent,'Uniformity error reduction');assert.equal(view.$('improvement').style.color,'#75E4AE');
});
