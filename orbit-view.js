// Static Earth-relative trajectories, not rotating instantaneous orbit planes.
// Display uses the same ECEF positions as the physical model. Each three-hour
// track is cached once; neither Earth nor the tracks rotates during playback.
export class FixedOrbitView {
 constructor(sim){this.sim=sim;this.windows=new Map()}
 at(k){
  const sim=this.sim,step=sim.meta.step_s,duration=sim.meta.duration_s;
  const window=Math.min(Math.ceil(duration/10800)-1,Math.floor(sim.meta.times[k]/10800));
  if(!this.windows.has(window)){
   const first=Math.round(window*10800/step),last=Math.min(sim.N-1,Math.round((window+1)*10800/step));
   const orbits=sim.meta.satellites.map((_,s)=>Array.from({length:last-first+1},(_,j)=>Array.from(sim.vec('pos_ecef',first+j,s))));
   this.windows.set(window,{frame:'earth-fixed-trajectories',window_start_s:sim.meta.times[first],window_end_s:sim.meta.times[last],orbits_xyz_km:orbits});
  }
  return this.windows.get(window);
 }
}
