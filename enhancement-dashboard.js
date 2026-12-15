import {bindUserMap,niceStep} from './users-viz.js?v=map-1';
import {PhaseTwo} from './phase2/validation.js?v=proof-1';
import {bindSatellitePicker,setSatelliteTrigger} from './satellite-picker.js?v=fleet-1';
import {PhaseOne} from './phase1/view.js?v=orbit-count-2';
import {ecef} from './simulation.js?v=saudi-shell-2';
import {regionTrackingLink} from './pass-tracking.js?v=saudi-shell-2';
import {snrLabel} from './directional-radio.js?v=user-packets-1';
import {BeamReplay, loadServiceComparison, saudiClock} from './enhancement-replay.js?v=city-1';
import {serviceRail,bindGauges,paintGauges,linkPair,directions} from './mission-instruments.js?v=rail-1';
import {createScene} from './scene.js?v=globe-4';
import {createScope} from './scope.js?v=rail-1';
import {saveText} from './probability-plots.js';
import {makeSceneSimulation} from './enhancement-model.js?v=compare-100m';

import {AMBER, GREEN, BLUE, RED} from './mission-palette.js';
const views=[['simulation','sim'],['phase','phase'],['validation','validation']];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,d=1)=>value!=null&&Number.isFinite(Number(value))?Number(value).toLocaleString('en',{maximumFractionDigits:d}):'—';
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(v=>String(v).padStart(2,'0')).join(':');
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const csv=rows=>{if(!rows.length)return '';const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))],cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';return [keys.map(cell).join(','),...rows.map(row=>keys.map(key=>cell(row[key])).join(','))].join('\n')+'\n'};

/** Separate geometric experiment. It never changes Mission Control. */
export class EnhancementDashboard{
 constructor(host,{duration,onError=()=>{}}={}){
  this.host=host;this.duration=duration;this.onError=onError;this.visible=false;this.sequence=0;this.selectBestOnNextUpdate=true;this.manualSatellite=false;
  this.state={day:1,region:'Madinah',user:null,sat:0,time:0,speed:100,play:false};
  this.host.classList.add('enhancement-page');this.last=performance.now();
 }
 $(name){return this.host.querySelector('[data-eh="'+name+'"]')}
 async init(){
  this.host.innerHTML='<div class="eh-loading" role="status"><span class="eh-loading-dot"></span>Loading Enhancement FALAK…</div>';
  try{
   [this.data,this.comparison]=await Promise.all([BeamReplay.load(),loadServiceComparison()]);
   this.manifest=this.data.manifest;
   if(this.comparison.design!==this.manifest.id||this.comparison.epoch!==this.manifest.epoch||this.comparison.duration_s!==this.duration)throw Error('Service comparison uses a different replay.');
   this.build();await this.loadWindow();
  }catch(error){this.dispose();throw error}
  return this;
 }
 build(){
  this.host.innerHTML=`
   <header class="mission-heading"><div><h1><span class="enhancement-star" aria-hidden="true">★</span> Enhancement FALAK<span class="heading-dot">.</span></h1>
     <dl class="fleet-totals" aria-label="Enhanced constellation"><div><dd>${this.manifest.satellites.length}</dd><dt>satellites</dt></div><div><dd>${this.manifest.beams_per_satellite}</dd><dt>beams / satellite</dt></div><div><dd>5</dd><dt>regions</dt></div><div><dd>100</dd><dt>users</dt></div></dl></div>
    <nav class="p1-tabs" aria-label="Enhancement views">
      <button data-eh="simulation-tab" aria-controls="eh-simulation" aria-pressed="true">Simulation</button>
      <button data-eh="phase-tab" aria-controls="eh-phase1" aria-pressed="false">Phase I · System Design</button>
      <button data-eh="validation-tab" aria-controls="eh-phase2" aria-pressed="false">Phase II · Validation</button>
    </nav>
   </header>
   <section id="eh-phase1" data-eh="phase-pane" class="p1-root" aria-label="Phase I · System Design" hidden></section>
   <section id="eh-phase2" data-eh="validation-pane" class="p1-root p2-root" aria-label="Phase II · Validation" hidden></section>
   <div id="eh-simulation" data-eh="sim-pane">
   <div class="eh-workspace mission-workspace">
    <section class="eh-globe-card mission-orbits"><div class="eh-globe-top orbit-head"><div><h2>Saudi orbital passes</h2><span class="orbit-facts-summary">2 orbits · ${this.manifest.satellites[0].inclination_deg}° inclination · ${number(this.data.radio.phy_rate_bps/1000)} kb/s</span></div><div class="globe-actions"><button data-eh="schedule-download" title="Download handover schedule" aria-label="Download handover schedule"><svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg></button><button data-eh="overflight" title="Jump to a direct Saudi overflight by the selected satellite" aria-label="Saudi overflight"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M2 20a13 13 0 0 1 20 0M3 10Q8 2 17 5m-3-3 3 3-4 2"/><circle cx="20" cy="9" r="2"/></svg><span>Saudi overflight</span></button><button data-eh="home" title="Saudi Arabia overview" aria-label="Saudi Arabia overview">${icon('globe')} <span>Overview</span></button><button type="button" data-orbit-full aria-label="Full screen" title="Full screen" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#i-expand"/></svg><span>Full screen</span></button></div></div>
     <div class="orbit-viewport">
      ${serviceRail('eh',this.regionNames().map(name=>[name,this.data.groups.get(name)]))}
      <div id="enhancementEarth" class="eh-earth" aria-label="Enhanced constellation from recorded trajectories"></div>
     </div>
     <div class="eh-scene-caption orbit-summary"><strong data-eh="overhead">—</strong><span data-eh="visible">—</span><small data-eh="tracking">—</small></div>
     <div class="eh-satellites orbit-key" data-eh="legend" aria-label="Enhanced satellites"></div>
     <div class="eh-stage-loading" data-eh="loading" role="status">Loading recorded trajectories…</div>
    </section>
    <aside class="eh-sidebar mission-side">
     <section class="eh-craft-card mission-craft"><div class="eh-craft-access"><span data-eh="selected-status">—</span><button data-eh="best" title="Inspect the best eligible satellite for the current selection">Best eligible</button></div><div class="eh-craft-picker craft-switch"><button data-eh="previous" aria-label="Previous enhanced satellite">‹</button><button type="button" class="fleet-trigger" data-eh="satellite" aria-haspopup="dialog" aria-expanded="false">Select satellite</button><button data-eh="next" aria-label="Next enhanced satellite">›</button></div><div id="enhancementScope" class="eh-craft-scope craft-model" aria-label="Selected enhanced satellite model"></div>
      <section class="craft-rf" aria-label="Uplink and downlink SNR" title="SNR for the selected user or highest visible user in this city">${linkPair('eh')}</section>
      <div class="eh-facts craft-facts"><div><span>Orbital speed</span><strong data-eh="velocity">—</strong></div><div><span>Inclination</span><strong data-eh="inclination">—</strong></div><div><span data-eh="elevation-label">Peak elevation</span><strong data-eh="elevation">—</strong></div></div><div class="eh-position craft-position" data-eh="position">—</div>
     </section>
     <section class="eh-user-card mission-users" data-eh="user-card"><div class="eh-card-heading"><h2>Users</h2><span data-eh="regional-count">—</span>
       <div class="region-tools"><select data-eh="region" aria-label="Enhancement region"></select>
       <button type="button" data-eh="expand-map" aria-controls="enhancedUserMapDialog" aria-expanded="false" aria-label="Expand user map" title="Expand user map">${icon('expand')}</button></div></div><div data-eh="map" class="eh-user-map" aria-label="Regional user connection status across all satellites"></div><div class="eh-map-key"><span><i style="background:${GREEN}"></i><b data-eh="connected-now">—</b> Strong</span><span><i style="background:${AMBER}"></i><b data-eh="covered-now">—</b> Partial</span><span><i style="background:${RED}"></i><b data-eh="uncovered-now">—</b> No two-way service</span></div><div class="eh-user-readout" data-eh="user-readout" hidden><strong data-eh="user-heading"></strong><div>Assigned beam · <span data-eh="user-beam"></span></div><div>Two-way exchanges · <span data-eh="user-exchanges"></span></div><div>Expected two-way success · <span data-eh="user-probability"></span></div><div>Uplink · <span data-eh="user-ul"></span></div><div>Downlink · <span data-eh="user-dl"></span></div><div data-eh="user-range"></div></div></section>
    </aside>
   </div>
   <dialog class="users-dialog" id="enhancedUserMapDialog" data-eh="map-dialog" aria-label="Regional users"></dialog>
   <div class="eh-playback mission-time" aria-label="Enhancement playback"><button data-eh="reset" title="Reset replay">${icon('reset')}</button><button data-eh="step-back" class="step-button" aria-label="Step backward">${icon('back')}</button><button data-eh="play" class="eh-play" aria-label="Play enhancement">${icon('play')}<span>Play</span></button><button data-eh="step-next" class="step-button" aria-label="Step forward">${icon('next')}</button><output data-eh="time">00:00:00</output><input data-eh="timeline" aria-label="Enhancement time" type="range" min="0" max="${this.duration}" step="1" value="0"><small data-eh="end">${clock(this.duration)}</small><select data-eh="speed" aria-label="Enhancement speed">${[1,5,10,25,50,100,200,400].map(v=>`<option value="${v}" ${v===100?'selected':''}>${v}×</option>`).join('')}</select></div>
   <span data-eh="source-day" hidden></span>
   </div>
`;
  const regions=this.regionNames();
  if(!regions.includes(this.state.region))this.state.region=regions[0];
  this.$('region').innerHTML=regions.map(name=>`<option>${esc(name)}</option>`).join('');this.$('region').value=this.state.region;
  const planes=[...new Set(this.data.satellites.map(s=>s.plane))];
  this.$('legend').innerHTML=planes.map(plane=>{
   const members=this.data.satellites.filter(s=>s.plane===plane);
   const buttons=members.map(s=>`<button type="button" data-satellite="${s.index}" aria-pressed="false">${esc(s.name)}</button>`).join('');
   return `<div class="orbit-members" style="--eh-orbit:${members[0].orbit_color}"><strong><i></i>Orbit ${plane+1} · ${members.length} satellites</strong><div>${buttons}</div></div>`;
  }).join('');
  this.regionGauges=bindGauges(this.$('service-regions'));
  this.bind();
 }
 regionNames(){return this.manifest.regions.map(r=>typeof r==='string'?r:r.name)}
 switchView(view,step,event){
  this.mapZoom?.close();
  this.pause();
  for(const [name,pane] of views){
   this.$(pane+'-pane').hidden=name!==view;
   this.$(name+'-tab').setAttribute('aria-pressed',String(name===view));
  }
  window.scrollTo({top:0,behavior:'instant'});
  if(view!=='phase')this.phaseOne?.stop();
  if(view!=='validation')this.phaseTwo?.stop();
  if(view==='validation'){
   this.phaseTwo??=new PhaseTwo(this.$('validation-pane'),this.comparison);
   return this.phaseTwo.open(step);
  }
  if(view==='phase'){
   this.phaseOne??=new PhaseOne(this.$('phase-pane'),evt=>this.switchView('simulation',null,evt),
     ()=>this.switchView('validation','probability'));
   return this.phaseOne.open(step||this.phaseOne.step?.id);
  }
  history.replaceState(null,'','#enhancement');
  if(event){
   this.state.time=Number(event.takeover_s);
   this.state.region=event.city;this.$('region').value=event.city;this.state.user=null;
   this.selectSatellite(this.manifest.satellites.findIndex(s=>s.name===event.incoming));
  }
  requestAnimationFrame(()=>{
   if(!this.visible||this.$('sim-pane').hidden)return;
   this.resize();
   if(event)this.$('service-satellite').scrollIntoView({block:'center'});
  });
 }
 bind(){
  for(const [name] of views)this.$(name+'-tab').onclick=()=>this.switchView(name);
  this.$('overflight').onclick=()=>this.jumpOverflight();
  this.$('legend').onclick=e=>{const button=e.target.closest('button[data-satellite]');if(button)this.selectSatellite(+button.dataset.satellite)};
  this.$('region').onchange=e=>this.selectRegion(e.target.value);
  this.$('service-regions').onclick=e=>{
   const city=e.target.closest('[data-service-region]');if(!city)return;
   this.manualSatellite=true;this.selectRegion(city.dataset.serviceRegion);
  };
  const surface=this.$('map');
  this.mapZoom=bindUserMap({
   card:this.$('user-card'),dialog:this.$('map-dialog'),button:this.$('expand-map'),surface,
   redraw:()=>this.layoutUsers()
  });
  this.mapObserver=new ResizeObserver(()=>this.layoutUsers());
  this.mapObserver.observe(surface);
  const selectMapUser=e=>{const node=e.target.closest('[data-user]');if(node)this.selectUser(node.dataset.user)};
  this.$('map').onclick=selectMapUser;
  this.$('map').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-user]')){e.preventDefault();selectMapUser(e)}};
  bindSatellitePicker(this.$('satellite'),this.data.satellites,index=>this.selectSatellite(index),true);
  this.$('previous').onclick=()=>this.selectSatellite(this.state.sat-1);this.$('next').onclick=()=>this.selectSatellite(this.state.sat+1);
  this.$('best').onclick=()=>{this.pause();this.manualSatellite=false;this.selectBestOnNextUpdate=true;this.update()};
  this.$('home').onclick=()=>this.scene?.home();this.$('reset').onclick=()=>{this.pause();this.state.time=0;this.update()};
  this.$('play').onclick=()=>{if(!this.sim)return;if(this.state.time>=this.sim.replayDuration)this.state.time=0;this.frame=null;this.state.play=!this.state.play;this.last=performance.now();this.playback();if(this.state.play)this.startAnimation()};
  for(const [key,delta] of [['step-back',-1],['step-next',1]]){
   this.$(key).onclick=()=>{this.pause();this.state.time=Math.max(0,Math.min(this.duration,Math.floor(this.state.time)+delta));this.update()};
  }
  this.$('timeline').oninput=e=>{const time=+e.target.value;this.pause();this.state.time=time;this.update()};this.$('speed').onchange=e=>{this.state.speed=+e.target.value;this.last=performance.now()};
  this.$('schedule-download').onclick=()=>{
   const rows=Object.entries(this.manifest.service).flatMap(([region,entries])=>entries.filter(e=>e.end>0&&e.start<this.duration).map(e=>({
    region,pass_basis:e.basis,satellite:this.manifest.satellites[e.satellite]?.name??'Gap',added:this.manifest.satellites[e.satellite]?.added??false,
    rise_ksa:saudiClock(this.manifest,e.rise),entry_ksa:saudiClock(this.manifest,e.start),window_start_ksa:saudiClock(this.manifest,Math.max(0,e.start)),end_ksa:saudiClock(this.manifest,Math.min(this.duration,e.end)),
    start_s:Math.max(0,e.start),end_s:Math.min(this.duration,e.end),previous_mu_plus_sigma_ksa:saudiClock(this.manifest,e.previous_trigger)
   })));
   saveText('FALAK_regional_handovers.csv',csv(rows),'text/csv;charset=utf-8');
  };
 }
 async loadWindow(){
  this.pause();const sequence=++this.sequence;this.loading=true;this.$('loading').hidden=false;this.$('loading').textContent='Loading recorded trajectories…';this.controlsDisabled(true);
  try{
   const data=await this.data.loadTrajectory(this.duration);if(sequence!==this.sequence)return;
   this.dayData=data;this.sim=makeSceneSimulation(this.manifest,data,null);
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
 selectSatellite(index){if(!this.sim)return;this.pause();this.manualSatellite=true;this.selectBestOnNextUpdate=false;this.state.sat=(index+this.manifest.satellites.length)%this.manifest.satellites.length;this.update()}
 selectRegion(name){this.pause();this.state.region=name;this.$('region').value=name;this.state.user=null;this.selectBestOnNextUpdate=!this.manualSatellite;this.update()}
 selectUser(id){this.pause();this.state.user=id;this.selectBestOnNextUpdate=!this.manualSatellite;this.update()}
 overflightTimes(satellite=this.state.sat){
  const end=this.sim.replayDuration,step=this.manifest.decision_step_s;
  const windows=this.data.audit?.satellites[satellite]?.overflights;
  return (windows??[]).filter(([a,b])=>a<=end&&b>0).map(([a,b])=>{
   const first=Math.max(0,a),last=Math.min(end,b-step);
   return first+step*Math.floor((last-first)/(2*step));
  });
 }
 jumpOverflight(){
  const choices=this.overflightTimes();
  const time=choices.find(t=>t>this.state.time)??choices[0];
  if(time==null)return;
  this.pause();this.state.time=time;this.state.user=null;this.selectBestOnNextUpdate=false;
  this.update();this.scene?.home();
 }
 update(){
  if(this.loading||!this.sim||!this.dayData||!this.scene)return;
  const within=this.state.time;
  let snapshot=this.data.snapshot(within,this.state.region,this.state.sat),u=snapshot.users.find(v=>v.id===this.state.user);
  if(this.selectBestOnNextUpdate){
   this.selectBestOnNextUpdate=false;
   const best=u?u.best_satellite_index:snapshot.satellites.reduce((best,s)=>s.access_users>(best?.access_users||0)?s:best,null)?.index;
   if(best>=0){this.state.sat=best;snapshot=this.data.snapshot(within,this.state.region,this.state.sat);u=snapshot.users.find(v=>v.id===this.state.user)}
  }
  const regionIndex=this.sim.meta.regions.findIndex(r=>r.name===this.state.region), region=this.sim.meta.regions[regionIndex];
  const overhead=this.data.overflightsAt(snapshot.time_s);
  const inBeam=u?.visible_satellites??snapshot.satellites.filter(s=>s.access_users>0).map(s=>s.index);
  snapshot.ground_tracks=this.data.groundTrails(snapshot,overhead,this.dayData);
  snapshot.geometric_links=u?this.data.links(snapshot,u):regionTrackingLink(snapshot,region,this.data.centers.get(region.name),
   {minElevation:this.manifest.elevation_threshold_deg,beamwidth:this.manifest.beamwidth_deg},[this.state.sat,snapshot.serving]);
  const sweeps=(this.manifest.national_sweeps??[]).filter(s=>s.start<=snapshot.time_s&&snapshot.time_s<s.end);
  snapshot.national_links=sweeps.map(s=>({satellite_index:s.satellite,target_xyz_km:ecef(s.lat,s.lon),color:'#FFCE72'}));
  this.snapshot=snapshot;
  const state={sat:this.state.sat,region:regionIndex,user:this.state.user,page:'enhancement',showOrbits:true,showLinks:false,
   highlightSatellites:[...new Set([...inBeam,...overhead.map(pass=>pass.index)])]};
  this.scene.update({...snapshot,time_s:this.state.time},null,state);this.scope.update({...snapshot,time_s:this.state.time},state);
  const s=snapshot.satellites[this.state.sat];
  this.$('velocity').textContent=number(s.velocity_km_s,3)+' km/s';this.$('inclination').textContent=number(s.inclination_deg,1)+'°';
  this.$('elevation-label').textContent=u?'Elevation':'Peak elevation';
  const angle=u?u.selected_satellite_elevation_deg:Math.max(...snapshot.users.map(person=>person.selected_satellite_elevation_deg));
  this.$('elevation').textContent=number(angle,1)+'°';
  const inView=u?u.selected_satellite_visible:s.access_users>0;
  this.$('selected-status').textContent=u?(inView?'Beam eligible · ':'Outside beam · ')+u.id:`${s.access_users} of ${snapshot.users.length} users in beam`;
  this.$('selected-status').style.color=inView?BLUE:RED;this.$('best').disabled=!inBeam.length;
  this.$('position').textContent=`${number(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${number(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
  setSatelliteTrigger(this.$('satellite'),s,s.orbit_color);
  this.$('overhead').textContent='Over Saudi Arabia · '+(overhead.map(pass=>snapshot.satellites[pass.index].name).join(', ')||'None');
  const track=snapshot.geometric_links[0];
  this.$('tracking').textContent=track?`Dashed tracking line · ${snapshot.satellites[track.satellite_index].name} → ${u?.id??region.name}`:'No tracking line in view';
  this.$('visible').textContent=`${this.state.region} · ${snapshot.satellites.filter(v=>v.access_users>0).length} satellites with beam access`;
  this.$('regional-count').textContent=`${snapshot.users.length} · all satellites`;
  this.$('connected-now').textContent=snapshot.counts.strong;this.$('covered-now').textContent=snapshot.counts.partial;this.$('uncovered-now').textContent=snapshot.counts.total-snapshot.counts.connected;
  this.$('user-readout').hidden=!u;
  if(u){
   const link=u.assignedRadio,assigned=snapshot.satellites[u.assigned];
   const reason=!assigned?'No eligible beam':!link?.connected?'Below the two-way SNR threshold':u.packets.strong?'Strong packet delivery':u.packets.connected?'Partial packet delivery':'No two-way packets delivered';
   const metric=(direction,delivered)=>direction?`${delivered}/${u.packets.samples} delivered · ${snrLabel(direction)} · BER ${direction.ber.toExponential(2)} · expected ${direction.goodput.toFixed(1)} bit/s`:'—';
   this.$('user-heading').textContent=u.id+' · '+reason;
   this.$('user-beam').textContent=assigned?.name??'None';
   this.$('user-exchanges').textContent=u.packets.samples?`${u.packets.exchanges} / ${u.packets.samples} on this beam`:'—';
   this.$('user-probability').textContent=link?number(100*link.exchangeProbability,2)+'%':'—';
   this.$('user-ul').textContent=metric(link?.ul,u.packets.uplink);this.$('user-dl').textContent=metric(link?.dl,u.packets.downlink);
   this.$('user-range').textContent=link?number(link.range,1)+' km slant range · '+number(link.elevation,1)+'° elevation':'';
  }
  const reference=u??snapshot.users.reduce((best,v)=>v.inspectedRadio&&(!best||v.inspectedRadio.elevation>best.inspectedRadio.elevation)?v:best,null);
  const radio=this.data.radio,link=reference?.inspectedRadio;
  for(const [key] of directions){
   this.$(key+'-freq').textContent=radio?(radio[key+'_hz']/1e9).toFixed(3)+' GHz':'';
   this.$(key+'-value').textContent=link?link[key].snr.toFixed(2):'—';
   this.$(key+'-unit').hidden=!link;
  }
  this.$('overflight').disabled=!this.overflightTimes().length;
  this.renderServiceCounts(snapshot.packet_time_s,s);
  for(const button of this.$('legend').querySelectorAll('button'))button.setAttribute('aria-pressed',String(+button.dataset.satellite===this.state.sat));
  this.drawUsers(snapshot.users);this.playback();
 }
 renderServiceCounts(time,satellite){
  const regions=this.data.satelliteUsersByRegion(time,satellite.index);
  paintGauges(key=>this.$(key),this.regionGauges,regions,this.state.region,satellite);
 }
 // Lay out the same coordinates at the current zoom. Keep the symbols legible
 // and the distance key fixed to the edge of the viewport.
 layoutUsers(){
  if(!this.mapPoints?.length)return;
  const map=this.$('map'),w=map.clientWidth,h=map.clientHeight;
  if(!w||!h)return;
  const svg=map.querySelector('svg'),view=this.mapZoom.view;
  const expanded=this.$('map-dialog').open;
  const size=expanded?Math.min(1.6,Math.max(1,h/275)):Math.min(1.1,Math.max(.72,h/155));
  const margin=expanded?Math.max(27,16*size):16;
  const xs=this.mapPoints.map(p=>p.x),ys=this.mapPoints.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const scale=Math.max(1,Math.min((w-2*margin)/Math.max(x1-x0,.5),(h-2*margin)/Math.max(y1-y0,.5)))*view.scale;
  const ox=(.5+view.dx)*w-(x0+x1)/2*scale,oy=(.5+view.dy)*h+(y0+y1)/2*scale;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const step=niceStep((expanded?120:63)/scale)*scale;
  let grid='';
  for(let x=(ox%step+step)%step;x<w;x+=step)grid+=`M${x} 0V${h}`;
  for(let y=(oy%step+step)%step;y<h;y+=step)grid+=`M0 ${y}H${w}`;
  svg.querySelector('.map-grid').setAttribute('d',grid);
  for(const p of this.mapPoints){
   const node=this.userMarkers.get(p.id),x=ox+p.x*scale,y=oy-p.y*scale;
   node.setAttribute('transform',`translate(${x} ${y}) scale(${size})`);
   node.setAttribute('tabindex',x<0||x>w||y<0||y>h?'-1':'0');
  }
  const km=niceStep(Math.min(expanded?94:54,w*.23)/scale);
  svg.querySelector('.map-north').setAttribute('x',w-9);
  svg.querySelector('.map-reference path').setAttribute('d',`M10 ${h-22}v4h${km*scale}v-4`);
  const distance=svg.querySelector('.map-distance');
  distance.setAttribute('y',h-4);
  distance.textContent=km<1?Math.round(km*1000)+' m':km+' km';
 }
 drawUsers(users){
  if(this.mapRegion!==this.state.region){
   const lat=mean(users.map(u=>u.lat)),lon=mean(users.map(u=>u.lon));
   const points=users.map(u=>({id:u.id,x:(u.lon-lon)*111.195*Math.cos(lat*Math.PI/180),y:(u.lat-lat)*111.195}));
   this.mapPoints=points;
   const people=points.map(p=>`<g data-user="${esc(p.id)}" role="button" tabindex="0" class="eh-person"><circle class="eh-selection" r="13" fill="${BLUE}20" stroke="${BLUE}" stroke-width="1.3"/><circle r="10" fill="transparent"/><circle cy="-7" r="2.3" fill="currentColor"/><path d="M0-3V5M-4 1L0-3 4 1M-3 10L0 5 3 10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/><title></title></g>`).join('');
   const map=this.$('map');
   map.innerHTML=`<svg role="group" aria-label="${esc(this.state.region)} users"><path class="map-grid" stroke="#8298aa22" fill="none"/>${people}<g class="map-reference" pointer-events="none" fill="#98adbf" font-size="11"><text class="map-north" y="16" text-anchor="end">N ↑</text><path stroke="currentColor" fill="none"/><text class="map-distance" x="10"/></g></svg>`;
   this.userMarkers=new Map(Array.from(map.querySelectorAll('[data-user]'),node=>[node.dataset.user,node]));
   this.mapRegion=this.state.region;
   this.mapZoom.reset();
  }
  for(const user of users){
   const node=this.userMarkers.get(user.id),selected=String(user.id===this.state.user);
   if(node.getAttribute('aria-pressed')!==selected)node.setAttribute('aria-pressed',selected);
   const status=user.status==='Good'?'strong packet delivery':user.status==='Weak'?'partial packet delivery':user.visible?'beam assigned, no two-way service':'no beam';
   const label=user.id+' · '+status+(user.visible?' · '+this.manifest.satellites[user.assigned].name:'');
   if(node.getAttribute('aria-label')===label)continue;
   node.dataset.status=user.status;node.style.color=user.status==='Good'?GREEN:user.status==='Weak'?AMBER:RED;
   node.setAttribute('aria-label',label);node.lastElementChild.textContent=label;
  }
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
 }
 pause(){this.state.play=false;cancelAnimationFrame(this.raf);this.raf=null;this.playback()}
 startAnimation(){
  if(this.raf)return;const tick=now=>{this.raf=null;if(!this.visible||!this.state.play||!this.sim)return;const dt=document.hidden?0:Math.max(0,Math.min(.25,(now-this.last)/1000));this.last=now;
   this.state.time=Math.min(this.sim.replayDuration,this.state.time+dt*this.state.speed);const frame=Math.floor(this.state.time);
   if(frame!==this.frame){this.frame=frame;this.update()}else if(now-(this.lastDraw||0)>65){this.scene.animate({time_s:this.state.time});this.lastDraw=now;this.playback()}
   if(this.state.time>=this.sim.replayDuration)this.pause();else this.raf=requestAnimationFrame(tick);
  };this.last=performance.now();this.raf=requestAnimationFrame(tick);
 }
 fail(error,initial=false){this.onError(error);if(initial){this.scene?.dispose();this.scope?.dispose();this.host.innerHTML=`<div class="eh-loading" role="alert"><p>${esc(error.message||error)}</p><button class="eh-primary" data-eh="retry">Retry loading</button></div>`;this.$('retry').onclick=()=>this.init()}else{this.pause();this.loading=true;this.controlsDisabled(true);this.$('loading').hidden=false;this.$('loading').innerHTML=`<p>${esc(error.message||error)}</p><button data-eh="retry">Retry</button>`;this.$('retry').onclick=()=>this.loadWindow().catch(e=>this.fail(e))}}
 show(){this.visible=true;this.host.hidden=false;requestAnimationFrame(()=>this.resize())}
 hide(){this.mapZoom?.close();this.visible=false;this.phaseOne?.stop();this.phaseTwo?.stop();this.pause();this.host.hidden=true}
 resize(){if(this.$('sim-pane')?.hidden)return;this.scene?.resize();this.scope?.resize()}
 dispose(){this.mapObserver?.disconnect();this.sequence++;this.phaseOne?.dispose();this.phaseTwo?.stop();this.pause();this.scene?.dispose();this.scope?.dispose();this.host.replaceChildren()}
}
