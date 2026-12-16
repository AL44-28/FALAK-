import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handoverFrame} from '../presentation/handover-frame.js';
import {diagrams,areaSvgs,fullFlowchart} from '../presentation/flowchart.js';

const deck=readFileSync(new URL('../presentation/index.html', import.meta.url),'utf8');
const chart=JSON.parse(deck.match(/const assets=.*?,data=(.*);\n/)[1]).study[3].chart;

test('All handover views show the discrete moments before the chosen search rule',()=>{
  const formulas=['X = time of a randomly chosen link opportunity',
    'E(X) = μ = ∑ₓᵢ xᵢ P(X = xᵢ)',
    'V(X) = ∑ₓᵢ (xᵢ − E[X])² P(X = xᵢ) = E(X²) − (E(X))²',
    'S(X) = σ = √V(X)','Start looking for a new satellite at μ + σ'];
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
  for(const text of ['Part 1B · Slides 3 and 64','E(X) = μ','V(X) = σ²','Normal approximation','N(μ, σ²)','We chose μ + σ']){
    assert.ok(notes.includes(text),text);
  }
});

test('The presenter can hold Afaq at the exact outgoing μ + σ indefinitely',()=>{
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
  assert.equal(Math.round((chart.second-chart.trigger)*1000),47);
});
