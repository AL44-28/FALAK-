import {SERVICE_POLICY} from './simulation.js';

export const packetWindowSeconds=SERVICE_POLICY.window_samples;
const target=SERVICE_POLICY.strong_delivery_fraction;

// A counter-based draw gives the same packet outcome on play, seek and reload.
// FNV-1a keys the user ID; the MurmurHash3 finalizer mixes the event counter.
export function userPacketKey(id,seed){
  let hash=2166136261^seed;
  for(const letter of String(id))hash=Math.imul(hash^letter.charCodeAt(0),16777619);
  return hash>>>0;
}
function uniform(counter){
  counter=Math.imul(counter^(counter>>>16),0x85ebca6b);
  counter=Math.imul(counter^(counter>>>13),0xc2b2ae35);
  return (((counter^(counter>>>16))>>>0)+0.5)/4294967296;
}
export function packetOutcome(key,satellite,second,radio){
  if(!radio||satellite<0)return 0;
  const counter=key^Math.imul(satellite+1,0x85ebca77)^Math.imul(second,0x9e3779b1);
  const up=uniform(counter)<radio.ul.deliveryProbability;
  const down=uniform(counter^0xc2b2ae3d)<radio.dl.deliveryProbability;
  return Number(up)+2*Number(down);
}

// A new assignment or a change in two-way RF eligibility starts a fresh window.
export function userPacketWindow(history,index,user){
  let samples=0,uplink=0,downlink=0,exchanges=0;
  const eligible=Boolean(user.assignedRadio?.connected);
  if(user.assigned>=0){
    for(const {users,outcomes} of history){
      const past=users[index];
      if(past.assigned!==user.assigned||Boolean(past.assignedRadio?.connected)!==eligible)break;
      const bits=outcomes[index];
      samples++;uplink+=bits&1;downlink+=(bits>>1)&1;exchanges+=Number(bits===3);
    }
  }
  const connected=eligible&&exchanges>0;
  const strong=connected&&samples===packetWindowSeconds&&exchanges>=target*samples;
  return {samples,uplink,downlink,exchanges,connected,strong};
}
