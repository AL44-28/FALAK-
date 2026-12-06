import {runReceiverStudy} from './qpsk-receiver.js?v=receiver-20261206';

// Keep expensive waveform generation away from animation and interaction.
// Cache exact selection + RF + seed + cutoff requests, never a nearby time or SNR.
const cache=new Map();
self.onmessage=({data:message})=>{
 if(message.type!=='run')return;
 const {id,key,parameters}=message;
 try{
  let result=cache.get(key);
  if(!result){result=runReceiverStudy(parameters);cache.set(key,result);if(cache.size>6)cache.delete(cache.keys().next().value)}
  self.postMessage({type:'result',id,key,result});
 }catch(error){self.postMessage({type:'error',id,key,message:error?.message||String(error)})}
};
