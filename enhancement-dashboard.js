import {BeamReplay, saudiClock} from './enhancement-replay.js';
import {createScene} from './scene.js?v=regional-handover-1';
import {createScope} from './scope.js';
import {chart,saveText} from './probability-plots.js';
import {makeSceneSimulation,dailyDistribution,localThreePasses,aggregateThreeHourBins} from './enhancement-model.js?v=regional-handover-1';

const GREEN='#75E4AE',BLUE='#74ACFF',YELLOW='#E8CA65',RED='#FF7288',MUTED='#8394AF';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,d=1)=>Number.isFinite(Number(value))?Number(value).toLocaleString('en',{maximumFractionDigits:d}):'—';
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const csv=rows=>{if(!rows.length)return '';const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))],cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';return [keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n'};

/** Separate geometric experiment. It never changes Mission Control. */
export class EnhancementDashboard{
 constructor(host,{onError=()=>{}}={}){
  this.host=host;this.onError=onError;this.visible=false;this.sequence=0;this.selectBestOnNextUpdate=true;
  this.state={day:1,region:'Madinah',user:null,sat:0,time:0,speed:100,play:false};
  this.host.classList.add('enhancement-page');this.last=performance.now();
 }
 $(name){return this.host.querySelector('[data-eh="'+name+'"]')}
 async init(){
  this.host.innerHTML='<div class="eh-loading" role="status"><span class="eh-loading-dot"></span>Loading Enhancement FALAK…</div>';
  try{
   this.data=await BeamReplay.load();this.manifest=this.data.manifest;this.build();await this.loadWindow();
  }catch(error){this.dispose();throw error}
  return this;
 }
 build(){
  this.host.innerHTML=`
   <header class="mission-heading"><div><span class="enhancement-star" aria-hidden="true">★</span><h1>Enhancement FALAK<span class="heading-dot">.</span></h1>
     <dl class="fleet-totals" aria-label="Enhanced constellation"><div><dd>${this.manifest.satellites.length}</dd><dt>satellites</dt></div><div><dd>5</dd><dt>regions</dt></div><div><dd>100</dd><dt>users</dt></div></dl></div>
     <button class="mission-action" data-eh="analysis">Normal &amp; Uniform</button></header>
   <div class="eh-filterbar" aria-label="Enhancement selection">
    <label>Region<select data-eh="region" aria-label="Enhancement region"></select></label>
    <label>User<select data-eh="user" aria-label="Enhancement user"></select></label>
    <label>Jump to<select data-eh="period" aria-label="Jump to three-hour interval">${Array.from({length:8},(_,i)=>`<option value="${i}">${String(i*3).padStart(2,'0')}:00–${String(i*3+3).padStart(2,'0')}:00</option>`).join('')}</select></label>

   </div>
   <div class="eh-workspace">
    <section class="eh-globe-card"><div class="eh-globe-top"><div><span class="eh-eyebrow">TWO ORBITAL PLANES</span><h2>Regional coverage</h2></div><button data-eh="home" title="Saudi Arabia overview">${icon('globe')} Overview</button></div><div id="enhancementEarth" class="eh-earth" aria-label="Enhanced constellation from recorded trajectories"></div><div class="eh-scene-caption"><span data-eh="visible">—</span><small data-eh="path-caption" title="Drag to rotate · Scroll to zoom">Recorded paths · 3 h</small></div><div class="handover-status" aria-live="off"><span>Serving beam</span><strong data-eh="serving">—</strong><small data-eh="takeover"></small></div><div class="eh-visible-now"><span data-eh="visible-label">Visible now</span><div data-eh="candidates" aria-label="Satellites visible to the selected user"></div></div><div class="eh-satellites" data-eh="legend" aria-label="Enhanced satellites"></div><div class="eh-stage-loading" data-eh="loading" role="status">Loading recorded trajectories…</div></section>
    <aside class="eh-sidebar">
     <section class="eh-user-card"><div class="eh-card-heading"><h2>Users</h2><span data-eh="regional-count">—</span></div><div data-eh="map" class="eh-user-map" aria-label="Regional geometric user coverage"></div><div class="eh-map-key"><span><i style="background:${GREEN}"></i><b data-eh="covered-now">—</b> Covered</span><span><i style="background:${RED}"></i><b data-eh="uncovered-now">—</b> No access</span></div><p class="eh-user-readout" data-eh="user-readout">—</p></section>
     <section class="eh-craft-card"><div class="eh-craft-access"><span data-eh="selected-status">—</span><button data-eh="best" title="Inspect the eligible satellite with the highest elevation">Best eligible</button></div><div class="eh-craft-picker"><button data-eh="previous" aria-label="Previous enhanced satellite">‹</button><select data-eh="satellite" aria-label="Enhanced satellite"></select><button data-eh="next" aria-label="Next enhanced satellite">›</button></div><div id="enhancementScope" class="eh-craft-scope" aria-label="Selected enhanced satellite model"></div><div class="eh-facts"><div><span>Orbital speed</span><strong data-eh="velocity">—</strong></div><div><span>Inclination</span><strong data-eh="inclination">—</strong></div><div><span>Elevation¹</span><strong data-eh="elevation">—</strong></div></div><div class="eh-position" data-eh="position">—</div><small class="eh-footnote">¹ Angle above the selected user’s horizon</small></section>
    </aside>
   </div>
   <div class="eh-playback" aria-label="Enhancement playback"><button data-eh="reset" title="Reset day">${icon('reset')}</button><button data-eh="play" class="eh-play" aria-label="Play enhancement">${icon('play')}<span>Play</span></button><output data-eh="time">00:00:00</output><input data-eh="timeline" aria-label="Enhancement time" type="range" min="0" max="86398" step="2" value="0"><small data-eh="end">23:59:58</small><select data-eh="speed" aria-label="Enhancement speed">${[25,50,100,200,400].map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}×</option>`).join('')}</select></div>
   <details class="handover-study" open><summary>Regional handovers · 10 and 15 satellites</summary>
     <p>Original Control uses the historical ten-satellite constellation. The comparison below keeps the first ten spacecraft in the two-plane design and adds Badr, Hilal, Najm, Saqr and Sama.</p>
     <p>Fleet sizing used 1 − 0.85ⁿ with independent visibility. The joint visibility distribution supports an 8 + 7 split across two planes. Each satellite can point up to five regional beams. Each region checks for a visible successor every two seconds after the outgoing pass reaches μ + σ.</p>
     <a href="./assets/regional-handovers.png" target="_blank" rel="noopener"><img src="./assets/regional-handovers.png" loading="lazy" alt="Geometric coverage in all five regions with ten and fifteen satellites. Orange labels mark the service entry of each added satellite."></a>
     <p>Shading marks times when only the added satellites could cover users. Times on the plot and in the service schedule use the Saudi simulation clock. Coverage assumes sufficient signal.</p>
     <button class="mission-action" data-eh="schedule-download">Download handover schedule</button></details>
   <footer class="eh-source"><span data-eh="source-day"></span><span>Playback time since mission start</span></footer>
   <dialog class="eh-dialog" data-eh="dialog" aria-labelledby="ehAnalysisTitle"><div class="eh-dialog-header"><div><span class="eh-eyebrow">ACCESS-TIME DISTRIBUTIONS</span><h2 id="ehAnalysisTitle">Normal & Uniform</h2><p data-eh="analysis-context"></p></div><button data-eh="close" aria-label="Close enhancement analysis">${icon('close')}</button></div><div class="eh-analysis-toolbar"><span>Probability density · RF not evaluated</span><button data-eh="export-json">JSON</button><button data-eh="export-csv">CSV</button></div><div class="eh-chart-grid">
    <section class="eh-chart-card"><div><h3>Daily PDF</h3><span>Normal mixture & Uniform</span></div><div data-eh="pdf"></div></section>
    <section class="eh-chart-card"><div><h3>Daily CDF</h3><span>Cumulative access-time probability</span></div><div data-eh="cdf"></div></section>
    <section class="eh-chart-card"><div><h3>Three pass windows</h3><span data-eh="local-window"></span></div><div data-eh="three"></div></section>
    <section class="eh-chart-card"><div><h3>Three-hour probability mass</h3><span>Uniform reference: 1/8 per window</span></div><div data-eh="bins"></div></section>
   </div><div class="eh-moments" data-eh="moments"></div><details class="eh-details"><summary>Pass parameters</summary><div data-eh="passes"></div></details><details class="eh-details"><summary>Model &amp; data</summary><p>Passes include samples above 10° inside a regional beam. A duration-weighted Gaussian models each user’s eligible pass, with μ at its midpoint and σ equal to its duration divided by √12. The daily density is conditioned on 0–24 h. Handovers separately use the time moments weighted by the fraction of users covered in each region. These calculations describe geometric access.</p></details></dialog>`;
  const regions=this.regionNames();
  if(!regions.includes(this.state.region))this.state.region=regions[0];
  this.$('region').innerHTML=regions.map(name=>`<option>${esc(name)}</option>`).join('');this.$('region').value=this.state.region;
  this.$('satellite').innerHTML=this.manifest.satellites.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  this.fillUsers();this.bind();
 }
 regionNames(){return this.manifest.regions.map(r=>typeof r==='string'?r:r.name)}
 fillUsers(){const users=this.manifest.users.filter(u=>u.region===this.state.region);if(!users.some(u=>u.id===this.state.user))this.state.user=users[0]?.id;this.$('user').innerHTML=users.map(u=>`<option value="${esc(u.id)}">${esc(u.id)}</option>`).join('');this.$('user').value=this.state.user}
 bind(){
  this.$('region').onchange=e=>this.selectRegion(e.target.value);
  this.$('user').onchange=e=>this.selectUser(e.target.value);
  this.$('period').onchange=e=>{const start=+e.target.value*10800;this.pause();this.state.time=start;this.selectBestOnNextUpdate=true;this.update()};
  this.$('satellite').onchange=e=>this.selectSatellite(+e.target.value);
  this.$('previous').onclick=()=>this.selectSatellite(this.state.sat-1);this.$('next').onclick=()=>this.selectSatellite(this.state.sat+1);
  this.$('best').onclick=()=>{this.pause();this.selectBestOnNextUpdate=true;this.update()};
  this.$('home').onclick=()=>this.scene?.home();this.$('reset').onclick=()=>{this.pause();this.state.time=0;this.update()};
  this.$('play').onclick=()=>{if(!this.sim)return;if(this.state.time>=this.sim.replayDuration)this.state.time=0;this.frame=null;this.state.play=!this.state.play;this.last=performance.now();this.playback();if(this.state.play)this.startAnimation()};
  this.$('timeline').oninput=e=>{const time=+e.target.value;this.pause();this.state.time=time;this.update()};this.$('speed').onchange=e=>{this.state.speed=+e.target.value;this.last=performance.now()};
  this.$('schedule-download').onclick=()=>{
   const rows=Object.entries(this.manifest.service).flatMap(([region,entries])=>entries.map(e=>({
    region,satellite:this.manifest.satellites[e.satellite]?.name??'Gap',added:this.manifest.satellites[e.satellite]?.added??false,
    rise_ksa:saudiClock(this.manifest,e.rise),entry_ksa:saudiClock(this.manifest,e.start),end_ksa:saudiClock(this.manifest,e.end),
    start_s:e.start,end_s:e.end,previous_mu_plus_sigma_ksa:saudiClock(this.manifest,e.previous_trigger)
   })));
   saveText('FALAK_regional_handovers.csv',csv(rows),'text/csv;charset=utf-8');
  };
  this.$('analysis').onclick=()=>{this.pause();this.renderAnalysis();this.$('dialog').showModal()};this.$('close').onclick=()=>this.$('dialog').close();
  this.$('dialog').onclick=e=>{if(e.target===this.$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}};
  this.$('export-json').onclick=()=>this.export('json');this.$('export-csv').onclick=()=>this.export('csv');
 }
 async loadWindow(){
  this.pause();const sequence=++this.sequence;this.loading=true;this.$('loading').hidden=false;this.$('loading').textContent='Loading recorded trajectories…';this.controlsDisabled(true);
  try{
   const data=await this.data.loadDay(this.state.day);if(sequence!==this.sequence)return;
   this.dayData=data;this.sim=makeSceneSimulation(this.manifest,data,null);this.state.time=0;this.selectBestOnNextUpdate=true;
   this.scene?.dispose();this.scope?.dispose();this.scene=null;this.scope=null;
   const handlers={sat:i=>this.selectSatellite(i),region:i=>this.selectRegion(this.sim.meta.regions[i].name),user:id=>this.selectUser(id)};
   const [scene,scope]=await Promise.all([createScene('enhancementEarth',this.sim.meta,handlers,this.sim),createScope('enhancementScope',this.sim.meta,this.sim)]);
   if(sequence!==this.sequence){scene.dispose();scope.dispose();return}
   this.scene=scene;this.scope=scope;this.$('timeline').max=this.sim.replayDuration;this.$('end').textContent=clock(this.sim.replayDuration);
   this.$('source-day').textContent=`00:00:00 – ${clock(this.sim.replayDuration)}`;
   this.loading=false;this.$('loading').hidden=true;this.controlsDisabled(false);this.update();this.resize();
  }catch(error){if(sequence===this.sequence){this.loading=true;this.controlsDisabled(true)}throw error}
 }
 controlsDisabled(disabled){for(const element of this.host.querySelectorAll('select,button,input'))element.disabled=disabled}
 selectSatellite(index){if(!this.sim)return;this.pause();this.selectBestOnNextUpdate=false;this.state.sat=(index+this.manifest.satellites.length)%this.manifest.satellites.length;this.$('satellite').value=this.state.sat;this.update()}
 selectRegion(name){this.pause();this.state.region=name;this.$('region').value=name;this.fillUsers();this.selectBestOnNextUpdate=true;this.update()}
 selectUser(id){this.pause();this.state.user=id;this.$('user').value=id;this.selectBestOnNextUpdate=true;this.update()}
 update(){
  if(this.loading||!this.sim||!this.dayData||!this.scene)return;
  const within=this.state.time;
  let snapshot=this.data.snapshot(within,this.state.region,this.state.sat),u=snapshot.users.find(v=>v.id===this.state.user);
  if(this.selectBestOnNextUpdate){
   this.selectBestOnNextUpdate=false;
   if(u?.best_satellite_index>=0){this.state.sat=u.best_satellite_index;this.$('satellite').value=this.state.sat;snapshot=this.data.snapshot(within,this.state.region,this.state.sat);u=snapshot.users.find(v=>v.id===this.state.user)}
  }
  snapshot.geometric_links=this.data.links(snapshot,u);this.snapshot=snapshot;
  const state={sat:this.state.sat,region:this.sim.meta.regions.findIndex(r=>r.name===this.state.region),user:this.state.user,page:'enhancement',showOrbits:true,showLinks:false,highlightSatellites:u?.visible_satellites||[]};
  this.scene.update({...snapshot,time_s:this.state.time},null,state);this.scope.update({...snapshot,time_s:this.state.time},state);
  const s=snapshot.satellites[this.state.sat];
  this.$('velocity').textContent=number(s.velocity_km_s,3)+' km/s';this.$('inclination').textContent=number(s.inclination_deg,1)+'°';
  this.$('elevation').textContent=number(u?.selected_satellite_elevation_deg,1)+'°';
  const inView=Boolean(u?.selected_satellite_visible);this.$('selected-status').textContent=inView?'Beam eligible · '+this.state.user:'Outside beam · '+this.state.user;this.$('selected-status').style.color=inView?GREEN:RED;this.$('best').disabled=!u?.visible_satellites.length;
  this.$('position').textContent=`${number(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${number(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
  this.$('visible').textContent=`${this.state.region} · ${snapshot.satellites.filter(v=>v.access_users>0).length} satellites with beam access`;
  this.$('regional-count').textContent=`${snapshot.users.length} users`;this.$('covered-now').textContent=snapshot.counts.covered;this.$('uncovered-now').textContent=snapshot.counts.uncovered;
  this.$('user-readout').textContent=u?`${u.id} · ${u.visible_satellites.length} eligible ${u.visible_satellites.length===1?'satellite':'satellites'} · ${u.visible?'inside serving beam':'outside serving beam'}`:'—';
  const serving=snapshot.satellites[snapshot.serving];
  this.$('serving').textContent=serving?serving.name+(serving.added?' · added':''):'No regional beam';
  this.$('takeover').textContent=serving?'Visible '+saudiClock(this.manifest,snapshot.entry.rise)+' · Took over '+saudiClock(this.manifest,snapshot.entry.start)+' KSA':'';
  this.renderCandidates(u,snapshot);
  this.$('satellite').style.color=s.orbit_color||s.color||BLUE;
  this.$('legend').innerHTML=this.sim.meta.satellites.map((v,i)=>`<button data-satellite="${i}" aria-pressed="${i===this.state.sat}" style="--eh-orbit:${v.orbit_color||v.color||BLUE}"><i></i>${esc(v.name)}${v.added?' <span class="added-sat">+</span>':''}</button>`).join('');
  for(const button of this.$('legend').querySelectorAll('button'))button.onclick=()=>this.selectSatellite(+button.dataset.satellite);
  this.drawUsers(snapshot.users);this.playback();
 }
 renderCandidates(user,snapshot){
  this.$('visible-label').textContent=`Beam eligible · ${this.state.user}`;
  const visible=(user?.visible_satellites||[]).map(index=>({sat:snapshot.satellites[index],elevation:user.elevations_deg[index]})).sort((a,b)=>b.elevation-a.elevation);
  this.$('candidates').innerHTML=visible.length?visible.map(({sat,elevation})=>`<button data-visible-satellite="${sat.index}" aria-pressed="${sat.index===this.state.sat}" title="Inspect ${esc(sat.name)} · geometric elevation ${number(elevation,1)}°" style="--eh-orbit:${sat.orbit_color||sat.color||BLUE}"><i></i><strong>${esc(sat.name)}</strong><span>${number(elevation,1)}°</span></button>`).join(''):'<small>No eligible satellite</small>';
  for(const button of this.$('candidates').querySelectorAll('button'))button.onclick=()=>this.selectSatellite(+button.dataset.visibleSatellite);
 }
 drawUsers(users){
  const lat=mean(users.map(u=>u.lat)),lon=mean(users.map(u=>u.lon)),points=users.map(u=>({...u,x:(u.lon-lon)*111.195*Math.cos(lat*Math.PI/180),y:(u.lat-lat)*111.195}));
  const maxX=Math.max(...points.map(u=>Math.abs(u.x)),.1),maxY=Math.max(...points.map(u=>Math.abs(u.y)),.1),scale=Math.min(134/maxX,57/maxY),cx=180,cy=95;
  let svg='<svg viewBox="0 0 360 190" role="group" aria-label="'+esc(this.state.region)+' users; green means geometric access">';
  for(let i=0;i<5;i++)svg+=`<path d="M${44+i*68} 28V159 M44 ${28+i*32.75}H316" stroke="#8298aa15" fill="none"/>`;
  svg+='<text x="330" y="25" fill="#8394AF" font-size="10">N ↑</text>';
  for(const u of points){const x=cx+u.x*scale,y=cy-u.y*scale,color=u.visible?GREEN:RED,selected=u.id===this.state.user;svg+=`<g data-user="${esc(u.id)}" role="button" tabindex="0" aria-label="${esc(u.id)}, ${u.visible?'covered':'no geometric access'}" transform="translate(${x},${y})" class="eh-person">${selected?`<circle r="13" fill="${BLUE}20" stroke="${BLUE}" stroke-width="1.3"/>`:''}<circle cy="-7" r="2.3" fill="${color}"/><path d="M0-3V5M-4 1L0-3 4 1M-3 10L0 5 3 10" stroke="${color}" stroke-width="1.7" stroke-linecap="round" fill="none"/><title>${esc(u.id)} · ${u.visible_satellites.length} eligible satellites</title></g>`}
  const km=scale>50?1:2;svg+=`<path d="M23 165V169H${23+km*scale}V165" stroke="#8394AF" fill="none"/><text x="23" y="183" fill="#8394AF" font-size="9">${km} km</text></svg>`;
  this.$('map').innerHTML=svg;
  for(const node of this.$('map').querySelectorAll('[data-user]')){const select=()=>this.selectUser(node.dataset.user);node.onclick=select;node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}}}
 }
 playback(){
  const button=this.$('play');if(!button)return;
  // Keep the pointer target intact between mousedown and mouseup during replay.
  if(this.playButtonNode!==button||this.renderedPlayState!==this.state.play){
   button.innerHTML=(this.state.play?'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14m8-14v14" fill="none" stroke="currentColor" stroke-width="3"/></svg>':icon('play'))+`<span>${this.state.play?'Pause':'Play'}</span>`;
   button.setAttribute('aria-label',this.state.play?'Pause enhancement':'Play enhancement');
   this.playButtonNode=button;this.renderedPlayState=this.state.play;
  }
  this.$('timeline').value=this.state.time;this.$('time').textContent=clock(this.state.time);
  const period=String(Math.floor(this.state.time/10800));if(this.$('period').value!==period)this.$('period').value=period;
 }
 pause(){this.state.play=false;cancelAnimationFrame(this.raf);this.raf=null;this.playback()}
 startAnimation(){
  if(this.raf)return;const tick=now=>{this.raf=null;if(!this.visible||!this.state.play||!this.sim)return;const dt=document.hidden?0:Math.max(0,Math.min(.25,(now-this.last)/1000));this.last=now;
   this.state.time=Math.min(this.sim.replayDuration,this.state.time+dt*this.state.speed);const frame=Math.floor(this.state.time/this.manifest.decision_step_s);
   if(frame!==this.frame){this.frame=frame;this.update()}else if(now-(this.lastDraw||0)>65){this.scene.animate({time_s:this.state.time});this.lastDraw=now;this.playback()}
   if(this.state.time>=this.sim.replayDuration)this.pause();else this.raf=requestAnimationFrame(tick);
  };this.last=performance.now();this.raf=requestAnimationFrame(tick);
 }
 renderAnalysis(){
  const record=this.data.userDistribution(this.state.user);if(!record)throw Error('No analysis for the selected user');this.analysisRecord=record;
  this.$('analysis-context').textContent=`${this.state.region} · ${this.state.user} · 24 h · ${this.manifest.frames_per_day.toLocaleString('en')} samples`;
  const times=Array.from({length:721},(_,i)=>i/30),series=[],cdf=[];
  for(const [key,name,color] of [['before','10 in matched layout',BLUE],['candidate','15 in matched layout',GREEN]]){const d=dailyDistribution(record[key].components,times);series.push({x:d.times,y:d.pdf,name,color});cdf.push({x:d.times,y:d.cdf,name,color})}
  series.push({x:[0,24],y:[1/24,1/24],name:'Uniform U(0,24)',color:YELLOW,dash:true});cdf.push({x:[0,24],y:[0,1],name:'Uniform CDF',color:YELLOW,dash:true});
  chart(this.$('pdf'),{series,xLabel:'Time within day (h)',yLabel:'Density (1/h)',xRange:[0,24],xTicks:[0,6,12,18,24],height:280,width:660,title:'Daily access-time PDF'});
  chart(this.$('cdf'),{series:cdf,xLabel:'Time within day (h)',yLabel:'F(t)',xRange:[0,24],yRange:[0,1.02],xTicks:[0,6,12,18,24],height:280,width:660,title:'Daily access-time CDF'});
  const local=localThreePasses(record.candidate.components,(this.sim.periodStartSeconds+this.state.time)/3600),localSeries=local.components.map((c,i)=>({x:local.times,y:c.pdf,name:this.manifest.satellites[Number(c.satellite)-1]?.name||'SAT '+c.satellite,color:this.manifest.satellites[Number(c.satellite)-1]?.color||BLUE,dash:i>0}));
  localSeries.push({x:local.times,y:local.pdf,name:'Mixture',color:GREEN},{x:[local.start_h,local.end_h],y:[local.uniform_pdf,local.uniform_pdf],name:'Uniform',color:YELLOW,dash:true});
  this.$('local-window').textContent=`${number(local.start_h,2)}–${number(local.end_h,2)} h · three distinct satellites`;
  chart(this.$('three'),{series:localSeries,xLabel:'Time within day (h)',yLabel:'Conditional density (1/h)',xRange:[local.start_h,local.end_h],height:280,width:660,title:'Three actual geometric pass windows'});
  const bins=aggregateThreeHourBins(record.candidate.bins),ref=aggregateThreeHourBins(record.before.bins);
  chart(this.$('bins'),{series:[{x:ref.map(v=>(v.start_h+v.end_h)/2-.4),y:ref.map(v=>v.normal_mass),mode:'bar',width:.7,color:BLUE,name:'10 in matched layout'},{x:bins.map(v=>(v.start_h+v.end_h)/2+.4),y:bins.map(v=>v.normal_mass),mode:'bar',width:.7,color:GREEN,name:'15 in matched layout'}],xLabel:'Time within day (h)',yLabel:'Probability mass',xRange:[0,24],xTicks:[0,3,6,9,12,15,18,21,24],height:280,width:660,reference:{axis:'y',value:1/8,label:'1/8'},title:'Normal mixture mass in each three-hour window'});
  const daily=record.candidate.daily||{};this.$('moments').innerHTML=`<div><span>Mean</span><strong>${number(daily.normal_mean_h,2)} h</strong><small>Uniform: 12 h</small></div><div><span>Variance</span><strong>${number(daily.normal_variance_h2,2)} h²</strong><small>Uniform: 48 h²</small></div><div><span>3 h uniformity error</span><strong>${number(daily.normal_uniform_tv_3h,4)}</strong><small>0 means equal bin mass</small></div><div><span>Sampled geometric coverage</span><strong>${number(100*daily.geometric_availability,3)}%</strong><small>Selected user · selected day</small></div>`;
  this.$('passes').innerHTML=this.table(['Satellite','Pass start (h)','Pass end (h)','μ (h)','σ (h)'],local.components.map(c=>[this.manifest.satellites[Number(c.satellite)-1]?.name||c.satellite,...['access_start_h','access_end_h','mu_h','sigma_h'].map(k=>number(c[k],4))]));

 }
 table(headers,rows){return `<div class="eh-table-wrap"><table><thead><tr>${headers.map(v=>`<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
 export(type){const record=this.data.userDistribution(this.state.user),name=`FALAK_Enhancement_${this.state.user}_Day${this.state.day}`;if(type==='json')saveText(name+'.json',JSON.stringify({model:'SGP4 regional beam access; RF not evaluated',day:this.state.day,user:this.state.user,region:this.state.region,reference:'First ten in the matched two-plane layout',...record},null,2));else saveText(name+'.csv',csv(['before','candidate'].flatMap(design=>record[design].bins.map(row=>({design,user_id:this.state.user,day:this.state.day,...row})))),'text/csv;charset=utf-8')}
 fail(error,initial=false){this.onError(error);if(initial){this.scene?.dispose();this.scope?.dispose();this.host.innerHTML=`<div class="eh-loading" role="alert"><p>${esc(error.message||error)}</p><button class="eh-primary" data-eh="retry">Retry loading</button></div>`;this.$('retry').onclick=()=>this.init()}else{this.pause();this.loading=true;this.controlsDisabled(true);this.$('loading').hidden=false;this.$('loading').innerHTML=`<p>${esc(error.message||error)}</p><button data-eh="retry">Retry</button>`;this.$('retry').onclick=()=>this.loadWindow().catch(e=>this.fail(e))}}
 show(){this.visible=true;this.host.hidden=false;requestAnimationFrame(()=>this.resize())}
 hide(){this.visible=false;this.pause();this.$('dialog')?.close();this.host.hidden=true}
 resize(){this.scene?.resize();this.scope?.resize()}
 dispose(){this.sequence++;this.pause();this.scene?.dispose();this.scope?.dispose();this.host.replaceChildren()}
}
