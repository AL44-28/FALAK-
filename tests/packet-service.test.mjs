import test from 'node:test';
import assert from 'node:assert/strict';
import {packetWindowSeconds,packetOutcome,userPacketKey,userPacketWindow} from '../packet-service.js';

const radio=(up,down)=>({ul:{deliveryProbability:up},dl:{deliveryProbability:down}});
const assigned={assigned:10,assignedRadio:{connected:true}};
function windowFor(outcomes,assignments=outcomes.map(()=>10),user=assigned){
  const history=outcomes.map((value,i)=>({users:[{...user,assigned:assignments[i]}],outcomes:[value]}));
  return userPacketWindow(history,0,user);
}

test('Packet trials preserve directional probabilities, independent users and repeatable seeks',()=>{
  const keys=['U056','U057'].map(id=>userPacketKey(id,27)),sample=radio(.7,.4),n=30000;
  let up=0,down=0,both=0,sameUp=0;
  for(let t=0;t<n;t++){
    const bits=packetOutcome(keys[0],10,t,sample);
    up+=bits&1;down+=(bits>>1)&1;both+=Number(bits===3);
    sameUp+=bits&packetOutcome(keys[1],10,t,sample)&1;
    if(t%1000===0)assert.equal(packetOutcome(keys[0],10,t,sample),bits);
  }
  for(const [sum,p] of [[up,.7],[down,.4],[both,.28],[sameUp,.49]])assert.ok(Math.abs(sum/n-p)<.015);
  for(const [a,b,expected] of [[0,0,0],[0,1,2],[1,0,1],[1,1,3]])assert.equal(packetOutcome(keys[0],10,50,radio(a,b)),expected);
  assert.equal(packetOutcome(keys[0],-1,50,sample),0);
});

test('Only paired successes on the current uninterrupted assignment can establish service',()=>{
  const all=Array(packetWindowSeconds).fill(3);
  assert.ok(windowFor(all).strong);
  assert.equal(windowFor([3]).strong,false);
  assert.equal(windowFor([1,2]).connected,false);
  assert.equal(windowFor([3,3,3],[10,11,10]).samples,1);
  assert.equal(windowFor([0,3],[10,11]).connected,false);
  const reacquired=[{users:[assigned],outcomes:[0]},{users:[{...assigned,assignedRadio:{connected:false}}],outcomes:[0]},{users:[assigned],outcomes:[3]}];
  assert.equal(userPacketWindow(reacquired,0,assigned).connected,false);
  assert.equal(windowFor(all,all.map(()=>10),{assigned:10,assignedRadio:{connected:false}}).connected,false);
  assert.equal(windowFor(all,all.map(()=>-1),{assigned:-1,assignedRadio:null}).samples,0);
  const partial=windowFor([3,2,1,0]);
  assert.deepEqual(partial,{samples:4,uplink:2,downlink:2,exchanges:1,connected:true,strong:false});
});
