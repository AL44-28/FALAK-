import test from 'node:test';
import assert from 'node:assert/strict';
import {fft,welch,receiverExperiment} from '../probability-spectrum.js';

test('FFT roundtrip and Parseval preserve a nontrivial signal',()=>{
 const x=Float64Array.from({length:1024},(_,i)=>Math.sin(i*.17)+.3*Math.cos(i*.731)),re=x.slice(),im=new Float64Array(x.length);
 fft(re,im);const original=x.reduce((s,v)=>s+v*v,0),spectral=re.reduce((s,v,i)=>s+v*v+im[i]*im[i],0)/x.length;
 assert.ok(Math.abs(original-spectral)<1e-8);fft(re,im,true);assert.ok(re.every((v,i)=>Math.abs(v-x[i])<1e-10));
});
test('two-sided Welch recovers a known sine frequency and its total power',()=>{
 const fs=1024,x=Array.from({length:8192},(_,i)=>2*Math.sin(2*Math.PI*64*i/fs)),s=welch(x,fs,512),peaks=s.psd.map((v,i)=>[v,s.f[i]]).sort((a,b)=>b[0]-a[0]);
 assert.equal(Math.abs(peaks[0][1]),64);assert.equal(Math.abs(peaks[1][1]),64);assert.ok(Math.abs(s.power-2)<1e-10);
 assert.equal(s.f[0],-fs/2);assert.equal(s.df,2);
});
test('ideal LPF experiment satisfies input/output power and autocorrelation relationships',()=>{
 const e=receiverExperiment();assert.equal(e.n,16384);assert.equal(e.theoryOutputPower,e.N0*e.bandwidth);
 assert.ok(Math.abs(e.inputPower-1)<.05);assert.ok(Math.abs(e.outputPower-.2)<.02);
 assert.equal(e.inputCorrelation[0],e.inputPower);assert.equal(e.outputCorrelation[0],e.outputPower);
 assert.ok(Math.abs(e.outputPSD.power-e.outputPower)<.01);assert.ok(Math.abs(e.finiteRecordExpectedPower-e.theoryOutputPower)<2/e.n);
 assert.ok(e.outputPSD.psd.filter((v,i)=>Math.abs(e.outputPSD.f[i])>150).every(v=>v<1e-7));
 const repeat=receiverExperiment();assert.deepEqual(e.outputPSD.psd,repeat.outputPSD.psd);
 const narrow=receiverExperiment({bandwidth:25});assert.ok(narrow.outputPower<e.outputPower);assert.ok(Math.abs(narrow.outputPower-.05)<.01);
});
test('spectrum validation and zero input are explicit',()=>{
 assert.throws(()=>receiverExperiment({bandwidth:500}));assert.throws(()=>receiverExperiment({variance:-1}));
 assert.throws(()=>welch([1,2],0));const e=receiverExperiment({variance:0});assert.equal(e.outputPower,0);assert.ok(e.outputPSD.psd.every(v=>v===0));
});
