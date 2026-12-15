// Per-user geometric visibility at the seven distinct node angles used by
// the 2, 3, 4 and 5 plane layouts. Pool identical states within each city.
import {readFileSync,writeFileSync} from 'node:fs';
import {BeamReplay} from '../enhancement-replay.js';
import {geometry} from '../simulation.js';
import {records} from '../phase1/experiments.js';
import assert from 'node:assert/strict';
const file=p=>new URL('../'+p,import.meta.url);
const json=p=>JSON.parse(readFileSync(file('data/'+p+'.json')));
const m=json('enhancement/beam-schedule'),catalog=json('falak-15-satellites.omm');
const a=m.satellites[0].raan_deg,b=m.satellites.at(-1).raan_deg;
const nodes=[0,1/4,1/3,1/2,2/3,3/4,1];
const planes=nodes.map(x=>{
  const cfg=structuredClone(m);
  for(const sat of cfg.satellites)sat.raan_deg=a+x*(b-a);
  return new BeamReplay(cfg,catalog);
});
const users=m.users.map(({id,region})=>({
  region,ground:planes[0].ground.get(id),center:planes[0].centers.get(region),
  reference:[0,0,0,0],mask:new Uint16Array(nodes.length)
}));
const observed=new Map();
for(let t=0;t<6000;t++){
  const positions=planes.map(p=>p.statesAt(t).map(v=>v.position));
  for(const {region,ground:g,center,mask,reference} of users){
    for(const [i,row] of positions.entries()){
      let visible=0;
      for(let j=0;j<row.length;j++){
        const p=row[j];
        if(p[0]*g[0]+p[1]*g[1]+p[2]*g[2]<40500000)continue;
        if(geometry(p,g,center).elevation>=m.elevation_threshold_deg)visible|=1<<j;
      }
      mask[i]=visible;
    }
    reference[(mask[0]&255?2:0)+(mask[6]&32512?1:0)]++;
    const key=region+','+mask.join(',');
    observed.set(key,(observed.get(key)??0)+1);
  }
}
const existing=records(readFileSync(file('phase1/visibility.csv'),'utf8')).filter(r=>r.orbit_A==='8'&&r.orbit_B==='7');
assert.equal(existing.length,users.length);
for(const [i,r] of existing.entries())assert.deepEqual(users[i].reference,[+r.n00,+r.n01,+r.n10,+r.n11]);
const csv=['city,start,quarter,third,half,two_thirds,three_quarters,end,user_seconds'];
for(const [key,n] of observed)csv.push(key+','+n);
writeFileSync(file('phase1/nodes.csv'),csv.join('\n')+'\n');
console.log('States',observed.size);
