import test from 'node:test';
import assert from 'node:assert/strict';
import {ProbabilityDashboard} from '../probability-dashboard.js';
import {runReceiverStudy} from '../qpsk-receiver.js';

function fixture(){
 const nodes=new Map();
 const host={querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{value:'',dataset:{},setAttribute(){},innerHTML:'',textContent:''});return nodes.get(selector)},querySelectorAll(){return[]}};
 const state={time:0,user:1,region:0,sat:0},sent=[];
 const sim={config:{threshold:3},radio:{phy_rate_bps:200000,packet_bits:128},meta:{regions:[{name:'Riyadh'}],satellites:[{name:'Thurayya'},{name:'Nasr'}]}};
 let pauses=0,access=true;
 const panel=new ProbabilityDashboard(host,sim,{state:()=>state,time:t=>{pauses++;state.time=t}});
 panel.packet=()=>({v:{access,eligible:true,ul_ebno_db:3,dl_ebno_db:5},state:{...state}});
 panel.activeAnalysis='spectrum';panel.spectrumSeed=2026;panel.receiverWorker={postMessage:m=>sent.push(m)};
 panel.$('receiverDirection').value='UL';panel.$('psdBandwidth').value='67500';
 return{panel,state,sim,sent,setAccess:v=>access=v,pauses:()=>pauses};
}

test('receiver is explicit, freezes its snapshot, rejects stale worker output, and clears on direction/RF changes',()=>{
 const f=fixture(),p=f.panel;
 p.renderSpectrum();assert.equal(f.sent.length,0);assert.equal(p.$('runSpectrum').disabled,false);
 p.runSpectrum();assert.equal(f.pauses(),1);assert.equal(f.sent.length,1);assert.equal(p.receiverBusy,true);
 const first=f.sent[0];assert.equal(first.parameters.ebN0Db,3);
 f.state.time=10;p.renderSpectrum();assert.equal(p.receiverBusy,false);assert.equal(p.spectrum,null);
 p.acceptReceiverResult({...first,type:'result',result:{wrong:true}});assert.equal(p.spectrum,null);
 p.runSpectrum();const second=f.sent[1];
 const result=runReceiverStudy({...second.parameters,symbols:1024});
 p.acceptReceiverResult({...second,type:'result',result});
 assert.equal(p.spectrum.scope.selection.time,10);assert.equal(p.$('exportReceiver').disabled,false);
 assert.match(p.$('receiverComparison').innerHTML,/Baseline/);
 p.$('receiverDirection').value='DL';p.renderSpectrum();assert.equal(p.spectrum,null);
 assert.equal(p.receiverContext().parameters.ebN0Db,5);
 p.runSpectrum();const third=f.sent[2];f.sim.config.threshold=4;p.renderSpectrum();
 p.acceptReceiverResult({...third,type:'result',result});assert.equal(p.spectrum,null);
 assert.equal(f.sent.length,3,'selection/render updates must not start waveform generation');
});

test('receiver has no invented waveform result when geometric access is absent',()=>{
 const f=fixture(),p=f.panel;f.setAccess(false);p.renderSpectrum();p.runSpectrum();
 assert.equal(f.sent.length,0);assert.equal(p.spectrum,null);
 assert.equal(p.$('runSpectrum').disabled,true);assert.equal(p.$('exportReceiver').disabled,true);
 assert.equal(p.$('spectrumLinkState').textContent,'No geometric link');
 assert.match(p.$('spectrumInput').innerHTML,/No geometric link/);
});
