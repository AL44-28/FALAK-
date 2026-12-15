// Replay the published design once, varying only packet draws. Reuse each
// frame's assignments for all seeds because assignment does not depend on them.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {BeamReplay,enhancementRadio} from '../enhancement-replay.js';
import {userPacketKey,packetOutcome,packetWindowSeconds} from '../packet-service.js';
import {records} from '../phase1/experiments.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const data=name=>JSON.parse(read('data/'+name+'.json'));
const manifest=data('enhancement/beam-schedule'),report=data('enhancement/timing-comparison');
const replay=new BeamReplay(manifest,data('falak-15-satellites.omm'),enhancementRadio(manifest,data('meta').radio));
assert.equal(manifest.id,report.design);
assert.equal(manifest.epoch,report.epoch);
const series=records(read('phase1/continuity.csv')).filter(r=>r.layout==='A+B');
const beamRuns=records(read('phase1/beams.csv')).filter(r=>+r.beams===manifest.beams_per_satellite);
const seeds=[report.packet_seed,...series.map(r=>+r.seed)];
const users=Array.from(replay.groups.values()).flat().map(u=>({
  assigned:-1,eligible:false,keys:seeds.map(seed=>userPacketKey(u.id,seed)),
  age:new Uint16Array(seeds.length),lost:new Uint16Array(seeds.length),
  gap:new Uint16Array(seeds.length),longest:new Uint16Array(seeds.length)
}));
assert.equal(users.length,report.users);
for(let t=0;t<report.duration_s;t++){
  const frame=replay.frameAt(t);
  let j=0;
  for(const region of replay.groups.keys()){
    const group=replay.regionalAssignments(frame,region);
    for(const {assigned,assignedRadio} of group.users){
      const u=users[j++],eligible=Boolean(assignedRadio?.connected);
      // An exchange is usable for the current uninterrupted assignment only.
      if(assigned!==u.assigned||eligible!==u.eligible)u.age.fill(packetWindowSeconds);
      u.assigned=assigned;u.eligible=eligible;
      for(let i=0;i<seeds.length;i++){
        if(eligible&&packetOutcome(u.keys[i],assigned,t,assignedRadio)===3)u.age[i]=0;
        else u.age[i]++;
        if(eligible&&u.age[i]<packetWindowSeconds)u.gap[i]=0;
        else{u.lost[i]++;u.gap[i]++;u.longest[i]=Math.max(u.longest[i],u.gap[i])}
      }
    }
  }
}
const results=seeds.map((seed,i)=>{
  const lost=users.reduce((s,u)=>s+u.lost[i],0);
  const uninterrupted=users.filter(u=>!u.lost[i]).length;
  const least=report.duration_s-Math.max(...users.map(u=>u.lost[i]));
  const gap=Math.max(...users.map(u=>u.longest[i]));
  const passed=users.filter(u=>100*(report.duration_s-u.lost[i])/report.duration_s>=report.target_connectivity_pct&&
    u.longest[i]<=report.target_outage_s).length;
  return {seed,lost,uninterrupted,least,gap,passed};
});
const ref=results.shift();
assert.deepEqual({least_connected_s:ref.least,longest_outage_s:ref.gap,users_passing:ref.passed},report.enhancement);
for(const r of results){
  const c=series.find(row=>+row.seed===r.seed);
  const b=beamRuns.find(row=>+row.seed===r.seed);
  assert.equal(r.uninterrupted,+c.uninterrupted);
  assert.equal(r.passed,+b.passed);
  assert.equal(r.least,+b.min_connected_s);
  assert.equal(r.gap,+b.max_gap_s);
}
const reportData={design:manifest.id,epoch:manifest.epoch,duration_s:report.duration_s,users:report.users,
  target_connectivity_pct:report.target_connectivity_pct,target_outage_s:report.target_outage_s,trials:results};
writeFileSync(new URL('../phase2/trials.json',import.meta.url),JSON.stringify(reportData)+'\n');
console.log('Verified reference run and',results.length,'trial seeds. Mean lost user-seconds:',
  results.reduce((s,r)=>s+r.lost,0)/results.length);
