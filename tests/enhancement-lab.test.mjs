import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BeamReplay,enhancementRadio} from '../enhancement-replay.js';
import {labContext,choose,validateWork,SCHEMA,STORAGE_KEY} from '../lab/context.js';
import {buildSeries} from '../lab/series.js';
import {SCENARIO_STORAGE_KEY} from '../python-workspace.js';

const read=filename=>JSON.parse(readFileSync(new URL('../data/'+filename,import.meta.url),'utf8'));
const manifest=read('enhancement/beam-schedule.json');
const comparison=read('enhancement/timing-comparison.json');
const replay=new BeamReplay(manifest,read('falak-15-satellites.omm.json'),enhancementRadio(manifest,read('meta.json').radio));
const seconds=comparison.duration_s;
const selection={region:'Riyadh',user:'U003',time:553,sat:11};

test('Enhancement Python gets this replay, every region and the scheduled handovers',()=>{
  const c=labContext(replay,seconds,selection);
  assert.equal(c.data.mode,'Enhancement');
  assert.equal(c.radio.phy_rate_bps,manifest.radio_overrides.phy_rate_bps);
  assert.equal(c.radio.seed,comparison.packet_seed);
  assert.equal(c.data.regions.length,5);
  assert.equal(c.data.users.length,100);
  assert.equal(c.data.satellites.length,15);
  assert.equal(c.data.handovers.length,69);
  assert.equal(c.meta.decision_step_s,1);
  assert.equal(c.region_users.length,30);
  assert.equal(c.user.serving_satellite,'Hilal');
  assert.equal(c.satellite.name,'Hilal');
  assert.equal(c.data.handovers.find(h=>h.time_s===553&&h.region===selection.region).outgoing,'Barq');
  assert.doesNotMatch(JSON.stringify(c),/altitude/i);
});
test('Enhancement draft uses separate storage, preserves selection and rejects foreign files',()=>{
  assert.notEqual(STORAGE_KEY,SCENARIO_STORAGE_KEY);
  const work={schema:SCHEMA,selection,title:'Analysis',source:'print(42)'};
  assert.deepEqual(validateWork({...work,output:{}},replay,seconds),work);
  for(const change of [{schema:'falak.workspace.v1'},{selection:{...selection,user:'U099'}},{selection:{...selection,time:seconds}},{source:5}]){
    assert.throws(()=>validateWork({...work,...change},replay,seconds));
  }
  assert.equal(choose(replay,seconds,{...selection,time:seconds}).time,seconds-1);
  assert.equal(choose(replay,seconds,{...selection,region:'Madinah'}).user,'U056');
});
test('All replay rows match the enhanced service summary and spot checks at both odd and even seconds',()=>{
  const fields=buildSeries(replay,seconds);
  for(const field of Object.values(fields))assert.equal(field.length,manifest.users.length*seconds);
  const metrics={};
  for(const [i,u] of manifest.users.entries()){
    let gap=0,worst=0,online=0;
    for(let s=0;s<seconds;s++){
      const k=i*seconds+s;
      if(fields.connected[k]){online++;gap=0}
      else worst=Math.max(worst,++gap);
    }
    const m=metrics[u.region]??={least_connected_s:seconds,longest_outage_s:0,users_passing:0};
    m.least_connected_s=Math.min(m.least_connected_s,online);
    m.longest_outage_s=Math.max(m.longest_outage_s,worst);
    if(online>=seconds*.9&&worst<=10)m.users_passing++;
  }
  for(const [region,m] of Object.entries(metrics))assert.deepEqual(m,comparison.regions[region].enhancement);
  for(const t of [0,552,553,554,seconds-1]){
    const c=labContext(replay,seconds,{...selection,time:t});
    for(const [i,u] of c.data.users.entries()){
      const k=i*seconds+t;
      assert.equal(fields.serving_index[k],u.serving_index);
      assert.equal(fields.connected[k],Number(u.connected));
      assert.equal(fields.dl_snr_db[k],u.assignedRadio?.dl.snr??NaN);
      assert.equal(fields.ul_ber[k],u.assignedRadio?.ul.ber??NaN);
      assert.equal(fields.dl_p_success[k],u.assignedRadio?.dl.deliveryProbability??0);
    }
  }
});
