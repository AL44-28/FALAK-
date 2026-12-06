import {analyzeWindow} from './probability-core.js?v=receiver-20261206';
import {createMarkovAnalysis} from './markov-analysis.js?v=markov-orbit-20261206';
let meta,arr,markov;
self.onmessage=event=>{
 const m=event.data;
 try{
  if(m.type==='init'){meta=m.meta;arr={};for(const [name,d]of Object.entries(m.manifest.arrays))arr[name]=new Float64Array(m.buffer,d.offset,d.length);markov=createMarkovAnalysis(meta,arr);self.postMessage({type:'ready'});return}
  if(m.type==='window')self.postMessage({type:'result',id:m.id,result:analyzeWindow(meta,arr,m.selection,m.settings)});
  if(m.type==='markov')self.postMessage({type:'markov',id:m.id,result:markov(m.selection,m.settings)});
 }catch(error){self.postMessage({type:m.type==='markov'?'markov-error':'error',id:m.id,message:error.message})}
};
