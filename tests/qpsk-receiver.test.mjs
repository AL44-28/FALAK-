import test from 'node:test';
import assert from 'node:assert/strict';
import {runReceiverStudy,qpskTheoryBER} from '../qpsk-receiver.js';

const relative=(a,b,tol,message)=>assert.ok(Math.abs(a-b)<=tol*Math.abs(b),`${message}: ${a} vs ${b}`);
const integrated=psd=>psd.psd.reduce((s,v)=>s+v,0)*psd.df;

// The reference is already an ideal coherent matched receiver, not an unfair
// unfiltered symbol sampler. Its measured errors must agree with QPSK theory.
test('matched RRC baseline agrees with coherent QPSK AWGN BER',()=>{
 for(const ebN0Db of [0,3,6]){
  const r=runReceiverStudy({ebN0Db,symbols:8192});
  const p=qpskTheoryBER(ebN0Db),n=r.baseline.totalBits;
  const tolerance=6*Math.sqrt(p*(1-p)/n)+2/n;
  assert.ok(Math.abs(r.baseline.ber-p)<tolerance,`Eb/N0 ${ebN0Db}: ${r.baseline.ber} vs ${p}`);
  assert.equal(r.baseline.totalPackets,n/128);
  assert.equal(r.baseline.packetSuccess,1-r.baseline.packetErrors/r.baseline.totalPackets);
  assert.ok(r.baseline.normalizedISI<.001);
  relative(r.input.power.noise,r.theory.noiseVarianceComplex,.025,'Complex noise variance');
 }
});

test('noiseless matched receiver and a guarded front end decode correctly; excessive narrowing creates ISI',()=>{
 const r=runReceiverStudy({ebN0Db:10,noise:false,symbols:2048});
 assert.equal(r.baseline.bitErrors,0);
 assert.equal(r.baseline.packetErrors,0);
 assert.equal(r.selected.bitErrors,0);
 assert.equal(r.selected.packetErrors,0);
 assert.equal(r.selected.validGuard,true);
 assert.equal(r.output.noisePSD.power,0);
 const narrow=r.comparisons.find(c=>c.bandwidth===25000);
 assert.ok(narrow.ber>.1);
 assert.ok(narrow.normalizedISI>.1);
 assert.equal(narrow.validGuard,false);
 assert.ok(narrow.signalRetention<.6);
 assert.equal(r.recommendedBandwidth,67500);
});

test('same seed replays the same bits and AWGN across every filter',()=>{
 const options={ebN0Db:4,symbols:1024,seed:8701};
 const a=runReceiverStudy({...options,bandwidth:67500});
 const b=runReceiverStudy({...options,bandwidth:25000});
 const again=runReceiverStudy({...options,bandwidth:67500});
 assert.deepEqual(a,again);
 assert.deepEqual(a.input,b.input);
 assert.deepEqual(a.baseline,b.baseline);
 assert.deepEqual(a.comparisons,b.comparisons);
 assert.notDeepEqual(a.output.i,b.output.i);
 assert.equal(options.ebN0Db,4);
});

test('complex two-sided Welch PSD integrates to mean-square IQ and ACF at zero lag',()=>{
 const r=runReceiverStudy({ebN0Db:4,symbols:4096});
 for(const data of [r.input,r.output]){
  for(const component of ['signal','noise','total']){
   const estimate=data[`${component}PSD`];
   assert.equal(estimate.psd.length,512);
   assert.equal(estimate.f[0],-r.parameters.fs/2);
   assert.equal(estimate.power,integrated(estimate));
   relative(estimate.power,data.power[component],.035,`${component} PSD area`);
   relative(data.correlation[component][0],data.power[component],1e-12,`${component} R(0)`);
  }
 }
 relative(r.output.power.noise,r.theory.expectedFilteredNoisePower,.04,'FIR filtered noise power');
 const gainIntegral=r.filter.gainPower.slice(0,-1).reduce((a,b)=>a+b,0)*r.parameters.fs/512;
 relative(gainIntegral,r.filter.noiseBandwidthHz,1e-10,'Two-sided noise bandwidth integral');
 assert.equal(r.filter.coefficients.length,129);
 assert.equal(r.filter.delaySamples,64);
 relative(r.filter.coefficients.reduce((a,b)=>a+b,0),1,1e-12,'FIR DC gain');
 assert.ok(r.output.power.noise<r.input.power.noise);
});

test('deterministic recommendation obeys pulse retention and ISI guards, independent of finite error luck',()=>{
 const r=runReceiverStudy({ebN0Db:3,symbols:4096});
 if(r.recommendedBandwidth!==null){
  const c=r.comparisons.find(x=>x.bandwidth===r.recommendedBandwidth);
  assert.equal(c.validGuard,true);
  assert.ok(c.signalRetention>=r.guards.signalRetention);
  assert.ok(c.normalizedISI<=r.guards.normalizedISI);
  assert.equal(c.bandwidth,Math.min(...r.comparisons.filter(x=>x.validGuard).map(x=>x.bandwidth)));
  const another=runReceiverStudy({ebN0Db:-2,symbols:1024,seed:117});
  assert.equal(r.recommendedBandwidth,another.recommendedBandwidth);
  assert.deepEqual(r.comparisons.map(x=>[x.signalRetention,x.normalizedISI]),another.comparisons.map(x=>[x.signalRetention,x.normalizedISI]));
 }
 assert.ok(r.limitations.some(s=>s.includes('not measured I/Q')));
 assert.ok(r.limitations.some(s=>s.includes('cannot create geometric access')));
});

test('invalid or oversized receiver inputs fail early',()=>{
 for(const bad of [{},{ebN0Db:NaN},{ebN0Db:51},{ebN0Db:0,bitRate:0},{ebN0Db:0,bandwidth:400000},{ebN0Db:0,bandwidth:-1},{ebN0Db:0,symbols:100},{ebN0Db:0,symbols:65537},{ebN0Db:0,packetBits:1},{ebN0Db:0,packetBits:4096,symbols:1024},{ebN0Db:0,seed:0},{ebN0Db:0,noise:'false'}])assert.throws(()=>runReceiverStudy(bad),/Invalid QPSK receiver parameters/);
});
