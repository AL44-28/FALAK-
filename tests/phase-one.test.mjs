import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {experiment,splitVisibility} from '../phase1/experiments.js';
import {orbitInfo,orbitSVG} from '../phase1/orbit-plots.js';
import {areaSvgs,diagrams,fullFlowchart} from '../presentation/flowchart.js';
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
test('Fleet visibility uses the complement of the measured PMF at zero',()=>{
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
test('Fleet size uses the same discrete count and complement rule in the study and slides',()=>{
  const fleet=steps.find(s=>s.id==='fleet');
  assert.equal(fleet.formula,'P(Xₙ ≥ 1) = 1 − P(Xₙ = 0) = 1 − N₀/N');
  assert.match(fleet.definition,/Xₙ = number of visible satellites per user/);
  for(const svg of [diagrams[0],areaSvgs[0],fullFlowchart]){
    assert.ok(svg.includes(fleet.definition) && svg.includes(fleet.domain));
    assert.ok(svg.indexOf(fleet.definition)<svg.indexOf(fleet.formula));
    assert.match(svg,/Discrete PMF &amp; Complement Rule/);
    assert.doesNotMatch(svg,/CDF|P̂\(Xₙ|F̂/);
  }
  for(const ext of ['py','svg']){
    const plot=file('fleet.'+ext).toString();
    assert.match(plot,/Discrete PMF &(?:amp;)? Complement Rule/);
    assert.doesNotMatch(plot,/\bcdf\b/i);
  }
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
test('Orbit count scores one binary outcome per session and compares layouts by their observed rates',()=>{
  const model=experiment('continuity',study);
  const {stats}=model.calculate(model.defaults).chart;
  const best=stats.reduce((a,b)=>a.p>b.p?a:b);
  const count=n=>n.toLocaleString('en-US');
  for(const view of [diagrams[1],areaSvgs[1]]){
    assert.match(view,/one user for 100 minutes.*X = 1 for no outages.*X = 0 for any outage.*P\(X = 1\)/);
    assert.ok(view.includes(stats.length+' orbit layouts'));
    assert.ok(view.includes('100 users × 100 trials = '+count(best.total)+' sessions per layout'));
    assert.ok(view.includes('P(X = 1) = outage-free sessions / '+count(best.total)));
    assert.match(view,/Choose the layout with the highest P\(X = 1\)/);
    assert.doesNotMatch(view,/uninterrupted\.mean|p_clear|max_gap_s/);
  }
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  assert.ok(deck.includes('P(X = 1) = '+count(best.success)+' / '+count(best.total)+' = '+(100*best.p).toFixed(2)+'%'));
});
test('Orbit assignments agree with the fleet records and raw joint counts',()=>{
  const r=result('orbits',study);
  assert.equal(r.value,'8 + 7 satellites');
  assert.deepEqual(r.lines.map(a=>a[1]),['32,766','4,372','14','97.93%']);
  for(const [i,row] of records(study.members).entries()){
    assert.equal(schedule.satellites[i].name,row.satellite);
    assert.equal(row.orbit,['A','B'][schedule.satellites[i].plane]);
    assert.equal(+row.bit,1<<i);
  }
  const v=records(file('visibility.csv').toString());
  assert.equal(v.length,1400);
  for(const r of v){
    assert.equal(+r.n00 + +r.n01 + +r.n10 + +r.n11,6000);
    if(r.orbit_A==='8'&&r.orbit_B==='7')assert.equal(+r.n00,0);
  }
});
test('Only the fixed-fleet comparison appears in the allocation step, including the exported plots',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const model=experiment('orbits',study),{chart}=model.calculate(model.defaults);
  const snapshot=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[2];
  assert.deepEqual(Object.keys(snapshot),['allocation']);
  assert.equal(chart.evaluated,14);
  assert.equal(chart.comparison.length,14);
  assert.deepEqual(chart.comparison.map(({mask,...r})=>r),snapshot.allocation.splits);
  assert.doesNotMatch(deck,/data-step-split|choices-row|5 of 14 splits shown/);
  assert.match(deck,/\['03',6,2\]/);
  assert.doesNotMatch(deck.slice(deck.indexOf('<body')),/03A|03B|Visibility from the Joint PMF|View joint visibility/);
  const python=file('orbits.py').toString();
  assert.doesNotMatch(python,/joint_visibility|\[:5\]/);
  assert.match(python,/projection="3d"/);
  assert.match(python,/for a, p in sorted\(service.items\(\)\):[\s\S]*ax\.bar3d/);
  assert.equal(orbitInfo(chart).percent,'97.93%');
  assert.equal(file('orbits.svg').toString().replace(/>\s+</g,'><').trim(),orbitSVG(chart,true));
});
test('3D columns share a 0–100% scale and expose all 14 rates on every screen and export',()=>{
  const model=experiment('orbits',study);
  for(let a=1;a<=14;a++){
    const {chart}=model.calculate({...model.defaults,split:String(a)});
    for(const [download,compact] of [[true,false],[false,false],[false,true]]){
      const svg=orbitSVG(chart,download,compact);
      assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
      for(const label of ['Outage-free sessions (%)','Satellites in orbit A','Satellites in orbit B','A + B = 15']){
        assert.ok(svg.includes(label));
      }
      for(let t=0;t<=100;t+=20)assert.ok(svg.includes('>'+t+'%</text>'));
      const bars=svg.split('<g data-split="').slice(1);
      assert.equal(bars.length,14);
      for(const [i,bar] of bars.entries()){
        const r=chart.comparison[i];
        assert.equal(r.a,i+1);
        assert.equal(r.a+r.b,15);
        assert.ok(bar.startsWith(r.a+'+'+r.b+'"'));
        const faces=[...bar.matchAll(/<polygon points="([^"]+)"/g)];
        assert.equal(faces.length,3);
        const points=faces[0][1].split(' ').map(pair=>pair.split(',').map(Number));
        const [[x0,bottom],[x1,front],[x2,peak],[x3,top]]=points;
        assert.equal(bottom,compact?288:310);
        assert.equal(x0,x3);
        assert.equal(x1,x2);
        assert.ok(front>bottom && x1>x0);
        for(const height of [bottom-top,front-peak]){
          assert.ok(Math.abs(height - (compact?202:245)*r.service)<.011);
        }
        assert.ok(bar.includes('>'+(100*r.service).toFixed(2)+'%</text>'));
        assert.ok(bar.includes('>'+r.a+'+'+r.b+'</text>'));
      }
    }
  }
});
test('Combinations count assignments and the presentation ranks one qualifying assignment per split',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const {allocation}=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[2];
  const model=experiment('orbits',study),best=model.calculate(model.defaults);
  const n=records(study.members).length;
  assert.equal(allocation.tested,2**n-2);
  assert.equal(allocation.passing,best.passing);
  assert.equal(allocation.splits.length,n-1);
  assert.equal(allocation.leader,best.chart.leader);
  let combinations=1,total=0;
  for(const [i,row] of allocation.splits.entries()){
    const k=i+1;
    combinations=combinations*(n-k+1)/k;
    const run=model.calculate({...model.defaults,split:String(k)});
    const {a,b,joint,success,total:sessions,service}=run.chart.comparison.find(r=>r.a===k);
    assert.deepEqual(row,{a,b,joint,success,total:sessions,service,assignments:combinations});
    assert.equal(run.tested,combinations);
    total+=row.assignments;
  }
  assert.equal(total,allocation.tested);
  assert.equal(allocation.splits[7].assignments,6435);
  assert.equal(allocation.splits[7].success,9793);
});
test('The five chapters, phone layout and overview use the same flowchart text and links',()=>{
  const words=svg=>[...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)]
    .flatMap(r=>r[1].toLowerCase().split(/[\s·]+/)).filter(Boolean).sort();
  assert.equal(diagrams.length,5);
  for(let i=0;i<5;i++){
    const tag='0'+(i+1);
    assert.deepEqual(words(diagrams[i]),words(areaSvgs[i]));
    for(const view of [areaSvgs[i],diagrams[i],fullFlowchart]){
      assert.ok(view.includes('data-plot="'+tag+'"'));
      assert.doesNotMatch(view,/03[AB]|Service by split|92 s missed|24 hours/);
    }
  }
  assert.equal((fullFlowchart.split('<div')[0].match(/data-plot=/g)||[]).length,5);
  assert.match(fullFlowchart,/Fleet visibility test · 100 minutes/);
  for(const view of [diagrams[3],areaSvgs[3],fullFlowchart]){
    assert.match(view,/Start looking for a new satellite at μ \+ σ/);
    assert.match(view,/Choose and switch/);
    assert.doesNotMatch(view,/def rank|Rank the new passes|np\.average|New pass<|pass over\?/);
  }
  for(const view of [diagrams[4],areaSvgs[4],fullFlowchart]){
    for(const label of ['A beam is a radio signal focused on one area on Earth.',
      'B = number of beams per satellite','100 users × 100 trials = 10,000 sessions',
      'Online for at least 90% of the time','No outage longer than 10 seconds',
      'P(Pass | B = b) = sessions passed ÷ 10,000','Add 1 beam']){
      assert.ok(view.includes(label),label);
    }
    assert.doesNotMatch(view,/online_s|gap_s|pass_rate/);
  }
});
test('Orbit allocation distinguishes split size, group membership, visibility and service in each view',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  assert.match(deck,/Which satellites<br>go in each orbit/);
  assert.match(deck,/Swapping one satellite in A with one in B changes the assignment but keeps the same split/);
  for(const view of [diagrams[2],areaSvgs[2],fullFlowchart.split('<div')[0],fullFlowchart.split('<div class="fc-small">')[1]]){
    const section=view.split('data-plot="03"')[1].split('data-plot="04"')[0];
    const phrases=[
      'Combinations &amp; Joint PMF','How many satellites per orbit?', 'A gets k of n satellites',
      'B gets n − k', '1 ≤ k &lt; n', 'Which k satellites go in A?', 'C(n, k) groups',
      'Count each group once, regardless of order.', 'Every user ≥ 90% online','all gaps ≤ 10 s?',
      '>No<', 'next group','>Yes<','Measure overlap in each region','A = 1 if a user sees a satellite in A',
      'P(A = 1, B = 1) = checks with both visible / all checks', 'Keep one assignment per split',
      'Score = lowest regional overlap.', 'Keep the highest-scoring group.', 'Compare splits by outage-free session rate'
    ];
    let index=-1;
    for(const phrase of phrases){
      const next=section.indexOf(phrase);
      assert.ok(next>index,phrase);
      index=next;
    }
  }
});
test('The presentation keeps its start and restart controls without opening the simulation',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(deck,/Open simulation|data-sim=/i);
  assert.ok(deck.includes("btn('advance','Start presentation')"));
  assert.ok(deck.includes("btn('restart','Restart'"));
});
test('The five design decisions lead to plots without revealing their outcomes',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const notes=deck.slice(deck.indexOf('const fcData=['),deck.indexOf('const fcModal='));
  assert.ok(notes.includes('Fleet size') && notes.includes('Beam count'));
  const outcomes=/\b(?:12|15) satellites|100%|97\.93%|12\.3[28]%|12\.24%|9,793|Two orbits|8 in [Aa]|7 in [Bb]|48\.84%|69 handovers|5 beams per satellite|\d+% passed|handover\.(?:trigger|second|outgoing|incoming)/i;
  for(const view of [notes,fullFlowchart,...diagrams,...areaSvgs])assert.doesNotMatch(view,outcomes);
  for(const view of [notes,fullFlowchart,...diagrams,...areaSvgs])assert.doesNotMatch(view,/32,766|6,435|4,372|8 \+ 7/);
  for(const [i,route] of ['6-0','6-1','6-2','7-0','7-1'].entries()){
    for(const svg of [diagrams[i],areaSvgs[i]]){
      assert.ok(svg.includes('data-route="'+route+'"'));
      assert.ok(svg.includes(i===3?'View replay':'View plot'));
    }
  }
  assert.match(fullFlowchart,/≥90% online/);
  assert.match(fullFlowchart,/No outage longer than 10 s/);
  assert.match(deck,/two orbits led at 97\.93% outage-free sessions/);
});
test('Orbit allocation compares all nonempty fixed-size splits on the same seeds as Phase II',()=>{
  const model=experiment('orbits',study),lines=records(study.split_trials);
  const reference=records(study.continuity).filter(r=>r.layout==='A+B');
  const counts=[];
  for(let a=1;a<15;a++){
    const run=model.calculate({...model.defaults,split:String(a)});
    const r=run.chart.comparison.find(row=>row.a===a);
    assert.equal(run.chart.selected,a);
    assert.equal(run.chart.leader,8);
    assert.equal(r.a+r.b,15);
    assert.deepEqual(run.lists.map(l=>l.length),[a,15-a]);
    const rows=lines.filter(t=>+t.layout_id===run.mask);
    assert.deepEqual(rows.map(t=>t.seed),reference.map(t=>t.seed));
    if(a===8)assert.deepEqual(rows.map(t=>t.uninterrupted),reference.map(t=>t.uninterrupted));
    const success=rows.reduce((sum,t)=>sum+(+t.uninterrupted),0);
    counts.push(success);
    assert.equal(r.total,10000);
    assert.equal(r.service,success/r.total);
    assert.equal(r.service,run.score);
  }
  assert.deepEqual(counts,[1658,2201,2981,4056,5423,7305,8512,9793,7278,5395,3999,3008,2236,1635]);
  const best=model.calculate(model.defaults);
  assert.equal(best.mask,255);
  assert.equal(best.swap,.6302);
  assert.equal(best.score,Math.max(...counts)/10000);
  const strict=model.calculate({...model.defaults,gap:1});
  assert.deepEqual(strict.chart.comparison.map(r=>r.mask),[255]);
  assert.equal(strict.swap,null);
  const alternate=model.calculate({...model.defaults,split:'9',gap:2});
  assert.equal(alternate.mask,16639);
  assert.equal(alternate.score,.7257);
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
});
test('Madinah replay stops at the first eligible one-second check, with both passes in view',()=>{
  const model=experiment('handovers',study);
  const event=model.events.findIndex(e=>e.city==='Madinah'&&e.takeover_s==='5588');
  const run=model.calculate({event,...model.moments(event)});
  const replay=run.chart;
  const {outgoing,incoming,mean,sd,trigger,second}=replay;
  assert.deepEqual([outgoing.city,incoming.city,outgoing.satellite,incoming.satellite],
    ['Madinah','Madinah','Afaq','Najm']);
  for(const p of [outgoing,incoming])assert.ok(+p.rise_s<=trigger&&second<+p.set_excl_s);
  const gaps=model.events.filter(e=>e.city==='Madinah').map(e=>+e.takeover_s-(+e.mu_s + +e.sigma_s));
  assert.equal(second-trigger,Math.min(...gaps));
  assert.equal(trigger,mean+sd);
  assert.equal(trigger.toFixed(3),'5587.953');
  assert.equal(Math.round(1000*(second-trigger)),47);
  assert.equal(second,5588);
  assert.equal(run.recorded.takeover_s,String(second));
});
test('The Jeddah presentation uses the closest recorded crossing without changing the simulation',()=>{
  const model=experiment('handovers',study);
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const shown=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[3].chart;
  const cases=model.events.map((_,event)=>{
    const {chart}=model.calculate({event,...model.moments(event)});
    const {mean,sd,incoming,trigger}=chart;
    const crossing=mean+(+incoming.mu_s-mean)*sd/(sd+ +incoming.sigma_s);
    return {chart,difference:Math.abs(crossing-trigger)};
  }).sort((a,b)=>a.difference-b.difference);
  assert.equal(cases.length,69);
  assert.equal(cases[0].difference.toFixed(3),'11.781');
  assert.deepEqual(shown,cases[0].chart);
  assert.deepEqual(model.calculate(model.defaults).chart,shown);
  assert.equal(result('handovers',study).event.takeover_s,String(shown.second));
  assert.deepEqual([shown.outgoing.city,shown.outgoing.satellite,shown.incoming.satellite],
    ['Jeddah','Badr','Jawza']);
  assert.equal(shown.trigger.toFixed(3),'1709.042');
  assert.equal(shown.second,1710);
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
  assert.equal(orbitSplit.calculate(orbitSplit.defaults).passing,4372);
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
  const original=records(file('visibility.csv').toString()).filter(r=>r.orbit_A==='8'&&r.orbit_B==='7');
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

test('Slide charts use the same fleet, orbit, beam and replay data as the interactive pages',()=>{
  const deck=readFileSync(new URL('../presentation/index.html',import.meta.url),'utf8');
  const data=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]);
  const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
  assert.deepEqual(data.report,read('data/enhancement/timing-comparison.json'));
  assert.deepEqual(data.replay,read('phase2/replay.json'));
  for(const index of [0,1,4]){
    const model=experiment(steps[index].id,study);
    assert.deepEqual(data.study[index].chart,model.calculate(model.defaults).chart);
  }
  const split=experiment('orbits',study);
  const run=split.calculate(split.defaults);
  const {tested,passing,leader,splits}=data.study[2].allocation;
  assert.equal(tested,run.tested);
  assert.equal(passing,run.passing);
  assert.equal(splits.length,run.chart.evaluated);
  assert.equal(splits.find(s=>s.a===leader).success,data.study[1].success);
  assert.equal(splits.find(s=>s.a===leader).total,data.study[4].total);
});

test('The selected split and beam count reproduce each validation trial, including brief outages',()=>{
  const {trials}=JSON.parse(readFileSync(new URL('../phase2/trials.json',import.meta.url)));
  const model=experiment('orbits',study);
  const {mask}=model.calculate(model.defaults);
  const split=records(study.split_trials).filter(row=>+row.layout_id===mask);
  const beams=records(study.beams).filter(row=>+row.beams===schedule.beams_per_satellite);
  assert.deepEqual(split.map(r=>[+r.seed,+r.uninterrupted]),trials.map(r=>[r.seed,r.uninterrupted]));
  assert.deepEqual(beams.map(r=>[+r.seed,+r.passed,+r.max_gap_s,+r.min_connected_s]),
    trials.map(r=>[r.seed,r.passed,r.gap,r.least]));
});
