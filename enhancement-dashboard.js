import {createScene} from './scene.js?v=enhancement-saudi-20261207';
import {createScope} from './scope.js';
import {chart,saveText} from './probability-plots.js';
import {EnhancementData,makeSceneSimulation,geometricSnapshot,geometricAccessLinks,dailyDistribution,localThreePasses,aggregateThreeHourBins} from './enhancement-model.js?v=enhancement-saudi-20261207';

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
  this.state={day:1,period:0,region:'Madinah',user:null,sat:0,time:0,speed:100,play:false};
  this.host.classList.add('enhancement-page');this.last=performance.now();
 }
 $(name){return this.host.querySelector('[data-eh="'+name+'"]')}
 async init(){
  this.host.innerHTML='<div class="eh-loading" role="status"><span class="eh-loading-dot"></span>Loading Enhancement FALAK…</div>';
  try{
   this.data=await EnhancementData.load();this.manifest=this.data.manifest;this.build();await this.loadWindow();
  }catch(error){this.fail(error,true)}
  return this;
 }
 build(){
  this.host.innerHTML=`
   <header class="eh-heading"><div><span class="eh-eyebrow">TE311 · NORMAL & UNIFORM</span><h1>Enhancement <span>FALAK.</span></h1><p>15 satellites <i></i> 5 regions <i></i> 100 users</p></div><div class="eh-model-tag"><span>Geometric coverage</span><small>Circular model · 1,950 km · RF not evaluated</small></div></header>
   <div class="eh-filterbar" aria-label="Enhancement selection">
    <label>Region<select data-eh="region" aria-label="Enhancement region"></select></label>
    <label>User<select data-eh="user" aria-label="Enhancement user"></select></label>
    <label>Evaluation day<select data-eh="day" aria-label="Enhancement day">${Array.from({length:7},(_,i)=>`<option value="${i+1}">Day ${i+1}</option>`).join('')}</select></label>
    <label>Replay window<select data-eh="period" aria-label="Enhancement replay window">${Array.from({length:8},(_,i)=>`<option value="${i}">${String(i*3).padStart(2,'0')}:00–${String(i*3+3).padStart(2,'0')}:00</option>`).join('')}</select></label>
    <button class="eh-primary" data-eh="analysis">Normal & Uniform ${icon('arrow')}</button>
   </div>
   <div class="eh-kpis${this.manifest.country_audit?' eh-kpis-country':''}" aria-label="Seven-day geometric results">
    <article><span>Worst-user geometric coverage</span><strong data-eh="coverage">—</strong><small>Seven days · 15 s samples</small></article>
    <article><span>Longest sampled gap</span><strong data-eh="gap">—</strong><small>Across all 100 users</small></article>
    <article><span data-eh="improvement-label">Uniformity error reduction</span><strong data-eh="improvement">—</strong><small>Versus the package reference</small></article>
    ${this.manifest.country_audit?'<article title="Worst sampled Saudi grid location over seven days; geometric elevation ≥10°. RF not evaluated."><span>Saudi territory · sampled</span><strong data-eh="country-coverage">—</strong><small data-eh="country-scope">—</small></article>':''}
   </div>
   <div class="eh-workspace">
    <section class="eh-globe-card"><div class="eh-globe-top"><div><span class="eh-eyebrow">ACCEPTED ORBITS</span><h2>Geometric access</h2></div><button data-eh="home" title="Saudi Arabia overview">${icon('globe')} Overview</button></div><div id="enhancementEarth" class="eh-earth" aria-label="Enhanced constellation from recorded trajectories"></div><div class="eh-scene-caption"><span data-eh="visible">—</span><small data-eh="path-caption" title="Drag to rotate · Scroll to zoom">Recorded paths · 3 h</small></div><div class="eh-visible-now"><span data-eh="visible-label">Visible now</span><div data-eh="candidates" aria-label="Satellites visible to the selected user"></div></div><div class="eh-satellites" data-eh="legend" aria-label="Enhanced satellites"></div><div class="eh-stage-loading" data-eh="loading" role="status">Loading recorded trajectories…</div></section>
    <aside class="eh-sidebar">
     <section class="eh-user-card"><div class="eh-card-heading"><h2>Users</h2><span data-eh="regional-count">—</span></div><div data-eh="map" class="eh-user-map" aria-label="Regional geometric user coverage"></div><div class="eh-map-key"><span><i style="background:${GREEN}"></i><b data-eh="covered-now">—</b> Covered</span><span><i style="background:${RED}"></i><b data-eh="uncovered-now">—</b> No access</span></div><p class="eh-user-readout" data-eh="user-readout">—</p></section>
     <section class="eh-craft-card"><div class="eh-craft-access"><span data-eh="selected-status">—</span><button data-eh="best" title="Inspect the highest-elevation visible satellite">Best visible</button></div><div class="eh-craft-picker"><button data-eh="previous" aria-label="Previous enhanced satellite">‹</button><select data-eh="satellite" aria-label="Enhanced satellite"></select><button data-eh="next" aria-label="Next enhanced satellite">›</button></div><div id="enhancementScope" class="eh-craft-scope" aria-label="Selected enhanced satellite model"></div><div class="eh-facts"><div><span>Altitude</span><strong data-eh="altitude">—</strong></div><div><span>Inclination</span><strong data-eh="inclination">—</strong></div><div><span>Elevation¹</span><strong data-eh="elevation">—</strong></div></div><div class="eh-position" data-eh="position">—</div><small class="eh-footnote">¹ Selected user · visibility threshold 10°</small></section>
    </aside>
   </div>
   <div class="eh-playback" aria-label="Enhancement playback"><button data-eh="reset" title="Reset selected replay window">${icon('reset')}</button><button data-eh="play" class="eh-play" aria-label="Play enhancement">${icon('play')}<span>Play</span></button><output data-eh="time">00:00:00</output><input data-eh="timeline" aria-label="Enhancement time" type="range" min="0" max="10785" step="15" value="0"><small data-eh="end">02:59:45</small><select data-eh="speed" aria-label="Enhancement speed">${[25,50,100,200,400].map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}×</option>`).join('')}</select></div>
   <footer class="eh-source"><span data-eh="source-day">Evaluation day 1 · simulation day 24</span><span>Relative simulation time</span>${this.manifest.country_audit?`<a href="./data/enhancement/${esc(this.manifest.country_audit.file)}" download>Country audit JSON ${icon('arrow')}</a>`:''}<a href="./data/enhancement/enhanced_orbits.csv" download>Orbit data CSV ${icon('arrow')}</a></footer>
   <dialog class="eh-dialog" data-eh="dialog" aria-labelledby="ehAnalysisTitle"><div class="eh-dialog-header"><div><span class="eh-eyebrow">ACCESS-TIME DISTRIBUTIONS</span><h2 id="ehAnalysisTitle">Normal & Uniform</h2><p data-eh="analysis-context"></p></div><button data-eh="close" aria-label="Close enhancement analysis">${icon('close')}</button></div><div class="eh-analysis-toolbar"><span>Probability density · RF not evaluated</span><button data-eh="export-json">JSON</button><button data-eh="export-csv">CSV</button></div><div class="eh-chart-grid">
    <section class="eh-chart-card"><div><h3>Daily PDF</h3><span>Normal mixture & Uniform</span></div><div data-eh="pdf"></div></section>
    <section class="eh-chart-card"><div><h3>Daily CDF</h3><span>Cumulative access-time probability</span></div><div data-eh="cdf"></div></section>
    <section class="eh-chart-card"><div><h3>Three pass windows</h3><span data-eh="local-window"></span></div><div data-eh="three"></div></section>
    <section class="eh-chart-card"><div><h3>Three-hour probability mass</h3><span>Uniform reference: 1/8 per window</span></div><div data-eh="bins"></div></section>
   </div><div class="eh-moments" data-eh="moments"></div><details class="eh-details"><summary>Pass parameters</summary><div data-eh="passes"></div></details><details class="eh-details"><summary>Five-region results · seven days</summary><div data-eh="regions"></div></details><details class="eh-details"><summary>Model & data</summary><p>These PDFs describe the timing of geometric access, not the probability of a successful radio link. Each pass uses μ = (a + b)/2 and σ = (b − a)/√12; the daily weighted Normal mixture is conditioned to 0–24 h. Uniform: f(t) = 1/24 h⁻¹, E[T] = 12 h, Var(T) = 48 h².</p>${this.manifest.derived_design?'<p>The adopted orbit elements were redesigned from the package. Original user coordinates and package-reference analysis are preserved. Country coverage uses sampled grid locations, not every point of Saudi territory.</p>':''}<p>The package reference is a separate 15-satellite circular design at 1,950 km, not the Mission Control baseline. Days 24–30 were used in the acceptance check; sampled coverage does not certify future or continuous-time performance.</p></details></dialog>`;
  const regions=this.regionNames();
  if(!regions.includes(this.state.region))this.state.region=regions[0];
  this.$('region').innerHTML=regions.map(name=>`<option>${esc(name)}</option>`).join('');this.$('region').value=this.state.region;
  this.$('satellite').innerHTML=this.manifest.satellites.map((s,i)=>`<option value="${i}">${esc(s.name)}</option>`).join('');
  this.fillUsers();this.summary();this.bind();
 }
 regionNames(){return this.manifest.regions.map(r=>typeof r==='string'?r:r.name)}
 fillUsers(){const users=this.manifest.users.filter(u=>u.region===this.state.region);if(!users.some(u=>u.id===this.state.user))this.state.user=users[0]?.id;this.$('user').innerHTML=users.map(u=>`<option value="${esc(u.id)}">${esc(u.id)}</option>`).join('');this.$('user').value=this.state.user}
 summary(){
  const users=this.manifest.summaries?.users||[];
  const candidate=users.filter(r=>r.design==='candidate'),before=users.filter(r=>r.design==='before');
  const coverage=candidate.map(r=>+r.geometric_availability),gaps=candidate.map(r=>+r.max_gap_s);
  this.$('coverage').textContent=coverage.length?number(Math.min(...coverage)*100,3)+'%':'—';
  this.$('gap').textContent=gaps.length?number(Math.max(...gaps),0)+' s':'—';
  const a=mean(candidate.map(r=>+r.normal_uniform_tv_3h)),b=mean(before.map(r=>+r.normal_uniform_tv_3h));
  const reduction=b>0?(1-a/b)*100:NaN;this.$('improvement-label').textContent=reduction<0?'Uniformity error increase':'Uniformity error reduction';
  this.$('improvement').textContent=Number.isFinite(reduction)?number(Math.abs(reduction),2)+'%':'—';this.$('improvement').style.color=reduction<0?YELLOW:GREEN;
  const country=this.manifest.country_audit;if(country){this.$('country-coverage').textContent=number(100*country.worst_grid_availability,3)+'%';this.$('country-scope').textContent=`${number(country.grid_points,0)} locations · max gap ${number(country.maximum_grid_gap_s,0)} s`}
 }
 bind(){
  this.$('region').onchange=e=>this.selectRegion(e.target.value);
  this.$('user').onchange=e=>this.selectUser(e.target.value);
  this.$('day').onchange=e=>{this.state.day=+e.target.value;this.loadWindow().catch(error=>this.fail(error))};
  this.$('period').onchange=e=>{this.state.period=+e.target.value;this.loadWindow().catch(error=>this.fail(error))};
  this.$('satellite').onchange=e=>this.selectSatellite(+e.target.value);
  this.$('previous').onclick=()=>this.selectSatellite(this.state.sat-1);this.$('next').onclick=()=>this.selectSatellite(this.state.sat+1);
  this.$('best').onclick=()=>{this.pause();this.selectBestOnNextUpdate=true;this.update()};
  this.$('home').onclick=()=>this.scene?.home();this.$('reset').onclick=()=>{this.pause();this.state.time=0;this.update()};
  this.$('play').onclick=()=>{if(!this.sim)return;if(this.state.time>=this.sim.replayDuration)this.state.time=0;this.state.play=!this.state.play;this.last=performance.now();this.playback();if(this.state.play)this.startAnimation()};
  this.$('timeline').oninput=e=>{const time=+e.target.value;this.pause();this.state.time=time;this.update()};this.$('speed').onchange=e=>{this.state.speed=+e.target.value;this.last=performance.now()};
  this.$('analysis').onclick=()=>{this.pause();this.renderAnalysis();this.$('dialog').showModal()};this.$('close').onclick=()=>this.$('dialog').close();
  this.$('dialog').onclick=e=>{if(e.target===this.$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}};
  this.$('export-json').onclick=()=>this.export('json');this.$('export-csv').onclick=()=>this.export('csv');
 }
 async loadWindow(){
  this.pause();const sequence=++this.sequence;this.loading=true;this.$('loading').hidden=false;this.$('loading').textContent='Loading recorded trajectories…';this.controlsDisabled(true);
  try{
   const data=await this.data.loadDay(this.state.day);if(sequence!==this.sequence)return;
   this.dayData=data;this.sim=makeSceneSimulation(this.manifest,data,this.state.period);this.state.time=0;this.selectBestOnNextUpdate=true;
   this.scene?.dispose();this.scope?.dispose();this.scene=null;this.scope=null;
   const handlers={sat:i=>this.selectSatellite(i),region:i=>this.selectRegion(this.sim.meta.regions[i].name),user:id=>this.selectUser(id)};
   const [scene,scope]=await Promise.all([createScene('enhancementEarth',this.sim.meta,handlers,this.sim),createScope('enhancementScope',this.sim.meta,this.sim)]);
   if(sequence!==this.sequence){scene.dispose();scope.dispose();return}
   this.scene=scene;this.scope=scope;this.$('timeline').max=this.sim.replayDuration;this.$('end').textContent=clock(this.state.period*10800+this.sim.replayDuration);
   this.$('source-day').textContent=`Evaluation day ${this.state.day} · simulation day ${data.definition?.simulation_day??this.state.day+23}`;
   this.loading=false;this.$('loading').hidden=true;this.controlsDisabled(false);this.update();this.resize();
  }catch(error){if(sequence===this.sequence){this.loading=true;this.controlsDisabled(true)}throw error}
 }
 controlsDisabled(disabled){for(const element of this.host.querySelectorAll('select,button,input'))element.disabled=disabled}
 selectSatellite(index){if(!this.sim)return;this.pause();this.selectBestOnNextUpdate=false;this.state.sat=(index+this.manifest.satellites.length)%this.manifest.satellites.length;this.$('satellite').value=this.state.sat;this.update()}
 selectRegion(name){this.pause();this.state.region=name;this.$('region').value=name;this.fillUsers();this.selectBestOnNextUpdate=true;this.update()}
 selectUser(id){this.pause();this.state.user=id;this.$('user').value=id;this.selectBestOnNextUpdate=true;this.update()}
 update(){
  if(this.loading||!this.sim||!this.dayData||!this.scene)return;
  const within=this.sim.periodStartSeconds+this.state.time;
  let snapshot=geometricSnapshot(this.manifest,this.dayData,within,this.state.region,this.state.sat),u=snapshot.users.find(v=>v.id===this.state.user);
  if(this.selectBestOnNextUpdate){
   this.selectBestOnNextUpdate=false;
   if(u?.best_satellite_index>=0){this.state.sat=u.best_satellite_index;this.$('satellite').value=this.state.sat;snapshot=geometricSnapshot(this.manifest,this.dayData,within,this.state.region,this.state.sat);u=snapshot.users.find(v=>v.id===this.state.user)}
  }
  snapshot.geometric_links=geometricAccessLinks(snapshot,this.state.user,this.manifest.earth_radius_km);this.snapshot=snapshot;
  const state={sat:this.state.sat,region:this.sim.meta.regions.findIndex(r=>r.name===this.state.region),user:this.state.user,page:'enhancement',showOrbits:true,showLinks:false,highlightSatellites:u?.visible_satellites||[]};
  this.scene.update({...snapshot,time_s:this.state.time},null,state);this.scope.update({...snapshot,time_s:this.state.time},state);
  const s=snapshot.satellites[this.state.sat];
  this.$('altitude').textContent=number(s.altitude_km,0)+' km';this.$('inclination').textContent=number(s.inclination_deg,1)+'°';
  this.$('elevation').textContent=number(u?.selected_satellite_elevation_deg,1)+'°';
  const inView=Boolean(u?.selected_satellite_visible);this.$('selected-status').textContent=inView?'In view · '+this.state.user:'Below 10° · '+this.state.user;this.$('selected-status').style.color=inView?GREEN:RED;this.$('best').disabled=!u?.visible_satellites.length;
  this.$('position').textContent=`${number(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${number(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
  this.$('visible').textContent=`${this.state.region} · ${snapshot.satellites.filter(v=>v.access_users>0).length} satellites in view`;
  this.$('regional-count').textContent=`${snapshot.users.length} users`;this.$('covered-now').textContent=snapshot.counts.covered;this.$('uncovered-now').textContent=snapshot.counts.uncovered;
  this.$('user-readout').textContent=u?`${u.id} · ${u.visible_satellites.length} visible ${u.visible_satellites.length===1?'satellite':'satellites'}`:'—';
  this.renderCandidates(u,snapshot);
  this.$('satellite').style.color=s.orbit_color||s.color||BLUE;
  this.$('legend').innerHTML=this.sim.meta.satellites.map((v,i)=>`<button data-satellite="${i}" aria-pressed="${i===this.state.sat}" style="--eh-orbit:${v.orbit_color||v.color||BLUE}"><i></i>${esc(v.name)}</button>`).join('');
  for(const button of this.$('legend').querySelectorAll('button'))button.onclick=()=>this.selectSatellite(+button.dataset.satellite);
  this.drawUsers(snapshot.users);this.playback();
 }
 renderCandidates(user,snapshot){
  this.$('visible-label').textContent=`Visible now · ${this.state.user}`;
  const visible=(user?.visible_satellites||[]).map(index=>({sat:snapshot.satellites[index],elevation:user.elevations_deg[index]})).sort((a,b)=>b.elevation-a.elevation);
  this.$('candidates').innerHTML=visible.length?visible.map(({sat,elevation})=>`<button data-visible-satellite="${sat.index}" aria-pressed="${sat.index===this.state.sat}" title="Inspect ${esc(sat.name)} · geometric elevation ${number(elevation,1)}°" style="--eh-orbit:${sat.orbit_color||sat.color||BLUE}"><i></i><strong>${esc(sat.name)}</strong><span>${number(elevation,1)}°</span></button>`).join(''):'<small>No satellite above 10°</small>';
  for(const button of this.$('candidates').querySelectorAll('button'))button.onclick=()=>this.selectSatellite(+button.dataset.visibleSatellite);
 }
 elevation(position,user){if(!user)return NaN;const r=this.manifest.earth_radius_km||this.manifest.constants?.earth_radius_km||6371,lat=user.lat*Math.PI/180,lon=user.lon*Math.PI/180,up=[Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)],delta=position.map((v,i)=>v-r*up[i]);return Math.asin(Math.max(-1,Math.min(1,delta.reduce((n,v,i)=>n+v*up[i],0)/Math.hypot(...delta))))*180/Math.PI}
 drawUsers(users){
  const lat=mean(users.map(u=>u.lat)),lon=mean(users.map(u=>u.lon)),points=users.map(u=>({...u,x:(u.lon-lon)*111.195*Math.cos(lat*Math.PI/180),y:(u.lat-lat)*111.195}));
  const maxX=Math.max(...points.map(u=>Math.abs(u.x)),.1),maxY=Math.max(...points.map(u=>Math.abs(u.y)),.1),scale=Math.min(134/maxX,57/maxY),cx=180,cy=95;
  let svg='<svg viewBox="0 0 360 190" role="group" aria-label="'+esc(this.state.region)+' users; green means geometric access">';
  for(let i=0;i<5;i++)svg+=`<path d="M${44+i*68} 28V159 M44 ${28+i*32.75}H316" stroke="#8298aa15" fill="none"/>`;
  svg+='<text x="330" y="25" fill="#8394AF" font-size="10">N ↑</text>';
  for(const u of points){const x=cx+u.x*scale,y=cy-u.y*scale,color=u.visible?GREEN:RED,selected=u.id===this.state.user;svg+=`<g data-user="${esc(u.id)}" role="button" tabindex="0" aria-label="${esc(u.id)}, ${u.visible?'covered':'no geometric access'}" transform="translate(${x},${y})" class="eh-person">${selected?`<circle r="13" fill="${BLUE}20" stroke="${BLUE}" stroke-width="1.3"/>`:''}<circle cy="-7" r="2.3" fill="${color}"/><path d="M0-3V5M-4 1L0-3 4 1M-3 10L0 5 3 10" stroke="${color}" stroke-width="1.7" stroke-linecap="round" fill="none"/><title>${esc(u.id)} · ${u.visible_satellites.length} satellites visible</title></g>`}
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
  this.$('timeline').value=this.state.time;this.$('time').textContent=clock(this.state.period*10800+this.state.time);
 }
 pause(){this.state.play=false;cancelAnimationFrame(this.raf);this.raf=null;this.playback()}
 startAnimation(){
  if(this.raf)return;const tick=now=>{this.raf=null;if(!this.visible||!this.state.play||!this.sim)return;const dt=document.hidden?0:Math.max(0,Math.min(.25,(now-this.last)/1000));this.last=now;
   this.state.time=Math.min(this.sim.replayDuration,this.state.time+dt*this.state.speed);const frame=this.sim.idx(this.state.time);
   if(frame!==this.frame){this.frame=frame;this.update()}else if(now-(this.lastDraw||0)>65){this.scene.animate({time_s:this.state.time});this.lastDraw=now;this.playback()}
   if(this.state.time>=this.sim.replayDuration)this.pause();else this.raf=requestAnimationFrame(tick);
  };this.last=performance.now();this.raf=requestAnimationFrame(tick);
 }
 renderAnalysis(){
  const record=this.dayData?.analysis?.users?.[this.state.user];if(!record)throw Error('No analysis for the selected user');this.analysisRecord=record;
  this.$('analysis-context').textContent=`${this.state.region} · ${this.state.user} · evaluation day ${this.state.day}`;
  const times=Array.from({length:721},(_,i)=>i/30),series=[],cdf=[];
  for(const [key,name,color] of [['before','Package reference',BLUE],['candidate','Enhanced',GREEN]]){const d=dailyDistribution(record[key].components,times);series.push({x:d.times,y:d.pdf,name,color});cdf.push({x:d.times,y:d.cdf,name,color})}
  series.push({x:[0,24],y:[1/24,1/24],name:'Uniform U(0,24)',color:YELLOW,dash:true});cdf.push({x:[0,24],y:[0,1],name:'Uniform CDF',color:YELLOW,dash:true});
  chart(this.$('pdf'),{series,xLabel:'Time within day (h)',yLabel:'Density (1/h)',xRange:[0,24],xTicks:[0,6,12,18,24],height:280,width:660,title:'Daily access-time PDF'});
  chart(this.$('cdf'),{series:cdf,xLabel:'Time within day (h)',yLabel:'F(t)',xRange:[0,24],yRange:[0,1.02],xTicks:[0,6,12,18,24],height:280,width:660,title:'Daily access-time CDF'});
  const local=localThreePasses(record.candidate.components,(this.sim.periodStartSeconds+this.state.time)/3600),localSeries=local.components.map((c,i)=>({x:local.times,y:c.pdf,name:this.manifest.satellites[Number(c.satellite)-1]?.name||'SAT '+c.satellite,color:this.manifest.satellites[Number(c.satellite)-1]?.color||BLUE,dash:i>0}));
  localSeries.push({x:local.times,y:local.pdf,name:'Mixture',color:GREEN},{x:[local.start_h,local.end_h],y:[local.uniform_pdf,local.uniform_pdf],name:'Uniform',color:YELLOW,dash:true});
  this.$('local-window').textContent=`${number(local.start_h,2)}–${number(local.end_h,2)} h · three distinct satellites`;
  chart(this.$('three'),{series:localSeries,xLabel:'Time within day (h)',yLabel:'Conditional density (1/h)',xRange:[local.start_h,local.end_h],height:280,width:660,title:'Three actual geometric pass windows'});
  const bins=aggregateThreeHourBins(record.candidate.bins),ref=aggregateThreeHourBins(record.before.bins);
  chart(this.$('bins'),{series:[{x:ref.map(v=>(v.start_h+v.end_h)/2-.4),y:ref.map(v=>v.normal_mass),mode:'bar',width:.7,color:BLUE,name:'Package reference'},{x:bins.map(v=>(v.start_h+v.end_h)/2+.4),y:bins.map(v=>v.normal_mass),mode:'bar',width:.7,color:GREEN,name:'Enhanced'}],xLabel:'Time within day (h)',yLabel:'Probability mass',xRange:[0,24],xTicks:[0,3,6,9,12,15,18,21,24],height:280,width:660,reference:{axis:'y',value:1/8,label:'1/8'},title:'Normal mixture mass in each three-hour window'});
  const daily=record.candidate.daily||{};this.$('moments').innerHTML=`<div><span>Mean</span><strong>${number(daily.normal_mean_h,2)} h</strong><small>Uniform: 12 h</small></div><div><span>Variance</span><strong>${number(daily.normal_variance_h2,2)} h²</strong><small>Uniform: 48 h²</small></div><div><span>3 h uniformity error</span><strong>${number(daily.normal_uniform_tv_3h,4)}</strong><small>0 means equal bin mass</small></div><div><span>Sampled geometric coverage</span><strong>${number(100*daily.geometric_availability,3)}%</strong><small>Selected user · selected day</small></div>`;
  this.$('passes').innerHTML=this.table(['Satellite','Pass start (h)','Pass end (h)','μ (h)','σ (h)'],local.components.map(c=>[this.manifest.satellites[Number(c.satellite)-1]?.name||c.satellite,...['access_start_h','access_end_h','mu_h','sigma_h'].map(k=>number(c[k],4))]));
  const regions=(this.manifest.summaries?.regions||[]).filter(r=>r.design==='candidate');this.$('regions').innerHTML=this.table(['Region','Users','Worst coverage','Longest gap','Uniformity error'],regions.map(r=>[r.region,r.users,number(r.worst_availability*100,3)+'%',number(r.max_gap_s,0)+' s',number(r.normal_uniform_tv_3h,5)]));
 }
 table(headers,rows){return `<div class="eh-table-wrap"><table><thead><tr>${headers.map(v=>`<th>${esc(v)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
 export(type){const record=this.dayData.analysis.users[this.state.user],name=`FALAK_Enhancement_${this.state.user}_Day${this.state.day}`;if(type==='json')saveText(name+'.json',JSON.stringify({model:'Geometric circular model; RF not evaluated',day:this.state.day,user:this.state.user,region:this.state.region,reference:'Uploaded package reference, not Mission Control',...record},null,2));else saveText(name+'.csv',csv(['before','candidate'].flatMap(design=>record[design].bins.map(row=>({design,user_id:this.state.user,day:this.state.day,...row})))),'text/csv;charset=utf-8')}
 fail(error,initial=false){this.onError(error);if(initial){this.scene?.dispose();this.scope?.dispose();this.host.innerHTML=`<div class="eh-loading" role="alert"><p>${esc(error.message||error)}</p><button class="eh-primary" data-eh="retry">Retry loading</button></div>`;this.$('retry').onclick=()=>this.init()}else{this.pause();this.loading=true;this.controlsDisabled(true);this.$('loading').hidden=false;this.$('loading').innerHTML=`<p>${esc(error.message||error)}</p><button data-eh="retry">Retry</button>`;this.$('retry').onclick=()=>this.loadWindow().catch(e=>this.fail(e))}}
 show(){this.visible=true;this.host.hidden=false;requestAnimationFrame(()=>this.resize())}
 hide(){this.visible=false;this.pause();this.$('dialog')?.close();this.host.hidden=true}
 resize(){this.scene?.resize();this.scope?.resize()}
 dispose(){this.sequence++;this.pause();this.scene?.dispose();this.scope?.dispose();this.host.replaceChildren()}
}
