#!/usr/bin/env node
// Reproduce a 24-hour orbital/allocator comparison without changing active inputs.
// Usage: node tools/audit_orbit_design.mjs CANDIDATE.json BASELINE.json OUTPUT_PREFIX
// Outputs OUTPUT_PREFIX.audit.json and OUTPUT_PREFIX.allocation-policy.json.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {deriveOrbitalDesign} from '../orbital-design.js';
import {settings,radioFor,userGeometry,link} from '../probability-core.js';
import {buildAllocationSchedule,decodeAllocationFrame} from '../allocation-schedule.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const sum=values=>values.reduce((a,b)=>a+b,0);
const median=values=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2};

function observationWindow(meta,start_s,end_exclusive_s){
 const U=meta.users.length,dt=meta.step_s;
 const counts=new Float64Array(U),success=new Float64Array(U),runs=new Float64Array(U),longest=Array.from({length:U},()=>({duration_s:0,start_s:null,end_exclusive_s:null,left_censored:false,right_censored:false}));
 let samples=0;
 return{
  add(time_s,eligible,probability){
   if(time_s<start_s||time_s>=end_exclusive_s)return;
   samples++;
   for(let u=0;u<U;u++){
    counts[u]+=eligible[u];success[u]+=probability[u];runs[u]=eligible[u]?0:runs[u]+dt;
    if(runs[u]>longest[u].duration_s){const begin=time_s+dt-runs[u];longest[u]={duration_s:runs[u],start_s:begin,end_exclusive_s:time_s+dt,left_censored:begin===start_s,right_censored:time_s+dt===end_exclusive_s}}
   }
  },
  finish(){
   if(!samples)throw Error('Empty audit window');
   const per_user=meta.users.map((u,i)=>({id:u.id,region_index:u.region_index,available_samples:counts[i],outage_samples:samples-counts[i],availability:counts[i]/samples,expected_exchange_success:success[i]/samples,exchange_success_sum_over_samples:success[i],maximum_observed_outage_s:longest[i].duration_s,longest_outage:longest[i]}));
   const summarize=users=>({users:users.length,mean_availability:sum(users.map(u=>u.available_samples))/(samples*users.length),minimum_user_availability:Math.min(...users.map(u=>u.availability)),maximum_user_outage_s:Math.max(...users.map(u=>u.maximum_observed_outage_s)),mean_user_maximum_outage_s:sum(users.map(u=>u.maximum_observed_outage_s))/users.length,expected_exchange_success:sum(users.map(u=>u.exchange_success_sum_over_samples))/(samples*users.length),users_meeting_95pct:users.filter(u=>u.availability>=.95).length});
   return{start_s,end_exclusive_s,samples,step_s:dt,...summarize(per_user),regions:meta.regions.map((r,index)=>({index,name:r.name,...summarize(per_user.filter(u=>u.region_index===index))})),per_user,observations:{eligible_counts:Array.from(counts),exchange_success_sums:Array.from(success)}};
  }
 };
}

function switchingStatistics(assignments,meta,samples){
 const S=meta.satellites.length,dt=meta.step_s,allRuns=[];
 const satellites=meta.satellites.map((sat,s)=>{
  let previous=0,run=0,direct=0,activations=0,releases=0;const durations=[];
  for(let k=0;k<samples;k++){
   const owner=assignments[k*S+s];
   if(owner===previous){if(owner)run+=dt;continue}
   if(previous){durations.push(run);if(owner)direct++;else releases++}else if(owner)activations++;
   run=owner?dt:0;previous=owner;
  }
  if(previous)durations.push(run);allRuns.push(...durations);
  return{index:s,name:sat.name,direct_region_switches:direct,activations,releases,allocated_runs:durations.length,minimum_allocated_run_s:durations.length?Math.min(...durations):null,median_allocated_run_s:median(durations)};
 });
 return{direct_region_switches:sum(satellites.map(s=>s.direct_region_switches)),activations:sum(satellites.map(s=>s.activations)),releases:sum(satellites.map(s=>s.releases)),allocated_runs:allRuns.length,minimum_allocated_run_s:allRuns.length?Math.min(...allRuns):null,median_allocated_run_s:median(allRuns),satellites,basis:'Changes in assigned beam destination at stored 10-second samples; not recorded handover signaling. Boundary runs are truncated to the observation interval.'};
}

function evaluateDerived(derived,design,configuration,regionWeights,label){
 const duration=derived.manifest.duration_s,dt=derived.manifest.step_s,N=derived.manifest.samples;
 if(duration!==86400||dt!==10||N!==8641)throw Error('This audit requires the complete 86400-second record at 10-second cadence');
 const meta={...derived.meta,step_s:dt,times:Array.from({length:N},(_,k)=>k*dt)},arr={};
 for(const [key,d]of Object.entries(derived.manifest.arrays))arr[key]=new Float64Array(derived.buffer,d.offset,d.length);
 console.error(`${label}: building ${N}-frame protected allocation schedule`);
 const schedule=buildAllocationSchedule(meta,arr,configuration,{regionWeights,qualityFloorRatio:1,protectedSatelliteCount:design.protected_satellite_count||0,onProgress:(k,n)=>{if(k)console.error(`${label}: schedule ${k}/${n}`)}});
 if(schedule.assignments.length!==N*meta.satellites.length)throw Error('Unexpected allocation schedule length');
 const geo=userGeometry(meta),radio=radioFor(meta.radio,configuration),S=meta.satellites.length,U=meta.users.length;
 const sampleEligible=new Uint8Array((N-1)*U),sampleProbabilities=new Float64Array((N-1)*U);
 const day=observationWindow(meta,0,duration),first=observationWindow(meta,0,10800),replay=observationWindow(meta,0,derived.meta.times.at(-1)),screenshot=observationWindow(meta,2370,3990);
 for(let k=0;k<N-1;k++){
  const allocated=decodeAllocationFrame(schedule.assignments,k,S,meta.regions.length),eligible=new Uint8Array(U),probability=new Float64Array(U);
  for(let r=0;r<meta.regions.length;r++)for(const s of allocated[r]){
   const offset=(k*S+s)*3,p=arr.pos_ecef.subarray(offset,offset+3);
   for(const u of geo.groups[r]){const v=link(p,geo.ground[u],geo.centers[r],radio,configuration);if(v.eligible){eligible[u]=1;probability[u]=Math.max(probability[u],v.p_success)}}
  }
  sampleEligible.set(eligible,k*U);sampleProbabilities.set(probability,k*U);
  day.add(k*dt,eligible,probability);first.add(k*dt,eligible,probability);replay.add(k*dt,eligible,probability);screenshot.add(k*dt,eligible,probability);
 }
 const full=day.finish(),initial=first.finish(),focus=screenshot.finish(),riyadh=meta.regions.findIndex(r=>r.name.toLowerCase()==='riyadh');
 if(riyadh<0)throw Error('Riyadh region is absent');
 const result={design_id:design.id,active_data_sha256:digest(new Uint8Array(derived.buffer)),active_design_parameters:{mean_anomaly_deg:derived.omm.map(o=>Number(o.MEAN_ANOMALY)),raan_deg:derived.omm.map(o=>Number(o.RA_OF_ASC_NODE)),inclination_deg:derived.omm.map(o=>Number(o.INCLINATION))},...full,allocation:{quality_floor_ratio:1,protected_satellite_count:design.protected_satellite_count||0,region_weights:schedule.regionWeights,exact_frames:schedule.exactFrames,schedule_frames:N,visited_nodes:schedule.nodes},beam_switching:switchingStatistics(schedule.assignments,meta,N-1),first_3h:initial,replay:replay.finish(),screenshot_riyadh:{start_s:2370,end_exclusive_s:3990,samples:focus.samples,step_s:dt,region:focus.regions[riyadh],per_user:focus.per_user.filter(u=>u.region_index===riyadh)}};
 console.error(`${label}: mean=${(100*result.mean_availability).toFixed(4)}%, expected exchange=${(100*result.expected_exchange_success).toFixed(4)}%, longest gap=${result.maximum_user_outage_s}s`);
 return{result,schedule,sampleEligible,sampleProbabilities};
}

function main(){
 const args=process.argv.slice(2);
 if(args.length!==3||args.some(a=>a==='--help')){console.error('Usage: node tools/audit_orbit_design.mjs CANDIDATE.json BASELINE.json OUTPUT_PREFIX');process.exitCode=args.includes('--help')?0:2;return}
 const [candidatePath,baselinePath,prefix]=args.map(p=>path.resolve(p)),sourceMetaPath=path.join(root,'data/meta.json'),manifest=json(path.join(root,'data/probability/manifest.json')),meta=json(sourceMetaPath),omm=json(path.join(root,'data/probability/omm.json'));
 const candidate=json(candidatePath),baselineDesign=json(baselinePath),raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/probability/states.bin.gz')));
 if(raw.byteLength!==manifest.bytes||digest(raw)!==manifest.sha256)throw Error('Source probability dataset checksum mismatch');
 const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),configuration=settings(),weights=meta.regions.map(()=>1);
 const before=deriveOrbitalDesign(meta,manifest,buffer,omm,baselineDesign),after=deriveOrbitalDesign(meta,manifest,buffer,omm,candidate);
 const baseline=evaluateDerived(before,baselineDesign,configuration,weights,'Baseline'),adopted=evaluateDerived(after,candidate,configuration,weights,'Candidate');
 let publishedBaselineVerified=false;
 if(baselineDesign.allocation_policy_file){
  const saved=json(path.join(root,baselineDesign.allocation_policy_file));
  if(saved.design_id===baselineDesign.id){
   const assignments=zlib.gunzipSync(Buffer.from(saved.assignments_gzip_base64,'base64'));
   if(digest(assignments)!==saved.assignment_sha256||Buffer.compare(assignments,Buffer.from(baseline.schedule.assignments)))throw Error('Recomputed baseline differs from the previously published allocation schedule');
   publishedBaselineVerified=true;
  }
 }
 let lostServiceStates=0,lowerPacketStates=0;for(let i=0;i<baseline.sampleEligible.length;i++){lostServiceStates+=baseline.sampleEligible[i]>adopted.sampleEligible[i];lowerPacketStates+=baseline.sampleProbabilities[i]>adopted.sampleProbabilities[i]+1e-12;}
 const improvement={baseline_published_schedule_verified:publishedBaselineVerified,lost_eligible_user_time_states:lostServiceStates,lower_expected_packet_user_time_states:lowerPacketStates,pointwise_user_service_preserved:lostServiceStates===0&&lowerPacketStates===0,all_region_mean_availability_non_decreasing:adopted.result.regions.every((r,i)=>r.mean_availability+1e-12>=baseline.result.regions[i].mean_availability),all_region_maximum_outages_non_increasing:adopted.result.regions.every((r,i)=>r.maximum_user_outage_s<=baseline.result.regions[i].maximum_user_outage_s),mean_availability_non_decreasing:adopted.result.mean_availability+1e-12>=baseline.result.mean_availability,minimum_user_availability_non_decreasing:adopted.result.minimum_user_availability+1e-12>=baseline.result.minimum_user_availability,expected_exchange_non_decreasing:adopted.result.expected_exchange_success+1e-12>=baseline.result.expected_exchange_success,all_users_availability_non_decreasing:adopted.result.per_user.every((u,i)=>u.availability+1e-12>=baseline.result.per_user[i].availability)};
 const common={schema:1,design_id:candidate.id,baseline_design_id:baselineDesign.id,source_omm_sha256:manifest.source_omm_sha256,baseline_probability_sha256:manifest.sha256,source_meta_sha256:digest(fs.readFileSync(sourceMetaPath)),source_users_sha256:digest(Buffer.from(JSON.stringify(meta.users))),source_users_hash_encoding:'UTF-8 JSON.stringify(source meta.users)',active_data_sha256:adopted.result.active_data_sha256,settings:configuration};
 const audit={...common,method:{record:'[0,86400)',samples:8640,step_s:10,users:meta.users.length,satellites:after.meta.satellites.length,baseline_satellites:before.meta.satellites.length,regions:meta.regions.length,quality_floor_ratio:1,protected_satellite_count:candidate.protected_satellite_count||0,region_weights:weights,concepts:['Bernoulli eligibility indicator','Expected value','Conditional eligibility'],availability:'Fraction of stored samples with an allocated eligible link; distinct from successful packet delivery.',expected_exchange:'Time-and-user mean of conditional joint UL/DL packet-delivery probabilities.',longest_outage:'Longest observed consecutive ineligible allocation interval; edge intervals may be censored.',endpoint:'The audit excludes t=86400; the saved UI schedule retains that endpoint.',limits:['Synthetic SGP4 simulation, not live telemetry.','No users or low-coverage times are excluded.','The eligibility threshold is not a packet-reliability guarantee.','No acquisition delay, switching cost, finite-capacity queue or interference model is added.','Beam changes are resource-allocation decisions, not measured handovers.','Same fixed radio configuration and source user positions in both designs.']},baseline:baseline.result,adopted:adopted.result,comparison:improvement};
 audit.method.orbital_plane_policy=candidate.additional_orbit_policy||'unrestricted';
 audit.method.baseline_plane_count=before.meta.planes.length;
 audit.method.adopted_plane_count=after.meta.planes.length;
 audit.method.parent_orbit_bindings=(candidate.additional_satellites||[]).map(s=>({id:s.id,name:s.name,parent_satellite_index:s.parent_satellite_index??null,parent_satellite_id:s.parent_satellite_id??null}));
 const assignments=adopted.schedule.assignments,packed=zlib.gzipSync(assignments,{level:9});
 const policy={...common,samples:manifest.samples,step_s:manifest.step_s,satellite_count:after.meta.satellites.length,protected_satellite_count:candidate.protected_satellite_count||0,region_count:meta.regions.length,assignment_encoding:'uint8 sample-major satellite-major; 0=unallocated, region_index+1 otherwise',assignment_sha256:digest(assignments),assignments_gzip_base64:packed.toString('base64'),region_weights:adopted.schedule.regionWeights,quality_floor_ratio:1,exact_frames:adopted.schedule.exactFrames};
 if(Buffer.compare(zlib.gunzipSync(packed),Buffer.from(assignments))!==0)throw Error('Allocation compression round-trip failed');
 fs.mkdirSync(path.dirname(prefix),{recursive:true});
 fs.writeFileSync(prefix+'.audit.json',JSON.stringify(audit,null,2)+'\n');fs.writeFileSync(prefix+'.allocation-policy.json',JSON.stringify(policy,null,2)+'\n');
 console.log(JSON.stringify({audit:prefix+'.audit.json',allocation_policy:prefix+'.allocation-policy.json',comparison:improvement,assignment_sha256:policy.assignment_sha256},null,2));
}
try{main()}catch(error){console.error(error.stack||String(error));process.exitCode=1}
