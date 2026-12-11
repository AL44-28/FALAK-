import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {steps, records, result} from '../phase1/study.js';
import {inputs, resource} from '../phase1/source.js';

const file=name=>readFileSync(new URL(resource(name)));
const study=Object.fromEntries(Object.values(inputs).flat().map(k=>[
  k,(k==='layouts'?gunzipSync(file('layouts.csv.gz')):file(k+'.csv')).toString()
]));
const schedule=JSON.parse(readFileSync(new URL('../data/enhancement/beam-schedule.json',import.meta.url)));

test('Phase I has five ordered plots and matching Python sources',()=>{
  assert.deepEqual(steps.map(s=>s.id),['fleet','continuity','orbits','handovers','beams']);
  for(const {id} of steps){
    assert.match(file(id+'.svg').toString(),/<svg /);
    assert.equal(file(id+'.py').toString().split('# --- Chart ---').length,2);
    assert.ok(inputs[id].every(key=>study[key].trim()));
  }
});
test('The independent visibility model first reaches the target at 15 satellites',()=>{
  for(const row of records(study.fleet)){
    assert.ok(Math.abs(+row.P_at_least_one_visible-(1-(1-row.assumed_p)**row.n))<1e-12);
  }
  assert.equal(result('fleet',study).value,'15 satellites');
  assert.deepEqual(result('fleet',study).lines.map(a=>a[1]),['89.72%','91.26%']);
});
test('Continuity and passing both targets are distinct outcomes over equal trial sets',()=>{
  for(const key of ['continuity','beams']){
    const rows=records(study[key]), field=key==='beams'?'beams':'layout';
    for(const name of new Set(rows.map(r=>r[field]))){
      const selected=rows.filter(r=>r[field]===name);
      assert.equal(selected.length,100);
      assert.equal(new Set(selected.map(r=>r.seed)).size,100);
      assert.equal(selected.reduce((n,r)=>n+Number(r.users),0),10000);
    }
  }
  assert.deepEqual(result('continuity',study).lines.map(r=>r[1]),['12.32%','12.24%','97.93%']);
  assert.deepEqual(result('beams',study).lines.map(r=>r[1]),['0%','0%','30%','75%','100%']);
  assert.equal(result('beams',study).value,schedule.beams_per_satellite+' beams');
});
test('Orbit assignments and plotted visibility use their respective joint events',()=>{
  const r=result('orbits',study);
  assert.equal(r.value,'8 + 7 satellites');
  assert.deepEqual(r.lines.map(a=>a[1]),['32,768','4,374','48.84%']);
  for(const [i,row] of records(study.members).entries()){
    assert.equal(schedule.satellites[i].name,row.satellite);
    assert.equal(row.orbit,['A','B'][schedule.satellites[i].plane]);
    assert.equal(+row.bit,1<<i);
  }
  const v=records(study.visibility);
  assert.equal(v.length,1400);
  for(const r of v){
    assert.equal(+r.n00 + +r.n01 + +r.n10 + +r.n11,6000);
    if(r.orbit_A==='8'&&r.orbit_B==='7')assert.equal(+r.n00,0);
  }
});
test('Every recorded handover agrees with the simulator and the Normal trigger',()=>{
  const events=records(study.handovers);
  assert.equal(events.length,69);
  assert.equal(new Set(events.map(e=>e.city)).size,5);
  const step=schedule.decision_step_s;
  assert.equal(step,1);
  for(const e of events){
    const t=+e.takeover_s,region=schedule.service[e.city];
    const i=region.findIndex(pass=>pass.start===t);
    assert.ok(i>0);
    assert.equal(Math.ceil((+e.mu_s + +e.sigma_s)/step)*step,t);
    assert.equal(schedule.satellites[region[i].satellite].name,e.incoming);
    assert.equal(schedule.satellites[region[i-1].satellite].name,e.outgoing);
    assert.ok(t>=Number(e.incoming_RF_start_s));
  }
  assert.equal(result('handovers',study).event.takeover_s,'553');
});
