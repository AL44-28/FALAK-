// Deterministic per-user fairness comparison; preserves active geometry and RF.
// node tools/compare_fair_allocation.mjs > data/allocation-design-comparison.json
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {deriveOrbitalDesign} from '../orbital-design.js';
const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const sourceMeta=read('data/meta.json'),sourceManifest=read('data/probability/manifest.json'),omm=read('data/probability/omm.json'),design=read('data/orbit-design.json');
const raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root)));
const active=deriveOrbitalDesign(sourceMeta,sourceManifest,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),omm,design);
const sim=new ProbabilitySimulation().loadData(active.meta,active.manifest,active.buffer,active.omm);
const N=sim.N-1,U=sim.userCount,dt=sim.meta.step_s,frames=[],potential=new Float64Array(U);
const toChoice=(cells,allocated)=>{
 const q=new Float64Array(U),ul=new Float64Array(U),dl=new Float64Array(U),eligible=[];let expected=0;
 for(let r=0;r<sim.groups.length;r++)for(let j=0;j<sim.groups[r].length;j++){
  const ui=sim.groups[r][j];let value=0,available=false;
  for(const s of allocated[r]){const v=cells[r][s][j];if(v.eligible&&v.p_success>value){value=v.p_success;ul[ui]=v.ul_bps;dl[ui]=v.dl_bps;}available ||= v.eligible;}
  q[ui]=value;expected+=value;if(available)eligible.push(ui);
 }
 return {allocated:allocated.map(a=>[...a]),q,ul,dl,eligible,expected};
};
const enumerate=cells=>{
 const satellites=Array.from({length:sim.meta.satellites.length},(_,s)=>({s,regions:cells.map((row,r)=>row[s].some(c=>c.eligible)?r:-1).filter(r=>r>=0)})).filter(x=>x.regions.length);
 const allocation=sim.groups.map(()=>[]),choices=[];
 function visit(i){if(i===satellites.length){choices.push(toChoice(cells,allocation));return;}const {s,regions}=satellites[i];for(const r of regions){allocation[r].push(s);visit(i+1);allocation[r].pop();}}
 visit(0);return choices;
};
for(let k=0;k<N;k++){
 const f=sim.frameAt(k),baseline=toChoice(f.cells,f.allocated),choices=enumerate(f.cells);
 const upper=toChoice(f.cells,sim.groups.map(()=>sim.meta.satellites.map(s=>s.index)));
 for(const ui of upper.eligible)potential[ui]++;
 frames.push({baseline,choices,upper});
 if((k+1)%1080===0)console.error('Prepared',k+1,'/',N);
}
function evaluate(name,choose){
 const counts=new Float64Array(U),success=new Float64Array(U),strong=new Float64Array(U),ulTotal=new Float64Array(U),dlTotal=new Float64Array(U),windowCounts=Array.from({length:8},()=>new Float64Array(U));
 let changedFrames=0;
 for(let k=0;k<N;k++){
  const f=frames[k],choice=choose(f,counts,k);
  changedFrames+=JSON.stringify(choice.allocated)!==JSON.stringify(f.baseline.allocated);
  for(const ui of choice.eligible){counts[ui]++;windowCounts[Math.floor(k*dt/10800)][ui]++;}
  for(let ui=0;ui<U;ui++){success[ui]+=choice.q[ui];strong[ui]+=choice.q[ui]>=sim.config.target;ulTotal[ui]+=choice.ul[ui];dlTotal[ui]+=choice.dl[ui];}
 }
 const perUser=sim.users.map((u,ui)=>({id:u.id,region_index:u.region_index,availability:counts[ui]/N,expected_exchange_success:success[ui]/N,strong_fraction:strong[ui]/N,expected_success_sum_over_samples:success[ui],mean_ul_goodput_bps:ulTotal[ui]/N,mean_dl_goodput_bps:dlTotal[ui]/N,available_samples:counts[ui]}));
 const sum=a=>a.reduce((s,v)=>s+v,0);
 const regions=sim.groups.map((ids,r)=>({name:sim.meta.regions[r].name,users:ids.length,mean_availability:sum(ids.map(i=>counts[i]))/(N*ids.length),minimum_user_availability:Math.min(...ids.map(i=>counts[i]/N)),expected_exchange_success:sum(ids.map(i=>success[i]))/(N*ids.length),strong_fraction:sum(ids.map(i=>strong[i]))/(N*ids.length),mean_per_user_ul_goodput_bps:sum(ids.map(i=>ulTotal[i]))/(N*ids.length),mean_per_user_dl_goodput_bps:sum(ids.map(i=>dlTotal[i]))/(N*ids.length)}));
 return{name,changed_frames:changedFrames,mean_availability:sum(counts)/(N*U),minimum_user_availability:Math.min(...counts)/N,users_meeting_95pct:counts.filter(x=>x/N>=.95).length,expected_exchange_success:sum(success)/(N*U),strong_fraction:sum(strong)/(N*U),mean_per_user_ul_goodput_bps:sum(ulTotal)/(N*U),mean_per_user_dl_goodput_bps:sum(dlTotal)/(N*U),regions,per_user:perUser,windows:windowCounts.map((c,w)=>({start_s:w*10800,end_exclusive_s:(w+1)*10800,mean_availability:sum(c)/(1080*U),minimum_user_availability:Math.min(...c)/1080,regions:sim.groups.map((ids,r)=>({name:sim.meta.regions[r].name,mean_availability:sum(ids.map(i=>c[i]))/(1080*ids.length),minimum_user_availability:Math.min(...ids.map(i=>c[i]))/1080}))}))};
}
const argmax=(choices,weights)=>{let best=choices[0],bestScore=-Infinity;for(const c of choices){const score=c.eligible.reduce((n,ui)=>n+weights[ui],0);if(score>bestScore+1e-12||Math.abs(score-bestScore)<=1e-12&&c.expected>best.expected+1e-12){best=c;bestScore=score;}}return best;};
const baseline=evaluate('Current greedy expected delivery',f=>f.baseline);
const cumulative=evaluate('Cumulative availability fairness',(f,counts)=>argmax(f.choices,Array.from(counts,n=>1/(1+n))));
const rarity=evaluate('Rare-contact weighted availability',f=>argmax(f.choices,Array.from(potential,n=>n?1/n:0)));
const optimistic=evaluate('Any satellite upper bound; ignores beam conflicts',f=>f.upper);
const report={schema:1,design_id:design.id,source_omm_sha256:sourceManifest.source_omm_sha256,baseline_probability_sha256:sourceManifest.sha256,active_data_sha256:createHash('sha256').update(new Uint8Array(active.buffer)).digest('hex'),users_sha256:design.users_sha256,source_users_sha256:design.users_sha256,active_design_parameters:{mean_anomaly_deg:active.omm.map(o=>Number(o.MEAN_ANOMALY)),raan_deg:active.omm.map(o=>Number(o.RA_OF_ASC_NODE)),inclination_deg:active.omm.map(o=>Number(o.INCLINATION))},evaluation_settings:{...sim.config},concepts:['Bernoulli eligibility indicator','Expected value','Conditional eligibility','Population weighting'],method:{samples:N,step_s:dt,interval:'[0,86400)',users:U,target:'Every user availability >=95%',search:'Deterministic exhaustive instantaneous feasible allocations; no random sampling',fixed:['Source orbital design','100 user positions','Radio settings','3dB eligibility threshold','One regional beam per satellite'],fairness_cumulative:'At each stored instant maximize sum of eligible-user indicators weighted by 1/(1+previous available-sample count); break ties by expected packet-exchange success.',fairness_rare_contact:'Maximize sum of eligible-user indicators weighted by the reciprocal of that user\'s total candidate-eligible samples over the complete study day; uses replay foresight.',limitations:['Fairness policies optimize their stated per-instant objective; neither is a proven optimum of the full-day minimum availability.','Any-satellite union is an optimistic upper bound because it permits one satellite to serve multiple regions simultaneously.','Instantaneous allocation ignores acquisition and handover costs.','Goodput is the expectation from one unique128-bitpacket/s/direction; not measured throughput. Queues and finite-capacity scheduling remain unmodeled.','The 3dB threshold defines eligibility, not guaranteed packet reliability.','No times/users are removed or resampled to improve the result.']},baseline,cumulative,rarity,optimistic_upper_bound:optimistic};
console.log(JSON.stringify(report,null,2));
