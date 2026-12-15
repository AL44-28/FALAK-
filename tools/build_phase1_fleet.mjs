// Run with Node from the repository root to rebuild the 100-minute geometric study.
// A fixed subset serves all users over the full replay. No packet or RF gate.
import {readFileSync,writeFileSync} from 'node:fs';
import {geometry} from '../simulation.js';
import {BeamReplay} from '../enhancement-replay.js';
const read=name=>JSON.parse(readFileSync(new URL('../data/'+name,import.meta.url)));
const config=read('enhancement/beam-schedule.json');
const replay=new BeamReplay(config,read('falak-15-satellites.omm.json'));
const count=config.satellites.length, size=1<<count;
const window=read('enhancement/timing-comparison.json');
if(window.design!==config.id||window.epoch!==config.epoch||window.step_s!==1)
  throw Error('Study and replay must use the same design, epoch and one-second samples.');
const seconds=window.duration_s;
const users=config.users.map(({id,region})=>({
  id, ground:replay.ground.get(id), center:replay.centers.get(region), observed:new Uint32Array(size)
}));
for(let t=0;t<seconds;t++){
  const states=replay.statesAt(t);
  for(const u of users){
    let visible=0;
    for(let j=0;j<count;j++){
      const {elevation}=geometry(states[j].position,u.ground,u.center);
      if(elevation>=config.elevation_threshold_deg)visible |= 1<<j;
    }
    u.observed[visible]++;
  }
}
// Subset sums give the seconds with no selected satellite visible: the
// visible mask must be a subset of the complement of the selected mask.
const worst=new Uint32Array(size), userAt=Array(size).fill(users[0]);
for(const user of users){
  const sums=user.observed.slice();
  for(let bit=1;bit<size;bit*=2){
    for(let mask=0;mask<size;mask++)if(mask&bit)sums[mask]+=sums[mask^bit];
  }
  for(let mask=1;mask<size;mask++){
    const missed=sums[(size-1)^mask];
    if(missed>worst[mask]){worst[mask]=missed;userAt[mask]=user}
  }
}
// Minimize the largest user's zero count. Ties use the first mask / user.
const pop=new Uint8Array(size), best=[];
for(let mask=1;mask<size;mask++){
  const n=pop[mask]=pop[mask>>1]+(mask&1);
  if(!best[n]||worst[mask]<worst[best[n]])best[n]=mask;
}
const rows=[];
let maxSeen=0;
for(let n=1;n<=count;n++){
  const mask=best[n],u=userAt[mask],bins=Array(count+1).fill(0);
  for(let seen=0;seen<size;seen++)bins[pop[seen&mask]]+=u.observed[seen];
  if(bins[0]!==worst[mask]||bins.reduce((x,y)=>x+y)!==seconds)throw Error('Invalid PMF');
  maxSeen=Math.max(maxSeen,bins.findLastIndex(x=>x>0));
  rows.push([n,mask,u.id,seconds,...bins]);
  console.log(n,mask,u.id,bins[0],(100*(1-bins[0]/seconds)).toFixed(2)+'%');
}
const header=['n','subset_id','worst_user','checks',...Array.from({length:maxSeen+1},(_,i)=>'n'+i)];
const csv=[header,...rows.map(r=>r.slice(0,header.length))].map(r=>r.join(',')).join('\n')+'\n';
writeFileSync(new URL('../phase1/fleet.csv',import.meta.url),csv);
