import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handoverFrame,passPair,signalLevel,overlapModel,exampleThreshold} from '../presentation/handover-frame.js';
import {diagrams,areaSvgs,fullFlowchart} from '../presentation/flowchart.js';

const deck=readFileSync(new URL('../presentation/index.html', import.meta.url),'utf8');
const chart=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[3].chart;

test('The handover diagrams separate signal level and time, with course formulas in zoom',()=>{
  const formulas=['Gaussian signal model','S(t) = modeled signal level','t = simulation time (s)',
    'A = peak level (1)','S(t) = A exp[−(t − μ)² / (2σ²)]','Timing from link opportunities',
    'μ = mean time (s) · the curve peaks here','σ = standard deviation of these times (s)',
    'Start looking for a new satellite at μ + σ'];
  for(const svg of [diagrams[3],areaSvgs[3],...fullFlowchart.split('<div class="fc-small">')]){
    let offset=-1;
    for(const text of formulas){
      const index=svg.indexOf(text);
      assert.ok(index>offset,text);
      offset=index;
    }
    assert.doesNotMatch(svg,/w\(t\)|P\(T = t\)|E\[T\]/);
  }
  const notes=deck.slice(deck.indexOf('{label:"Handovers"'),deck.indexOf('{label:"Beam count"'));
  for(const text of ['Part 1B · Slides 3 and 64','P(X = xᵢ)','E(X) = μ = ∑ₓᵢ xᵢ P(X = xᵢ)',
    'V(X) = ∑ₓᵢ (xᵢ − E[X])² P(X = xᵢ)','E(X²) − (E(X))²','σ = √V(X)','Normal curve · Slide 64','N(μ, σ²)','We chose μ + σ']){
    assert.ok(notes.includes(text),text);
  }
});

test('The presenter can hold Badr at the exact outgoing μ + σ indefinitely',()=>{
  const {mean,sd,trigger,second}=chart;
  assert.equal(trigger,mean+sd);
  assert.ok(second>trigger);
  for(const elapsed of [0,1,4.25,60,6000]){
    const frame=handoverFrame(chart,'trigger',elapsed);
    assert.deepEqual(frame,{time:trigger,switched:false,moving:false});
    assert.ok(Math.abs(Math.exp(-.5*((frame.time-mean)/sd)**2)-Math.exp(-.5))<1e-12);
  }
});
test('Replay goes from the peak to the trigger and stops before takeover',()=>{
  assert.equal(handoverFrame(chart,'replay',0).time,chart.mean);
  const mid=handoverFrame(chart,'replay',1);
  assert.ok(mid.moving&&chart.mean<mid.time&&mid.time<chart.trigger&&!mid.switched);
  for(const age of [2.1,20,6000]){
    assert.deepEqual(handoverFrame(chart,'replay',age),handoverFrame(chart));
  }
});
test('Only an explicit switch reaches the recorded decision tick, also with reduced motion',()=>{
  assert.equal(handoverFrame(chart,'switch',0).time,chart.trigger);
  const during=handoverFrame(chart,'switch',.35);
  assert.ok(!during.switched&&during.time<chart.second&&during.moving);
  for(const reduced of [true,false]){
    const elapsed=reduced?0:5;
    assert.deepEqual(handoverFrame(chart,'switch',elapsed,reduced),
       {time:chart.second,switched:true,moving:false});
    assert.deepEqual(handoverFrame(chart,'replay',elapsed,reduced),handoverFrame(chart));
  }
  assert.equal(Math.round((chart.second-chart.trigger)*1000),958);
});

test('The two handover views are the pair and the five-satellite example',()=>{
  const views=deck.slice(deck.indexOf('class="pass-views"'),deck.indexOf("return ['graph handoff'"));
  assert.match(views,/Two satellites/);
  assert.match(views,/Five satellites/);
  assert.doesNotMatch(deck,/Recorded pass|Recorded timing|gaps in red/i);
});

test('The illustrated pair meets exactly at the trigger and leaves the original data unchanged',()=>{
  const before=structuredClone(chart);
  const demo=passPair(chart);
  assert.equal(demo.crossing,chart.trigger);
  assert.equal(demo.widths[0],demo.widths[1]);
  assert.ok(Math.abs(demo.centers[1]-demo.widths[1]-chart.trigger)<1e-10);
  const levels=demo.centers.map((mu,i)=>signalLevel(demo.crossing,mu,demo.widths[i]));
  assert.ok(Math.abs(levels[0]-levels[1])<1e-12);
  assert.ok(Math.abs(levels[0]-Math.exp(-.5))<1e-12);
  assert.deepEqual(before,chart);
});
test('Five ideal passes show a nearly flat sum at 2σ and a separate service test for each link',()=>{
  for(const spacing of [2,3]){
    const {centers,service,last,at,reference,start,end,gaps,crossLevel,profiles}=overlapModel(spacing);
    assert.equal(centers.length,5);
    assert.equal(gaps,spacing===2?0:4);
    const middle=[];
    for(let i=0;i<=2000;i++){
      const t=i*last/2000,{levels,serving,sum}=at(t);
      const strongest=Math.max(...levels);
      assert.equal(serving>=0,strongest>=exampleThreshold);
      assert.equal(service.some(r=>r.start<=t&&t<=r.end),serving>=0);
      if(serving>=0)assert.equal(levels[serving],strongest);
      if(t>=start&&t<=end)middle.push(sum);
    }
    assert.ok(Math.abs(middle.reduce((a,b)=>a+b)/middle.length-reference)<.001);
    const variation=(Math.max(...middle)-Math.min(...middle))/reference;
    assert.ok(spacing===2?variation<.04:variation>.3);
    for(let i=0;i<centers.length-1;i++){
      const {levels,sum,serving}=at(centers[i]+spacing/2);
      assert.equal(levels[i],levels[i+1]);
      assert.equal(levels[i],crossLevel);
      assert.equal(profiles.find(p=>p.time===centers[i]+spacing/2).levels[i],crossLevel);
      assert.equal(levels[i].toFixed(3),spacing===2?'0.607':'0.325');
      assert.ok(sum>exampleThreshold);
      assert.equal(serving,spacing===2?i+1:-1);
    }
  }
});
