import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {experiment,splitVisibility} from '../phase1/experiments.js';
import {orbitMetrics,orbitInfo,orbitSVG} from '../phase1/orbit-plots.js';
import {trialStats} from '../phase2/validation.js';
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
test('Fleet visibility is the complement of the measured count CDF at zero',()=>{
  const fleet=experiment('fleet',study);
  const data=records(study.fleet);
  assert.equal(data.length,schedule.satellites.length);
  for(const [i,row] of data.entries()){
    assert.equal(+row.n,i+1);
    assert.equal(+row.checks,6000);
    assert.equal(Number(row.subset_id).toString(2).replaceAll('0','').length,i+1);
    assert.equal(+row.n0 + +row.n1 + +row.n2,+row.checks);
    const run=fleet.calculate({n:i+1,target:90});
    assert.ok(Math.abs(run.chart.visibility-(+row.n1 + +row.n2)/row.checks)<1e-12);
    assert.equal(run.first,12);
  }
  assert.equal(fleet.calculate({n:11,target:95}).value,'89.30%');
  assert.equal(fleet.calculate({n:12,target:95}).first,13);
  assert.equal(fleet.calculate({n:12,target:90}).value,'92.38%');
  assert.equal(fleet.calculate({n:14,target:100}).first,15);
  assert.equal(fleet.calculate(fleet.defaults).missed,0);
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
  assert.deepEqual(result('continuity',study).lines.map(r=>r[1]),['12.32%','12.24%','97.93%','35.10%','43.21%','27.07%']);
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
test('Presentation and both orbit plots compare the same five measured splits in order',()=>{
  const model=experiment('orbits',study),{chart}=model.calculate(model.defaults);
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const snapshot=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[2].chart;
  assert.deepEqual(snapshot,chart);
  assert.deepEqual(orbitMetrics.map(m=>m.id),['coverage','joint']);
  assert.deepEqual(chart.comparison.map(r=>[r.a,r.b,r.coverage,r.joint]),[
    [6,9,1,26745/60000],[7,8,1,29036/60000],[8,7,1,29303/60000],
    [9,6,1,27070/60000],[10,5,1,34076/90000]
  ]);
  assert.equal(orbitInfo(chart,'coverage').percent,'100%');
  assert.equal(orbitInfo(chart,'joint').percent,'48.84%');
  for(const {id,title} of orbitMetrics){
    const svg=orbitSVG(chart,id,true);
    assert.ok(svg.includes(title)&&svg.includes('100%'));
    assert.equal(svg.match(/data-split=/g).length,5);
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
    if(id==='joint')assert.match(svg,/44\.58%/);
  }
});
test('A custom split stays in both plots, including when outside the leading five',()=>{
  const model=experiment('orbits',study);
  for(let a=1;a<=14;a++){
    const run=model.calculate({...model.defaults,split:String(a)});
    assert.equal(run.chart.selected,a);
    const r=run.chart.comparison.find(row=>row.a===a);
    assert.equal(r.joint,run.score);
    assert.equal(r.coverage,Math.min(...run.chart.stats.map(o=>o.coverage)));
    assert.ok(r.coverage>=r.joint);
  }
  const strict=model.calculate({...model.defaults,gap:1});
  assert.ok(strict.chart.comparison.every(row=>row.a+row.b===15));
  assert.equal(model.calculate({...model.defaults,uptime:100}).chart,undefined);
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
test('Try it uses the same trials for every option and respects edited constraints',()=>{
  const orbit=experiment('continuity',study);
  const beams=experiment('beams',study);
  const one=orbit.calculate({layout:'A',trials:1});
  assert.equal(one.total,100);
  assert.equal(orbit.calculate({layout:'A+B+C+D+E',trials:100}).success,2707);
  assert.equal(one.success,+records(study.continuity).find(row=>row.layout==='A').uninterrupted);
  assert.equal(beams.calculate({beams:3,trials:100}).value,'30.00%');
  assert.equal(beams.calculate({beams:4,trials:10}).total,1000);
  const orbitSplit=experiment('orbits',study);
  const chosen=orbitSplit.calculate({...orbitSplit.defaults,split:'8'});
  assert.equal(chosen.mask,255);
  assert.equal(chosen.tested,6435);
  assert.equal(orbitSplit.calculate({...orbitSplit.defaults,uptime:100}).passing,0);
  assert.equal(orbitSplit.calculate(orbitSplit.defaults).passing,4374);
});
test('Recorded handovers retain full precision and edits respect pass boundaries',()=>{
  const model=experiment('handovers',study);
  for(const [event,row] of model.events.entries()){
    const run=model.calculate({event,...model.moments(event)});
    assert.equal(run.second,+row.takeover_s);
    assert.equal(run.recorded,row);
  }
  const edited=model.calculate({...model.defaults,sigma:6000});
  assert.equal(edited.second,null);
  assert.equal(edited.recorded,null);
});
test('Phase II statistics reproduce the matching 100 enhanced packet trials',()=>{
  const data=JSON.parse(readFileSync(new URL('../phase2/trials.json',import.meta.url)));
  const report=JSON.parse(readFileSync(new URL('../data/enhancement/timing-comparison.json',import.meta.url)));
  const rows=records(study.continuity).filter(r=>r.layout==='A+B');
  assert.deepEqual(data.trials.map(r=>[r.seed,r.uninterrupted]),rows.map(r=>[+r.seed,+r.uninterrupted]));
  const stats=trialStats(data,report);
  assert.equal(stats.passed,100);
  assert.equal(stats.mean,97.93);
  assert.equal(stats.lower.toFixed(2),'97.65');
  assert.equal(stats.upper.toFixed(2),'98.21');
  assert.equal(stats.uptime.toFixed(5),'99.99965');
  assert.throws(()=>trialStats(data,{...report,design:'other'}));
});

test('Multi-orbit splits reproduce the recorded two-plane study and use joint events',()=>{
  const score=splitVisibility(study);
  const original=records(study.visibility).filter(r=>r.orbit_A==='8'&&r.orbit_B==='7');
  const baseline=score([8,7],2);
  assert.equal(baseline.successes,original.reduce((a,r)=>a+Number(r.n11),0));
  for(const group of [[5,5,5],[4,4,4,3],[3,3,3,3,3],[1,2,3,4,5]]){
    let previous=600000;
    for(let k=1;k<=group.length;k++){
      const row=score(group,k);
      assert.equal(row.samples,600000);
      assert.ok(row.successes<=previous&&row.successes>=0);
      assert.deepEqual(row.lists.map(ids=>ids.length),group);
      assert.deepEqual(row.lists.flat(),records(study.members).map(v=>v.satellite));
      assert.equal(row.chart.stats.length,5);
      previous=row.successes;
    }
  }
  assert.throws(()=>score([7,7,7],1));
  assert.throws(()=>score([5,5,5],4));
});
