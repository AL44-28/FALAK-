import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ProbabilitySimulation,validateScheduleBinding} from '../probability-simulation.js';

const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
test('Published fifteen-satellite design loads its verified schedule and reproduces the measured interruption',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>{const u=new URL(url);u.search='';return new Response(fs.readFileSync(u))};
 let sim;
 try{sim=await new ProbabilitySimulation().init()}finally{globalThis.fetch=original}
 const audit=json('data/connectivity-improvement.json'),policy=json('data/allocation-schedule.json');
 assert.equal(sim.design.id,audit.design_id);assert.equal(sim.manifest.sha256,policy.active_data_sha256);
 assert.equal(sim.meta.satellites.length,15);assert.equal(sim.savedAllocation.length,8641*15);assert.equal(policy.protected_satellite_count,10);assert.equal(policy.quality_floor_ratio,1);assert.equal(policy.exact_frames,8641);
 // Different engines can round transcendental operations differently. Reject
 // changed physical inputs, not a byte-level difference in a recomputed buffer.
 assert.doesNotThrow(()=>validateScheduleBinding(policy,audit,sim.design,{...sim.manifest,sha256:'different-runtime-hash'},sim.omm));
 const changed=sim.omm.map((o,i)=>i?o:{...o,MEAN_ANOMALY:Number(o.MEAN_ANOMALY)+1});
 assert.throws(()=>validateScheduleBinding(policy,audit,sim.design,sim.manifest,changed),/orbital elements/);
 assert.throws(()=>validateScheduleBinding({...policy,baseline_probability_sha256:'wrong'},audit,sim.design,sim.manifest,sim.omm),/source mismatch/);
 assert.throws(()=>validateScheduleBinding(policy,audit,sim.design,{...sim.manifest,design_crosscheck:null},sim.omm),/independent/);
 const count=new Array(30).fill(0),runs=new Array(30).fill(0),longest=new Array(30).fill(0);
 for(let t=2370;t<3990;t+=10){
  const users=sim.regionSnapshot(t,0).users;
  users.forEach((u,j)=>{const connected=u.serving_index!==null;count[j]+=connected;runs[j]=connected?0:runs[j]+10;longest[j]=Math.max(longest[j],runs[j])});
 }
 assert.deepEqual(count,audit.adopted.screenshot_riyadh.per_user.map(u=>u.available_samples));
 assert.deepEqual(longest,audit.adopted.screenshot_riyadh.per_user.map(u=>u.maximum_observed_outage_s));
 assert.ok(Math.max(...longest)<=audit.baseline.screenshot_riyadh.region.maximum_user_outage_s);
 assert.ok(audit.comparison.all_region_mean_availability_non_decreasing);
 assert.ok(audit.comparison.expected_exchange_non_decreasing);
 assert.equal(audit.comparison.all_users_availability_non_decreasing,true);
 assert.equal(audit.comparison.baseline_published_schedule_verified,true);
 assert.equal(audit.comparison.pointwise_user_service_preserved,true);
 assert.equal(audit.comparison.lost_eligible_user_time_states,0);
 assert.equal(audit.comparison.lower_expected_packet_user_time_states,0);
 assert.equal(audit.method.baseline_satellites,10);assert.equal(audit.method.satellites,15);
 const at=sim.regionSnapshot(3050,0);sim.regionSnapshot(0,0);assert.deepEqual(sim.regionSnapshot(3050,0),at);
 sim.configure({threshold:4});assert.equal(sim.savedAllocation,null,'Changed RF cannot reuse a saved policy');
 sim.loadData(sim.meta,sim.manifest,sim.buffer,sim.omm);
 assert.equal(sim.allocationTimeline,null);assert.equal(sim.designAudit,null,'Reloading must not retain a different design audit');
});

test('Changed base radio metadata cannot silently reuse an audited schedule',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>{
  const u=new URL(url);u.search='';let bytes=fs.readFileSync(u);
  if(u.pathname.endsWith('/data/meta.json')){const meta=JSON.parse(bytes);meta.radio.eirp_density_dbw_mhz+=20;bytes=Buffer.from(JSON.stringify(meta))}
  return new Response(bytes);
 };
 try{await assert.rejects(()=>new ProbabilitySimulation().init(),/source metadata and RF mismatch/)}finally{globalThis.fetch=original}
});

test('Original Control uses the original ten-spacecraft schedule and per-spacecraft velocities',async()=>{
 const fetchOriginal=globalThis.fetch;
 globalThis.fetch=async url=>new Response(fs.readFileSync(new URL(url)));
 let sim;
 try{sim=await new ProbabilitySimulation().init('./data/orbit-design-10-satellites.json')}finally{globalThis.fetch=fetchOriginal}
 const policy=json('data/allocation-schedule-10-satellites.json');
 assert.equal(sim.design.id,policy.design_id);
 assert.equal(sim.savedAllocation.length,policy.samples*10);
 const craft=sim.snapshot(0,0,0).satellites;
 assert.equal(craft.length,10);assert.equal(craft[0].name,'Suhail');assert.equal(craft.at(-1).name,'Saraj');
 assert.ok(craft.every(s=>s.velocity_km_s>7 && s.velocity_km_s<8));
});
