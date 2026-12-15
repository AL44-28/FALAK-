// node tools/build_phase2_validation.mjs [--write]
// Use the exact replay and sampling rule of the comparison and audit the saved output.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {BeamReplay} from '../enhancement-replay.js';
import {packetWindowSeconds} from '../packet-service.js';
import {measurePacketService} from './measure_packet_service.mjs';

const artifact=new URL('../phase2/replay.json',import.meta.url);
const expected=JSON.parse(await fs.readFile(new URL('../data/enhancement/timing-comparison.json',import.meta.url)));
const {design,epoch,duration_s,users,step_s,packet_seed}=expected;
const original=new ProbabilitySimulation();
let enhanced;
const previous=globalThis.fetch;
try {
  globalThis.fetch=async url=>new Response(await fs.readFile(new URL(url)));
  [,enhanced]=await Promise.all([original.init('./data/orbit-design-10-satellites.json'),BeamReplay.load()]);
} finally {globalThis.fetch=previous}

function series() {
  return {delivered:[0,0,0],online:new Uint16Array(duration_s),exchanges:new Uint16Array(duration_s),
    starts:[],snr:{},linear:[]};
}
const a=series(),b=series();
function collect(row,t,name,network,packets,snr){
  const city=row.snr[name]??={n:0,sum:0};
  for(let i=0;i<network.length;i++){
    const user=network[i],bits=packets[i];
    row.delivered[0]+=bits&1;
    row.delivered[1]+=(bits>>1)&1;
    if(bits===3){row.delivered[2]++;row.exchanges[t]++}
    if(t===0){user.starts=[];row.starts.push(user.starts)}
    // A run already offline at t=0 starts one outage at the left boundary.
    if(user.gap===1)user.starts.push(t);
    if(user.gap===0)row.online[t]++;
    const db=snr(i);
    if(db!=null){
      assert(Number.isFinite(db));city.n++;city.sum+=db;
      row.linear.push(10**(db/10));
    }
  }
}
// Slide 3 uses the original replay, including the same allocation and packet
// window as the validation plots. Count every user-second once at each stage.
const regions=new Map();
function originalSample(t,g){
  const name=g.name;
  if(!regions.has(name))regions.set(name,{
    name,users:g.original.length,visible:0,assigned:0,connected:0,
    entries:g.original.map((user,i)=>({user,id:original.meta.users[original.groups[g.r][i]].source_id,periods:[]}))
  });
  const city=regions.get(name);
  if(t%original.meta.step_s===0){
    const cells=original.frameAt(original.idx(t)).cells[g.r];
    city.inView=g.original.filter((_,i)=>cells.some(s=>s[i].elevation>=original.config.minElevation)).length;
    city.linked=g.links.filter(link=>link.assigned>=0).length;
  }
  city.visible+=city.inView;
  city.assigned+=city.linked;
  for(const {user,periods} of city.entries){
    if(user.gap)continue;
    city.connected++;
    if(periods.at(-1)?.[1]===t)periods.at(-1)[1]++;
    else periods.push([t,t+1]);
  }
}
const comparison=measurePacketService(original,enhanced,(t,g,assignment)=>{
  originalSample(t,g);
  // One sample per assigned link at each design's native geometry step.
  collect(a,t,g.name,g.original,g.history[0].outcomes,i=>{
    const sat=g.links[i].assigned;
    if(t%original.meta.step_s||sat<0)return;
    return original.frameAt(original.idx(t)).cells[g.r][sat][i].dl_ebno_db+10*Math.log10(2);
  });
  collect(b,t,g.name,g.enhancement,assignment.outcomes.get(t),i=>assignment.users[i].assignedRadio?.dl.snr);
});
assert.deepEqual(comparison,expected);
assert.equal(enhanced.manifest.decision_step_s,1);
const sum=xs=>xs.reduce((s,x)=>s+x,0);
const round=n=>Number(n.toFixed(8));
// Two-parameter Weibull MLE on linear SNR. Solve the profile likelihood
// for k by Newton's method. Use log SNR so weighted moments remain stable.
function fit(signal) {
  const logs=Float64Array.from(signal,Math.log);
  const mean=sum(logs)/logs.length;
  let k=2;
  for(let j=0;j<32;j++){
    let a=0,b=0,c=0;
    for(const x of logs){
      const w=Math.exp(k*x);
      a+=w;b+=w*x;c+=w*x*x;
    }
    const slope=c/a-(b/a)**2+1/(k*k);
    const delta=(b/a-mean-1/k)/slope;
    if(Math.abs(delta)<1e-10)return {shape:round(k),scale:round((a/logs.length)**(1/k))};
    k-=delta;
  }
  throw Error('Weibull fit did not converge.');
}
function reduce(row){
  const {starts,online,exchanges,delivered,snr}=row;
  assert.equal(starts.length,users);
  const counts=Array(1+Math.max(...starts.map(list=>list.length))).fill(0);
  for(const list of starts)counts[list.length]++;
  const intervals=starts.flatMap(list=>list.slice(1).map((t,i)=>t-list[i]));
  const minuteTotals=Array.from({length:duration_s/60},(_,i)=>sum(online.subarray(i*60,i*60+60)));
  const squares=Array.from({length:duration_s/600},(_,i)=>{
    let s=0;
    for(let t=i*600;t<(i+1)*600;t++)s+=online[t]**2;
    return s;
  });
  // Uncentered product sums. Normalization by the number of pairs is done in the UI.
  const products=Array.from({length:301},(_,lag)=>{
    let s=0;
    for(let t=lag;t<duration_s;t++)s+=exchanges[t-lag]*exchanges[t];
    return s;
  });
  const downlink=Object.fromEntries(Object.entries(snr).map(([name,{n,sum}])=>[name,{n,mean:round(sum/n)}]));
  return {delivered,counts,intervals,minuteTotals,squares,products,downlink,weibull:fit(row.linear)};
}
const result={design,epoch,duration_s,users,step_s,packet_seed,window_s:packetWindowSeconds,
  original:reduce(a),enhancement:reduce(b)};
if(process.argv.includes('--write'))await fs.writeFile(artifact,JSON.stringify(result)+'\n');
else assert.deepEqual(result,JSON.parse(await fs.readFile(artifact)));
console.log('Reproduced both 100-minute traces and all service targets.',result.original.delivered,result.enhancement.delivered);

// Show one trace per city. Ties are resolved in replay user order. The
// intervals [start,end) are the actual connected periods of the chosen user.
const evidence={satellites:original.meta.satellites.length,geometryStep:original.meta.step_s,
  minElevation:original.config.minElevation,seed:packet_seed,epoch,duration:duration_s,
  cities:[...regions.values()].map(({name,users,visible,assigned,connected,entries})=>{
    const trace=entries.reduce((a,b)=>a.user.longest>=b.user.longest?a:b);
    assert.equal(trace.user.longest,expected.regions[name].original.longest_outage_s);
    assert.equal(sum(trace.periods.map(([start,end])=>end-start)),trace.user.connected);
    assert.equal(connected,sum(entries.map(e=>e.user.connected)));
    return {name,users,visible,assigned,connected,traceId:trace.id,periods:trace.periods};
  })};
assert.equal(sum(evidence.cities.map(c=>c.connected)),sum(result.original.minuteTotals));
const target=new URL('../presentation/original-data.js',import.meta.url);
const source='// Generated from the original FALAK replay by tools/build_phase2_validation.mjs.\n'+
  'export const originalData = '+JSON.stringify(evidence,null,1).replace(/\[\s+(\d+),\s+(\d+)\s+\]/g,'[$1, $2]')+';\n';
if(process.argv.includes('--write-original')||process.argv.includes('--write'))await fs.writeFile(target,source);
else assert.equal(await fs.readFile(target,'utf8'),source);
