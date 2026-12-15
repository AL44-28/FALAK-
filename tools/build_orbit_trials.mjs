// 15 satellites, same users, phases, radio, packet seeds and 100 minute interval.
// Estimate uninterrupted service for each fixed plane allocation from the
// complete RF passes, including passes crossing the edges of the trial.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {BeamReplay,enhancementRadio} from '../enhancement-replay.js';
import {geometry} from '../simulation.js';
import {directionalRadio} from '../directional-radio.js';
import {userPacketKey,packetOutcome,packetWindowSeconds} from '../packet-service.js';
import {records} from '../phase1/experiments.js';
const file=p=>new URL('../'+p,import.meta.url);
const json=p=>JSON.parse(readFileSync(file('data/'+p+'.json')));
const original=json('enhancement/beam-schedule'),catalog=json('falak-15-satellites.omm');
const radio=enhancementRadio(original,json('meta').radio);
const study=records(readFileSync(file('phase1/continuity.csv'),'utf8'));
const seeds=study.filter(r=>r.layout==='A+B').map(r=>+r.seed);
const duration=6000,margin=850;
// Hold the A-to-B span fixed. Space the other nodes evenly between the
// two endpoints, without retuning any individual satellite phase.
const a=original.satellites[0].raan_deg,b=original.satellites.at(-1).raan_deg;
const groups={'A':[15],'B':[0,15],'A+B':[8,7],'A+B+C':[5,5,5],'A+B+C+D':[4,4,4,3],'A+B+C+D+E':[3,3,3,3,3]};
function simulate(layout,mask=null,cityCounts=null){
  const m=structuredClone(original);
  const ids=mask===null?groups[layout].flatMap((n,id)=>Array(n).fill(id)):
    m.satellites.map((_,i)=>mask & (1<<i) ? 0 : 1);
  const stride=mask===null?(b-a)/Math.max(1,groups[layout].length-1):b-a;
  m.satellites.forEach((sat,i)=>{sat.plane=ids[i];sat.raan_deg=a+stride*ids[i]});
  const replay=new BeamReplay(m,catalog,radio);
  const cities=m.regions.map(({name})=>({
    name,center:replay.centers.get(name),
    users:replay.groups.get(name).map(u=>({ground:replay.ground.get(u.id),keys:seeds.map(seed=>userPacketKey(u.id,seed)),
      age:new Uint8Array(seeds.length),active:seeds.map((_,i)=>i),sat:-1})),
    passes:[],current:new Map(),service:new Int8Array(duration).fill(-1)
  }));
  const frames=[];
  for(let t=-margin;t<duration+margin;t++){
    const states=replay.statesAt(t);
    if(t>=0&&t<duration)frames.push(states);
    for(const city of cities){
      const center=city.center;
      for(let k=0;k<states.length;k++){
        const p=states[k].position;
        if(p[0]*center[0]+p[1]*center[1]+p[2]*center[2]<40500000)continue;
        let count=0;
        for(const user of city.users){
          const link=geometry(p,user.ground,center);
          if(link.access&&directionalRadio(link,radio)?.connected)count++;
        }
        if(!count)continue;
        let row=city.current.get(k);
        if(!row||row.end!==t){
          row={satellite:k,rise:t,n:0,sum:0,sq:0};
          city.passes.push(row);city.current.set(k,row);
        }
        row.n+=count;row.sum+=count*t;row.sq+=count*t*t;row.end=t+1;
      }
    }
  }
  for(const city of cities){
    for(const row of city.passes){
      const mu=row.sum/row.n,sigma=Math.sqrt(Math.max(0,row.sq/row.n-mu*mu));
      row.trigger=mu+sigma;
    }
    city.passes.sort((a,b)=>a.trigger-b.trigger);
    let last=-Infinity;
    for(const row of city.passes){
      const start=Math.max(0,Math.ceil(last),row.rise);
      const end=Math.min(duration,row.end,Math.ceil(row.trigger));
      if(end>start)city.service.fill(row.satellite,start,end);
      last=row.trigger;
    }
  }
  if(layout==='A+B'){
    const errors=cities.map(city=>{
      const rows=original.service[city.name];let errors=0;
      for(let t=0;t<duration;t++)if(rows.find(r=>r.start<=t&&t<r.end)?.satellite!==city.service[t])errors++;
      return errors;
    });
    assert.ok(errors.every(n=>n===0),'Two-plane handover schedule changed');
  }
  const counts=seeds.map(()=>0);
  for(const city of cities)for(const user of city.users){
    for(let t=0;t<duration&&user.active.length;t++){
      const states=frames[t];let k=city.service[t];
      let link=k>=0?geometry(states[k].position,user.ground,city.center):null;
      if(!link?.access){
        k=-1;
        for(let j=0;j<states.length;j++){
          const candidate=geometry(states[j].position,user.ground,city.center);
          if(candidate.access&&(k===-1||candidate.elevation>link.elevation)){k=j;link=candidate}
        }
      }
      const r=k<0?null:directionalRadio(link,radio);
      if(!r?.connected){user.active.length=0;break}
      if(user.sat!==k){user.age.fill(packetWindowSeconds);user.sat=k}
      // Remove a trial as soon as it has an interruption.
      for(let j=user.active.length-1;j>=0;j--){
        const i=user.active[j];
        if(packetOutcome(user.keys[i],k,t,r)===3)user.age[i]=0;
        else if(++user.age[i]>=packetWindowSeconds)user.active.splice(j,1);
      }
    }
    for(const i of user.active){
      counts[i]++;
      if(cityCounts)cityCounts[city.name][i]++;
    }
  }
  const old=study.filter(r=>r.layout===layout);
  if(['A','B','A+B'].includes(layout))assert.deepEqual(counts,old.map(r=>+r.uninterrupted));
  console.log(layout,counts.reduce((a,b)=>a+b,0));
  return counts;
}
// Reuse the same orbit, handover, radio and packet code for each two-plane
// assignment that can be selected in Phase I, including tighter user limits.
function buildSplits(){
  const cities=original.regions.map(c=>c.name);
  const users=cities.map(c=>original.users.filter(u=>u.region===c).length);
  const rows=records(gunzipSync(readFileSync(file('phase1/layouts.csv.gz'))).toString());
  assert.equal(rows.length,2**original.satellites.length);
  const candidates=[];
  rows.forEach((row,mask)=>{
    const time=+row.min_connected_s,gap=+row.max_gap_s;
    if(!mask||mask===rows.length-1||time<.9*duration||gap>10)return;
    const count=mask.toString(2).replaceAll('0','').length;
    const overlap=Math.min(...cities.map((c,i)=>+row['both_'+c]/(duration*users[i])));
    candidates.push({mask,time,gap,count,overlap});
  });
  // All possible thresholds reduce to the times and gaps observed in the file.
  // Retain one representative per A/B count, using the lowest city P(1,1).
  const masks=new Set();
  for(const t of new Set(candidates.map(x=>x.time))){
    for(const limit of new Set(candidates.map(x=>x.gap))){
      const chosen=new Map();
      for(const item of candidates){
        if(item.time<t||item.gap>limit)continue;
        const prev=chosen.get(item.count);
        if(!prev||item.overlap>prev.overlap)chosen.set(item.count,item);
      }
      for(const row of chosen.values())masks.add(row.mask);
    }
  }
  const reference=original.satellites.reduce((mask,s,i)=>s.plane===0?mask|(1<<i):mask,0);
  // A separate fixed-count check, never used as a candidate in the ranking.
  const swap=reference^['Shihab','Najm'].reduce((bits,name)=>{
    const index=original.satellites.findIndex(s=>s.name===name);
    assert.ok(index>=0);
    return bits|(1<<index);
  },0);
  masks.add(swap);
  const lines=[['layout_id','orbit_A','orbit_B','seed','users','uninterrupted',...cities].join(',')];
  for(const mask of [...masks].sort((a,b)=>a-b)){
    const item=candidates.find(x=>x.mask===mask);
    const perCity=Object.fromEntries(cities.map(c=>[c,new Uint16Array(seeds.length)]));
    const counts=simulate(mask===reference?'A+B':'layout '+mask,mask,perCity);
    counts.forEach((n,i)=>{
      const totals=cities.map(c=>perCity[c][i]);
      assert.equal(totals.reduce((a,b)=>a+b,0),n);
      lines.push([mask,item.count,original.satellites.length-item.count,seeds[i],original.users.length,n,...totals].join(','));
    });
  }
  writeFileSync(file('phase1/split_trials.csv'),lines.join('\n')+'\n');
}
if(process.argv.includes('--splits')){
  buildSplits();
}else{
  const results=Object.fromEntries(Object.keys(groups).map(name=>[name,simulate(name)]));
  const csv=['layout,seed,users,uninterrupted'];
  for(const [i,seed] of seeds.entries()){
    for(const layout of ['A+B','A','B','A+B+C','A+B+C+D','A+B+C+D+E']){
      csv.push([layout,seed,original.users.length,results[layout][i]].join(','));
    }
  }
  writeFileSync(file('phase1/continuity.csv'),csv.join('\n')+'\n');
}
