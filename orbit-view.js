import {sgp4} from './vendor/satellite/satellite.es.js';

// A shared rigid display frame, separate from all ECEF/link calculations.
// Follow the constellation's common nodal precession so the orbit guides stay
// fixed. Earth, spacecraft and ground markers all receive the SAME rotation.
export const IDENTITY = [1,0,0,0,1,0,0,0,1];
export const rotate = (m,p) => [0,1,2].map(i=>m[3*i]*p[0]+m[3*i+1]*p[1]+m[3*i+2]*p[2]);
export const transpose = m => [m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
const multiply = (a,b) => Array.from({length:9},(_,i)=>{
 const r=Math.floor(i/3),c=i%3;return a[r*3]*b[c]+a[r*3+1]*b[c+3]+a[r*3+2]*b[c+6];
});
const turn = a => [Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a),0,0,0,1];

export class FixedOrbitView {
 constructor(sim){
  this.sim=sim;this.epoch=Date.parse(sim.meta.epoch);
  this.reference=Array.from(sim.arr.teme_to_itrs.subarray(0,9));
  this.node0=this.propagate(0,0).meanElements.Om;
  const planes=new Map();
  this.orbits=sim.meta.satellites.map((sat,s)=>{
   const key=sat.plane??s;if(planes.has(key))return planes.get(key);
   const period=86400/sim.omm[s].MEAN_MOTION;
   const points=Array.from({length:360},(_,i)=>{
    const seconds=(i/360-.5)*period,v=this.propagate(s,seconds).position;
    return rotate(this.temeToView(seconds),[v.x,v.y,v.z]);
   });
   points.push([...points[0]]);planes.set(key,points);return points;
  });
 }
 propagate(s,seconds){
  const o=this.sim.omm[s],minutes=(this.epoch+seconds*1000-Date.parse(o.EPOCH+'Z'))/60000;
  const result=sgp4(this.sim.records[s],minutes);
  if(!result.position||this.sim.records[s].error)throw Error('SGP4 display frame failed');
  return result;
 }
 temeToView(seconds){
  return multiply(this.reference,turn(this.node0-this.propagate(0,seconds).meanElements.Om));
 }
 at(k){
  if(this.cached?.sample===k)return this.cached;
  const rotation=multiply(this.temeToView(this.sim.meta.times[k]),transpose(this.sim.arr.teme_to_itrs.subarray(k*9,k*9+9)));
  this.cached={sample:k,frame:'fixed-orbit-reference',ecef_to_view:rotation,orbits_xyz_km:this.orbits};
  return this.cached;
 }
}
