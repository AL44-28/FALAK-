import {recordedGroundTrails,regionTrackingLink} from './pass-tracking.js?v=saudi-shell-2';
import {directionalRadio,snrLabel} from './directional-radio.js?v=user-packets-1';
import {orbitColor} from './craft-renderer.js';
import {bindSatellitePicker,setSatelliteTrigger} from './satellite-picker.js?v=fleet-1';
import {serviceRail,bindGauges,paintGauges,originalCoverage,linkPair,directions} from './mission-instruments.js?v=rail-1';
import {simulation} from './probability-simulation.js?v=original-control-1';
import {createScene} from './scene.js?v=globe-3';
import {OrbitPlayback,frameDelta} from './orbit-playback.js?v=saudi-shell-2';
import {createScope} from './scope.js?v=rail-1';
import {UsersViz,geoRings} from './users-viz.js?v=rail-1';
import {missionColors,serviceColors as colors} from './mission-palette.js';
import {advancePlayback} from './playback.js?v=constant-speed-20261206';

const $=id=>document.getElementById(id);
const state={time:0,region:0,sat:3,user:1,play:false,speed:100,page:'dashboard',source:0,destination:1,failed:false,showLinks:false};
let meta,snap,regionalSnap,network,scene,scope,usersViz,probability,ready=false,drawing=false;
let insights,missionGauges;
const instrument=key=>document.querySelector('[data-mc="'+key+'"]');
let enhancement,enhancementLoading,whatIf,whatIfLoading;
let last=performance.now(),playhead=0,orbitPlayback,saudiRings;
const labels={Good:'Strong',Weak:'Weak',Outage:'No connection'};
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=(v,n=1)=>v==null||!Number.isFinite(+v)?'—':Number(v).toLocaleString('en',{maximumFractionDigits:n});
const clock=s=>`${String(Math.floor(s/3600)).padStart(2,'0')}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,6000)}
function error(e){console.error(e);toast(e.message||String(e))}
function run(action){try{const r=action();r?.catch?.(error)}catch(e){error(e)}}
function playback(){
 const play=$('play');
 if(play.classList.contains('playing')!==state.play){
  play.classList.toggle('playing',state.play);play.querySelector('span').textContent=state.play?'Pause':'Play';
  play.setAttribute('aria-label',state.play?'Pause simulation':'Play simulation');
  play.querySelector('svg').innerHTML=state.play?'<path d="M8 5v14M16 5v14"/>':'<use href="#i-play"/>';
 }
 $('timeline').value=state.time;$('timeReadout').textContent=clock(playhead);$('speed').value=String(state.speed);
 $('passSpeed').textContent=`${format(state.speed)}×`;
 $('passSpeed').title='Constant playback speed throughout the recorded trajectory.';
 if(meta&&$('simClock'))$('simClock').textContent=new Date(Date.parse(meta.epoch)+state.time*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour12:false});
}
function stop(){state.play=false;last=performance.now();playback()}
function selectedUser(){return regionalSnap.users.find(u=>u.id===state.user)||regionalSnap.users[0]}
function info(){
 const s=snap.satellites[state.sat],accent=orbitColor(meta,s);
 setSatelliteTrigger($('satSelect'),s,accent);
 $('satState').textContent=s.access_users?'In view':'Out of view';$('satState').classList.toggle('in-view',!!s.access_users);
 $('satVelocity').textContent=format(s.velocity_km_s,2)+' km/s';$('satInclination').textContent=format(s.inclination_deg,1)+'°';
 $('satLatLon').textContent=`${format(Math.abs(s.lat),2)}° ${s.lat>=0?'N':'S'} / ${format(Math.abs(s.lon),2)}° ${s.lon>=0?'E':'W'}`;
 $('satCovered').textContent=s.access_users+'/'+meta.regions[state.region].user_count;$('satConnected').textContent=s.service_users+'/'+meta.regions[state.region].user_count;
 $('radioUL').textContent=(meta.radio.ul_hz/1e9).toFixed(3)+' GHz';$('radioDL').textContent=(meta.radio.dl_hz/1e9).toFixed(3)+' GHz';
 const cells=simulation.frameAt(simulation.idx(state.time)).cells[state.region][state.sat];
 const best=cells.reduce((a,b)=>b.access&&(!a||b.elevation>a.elevation)?b:a,null);
 const radio=directionalRadio(best,simulation.radio,simulation.config.threshold);
 $('satElevation').textContent=format(Math.max(...cells.map(c=>c.elevation)),1)+'°';
 for(const [key] of directions){
  instrument(key+'-value').textContent=radio?radio[key].snr.toFixed(2):'—';
  instrument(key+'-unit').hidden=!radio;
 }
 const byCity=meta.regions.map((_,i)=>originalCoverage(i===state.region?regionalSnap:simulation.regionSnapshot(state.time,i),state.sat));
 paintGauges(instrument,missionGauges,byCity,meta.regions[state.region].name,s,true);
 $('regionSelect').value=String(state.region);
 const visibleCount=snap.satellites.filter(s=>s.access_users>0).length;
 $('regionSummary').textContent=`${meta.regions[state.region].name} · ${visibleCount} ${visibleCount===1?'satellite':'satellites'} in view`+(snap.geometric_links?.length?' · Tracking '+snap.satellites[snap.geometric_links[0].satellite_index].name:'')+(snap.ground_tracks?.length?' · Over Saudi Arabia: '+snap.ground_tracks.map(t=>t.name).join(', '):'');
 const legend=$('sceneLegend');
 if(!legend.childElementCount){
  legend.innerHTML=meta.satellites.map(s=>`<button type="button" data-legend-sat="${s.index}" style="--satellite-color:${orbitColor(meta,s)}"><i style="background:${orbitColor(meta,s)}"></i>${escape(s.name)}</button>`).join('');
  legend.onclick=e=>{const button=e.target.closest('[data-legend-sat]');if(button){chooseSat(+button.dataset.legendSat);openDetail('satellite',button)}};
 }
 if(legend.dataset.selected!==String(state.sat)){
  for(const button of legend.children){
   const active=+button.dataset.legendSat===state.sat;
   button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
  }
  legend.dataset.selected=String(state.sat);
 }
}
function showUser(){
 if(!snap)return;const u=selectedUser();$('selectedPanel').hidden=false;
 const assigned=u.serving_index??u.candidate_index,group=simulation.groups[state.region];
 const j=group.findIndex(i=>meta.users[i].id===u.id);
 const link=assigned!=null&&j>=0?directionalRadio(simulation.cell(simulation.idx(state.time),state.region,assigned,j),simulation.radio,simulation.config.threshold):null;
 const row=(k,v)=>`<div class="detail-row"><span>${escape(k)}</span><strong>${escape(v)}</strong></div>`;
 $('selectedContent').innerHTML=`<h2>User ${String(u.id).padStart(2,'0')}</h2><p style="color:${colors[u.status]}">${labels[u.status]}</p>`+
 row('Region',u.region)+row('Connection mode','Automatic network')+row('Serving satellite',u.serving_satellite||'—')+row('Assigned satellite',u.candidate||'—')+row('SNR',u.snr_db==null?'—':format(u.snr_db,2)+' dB')+
 row('Uplink SNR',snrLabel(link?.ul))+row('Downlink SNR',snrLabel(link?.dl))+row('BER',u.ber==null?'—':u.ber.toExponential(2))+row('RF design margin',u.margin_db==null?'—':format(u.margin_db,2)+' dB')+
 row('UL / DL delivery',format(u.ul_delivery_fraction*100,0)+'% / '+format(u.dl_delivery_fraction*100,0)+'%')+row('Expected two-way success',u.p_success==null?'—':format(u.p_success*100,2)+'%')+row('Classification','Expected packet delivery')+row('UL / DL goodput',format(u.ul_bps)+' / '+format(u.dl_bps)+' bit/s')+row('Elevation',format(u.elevation_deg)+'°')+row('Slant range',format(u.range_km)+' km')+
 row('Position',format(u.lat,5)+'°, '+format(u.lon,5)+'°')+(u.reason?`<p class="user-reason">${escape(u.reason)}</p>`:'');
}
function refresh(){
 if(!ready||drawing)return;drawing=true;
 try{
  snap=simulation.snapshot(state.time,state.region,state.sat);regionalSnap=simulation.regionSnapshot(state.time,state.region);network=simulation.network(state.time,state.source,state.destination,state.failed);
  // Color the displayed frame without changing the recorded state.
  for(const s of snap.satellites)s.orbit_color=meta.satellites[s.index].orbit_color;
  const beams=regionalSnap.allocated_satellites;
  snap.dual_footprints=beams.map(i=>({satellite_index:i,color:meta.satellites[i].color,points:simulation.footprint(snap.time_index,state.region,i)}));
  snap.geometric_links=regionTrackingLink(snap,meta.regions[state.region],simulation.centers[state.region],simulation.config,[state.sat,...beams]);
  snap.ground_tracks=recordedGroundTrails(simulation,snap,saudiRings);
  playback();info();
  if(state.page==='dashboard'){scene.update({...snap,render_frame:orbitPlayback.at(playhead),footprint:[],users:regionalSnap.users,counts:regionalSnap.counts},network,state);scope.update(snap,state);usersViz.update(regionalSnap,state,snap.ground_tracks)}
  if(!$('selectedPanel').hidden)showUser();if($('analysisDialog').open){probability?.sync();insights?.update()}
 }finally{drawing=false}
}
function setTime(t,fromPlayback=false){state.time=Math.max(meta.times[0],Math.min(orbitPlayback.duration,simulation.meta.times[simulation.idx(t)]));if(!fromPlayback)playhead=state.time;refresh()}
function chooseRegion(index,focus=true){if(!ready)return;stop();state.region=Number(index);state.user=meta.users.find(u=>u.region_index===state.region).id;refresh();if(focus&&state.page==='dashboard')scene.region(state.region)}
function chooseSat(index){if(!ready)return;stop();state.sat=(Number(index)+meta.satellites.length)%meta.satellites.length;probability?.setPrimary(state.sat);refresh()}
function chooseUser(id,open=true){if(!ready)return;stop();const u=meta.users.find(x=>x.id===+id);if(!u)return;state.region=u.region_index;state.user=u.id;refresh();if(open){if($('userMapDialog').open)$('userMapDialog').close();showUser()}}

// Expand only the active replay. Its globe, selection and playback stay mounted.
let expandedOrbit=null;
function paintOrbitButton(button,expanded){
 const name=expanded?'Exit full screen':'Full screen';
 button.title=name;
 button.setAttribute('aria-label',name);
 button.setAttribute('aria-pressed',String(expanded));
 button.querySelector('span').textContent=name;
 button.querySelector('use').setAttribute('href',expanded?'#i-contract':'#i-expand');
}
function closeOrbit(){
 if(!expandedOrbit)return;
 const {button,scroll,native}=expandedOrbit;
 expandedOrbit=null;
 document.body.classList.remove('orbit-full');
 paintOrbitButton(button,false);
 if(native&&document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
 button.focus({preventScroll:true});
 window.scrollTo({top:scroll,behavior:'instant'});
}
async function expandOrbit(button){
 if(expandedOrbit)return closeOrbit();
 const view=expandedOrbit={button,scroll:window.scrollY,native:false};
 $('selectedPanel').hidden=true;
 document.body.classList.add('orbit-full');
 paintOrbitButton(button,true);
 if(!document.fullscreenEnabled||document.fullscreenElement)return;
 try{
  await document.documentElement.requestFullscreen();
  if(expandedOrbit===view)view.native=true;
  else if(!expandedOrbit&&document.fullscreenElement===document.documentElement)await document.exitFullscreen();
 }catch{
  // Keep the edge-to-edge layout when the browser only supports in-page viewing.
 }
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-orbit-full]');
 if(button)run(()=>expandOrbit(button));
});
document.addEventListener('fullscreenchange',()=>{
 if(expandedOrbit?.native&&!document.fullscreenElement)closeOrbit();
});
addEventListener('keydown',event=>{
 if(event.key==='Escape'&&expandedOrbit&&!document.querySelector('dialog[open]')&&$('selectedPanel').hidden)closeOrbit();
});

let showFrame,slideIndex=1;
const showHost=$('presentationPage');
const relay=(action,value)=>showFrame?.contentWindow?.postMessage({source:'falak-host',action,value},location.origin);
const locate=()=>showHost.style.setProperty('--deck-top',document.querySelector('.app-header').getBoundingClientRect().height+'px');
new ResizeObserver(locate).observe(document.querySelector('.app-header'));
function focusMode(value){
 showHost.classList.toggle('focus-mode',value);
 relay('full',value);
}
function leaveSlides(){
 if(!showFrame)return;
 relay('pause');
 if(document.fullscreenElement===showHost)document.exitFullscreen().catch(()=>{});
 focusMode(false);
}
async function toggleSlidesFull(){
 if(document.fullscreenElement===showHost)return document.exitFullscreen();
 if(showHost.classList.contains('focus-mode'))return focusMode(false);
 try{await showHost.requestFullscreen()}catch{focusMode(true)}
}
document.addEventListener('fullscreenchange',()=>{if(state.page==='presentation')focusMode(document.fullscreenElement===showHost)});
function openSlides(at=slideIndex){
 if(!ready)return;
 slideIndex=Math.min(12,Math.max(1,Number(at)||1));
 page('presentation','presentation/'+slideIndex);
 window.scrollTo({top:0});locate();
 if(!showFrame){
  showFrame=document.createElement('iframe');
  showFrame.title='TE311 · FALAK Presentation';
  showFrame.src='./presentation/index.html?host=falak&v=show-2#'+slideIndex;
  showHost.append(showFrame);
 }else relay('goto',slideIndex);
 showFrame.focus();
}
addEventListener('message',e=>{
 if(e.origin!==location.origin||!showFrame||e.source!==showFrame.contentWindow||e.data?.source!=='falak-presentation')return;
 const {event,detail}=e.data;
 if(state.page!=='presentation'){if(event==='ready')relay('pause');return}
 if(event==='ready'){showFrame.focus();relay('goto',slideIndex)}
 if(event==='slide'&&Number.isInteger(detail)&&detail>=1&&detail<=12){
  slideIndex=detail;history.replaceState(null,'','#presentation/'+slideIndex)
 }
 if(event==='fullscreen')run(toggleSlidesFull);
 if(event==='simulation'&&detail==='enhancement')run(openEnhancement);
});
function page(name,fragment=name){
 closeOrbit();
 if(state.page==='presentation'&&name!=='presentation')leaveSlides();
 showHost.hidden=name!=='presentation';
 if(!ready)return;stop();enhancement?.hide();whatIf?.hide();state.page=name;
 $('whatIfPage').hidden=name!=='what-if';
 $('dashboardPage').hidden=name!=='dashboard';$('enhancementPage').hidden=name!=='enhancement';
 $('baselineTimeline').hidden=name!=='dashboard';$('selectedPanel').hidden=true;
 for(const [id,p]of [['navDashboard','dashboard'],['navEnhancement','enhancement'],['navWhatIf','what-if'],['navPresentation','presentation']]){const active=name===p;$(id).classList.toggle('active',active);if(active)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current')}
 history.replaceState(null,'','#'+fragment);
 if(name==='what-if'||name==='presentation')return;
 if(name!=='enhancement')refresh();
 requestAnimationFrame(()=>{if(state.page!==name)return;if(name==='dashboard'){scene.resize?.();scope.resize?.();usersViz.update(regionalSnap,state)}else enhancement?.resize()});
}
async function openWhatIf(){
 if(!ready)return;
 page('what-if');window.scrollTo({top:0});
 const host=$('whatIfPage');
 if(!whatIf&&!whatIfLoading){
  host.textContent='Preparing your constellation…';
  whatIfLoading=import('./whatif/view.js?v=playback-3').then(({WhatIf})=>WhatIf.load(host,meta.radio));
 }
 try{
  whatIf??=await whatIfLoading;
  if(state.page==='what-if')whatIf.show();
 }catch(e){
  whatIfLoading=undefined;
  host.innerHTML='Could not load What If. <button>Retry</button>';
  host.querySelector('button').onclick=()=>run(openWhatIf);
  error(e);
 }
}
async function openEnhancement(view='simulation',step){
 if(!ready)return;
 const fragment=view==='phase'?'phase1/'+step:view==='validation'?'phase2/'+step:'enhancement';
 page('enhancement',fragment);window.scrollTo({top:0});
 const host=$('enhancementPage');
 if(!enhancementLoading&&!enhancement){
  host.innerHTML='<div class="enh-loading" role="status">Loading Enhancement FALAK…</div>';host.setAttribute('aria-busy','true');
  enhancementLoading=(async()=>{const {EnhancementDashboard}=await import('./enhancement-dashboard.js?v=globe-3');const view=new EnhancementDashboard(host,{duration:orbitPlayback.duration,onError:error});enhancement=view;await view.init();return view})();
 }
 try{if(enhancementLoading)await enhancementLoading;host.setAttribute('aria-busy','false');if(state.page==='enhancement'){
   enhancement.show();await enhancement.switchView(view,step);
  }else enhancement.hide()}
 catch(e){enhancement?.dispose?.();enhancement=undefined;host.replaceChildren();const message=document.createElement('p');message.className='enh-loading';message.textContent='Enhancement data could not load: '+e.message;const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>run(()=>openEnhancement(view,step));host.append(message,retry);host.setAttribute('aria-busy','false');error(e)}
 finally{enhancementLoading=undefined}
}
// Load only the selected object's analysis when the visitor asks for it.
let detailModules, detailRequest=0;
function openDetail(kind, origin=document.activeElement){
 const request=++detailRequest;
 run(async()=>{
  stop();
  if(!insights){
   detailModules??=Promise.all([import('./probability-dashboard.js?v=context-only-1'),import('./context-panels.js?v=context-only-1')]);
   let modules;
   try{modules=await detailModules}catch(error){detailModules=null;throw error}
   if(request!==detailRequest||state.page!=='dashboard')return;
   const [{ProbabilityDashboard},{ContextPanels}]=modules;
   probability=new ProbabilityDashboard($('probabilityDashboard'),simulation,{
    state:()=>state,error,region:i=>chooseRegion(i,false),user:i=>chooseUser(i,false),satellite:chooseSat,
    time:t=>{stop();setTime(t)},configure:c=>{stop();simulation.configure(c);refresh()},onResult:()=>insights?.update()
   }).init();
   insights=new ContextPanels($('analysisDialog'),probability,simulation,{state:()=>state,pause:stop});
  }
  if(request!==detailRequest||state.page!=='dashboard')return;
  probability.setPrimary(state.sat);insights.open(kind,origin);
 });
}
function bind(){
 document.querySelectorAll('[data-insight]').forEach(button=>{button.onclick=()=>openDetail(button.dataset.insight,button)});
 $('navDashboard').onclick=()=>{page('dashboard');window.scrollTo({top:0,behavior:'smooth'})};
 document.querySelector('.wordmark').onclick=e=>{e.preventDefault();page('dashboard');scene.home()};
 $('navEnhancement').onclick=()=>run(openEnhancement);
 $('navPresentation').onclick=()=>run(()=>openSlides());
 $('navWhatIf').onclick=()=>run(openWhatIf);
 bindSatellitePicker($('satSelect'),meta.satellites,index=>run(()=>chooseSat(index)));
 $('prevSat').onclick=()=>run(()=>chooseSat(state.sat-1));$('nextSat').onclick=()=>run(()=>chooseSat(state.sat+1));
 instrument('service-regions').onclick=e=>{
  const city=e.target.closest('[data-service-region]');
  if(city)run(()=>chooseRegion(meta.regions.findIndex(r=>r.name===city.dataset.serviceRegion),false));
 };
 $('regionSelect').onchange=e=>run(()=>chooseRegion(+e.target.value));$('closeUser').onclick=()=>$('selectedPanel').hidden=true;
 $('focusSaudi').onclick=()=>scene.home();
 $('play').onclick=()=>{if(state.time>=orbitPlayback.duration)setTime(0);state.play=!state.play;last=performance.now();playback()};
 $('reset').onclick=()=>run(()=>{stop();setTime(0)});$('stepBack').onclick=()=>run(()=>{stop();setTime(state.time-meta.step_s)});$('stepForward').onclick=()=>run(()=>{stop();setTime(state.time+meta.step_s)});
 $('timeline').oninput=e=>{const value=Number(e.target.value);run(()=>{stop();setTime(value)})};$('speed').onchange=e=>{state.speed=Number(e.target.value);last=performance.now();playback()};
 $('openDistribution').onclick=()=>openDetail('satellite');
 const mapDialog=$('userMapDialog'),userCard=$('regionalUsers'),mapHost=userCard.parentElement,expand=$('expandUserMap');
 const mapToggle=$('toggleSaudiMap');
 mapToggle.onclick=()=>{
  const saudi=userCard.classList.toggle('show-saudi');
  mapToggle.setAttribute('aria-pressed',String(saudi));
  mapToggle.title=saudi?'Show individual users':'Show Saudi map';mapToggle.setAttribute('aria-label',mapToggle.title);
  usersViz.resize();
 };
 expand.onclick=()=>{if(mapDialog.open){mapDialog.close();return}mapDialog.append(userCard);expand.textContent='×';expand.title='Close user map';expand.setAttribute('aria-label','Close user map');expand.setAttribute('aria-expanded','true');mapDialog.showModal();usersViz.resize()};
 mapDialog.onclose=()=>{mapHost.append(userCard);expand.innerHTML='<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="M14 3h7v7M21 3l-8 8M10 21H3v-7M3 21l8-8"/></svg>';expand.title='Expand user map';expand.setAttribute('aria-label','Expand user map');expand.setAttribute('aria-expanded','false');usersViz.resize()};
 mapDialog.onclick=e=>{if(e.target===mapDialog){const r=mapDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)mapDialog.close()}};
 $('radioInfo').onclick=()=>toast(`QPSK · ${meta.radio.phy_rate_bps/1000} kbit/s · UE ${meta.radio.ue_power_dbm} dBm · EIRP ${meta.radio.eirp_density_dbw_mhz} dBW/MHz`);
 addEventListener('keydown',e=>{if(e.key==='Escape')$('selectedPanel').hidden=true});document.addEventListener('visibilitychange',()=>{last=performance.now()});
}
async function init(){
 await simulation.init('./data/orbit-design-10-satellites.json');orbitPlayback=new OrbitPlayback(simulation);meta=missionColors(simulation.meta);state.time=Math.min(state.time,meta.times.at(-1));
 playhead=state.time;
 $('totalSatellites').textContent=meta.satellites.length;$('totalRegions').textContent=meta.regions.length;$('totalUsers').textContent=meta.users.length;
 const opening=simulation.snapshot(state.time,state.region,state.sat);const available=opening.satellites.filter(s=>s.access_users>0).sort((a,b)=>(b.mean_margin_db??-Infinity)-(a.mean_margin_db??-Infinity));if(available.length)state.sat=available[0].index;
 $('loadingText').textContent='Preparing Earth and spacecraft…';$('timeline').step=meta.step_s;$('timeline').max=orbitPlayback.duration;$('timeEnd').textContent=clock(orbitPlayback.duration);
 const cities=meta.regions.map((r,i)=>[r.name,simulation.groups[i].map(j=>meta.users[j])]);
 $('missionViewport').insertAdjacentHTML('afterbegin',serviceRail('mc',cities));
 missionGauges=bindGauges(instrument('service-regions'));
 $('missionRf').innerHTML=linkPair('mc');
 $('regionSelect').innerHTML=meta.regions.map((r,i)=>`<option value="${i}">${escape(r.name)}</option>`).join('');
 const handlers={sat:i=>run(()=>{chooseSat(i);openDetail('satellite')}),region:i=>run(()=>chooseRegion(i)),user:id=>run(()=>chooseUser(id))};
 [scene,scope]=await Promise.all([createScene('earthScene',meta,handlers,simulation),createScope('satScopeScene',meta,simulation)]);
 usersViz=await new UsersViz({userMap:'userMap',saudiMap:'saudiMap',stateCounts:'stateCounts'},meta,{user:id=>run(()=>chooseUser(id)),region:i=>run(()=>chooseRegion(i))}).init();
 saudiRings=geoRings(usersViz.geo);
 bind();ready=true;refresh();document.body.dataset.ready='true';document.body.dataset.renderer=scene.kind||'webgl';scene.resize?.();scope.resize?.();
 const route=()=>{
  // Old editor bookmarks now lead to their corresponding simulation.
  if(['#dashboard','#original-control','#scenarios'].includes(location.hash))return page('dashboard');
  if(['#enhancement','#enhancement-python'].includes(location.hash))return openEnhancement();
  if(/^#presentation(?:\/|$)/.test(location.hash))return openSlides(location.hash.split('/')[1]||1);
  if(location.hash==='#what-if')return openWhatIf();
  if(/^#phase1(?:\/|$)/.test(location.hash))return openEnhancement('phase',location.hash.split('/')[1]||'fleet');
  if(/^#phase2(?:\/|$)/.test(location.hash))return openEnhancement('validation',location.hash.split('/')[1]||'probability');
 };
 window.addEventListener('hashchange',()=>run(route));
 await route();
 const splash=$('loading');
 splash.classList.add('is-ready');
 Promise.allSettled(splash.getAnimations?.().map(a=>a.finished) ?? []).then(()=>splash.remove());
}
function animate(now){
 const dt=frameDelta(now,last);last=now;requestAnimationFrame(animate);
 if(!ready||!state.play||document.hidden)return;
 run(()=>{playhead=Math.min(orbitPlayback.duration,advancePlayback(playhead,dt,state.speed,orbitPlayback.duration));
  const next=simulation.meta.times[simulation.idx(playhead+1e-9)];
  if(next!==state.time)setTime(next,true);
  else if(state.page==='dashboard')scene.animate?.(orbitPlayback.at(playhead));
  $('timeReadout').textContent=clock(playhead);
  if(playhead>=orbitPlayback.duration)stop();
 });
}
requestAnimationFrame(animate);
init().catch(e=>{console.error(e);$('loadingText').textContent=e.message||String(e);const button=document.createElement('button');button.textContent='Reload';button.onclick=()=>location.reload();$('loadingText').after(button)});
