import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {analyzeContinuity} from '../continuity-analysis.js';
import {analyzeWindow} from '../probability-core.js';
import {ProbabilitySimulation} from '../probability-simulation.js';

function fixture(a,b,c,dt=10,start=0){
 const samples=a.length,time=a.map((_,i)=>start+i*dt);
 return{selection:{region:2,user:56,period:0,triple:[0,1,2]},settings:{threshold:3},dt,start,end:start+samples*dt,samples,series:[a,b,c].map(eligible=>({time:[...time],eligible:[...eligible]}))};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('The third satellite fills the shared gaps on the same endpoint-exclusive window',()=>{
 const input=fixture([1,1,0,0,0,0],[0,0,1,0,0,0],[0,0,0,1,1,0]),saved=JSON.stringify(input),r=analyzeContinuity(input);
 assert.deepEqual(r.counts,[1,2,1,0,2,0,0,0]);
 assert.deepEqual(r.two.timeline,[1,1,1,0,0,0]);
 assert.deepEqual(r.three.timeline,[1,1,1,1,1,0]);
 assert.equal(r.two.availability,.5);close(r.three.availability,5/6);
 assert.equal(r.rescued_samples,2);assert.equal(r.shared_outage_samples,3);
 close(r.gain,2/6);close(r.rescue,2/3);close(r.three.availability-r.two.availability,r.gain);
 assert.equal(r.two.longest_outage_s,30);assert.equal(r.three.longest_outage_s,10);
 assert.equal(r.duration_s,60);assert.equal(r.two.outage_runs[0].right_censored,true);
 assert.equal(r.two.outage_runs[0].left_censored,false);
 assert.equal(JSON.stringify(input),saved);
 r.time[0]=99;r.satellite_indices[0]=99;r.selection.triple[0]=99;r.settings.threshold=99;
 assert.equal(JSON.stringify(input),saved,'Export metadata does not alias input arrays or settings');
});

test('Shared outages and a redundant third satellite do not create artificial gains',()=>{
 const r=analyzeContinuity(fixture([0,1,1,0],[0,1,1,0],[0,1,1,0],5,100));
 assert.equal(r.two.availability,.5);assert.equal(r.three.availability,.5);
 assert.equal(r.gain,0);assert.equal(r.rescue,0);assert.equal(r.counts[0],2);assert.equal(r.counts[7],2);
 assert.equal(r.two.longest_outage_s,5);
 assert.deepEqual(r.two.outage_runs.map(x=>[x.start,x.end,x.left_censored,x.right_censored]),[[100,105,true,false],[115,120,false,true]]);
});

test('Conditional rescue is undefined when the first two never fail together',()=>{
 const r=analyzeContinuity(fixture([1,0,1,0],[0,1,0,1],[1,1,0,0]));
 assert.equal(r.two.availability,1);assert.equal(r.three.availability,1);
 assert.equal(r.rescue,null);assert.equal(r.shared_outage_samples,0);assert.equal(r.gain,0);
 assert.equal(r.two.longest_outage_s,0);assert.deepEqual(r.two.outage_runs,[]);
});

test('A full-window outage retains all time samples and both censoring boundaries',()=>{
 const r=analyzeContinuity(fixture([false,false,false],[false,false,false],[false,false,false]));
 assert.equal(r.two.outage,1);assert.equal(r.three.longest_outage_samples,3);assert.equal(r.three.longest_outage_s,30);
 assert.deepEqual(r.three.outage_runs,[{start:0,end:30,samples:3,duration_s:30,left_censored:true,right_censored:true}]);
 assert.equal(r.probability.reduce((sum,p)=>sum+p,0),1);
});

test('Reject mismatched clocks, incomplete inputs and invalid candidate indices',()=>{
 const base=fixture([1,0],[0,1],[0,0]);
 for(const triple of [[0,0,2],[0,1],[0,1,3],[0,1,-1],[0,1,1.5]])assert.throws(()=>analyzeContinuity(base,triple));
 for(const mutate of [r=>r.series[1].time[1]++,r=>r.series[0].eligible.pop(),r=>r.series[0].eligible[0]=null,r=>r.series[2].eligible[0]=2,r=>r.end++,r=>r.dt=0,r=>r.samples=0]){
  const r=structuredClone(base);mutate(r);assert.throws(()=>analyzeContinuity(r));
 }
 assert.throws(()=>analyzeContinuity(null));
});

test('Real Madinah data compares the selected user rather than pooled regional outcomes',()=>{
 const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
 const meta=json('data/meta.json'),manifest=json('data/probability/manifest.json'),omm=json('data/probability/omm.json');
 const raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root))),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
 const sim=new ProbabilitySimulation().loadData(meta,manifest,buffer,omm),selection={period:0,region:2,user:56,triple:[1,4,6]};
 const result=analyzeWindow(sim.meta,sim.arr,selection,sim.config),r=analyzeContinuity(result);
 assert.equal(r.samples,1080);assert.equal(r.duration_s,10800);assert.equal(result.joint.total,1080*15);
 assert.equal(r.counts.reduce((sum,n)=>sum+n,0),1080);
 const rows=result.series[1].time.map((_,i)=>selection.triple.map(s=>Number(result.series[s].eligible[i])));
 assert.equal(r.two.available_samples,rows.filter(([a,b])=>a||b).length);
 assert.equal(r.three.available_samples,rows.filter(([a,b,c])=>a||b||c).length);
 assert.equal(r.rescued_samples,rows.filter(([a,b,c])=>!a&&!b&&c).length);
 close(r.three.availability,1-r.probability[0]);close(r.gain,r.three.availability-r.two.availability);
 assert.equal(r.selection.user,56);assert.equal(r.selection.region,2);
});
