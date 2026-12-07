import {Simulation, ecef, geometry} from './simulation.js?v=fifteen-20261207';
import {settings, radioFor, link, userGeometry, delivery} from './probability-core.js?v=fifteen-20261207';
import {json2satrec,sgp4} from './vendor/satellite/satellite.es.js';
import {deriveOrbitalDesign} from './orbital-design.js?v=existing-planes-20261207';
import {createAllocationTimeline} from './allocation-policy.js?v=fifteen-20261207';
import {decodeAllocationFrame} from './allocation-schedule.js?v=fifteen-20261207';

const states=['Outage','Weak','Good'];
async function read(url){const r=await fetch(new URL(url,import.meta.url));if(!r.ok)throw Error('Could not load '+url);return r}
export function validateScheduleBinding(policy,audit,design,manifest,omm){
 // Recomputed floating-point SGP4 buffers need not be byte-identical across
 // JavaScript engines. Bind the schedule to exact inputs and independently
 // checked positions, while retaining both runtime and audit buffer hashes.
 if(policy.design_id!==design.id||audit.design_id!==design.id||policy.active_data_sha256!==audit.active_data_sha256)throw Error('Allocation schedule design identity mismatch');
 if(policy.baseline_probability_sha256!==manifest.baseline_sha256||policy.source_omm_sha256!==manifest.source_omm_sha256)throw Error('Allocation schedule source mismatch');
 if(policy.samples!==manifest.samples||policy.step_s!==manifest.step_s||policy.satellite_count!==omm.length)throw Error('Allocation schedule clock mismatch');
 if((policy.protected_satellite_count??0)!==(design.protected_satellite_count??0))throw Error('Allocation schedule protected-satellite mismatch');
 const actual={mean_anomaly_deg:omm.map(o=>Number(o.MEAN_ANOMALY)),raan_deg:omm.map(o=>Number(o.RA_OF_ASC_NODE)),inclination_deg:omm.map(o=>Number(o.INCLINATION))};
 if(JSON.stringify(actual)!==JSON.stringify(audit.adopted.active_design_parameters))throw Error('Allocation schedule orbital elements mismatch');
 if(!(manifest.design_crosscheck?.samples>=4*omm.length)||manifest.design_crosscheck.samples_per_satellite?.length!==omm.length||manifest.design_crosscheck.samples_per_satellite.some(n=>n<4)||manifest.design_crosscheck.maximum_position_error_km>.002)throw Error('Allocation schedule requires independent SGP4 position checks');
}
export class ProbabilitySimulation extends Simulation{
 async init(){
  const [metaBytes,manifest,omm,response,design]=await Promise.all([read('./data/meta.json').then(r=>r.arrayBuffer()),read('./data/probability/manifest.json').then(r=>r.json()),read('./data/probability/omm.json').then(r=>r.json()),read('./data/probability/states.bin.gz'),read('./data/orbit-design.json?v=existing-planes-20261207').then(r=>r.json())]);
  const meta=JSON.parse(new TextDecoder().decode(metaBytes));
  const buffer=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(buffer.byteLength!==manifest.bytes)throw Error('Incomplete orbital dataset');
  if(crypto.subtle){const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(b=>b.toString(16).padStart(2,'0')).join('');if(hash!==manifest.sha256)throw Error('Orbital data checksum mismatch')}
  if(design.enabled){
   const active=deriveOrbitalDesign(meta,manifest,buffer,omm,design);
   if(crypto.subtle)active.manifest.sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',active.buffer))].map(b=>b.toString(16).padStart(2,'0')).join('');
   this.loadData(active.meta,active.manifest,active.buffer,active.omm);
  }else this.loadData(meta,manifest,buffer,omm);
  this.design=design;
  if(design.allocation_policy_file){
   const [policy,audit]=await Promise.all([read('./'+design.allocation_policy_file+'?v='+encodeURIComponent(design.id)).then(r=>r.json()),read('./'+design.audit_file+'?v='+encodeURIComponent(design.id)).then(r=>r.json())]);
   validateScheduleBinding(policy,audit,design,this.manifest,this.omm);
   if(crypto.subtle){const metaHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',metaBytes))].map(b=>b.toString(16).padStart(2,'0')).join('');if(metaHash!==policy.source_meta_sha256)throw Error('Allocation schedule source metadata and RF mismatch')}
   if(crypto.subtle){const userHash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(this.users))))].map(b=>b.toString(16).padStart(2,'0')).join('');if(userHash!==policy.source_users_sha256)throw Error('Allocation schedule user coordinates mismatch')}
   this.manifest.allocation_audit_data_sha256=policy.active_data_sha256;
   this.manifest.allocation_binding='Verified source checksum, exact orbital elements, user checksum, clock, RF and independent SGP4 fixtures; audit and runtime floating-point hashes are retained separately.';
   if(JSON.stringify(settings(policy.settings))!==JSON.stringify(this.config))throw Error('Allocation schedule settings mismatch');
   const bytes=Uint8Array.from(atob(policy.assignments_gzip_base64),c=>c.charCodeAt(0));
   const unpacked=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(crypto.subtle){const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',unpacked))].map(b=>b.toString(16).padStart(2,'0')).join('');if(hash!==policy.assignment_sha256)throw Error('Allocation schedule checksum mismatch')}
   this.enableFairAllocation({regionWeights:policy.region_weights,qualityFloorRatio:policy.quality_floor_ratio,protectedSatelliteCount:policy.protected_satellite_count??0});this.installAllocationSchedule(new Uint8Array(unpacked));this.designAudit=audit;
  }
  return this;
 }
 loadData(meta,manifest,buffer,omm){
  this.allocationOptions=null;this.allocationTimeline=null;this.savedAllocation=null;this.designAudit=null;this.frame=null;
  this.replayDuration=meta.times.at(-1);this.manifest=manifest;this.baseRadio={...meta.radio};this.meta={...meta,step_s:manifest.step_s,duration_s:manifest.duration_s,replay_duration_s:this.replayDuration,times:Array.from({length:manifest.samples},(_,i)=>i*manifest.step_s),service_policy:{basis:'Expected joint UL/DL packet success; Strong at the chosen probability target'},allocation_policy:{basis:'Greedy marginal packet delivery; one steerable regional beam per satellite; best allocated link per user'},provenance:{...meta.provenance,probability_dataset:manifest}};
  this.buffer=buffer;this.arr={};for(const [n,d]of Object.entries(manifest.arrays))this.arr[n]=new Float64Array(buffer,d.offset,d.length);
  this.omm=omm;this.records=omm.map(o=>json2satrec(o));this.N=manifest.samples;this.users=meta.users;this.userCount=this.users.length;
  Object.assign(this,userGeometry(meta));this.regionCounts=this.groups.map(g=>g.length);this.regionOffsets=this.groups.map(g=>g[0]);this.cache=new Map();this.config=settings();this.radio=radioFor(this.baseRadio,this.config);this.orbitFrame=null;this.orbitCache=new Map();return this;
 }
 configure(value){this.config=settings({...this.config,...value});this.radio=radioFor(this.baseRadio,this.config);this.cache.clear();this.frame=null;if(this.allocationOptions)this.enableFairAllocation(this.allocationOptions);return this.config}
 idx(t){return Math.max(0,Math.min(this.N-1,Math.floor((Number(t)||0)/this.meta.step_s)))}
 cell(k,r,s,j){const v=link(this.vec('pos_ecef',k,s),this.ground[this.groups[r][j]],this.centers[r],this.radio,this.config);return{...v,remaining_access:null}}
 cellsAt(k){return this.groups.map((ids,r)=>Array.from({length:this.meta.satellites.length},(_,s)=>ids.map((_,j)=>this.cell(k,r,s,j))))}
 enableFairAllocation({regionWeights=this.groups.map(()=>1),qualityFloorRatio=1,protectedSatelliteCount=0}={}){
  this.allocationOptions={regionWeights:[...regionWeights],qualityFloorRatio,protectedSatelliteCount};this.savedAllocation=null;this.frame=null;
  this.allocationTimeline=createAllocationTimeline({getCells:k=>this.cellsAt(k),sampleCount:this.N,regionUserCounts:this.regionCounts,regionWeights,qualityFloorRatio,protectedSatelliteCount});
  this.meta.allocation_policy={basis:protectedSatelliteCount?`Baseline greedy assignments preserved for the first ${protectedSatelliteCount} satellites; additional beams maximize eligible users and expected delivery`:'Weighted eligible-user allocation with a packet-delivery floor; one regional beam per satellite',concepts:['Bernoulli indicator','Expected value','Conditional eligibility'],region_weights:[...regionWeights],quality_floor_ratio:qualityFloorRatio,protected_satellite_count:protectedSatelliteCount,step_s:this.meta.step_s,weight:protectedSatelliteCount?'fixed regional weights; eligible user count then expected delivery':'region_weight / (1 + previous allocated eligible samples)',limits:['Instantaneous beam reassignment at stored samples; acquisition and switching delay are not modeled.']};
 }
 installAllocationSchedule(assignments){
  if(!(assignments instanceof Uint8Array)||assignments.length!==this.N*this.meta.satellites.length||assignments.some(r=>r>this.groups.length))throw Error('Invalid allocation schedule');
  if(!this.allocationTimeline)throw Error('Enable allocation policy before loading a schedule');
  this.savedAllocation=assignments.slice();this.frame=null;
 }
 frameAt(k){
  if(this.frame?.k===k)return this.frame;
  const cells=this.cellsAt(k);
  if(this.allocationTimeline){
   const allocated=this.savedAllocation?decodeAllocationFrame(this.savedAllocation,k,this.meta.satellites.length,this.groups.length):this.allocationTimeline.frameAt(k).allocated;
   this.frame={k,cells,allocated};return this.frame;
  }
  const allocated=this.groups.map(()=>[]),used=new Set(),best=this.groups.map(ids=>ids.map(()=>0));
  // Allocate each satellite once, where its beam adds the most delivered users.
  for(let pass=0;pass<this.meta.satellites.length;pass++){
   let winner=null,gain=1e-12;
   for(let s=0;s<this.meta.satellites.length;s++)if(!used.has(s))for(let r=0;r<this.groups.length;r++){
    const delta=cells[r][s].reduce((n,v,j)=>n+Math.max(0,v.p_success-best[r][j]),0);
    if(delta>gain){gain=delta;winner={r,s}}
   }
   if(!winner)break;const {r,s}=winner;used.add(s);allocated[r].push(s);best[r]=best[r].map((v,j)=>Math.max(v,cells[r][s][j].p_success));
  }
  this.frame={k,cells,allocated};return this.frame;
 }
 userRecord(v,index,s){
  const u=this.users[index],status=v?states[v.status]:'Outage';
  return {...u,candidate:s==null?null:this.meta.satellites[s].name,candidate_index:s??null,serving_satellite:v?.eligible?this.meta.satellites[s].name:null,serving_index:v?.eligible?s:null,status,reason:!v?'No allocated eligible link':!v.access?'Outside geometry limits':!v.eligible?'SNR below threshold':v.status===1?'Below delivery target':null,status_basis:this.meta.service_policy.basis,delivery_window_samples:1,ul_delivery_fraction:v?.eligible?delivery(v.pUL,this.config.copies):0,dl_delivery_fraction:v?.eligible?delivery(v.pDL,this.config.copies):0,design_margin_met:!!v?.eligible&&v.margin>=0,design_reserve_met:!!v?.eligible&&v.margin>=3,access:!!v?.access,elevation_deg:v?.elevation??null,range_km:v?.range??null,snr_db:v?.access?v.snr:null,ber:v?.access?v.ber:null,margin_db:v?.access?v.margin:null,ul_bps:v?.ul_bps??0,dl_bps:v?.dl_bps??0,p_success:v?.p_success??0,remaining_access:null};
 }
 regionSnapshot(t,r){
  const k=this.idx(t),f=this.frameAt(k),allocated=f.allocated[r],users=this.groups[r].map((index,j)=>{
   const candidates=allocated.filter(s=>f.cells[r][s][j].eligible).sort((a,b)=>f.cells[r][b][j].p_success-f.cells[r][a][j].p_success),s=candidates[0];
   return this.userRecord(s===undefined?null:f.cells[r][s][j],index,s);
  });
  return {view:'regional-network',time_s:this.meta.times[k],time_index:k,region_index:r,region:this.meta.regions[r],users,counts:Object.fromEntries(states.map(s=>[s,users.filter(u=>u.status===s).length])),allocated_satellites:allocated,serving_satellites:[...new Set(users.map(u=>u.serving_index).filter(s=>s!==null))],allocation_policy:this.meta.allocation_policy};
 }
 orbitPoints(s,k){
  if(this.orbitFrame!==k){this.orbitCache=new Map();this.orbitFrame=k}if(this.orbitCache.has(s))return this.orbitCache.get(s);
  const o=this.omm[s],record=this.records[s],period=1440/o.MEAN_MOTION,center=(Date.parse(this.meta.epoch)+this.meta.times[k]*1000-Date.parse(o.EPOCH+'Z'))/60000,R=this.arr.teme_to_itrs.subarray(k*9,k*9+9),points=[];
  for(let i=0;i<=180;i++){const v=sgp4(record,center+(i/180-.5)*period);if(!v.position||record.error)throw Error('SGP4 path calculation failed');const p=v.position;points.push([0,1,2].map(a=>R[a*3]*p.x+R[a*3+1]*p.y+R[a*3+2]*p.z))}
  this.orbitCache.set(s,points);return points;
 }
 footprint(k,r,s){
  const center=this.centers[r],p=this.vec('pos_ecef',k,s),city=this.meta.regions[r],D=Math.PI/180,la=city.lat*D,lo=city.lon*D;
  const accessible=q=>{const v=geometry(p,q,center);return v.elevation>=this.config.minElevation&&v.off_axis<=this.config.beamwidth/2};if(!accessible(ecef(city.lat,city.lon)))return[];
  return Array.from({length:65},(_,i)=>{const az=i*2*Math.PI/64,surface=d=>{const lat=Math.asin(Math.sin(la)*Math.cos(d)+Math.cos(la)*Math.sin(d)*Math.cos(az));return[(lo+Math.atan2(Math.sin(az)*Math.sin(d)*Math.cos(la),Math.cos(d)-Math.sin(la)*Math.sin(lat)))/D,lat/D]};let low=0,high=.6;for(let j=0;j<20;j++){const mid=(low+high)/2,q=surface(mid);if(accessible(ecef(q[1],q[0])))low=mid;else high=mid}return surface(low)});
 }
 snapshot(t,r,s){
  const k=this.idx(t),f=this.frameAt(k),all=f.cells[r],users=all[s].map((v,j)=>this.userRecord(v,this.groups[r][j],s));
  const satellites=all.map((q,i)=>{const geo=this.vec('geodetic',k,i),mask=q.filter(v=>v.access),mean=(a,key)=>a.length?a.reduce((n,v)=>n+v[key],0)/a.length:null;return{...this.meta.satellites[i],xyz_km:this.vec('pos_ecef',k,i),lat:geo[0],lon:geo[1],altitude_km:geo[2],velocity_km_s:Math.hypot(...this.vec('vel_teme',k,i)),mean_elevation_deg:mean(q,'elevation'),mean_range_km:mean(q,'range'),access_users:mask.length,service_users:q.filter(v=>v.eligible).length,mean_margin_db:mean(mask,'margin'),mean_snr_db:mean(mask,'snr'),mean_ber:mean(mask,'ber'),mean_dl_bps:mean(q,'dl_bps'),remaining_access:null}});
  const orbits=Array.from({length:this.meta.satellites.length},(_,i)=>this.orbitPoints(i,k));
  return{time_s:this.meta.times[k],time_index:k,region_index:r,satellite_index:s,satellites,users,regions:this.meta.regions.map((region,i)=>({...region,geometric_coverage_pct:f.cells[i][s].filter(v=>v.access).length/this.regionCounts[i]*100,service_pct:f.cells[i][s].filter(v=>v.eligible).length/this.regionCounts[i]*100})),footprint:this.footprint(k,r,s),orbit_xyz_km:orbits[s],all_orbits_xyz_km:orbits,counts:Object.fromEntries(states.map(name=>[name,users.filter(u=>u.status===name).length]))};
 }
 history(r,s,uid){
  const j=this.groups[r].findIndex(i=>this.users[i].id===uid);if(j<0)throw Error('User outside selected region');const key=`${r}:${s}:${uid}`;if(this.cache.has(key))return this.cache.get(key);
  const h={time_s:this.meta.times,user_id:uid,snr:[],ber:[],margin:[],range:[],elevation:[],ul_bps:[],dl_bps:[],p_success:[],status:[],access:[],empirical_outage_probability:[]};let outages=0;
  for(let k=0;k<this.N;k++){const v=this.cell(k,r,s,j);for(const field of ['snr','ber','margin'])h[field].push(v.access?v[field]:null);for(const field of ['range','elevation','ul_bps','dl_bps','p_success','status','access'])h[field].push(v[field]);outages+=!v.eligible;h.empirical_outage_probability.push(outages/(k+1))}
  if(this.cache.size>6)this.cache.clear();this.cache.set(key,h);return h;
 }
 access(r){return{times:this.meta.times,names:this.meta.satellites.map(s=>s.name),values:Array.from({length:this.meta.satellites.length},(_,s)=>this.meta.times.map((_,k)=>this.groups[r].some((_,j)=>this.cell(k,r,s,j).access)?1:0))}}
 network(t,source,destination,failed){const n=super.network(t,source,destination,failed);return{...n,time_s:this.meta.times[this.idx(t)]}}
 exportInputs(){return{meta:{...this.meta,radio:this.baseRadio},manifest:this.manifest,buffer:this.buffer}}
}
export const simulation=new ProbabilitySimulation();
