import {settings,radioFor,userGeometry,link} from './probability-core.js?v=fifteen-20261207';
import {allocateRegions,advanceAvailability,greedyPacketAllocation,protectedPacketAllocation} from './allocation-policy.js?v=fifteen-20261207';

export function buildAllocationSchedule(meta,arr,value,{regionWeights,qualityFloorRatio=1,protectedSatelliteCount=0,maxNodes=50000,onProgress}={}){
 const c=settings(value),radio=radioFor(meta.radio,c),geo=userGeometry(meta),S=meta.satellites.length,N=meta.times.length;
 const assignments=new Uint8Array(N*S),counts=geo.groups.map(ids=>new Float64Array(ids.length));let exactFrames=0,nodes=0;
 for(let k=0;k<N;k++){
  const cells=geo.groups.map((ids,r)=>Array.from({length:S},(_,s)=>{
   const offset=(k*S+s)*3,p=arr.pos_ecef.subarray(offset,offset+3);
   return ids.map(i=>link(p,geo.ground[i],geo.centers[r],radio,c));
  }));
  const baseline=protectedSatelliteCount?null:greedyPacketAllocation(cells),result=protectedSatelliteCount?protectedPacketAllocation(cells,{protectedSatelliteCount,regionWeights,maxNodes}):allocateRegions(cells,{availableCounts:counts,regionWeights,minimumExpectedExchange:qualityFloorRatio*baseline.expected_exchange,feasibleAllocation:baseline.allocated,maxNodes});
  if(!result.quality_floor_met)throw Error('Allocation cannot satisfy the required packet-quality floor');
  result.allocated.forEach((sats,r)=>sats.forEach(s=>assignments[k*S+s]=r+1));
  advanceAvailability(cells,result.allocated,counts);exactFrames+=result.exact;nodes+=result.visited_nodes;
  if(k%1080===0)onProgress?.(k,N);
 }
 return{assignments,exactFrames,nodes,settings:c,qualityFloorRatio,protectedSatelliteCount,regionWeights:regionWeights??geo.groups.map(()=>1)};
}

export function decodeAllocationFrame(assignments,index,satelliteCount,regionCount){
 const allocated=Array.from({length:regionCount},()=>[]);
 for(let s=0;s<satelliteCount;s++){const r=assignments[index*satelliteCount+s];if(r)allocated[r-1].push(s)}
 return allocated;
}
