import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze,weibull,poisson} from '../phase2/analysis.js';
import {makeCharts,inspection,plotTable} from '../phase2/plots.js';

const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const replay=read('phase2/replay.json'),report=read('data/enhancement/timing-comparison.json');
const d=analyze(replay,report);
const plots=makeCharts(d);
const rounded=(v,places=2)=>Number(v.toFixed(places));
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' versus '+b);

test('Phase II uses the same epoch, packet seed, users, clock and design as the scored reference',()=>{
  for(const key of ['design','epoch','duration_s','packet_seed','users','step_s']){
    assert.throws(()=>analyze(replay,{...report,[key]:null}));
  }
  const bad=structuredClone(replay);
  bad.original.counts[2]++;
  assert.throws(()=>analyze(bad,report));
  assert.equal(d.samples,600000);
  assert.equal(replay.window_s,10);
});

test('01–04 · simultaneous exchanges, attempts and per-user outages use separate denominators',()=>{
  assert.deepEqual(d.rates.map(row=>row.map(v=>rounded(v))),[[18.85,100],[13.97,99.99],[13.96,99.99]]);
  assert.deepEqual(d.attempts.map(row=>row.map(v=>rounded(v))),[[5.31,1],[7.16,1],[7.17,1]]);
  assert.equal(d.a.lambda,11.67);assert.equal(d.b.lambda,.02);
  assert.deepEqual(d.b.pmf,[.98,.02]);
  near(poisson(0,.02),Math.exp(-.02));near(d.poisson[1][1],.02*Math.exp(-.02));
  assert.equal(rounded(d.a.interval,1),381.1);
  assert.equal(d.a.intervals.length,1067);
  assert.equal(d.b.intervals.length,0);
  assert.equal(d.b.interval,300000);
  near(d.density.reduce((s,[,f])=>s+f*d.bin,0),1);
  near(d.exponential[0][1],1/300000);
});

test('05–07 · 10-minute moments, lag-dependent sample counts and availability reproduce the run',()=>{
  assert.equal(d.means.length,10);
  assert.equal(rounded(d.means[5][0],1),39.4);
  assert(d.means.every(([,m])=>m>=99.99));
  assert.deepEqual(d.acf[0],[1,1]);
  assert.deepEqual(d.acf.at(-1).map(v=>rounded(v)),[.60,1]);
  near(d.acf[300][0],d.a.products[300]*6000/(5700*d.a.products[0]));
  assert.equal(rounded(d.uptime[0]),17.06);
  assert.equal(rounded(d.uptime[1],4),99.9997);
  assert.equal(d.b.down,.02);
  for(const item of [d.a,d.b]){
    near(item.up+item.down,6000);
    near(item.availability,item.up/(item.up+item.down));
    near(item.unserved,100*(1-item.availability));
  }
});

test('08–10 · modeled queue intensity, Little estimates and replay backlog stay distinct',()=>{
  assert.deepEqual(d.traffic(100),[2,100/375]);
  assert.equal(d.traffic(50)[0],1);
  assert.equal(d.traffic(49)[0],.98);
  assert.deepEqual(d.loads,[10,15,20,25,30]);
  assert.deepEqual(d.cityBacklog.map(row=>rounded(row[0])),[8.29,12.44,16.59,20.74,24.88]);
  assert(d.cityBacklog.every(([,v])=>v<.01&&v>0));
  assert.equal(rounded(d.a.unserved),82.94);
  for(const [i,k] of [d.a,d.b].entries()){
    near(d.backlog.reduce((s,row)=>s+row[i],0)/100,k.unserved);
    near(d.cityBacklog.reduce((s,row)=>s+row[i],0),k.unserved);
  }
});

test('11–12 · link-weighted SNR, distinct RF and fading thresholds, linear Weibull fits',()=>{
  assert.deepEqual(d.cities,['Abha','Madinah','Dammam','Jeddah','Riyadh']);
  assert.deepEqual(d.snr.map(row=>row.map(v=>rounded(v))),[[3.04,13.10],[5.62,13.41],[5.97,13.67],[7.21,13.75],[8.56,13.77]]);
  assert.deepEqual([d.a,d.b].map(m=>rounded(m.snrMean)),[7.33,13.63]);
  assert.deepEqual([d.a,d.b].map(m=>[rounded(m.weibull.shape),rounded(m.weibull.scale)]),[[3.17,6.57],[2.53,28.79]]);
  assert.deepEqual(d.below(6).map(v=>rounded(v,1)),[18.5,.7]);
  assert.equal(plots[10].ref,3);
  assert.equal(plots[11].start/10,6);
  for(const m of [d.a,d.b])near(weibull(m.weibull.scale,m.weibull).cdf,1-Math.exp(-1));
});

test('All 12 figures have ordered identifiers, full numerical exports and valid range readouts',()=>{
  assert.equal(plots.length,12);
  plots.forEach((chart,i)=>{
    assert.equal(chart.id,i+1);
    const table=plotTable(chart);
    assert.equal(table.length,chart.values.length+1);
    assert(table.every(row=>row.length===table[0].length));
    assert.doesNotMatch(JSON.stringify(table),/NaN|Infinity|undefined|null/);
    for(let j=0;j<=(chart.max??chart.values.length-1);j++){
      const result=inspection(chart,j);
      assert(result.label);
      assert.equal(result.readings.length,2);
      assert.doesNotMatch(JSON.stringify(result),/NaN|Infinity|undefined|null/);
    }
  });
});

test('The slide deck matches the validation formulas and all twelve chart definitions',()=>{
  const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
  const html=source('presentation/index.html');
  // Chart sizes differ in the presentation. Compare the definitions before rendering.
  for(const code of [source('phase2/analysis.js'),source('phase2/plots.js').split('const fmt=')[0]]){
    assert.ok(html.includes(code.replaceAll('export ','').trim()));
  }
});
