import {settings,radioFor,userGeometry,link} from './probability-core.js?v=receiver-20261206';
import {fitMarkovLink} from './markov-link.js?v=markov-orbit-20261206';

// Builds empirical candidate-link histories from the same stored positions and
// RF budget as the map. Full records support separate validation; live fits
// use only transitions strictly before the selected snapshot.
export function createMarkovAnalysis(meta,arr){
 const geo=userGeometry(meta),cache=new Map();
 return(selection,value)=>{
  const c=settings(value),r=selection.region,uid=meta.users.findIndex(u=>u.id===selection.user);
  if(!geo.groups[r]?.includes(uid)||!Number.isFinite(selection.time)||selection.time<0||selection.time>meta.times.at(-1))throw Error('Invalid Markov selection');
  const time=meta.times[Math.min(meta.times.length-1,Math.floor(selection.time/meta.step_s))];
  const key=JSON.stringify([r,uid,c]);let cached=cache.get(key);
  if(!cached){
   const radio=radioFor(meta.radio,c),histories=meta.satellites.map(()=>({time_s:meta.times,status:[],access:[],elevation:[]}));
   for(let k=0;k<meta.times.length;k++)for(let s=0;s<histories.length;s++){
    const offset=(k*histories.length+s)*3,v=link(arr.pos_ecef.subarray(offset,offset+3),geo.ground[uid],geo.centers[r],radio,c),h=histories[s];
    h.status.push(v.status);h.access.push(v.access);h.elevation.push(v.elevation);
   }
   const validationModels=histories.map(h=>fitMarkovLink(h,{splitTime:43200,stepSeconds:meta.step_s,minElevation:c.minElevation,minSamples:20}));
   cached={histories,validationModels};cache.set(key,cached);if(cache.size>2)cache.delete(cache.keys().next().value);
  }
  const models=cached.histories.map(h=>fitMarkovLink(h,{splitTime:time,stepSeconds:meta.step_s,minElevation:c.minElevation,minSamples:20,validate:false}));
  return{models,validationModels:cached.validationModels,selection:{...selection,time},dt:meta.step_s,settings:c,basis:'Past-only conditional link transitions; separate 0–12 h training / 12–24 h validation. Candidate links before allocation.'};
 };
}
