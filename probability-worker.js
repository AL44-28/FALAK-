import {analyzeWindow} from './probability-core.js';
let meta,arr;
self.onmessage=event=>{
 const m=event.data;
 try{
  if(m.type==='init'){meta=m.meta;arr={};for(const [name,d]of Object.entries(m.manifest.arrays))arr[name]=new Float64Array(m.buffer,d.offset,d.length);self.postMessage({type:'ready'});return}
  if(m.type==='window')self.postMessage({type:'result',id:m.id,result:analyzeWindow(meta,arr,m.selection,m.settings)});
 }catch(error){self.postMessage({type:'error',id:m.id,message:error.message})}
};
