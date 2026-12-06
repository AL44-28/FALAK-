// Independent full-resolution audit using the same link/allocation engine as the UI.
// node tools/evaluate_orbital_design.mjs [design.json]
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {deriveOrbitalDesign} from '../orbital-design.js';
const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const meta=json('data/meta.json'),manifest=json('data/probability/manifest.json'),omm=json('data/probability/omm.json');
const raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root))),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
export function evaluate(sim){
 const counts=Array(5).fill(0),failure=Array(5).fill(0),windows=Array.from({length:8},()=>Array(5).fill(0));
 let minDistance=Infinity;
 for(let k=0;k<sim.N-1;k++){
  const frame=sim.frameAt(k);
  for(let r=0;r<5;r++)for(let j=0;j<sim.regionCounts[r];j++){
   const assigned=frame.allocated[r].map(s=>frame.cells[r][s][j]);
   const available=assigned.some(c=>c.eligible),p=Math.max(0,...assigned.map(c=>c.p_success));
   counts[r]+=!available;windows[Math.floor(k*sim.meta.step_s/10800)][r]+=!available;failure[r]+=1-p;
  }
  for(let s=0;s<10;s++)for(let q=s+1;q<10;q++){
   const a=sim.vec('pos_ecef',k,s),b=sim.vec('pos_ecef',k,q);
   minDistance=Math.min(minDistance,Math.hypot(...a.map((v,j)=>v-b[j])));
  }
 }
 const samples=sim.N-1,regions=counts.map((outage,r)=>({name:meta.regions[r].name,users:sim.regionCounts[r],outage_fraction:outage/(samples*sim.regionCounts[r]),expected_failure_fraction:failure[r]/(samples*sim.regionCounts[r])}));
 return{samples,users:sim.userCount,outage_fraction:counts.reduce((a,b)=>a+b)/(samples*sim.userCount),expected_failure_fraction:failure.reduce((a,b)=>a+b)/(samples*sim.userCount),min_sampled_pair_distance_km:minDistance,regions,windows:windows.map((a,w)=>({start_s:w*10800,end_s:(w+1)*10800,outage_fraction:a.reduce((x,y)=>x+y)/(1080*sim.userCount),region_outage_fraction:a.map((v,r)=>v/(1080*sim.regionCounts[r]))}))};
}
const base=new ProbabilitySimulation().loadData(meta,manifest,buffer,omm),out={baseline:evaluate(base)};
if(process.argv[2]){
 const design=JSON.parse(fs.readFileSync(process.argv[2])),d=deriveOrbitalDesign(meta,manifest,buffer,omm,design);
 d.manifest.sha256=createHash('sha256').update(new Uint8Array(d.buffer)).digest('hex');
 const sim=new ProbabilitySimulation().loadData(d.meta,d.manifest,d.buffer,d.omm);
 out.optimized=evaluate(sim);out.derived_sha256=d.manifest.sha256;
}
console.log(JSON.stringify(out,null,2));
