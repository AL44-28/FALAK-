import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {GlobeScene} from '../scene.js';
import {SoftwareScene} from '../software-scene.js';
import {UserMapZoom} from '../users-viz.js';
import {EnhancementDashboard} from '../enhancement-dashboard.js';
import {BeamReplay, enhancementRadio, serviceAt} from '../enhancement-replay.js';
import {makeSceneSimulation} from '../enhancement-model.js';
import {OrbitPlayback} from '../orbit-playback.js';

const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manifest=JSON.parse(read('data/enhancement/beam-schedule.json'));
const original=JSON.parse(read('data/meta.json'));
const duration=original.times.at(-1);
const comparison=JSON.parse(read('data/enhancement/timing-comparison.json'));
const replay=new BeamReplay(manifest,JSON.parse(read('data/falak-15-satellites.omm.json')),enhancementRadio(manifest,original.radio),JSON.parse(read('data/enhancement/saudi-pass-audit.json')));
const day=await replay.loadTrajectory(duration);
const sim=makeSceneSimulation(manifest,day,null);

function panel(){
 const nodes=new Map();
 const get=name=>{
  if(!nodes.has(name)) nodes.set(name,{textContent:'',innerHTML:'',dataset:{},style:{},attributes:{},
   setAttribute(key,value){this.attributes[key]=value}, querySelectorAll(){return []}});
  return nodes.get(name);
 };
 const frames=[];
 const view=Object.create(EnhancementDashboard.prototype);
 Object.assign(view,{
  manifest,data:replay,dayData:day,sim,duration,comparison,$:get,host:{hidden:false},
  regionGauges:manifest.regions.map(({name})=>({
   button:get('gauge-'+name),count:get('count-'+name),via:get('via-'+name),
   marks:replay.groups.get(name).map(u=>get('mark-'+u.id))
  })),
  state:{day:1,region:'Madinah',user:'U056',sat:0,time:0,speed:100,play:false},
  scene:{update:(snapshot,network,state)=>frames.push({kind:'scene',snapshot,state})},
  scope:{update:(snapshot,state)=>frames.push({kind:'scope',snapshot,state})},drawUsers(){}
 });
 return {view,frames};
}

test('Both mission views share a starfield and omit the decision strip and overview ratios',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 const original=read('index.html'),enhanced=view.host.innerHTML,theme=read('mission-theme.css');
 assert.equal(original.match(/id="engineeringCredit"/g)?.length,1);
 assert.match(original,/Engineered by <strong>Alaa Y\.<\/strong>/);
 assert.match(original,/mission-theme.css/);assert.match(original,/class="mission-heading"/);
 assert.match(enhanced,/class="mission-heading"/);assert.match(enhanced,/enhancement-star[^>]*>★/);
 assert.match(theme,/background-image:var\(--stars\)/);
 assert.doesNotMatch(original+enhanced,/Probability engine|Model decisions|Worst-user geometric coverage|Longest sampled gap|Uniformity error reduction|Saudi territory · sampled|altitude|km shell/i);
 assert.doesNotMatch(enhanced,/Regional handovers · 10|regional-handovers\.png|Normal &amp; Uniform|ehAnalysisTitle|data-eh="user"/);
 assert.doesNotMatch(original,/id="userSelect"/);
 assert.match(enhanced,/data-eh="map"/);
 assert.doesNotMatch(enhanced,/timing\.html|Saudi ground tracks|next national beam|three-hour interval/i);
 assert.doesNotMatch(enhanced,/Scheduled regional beam|eh-service-window|eh-visible-now|eh-pass-controls|rf-reference|Show scheduled entry|Show gap filled/);
 for(const key of ['service-satellite','service-regions','ul-snr','dl-snr','toggle-map','saudi-map','legend']){
  assert.ok(enhanced.includes('data-eh="'+key+'"'));
 }
 assert.doesNotMatch(enhanced,/<table\b/i);
 assert.equal((enhanced.match(/class="eh-city-gauge"/g)||[]).length,5);
 assert.deepEqual([...enhanced.matchAll(/data-member="([^"]+)"/g)].map(m=>m[1]),
   manifest.regions.flatMap(r=>replay.groups.get(r.name).map(u=>u.id)));
 assert.equal((enhanced.match(/class="eh-link-reading"/g)||[]).length,2);
});

test('Both user panels include a Saudi map and no overflight jump',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 for(const markup of [read('index.html'),view.host.innerHTML]){
  assert.equal(markup.split('data-saudi-toggle').length,2);
  assert.match(markup,/data-saudi-toggle[^>]+aria-label="Show Saudi map"[^>]+aria-pressed="false"/);
  assert.doesNotMatch(markup,/data-eh="overflight"|Saudi overflight/i);
 }
});

test('Both live user maps expose their own expand control and dialog',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 for(const [markup,id] of [[read('index.html'),'userMapDialog'],[view.host.innerHTML,'enhancedUserMapDialog']]){
  assert.equal(markup.split('aria-label="Expand user map"').length,2);
  assert.ok(markup.includes('aria-controls="'+id+'"'));
  assert.match(markup,new RegExp('<dialog[^>]+id="'+id+'"'));
 }
});

test('User zoom keeps the pointer location fixed and returns to the complete map',()=>{
 const a=new UserMapZoom(),b=new UserMapZoom();
 const x=.25,y=-.125;
 a.zoom(2,x,y);
 assert.equal(a.scale*x+a.dx,x);
 assert.equal(a.scale*y+a.dy,y);
 a.move(.2,.15);
 const anchor=(x-a.dx)/a.scale;
 a.zoom(1.5,x,y);
 assert.ok(Math.abs(a.scale*anchor+a.dx-x)<1e-9);
 a.zoom(100);a.move(10,-10);
 assert.deepEqual([a.scale,a.dx,a.dy],[8,3.5,-3.5]);
 assert.deepEqual([b.scale,b.dx,b.dy],[1,0,0]);
 a.zoom(.01);
 assert.deepEqual(a,b);
 a.zoom(Math.SQRT2);a.zoom(Math.SQRT1_2);
 assert.deepEqual(a,b);
 a.zoom(5);a.move(.35,-.49);a.reset();
 assert.deepEqual(a,b);
});

test('A satellite pass leaves the selected city pinned at its projected location',()=>{
 for(const [width,height] of [[1175,503],[390,390],[448,190],[208,200]]){
  const scene=Object.create(GlobeScene.prototype);
  scene.el={clientWidth:width,clientHeight:height};scene.visible=()=>true;
  const world=(x,y)=>({clone:()=>({project:()=>({x,y,z:0})})});
  for(const x of [-.94,0,.94]){
   const label={style:{},offsetWidth:62,offsetHeight:24};
   scene.state={region:0};
   scene.regionLabels=[{index:0,marker:{position:world(x,0)},label,pin:{style:{}}}];
   let anchor;
   for(const dx of [-20,0,20])for(const distance of [-42,0,17,22,23,33,74]){
    const placed=[];
    scene.placeCities(placed);
    const satellite={style:{},classList:{contains:()=>true},offsetWidth:94,offsetHeight:24};
    scene.projectLabel(satellite,world(x+(x===0?2*dx/width:0),-2*distance/height),-30,placed);
    assert.equal(label.hidden,false);
    assert.equal(satellite.hidden,false);
    const [city,point,craft,sat]=placed;
    anchor??={...city};
    assert.deepEqual(city,anchor);
    assert.equal(city.top,height/2+7);
    for(const fixed of [city,point]){
     assert.ok(sat.bottom<fixed.top||fixed.bottom<sat.top||sat.right<fixed.left||fixed.right<sat.left);
    }
    assert.ok([sat,city].every(b=>b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=height));
   }
   scene.visible=()=>false;scene.placeCities([]);assert.ok(label.hidden);scene.visible=()=>true;
  }
 }
});

test('Canvas city labels stay anchored during an overhead pass',()=>{
 const scene=Object.create(SoftwareScene.prototype),points=[];
 scene.ctx={measureText:()=>({width:58}),beginPath(){},arc(){},fill(){},stroke(){},roundRect(){},
  fillText(text,x,y){if(text==='City')points.push([x,y])}};
 scene.w=400;scene.h=300;
 for(const dx of [-60,-8,0,20,60]){
  scene.hits=[{x:200+dx,y:169,kind:'sat'}];
  scene.labels=[{text:'Sat',x:200+dx,y:169,kind:'sat',priority:6},{text:'City',x:200,y:150,kind:'region',priority:8}];
  scene.drawLabels();
 }
 assert.deepEqual(points,Array(5).fill([200,168]));
});

test('Both replays offer one full-screen toggle and keep the overview control',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 const home=read('index.html'),enhanced=view.host.innerHTML;
 for(const markup of [home,enhanced]){
  assert.equal(markup.match(/<button[^>]+data-orbit-full/g)?.length,1);
  assert.match(markup,/aria-label="Saudi Arabia overview"/);
  assert.doesNotMatch(markup,/id="focus(?:Region|Sat)"/);
 }
 assert.doesNotMatch(read('main.js'),/['"]focus(?:Region|Sat)['"]/);
});

test('The site includes Presentation, keeps the three enhancement tabs and loads no notebooks',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 const original=read('index.html'),enhanced=view.host.innerHTML;
 assert.deepEqual([...original.matchAll(/<button id="(nav\w+)"/g)].map(m=>m[1]),['navDashboard','navEnhancement','navWhatIf','navPresentation']);
 assert.match(original,/id="presentationPage"[^>]*hidden/);
 assert.match(read('main.js'),/\.\/presentation\/index\.html/);
 assert.deepEqual([...enhanced.matchAll(/data-eh="(\w+)-tab"/g)].map(m=>m[1]),['simulation','phase','validation']);
 assert.doesNotMatch(original+enhanced,/originalNotebook|scenariosPage|eh-lab|Python Lab|lab\/workspace\.css|scenarios\.css/);
 assert.doesNotMatch(read('main.js')+read('enhancement-dashboard.js'),/python-workspace\.js|scenarios\.js|lab\/workspace\.js|new EnhancementLab|new Scenarios/);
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

test('Original and Enhancement share an epoch and both endpoints of the replay',()=>{
 const {view,frames}=panel();assert.equal(manifest.epoch,original.epoch);
 assert.equal(sim.replayDuration,duration);assert.equal(sim.meta.times.at(-1),duration);
 Object.assign(view.state,{time:duration,sat:14});view.update();
 assert.equal(view.$('time').textContent,'01:40:00');
 for(const {snapshot} of frames){
  assert.equal(snapshot.time_s,duration);assert.equal(snapshot.satellites.length,15);
  for(const [i,sat] of snapshot.satellites.entries()){
   const recorded=sim.vec('pos_ecef',sim.idx(duration),i);
   assert.ok(sat.xyz_km.every((v,j)=>Math.abs(v-recorded[j])<.001));
  }
 }
 const end=new OrbitPlayback(sim).at(duration+86400);assert.equal(end.time_s,duration);
 assert.ok(end.positions[14].every((v,j)=>Math.abs(v-replay.statesAt(duration)[14].position[j])<.001));
});

test('Every city counts the selected satellite’s own assignments and successful two-way links',()=>{
 const {view}=panel(),badr=manifest.satellites.find(s=>s.name==='Badr').index;
 const times=[0,duration,...manifest.service.Dammam.filter(e=>e.satellite===badr&&e.start>=0&&e.start<duration).map(e=>e.start)];
 let served=false,servedElsewhere=false;
 for(const t of times){
  view.state.time=t;view.state.sat=badr;view.update();
  assert.equal(view.$('service-satellite').textContent,'Badr');
  for(const {name} of manifest.regions){
   const {users}=replay.snapshot(t,name,badr),assigned=users.filter(u=>u.assigned===badr);
   const connected=assigned.filter(u=>u.assignedRadio?.ul.pass&&u.assignedRadio?.dl.pass&&u.packets.exchanges>0);
   const others=users.filter(u=>u.assigned!==badr&&u.packets.connected);
   const marks=users.map(user=>view.$('mark-'+user.id).dataset.link);
   assert.equal(marks.filter(s=>['strong','partial','beam'].includes(s)).length,assigned.length);
   assert.equal(marks.filter(s=>s==='strong'||s==='partial').length,connected.length);
   assert.equal(marks.filter(s=>s==='other').length,others.length);
   assert.equal(+view.$('count-'+name).textContent,connected.length+others.length);
   for(const user of connected)assert.equal(view.$('mark-'+user.id).dataset.link,user.packets.strong?'strong':'partial');
   for(const user of others)assert.equal(view.$('mark-'+user.id).dataset.link,'other');
   served||=connected.length>0;servedElsewhere||=others.length>0;
  }
 }
 assert.ok(served&&servedElsewhere);
 view.pause=()=>{};view.selectSatellite(badr);view.selectRegion('Dammam');
 assert.equal(view.state.sat,badr);assert.equal(view.$('service-satellite').textContent,'Badr');
});
test('The city header, active key and paired SNR readings follow the selected satellite',()=>{
 const {view}=panel();
 const id=name=>manifest.satellites.findIndex(s=>s.name===name);
 Object.assign(view.state,{sat:id('Barq'),user:null,time:0});
 view.update();
 assert.equal(view.$('service-count').textContent,'25 of 100 users');
 assert.equal(view.$('via-Jeddah').textContent,'via Barq');
 assert.equal(view.$('via-Madinah').textContent,'via others');
 assert.equal(view.$('count-Madinah').textContent,15);
 assert.equal(view.$('key-partial').textContent,'Partial via Barq');
 for(const key of ['strong','partial','other','beam','idle']){
  assert.equal(view.$('key-'+key).hidden,!['partial','other'].includes(key));
 }
 assert.equal(view.$('ul-value').textContent,'11.64');
 assert.equal(view.$('dl-value').textContent,'9.13');
 assert.equal(view.$('ul-freq').textContent,'1.995 GHz');
 assert.equal(view.$('dl-freq').textContent,'2.185 GHz');
 view.state.sat=0;view.update();
 for(const key of ['ul','dl']){
  assert.equal(view.$(key+'-value').textContent,'—');
  assert.equal(view.$(key+'-unit').hidden,true);
 }
});
test('Hilal serves Riyadh individually at the 553 s handover',()=>{
 const {view}=panel(),hilal=manifest.satellites.find(s=>s.name==='Hilal').index;
 view.state.sat=hilal;view.state.time=553;view.update();
 assert.equal(+view.$('count-Riyadh').textContent,29);
 assert.equal(view.$('key-beam').hidden,false);
 const riyadh=replay.snapshot(553,'Riyadh',hilal);
 assert.ok(riyadh.users.every(u=>u.assigned===hilal && u.assignedRadio.connected));
 assert.deepEqual(new Set(riyadh.users.map(u=>u.packets.exchanges)),new Set([0,1]));
 const missing=riyadh.users.find(u=>!u.packets.connected);
 assert.equal(view.$('mark-'+missing.id).dataset.link,'beam');
 const next=replay.snapshot(554,'Riyadh',hilal);
 assert.equal(next.serving,riyadh.serving);assert.equal(next.counts.connected,30);
 view.state.time=554;view.update();
 assert.equal(+view.$('count-Riyadh').textContent,30);
 assert.equal(view.$('mark-'+missing.id).dataset.link,'partial');
 assert.deepEqual(replay.snapshot(553,'Riyadh',hilal).users.map(u=>u.packets),riyadh.users.map(u=>u.packets));
});

test('Simulation omits the comparison panel while Phase II retains the 6000-sample results',()=>{
 const {view}=panel();view.bind=()=>{};view.build();
 assert.doesNotMatch(view.host.innerHTML,/eh-comparison|100-minute comparison/);
 assert.match(view.host.innerHTML,/data-eh="validation-tab"/);
 const {Abha,Riyadh}=comparison.regions;
 assert.equal(Abha.original.least_connected_s,0);
 assert.equal(Abha.original.longest_outage_s,duration);
 assert.equal(Abha.enhancement.least_connected_s,duration);
 assert.equal(Abha.enhancement.longest_outage_s,0);
 assert.equal(Riyadh.enhancement.least_connected_s,duration-1);
 assert.equal(Riyadh.enhancement.longest_outage_s,1);
 assert.equal(comparison.users,100);assert.equal(comparison.enhancement.longest_outage_s,1);
 assert.equal(original.radio.phy_rate_bps,200000);
 assert.equal(replay.radio.phy_rate_bps,25000);
 assert.equal(comparison.duration_s,duration);
 execFileSync(process.execPath,[fileURLToPath(new URL('../tools/verify_packet_service.mjs',import.meta.url))]);
});
test('Region view aggregates eligible satellites and keeps individual inspection on the map',()=>{
 const {view,frames}=panel();
 view.pause=()=>{};view.selectRegion('Madinah');
 assert.equal(view.state.user,null);
 assert.match(view.$('visible').textContent,/Madinah/);
 assert.equal(view.$('user-readout').hidden,true);
 assert.match(view.$('selected-status').textContent,/of 15 users in beam/);
 assert.ok(frames[0].state.highlightSatellites.length>0);
 view.selectUser('U056');assert.equal(view.$('user-readout').hidden,false);
 assert.match(view.$('user-heading').textContent,/U056/);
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
 const {view}=panel();
 let chosen;
 for(let t=0;t<=duration;t+=20){
  const snap=replay.snapshot(t,'Madinah',0),u=snap.users[0];
  if(u.visible && u.assigned!==u.best_satellite_index){chosen={t,u};break}
 }
 assert.ok(chosen);
 view.state.time=chosen.t;view.selectBestOnNextUpdate=true;view.update();
 assert.equal(view.state.sat,chosen.u.best_satellite_index);
 assert.deepEqual(view.snapshot.geometric_links.map(l=>l.satellite_index),[chosen.u.assigned]);
 assert.equal(view.snapshot.geometric_links[0].user_id,'U056');
});

test('Manual inspection preserves the selection while all recorded tracks remain visible',()=>{
 const {view,frames}=panel();view.pause=()=>{view.state.play=false};view.selectBestOnNextUpdate=true;
 view.update();const positions=frames[0].snapshot.satellites.map(s=>s.xyz_km);
 view.selectSatellite(0);view.selectUser('U057');assert.equal(view.state.sat,0);assert.equal(view.$('service-satellite').textContent,'Suhail');
 view.selectSatellite(0);view.state.time=16;view.update();
 assert.equal(view.state.sat,0);assert.match(view.$('selected-status').textContent,/Outside beam/);
 for(const {snapshot,state} of frames.filter(f=>f.kind==='scene')){
  assert.equal(state.showOrbits,true);assert.equal(snapshot.satellites.length,15);
  if(snapshot.time_s===0)assert.deepEqual(snapshot.satellites.map(s=>s.xyz_km),positions);
 }
 assert.deepEqual(view.snapshot.geometric_links.map(l=>l.satellite_index),[view.snapshot.users[1].assigned]);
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
 const entry=manifest.service.Madinah.find(e=>e.start>0 && e.basis==='two_way' && e.satellite>=10);
 view.state.time=entry.start;view.update();
 assert.equal(view.snapshot.serving,entry.satellite);
 assert.equal(view.snapshot.entry.start,entry.start);
 assert.equal(serviceAt(manifest,'Madinah',entry.start).satellite,entry.satellite);
 assert.equal(serviceAt(manifest,'Madinah',-86400),null);
});
