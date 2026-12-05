// One immutable Earth-fixed trajectory set for the entire physical record.
// Reporting windows, playback time/speed and satellite selection never rebuild
// or rotate these paths. All positions come directly from the ECEF dataset.
export class FixedOrbitView {
 constructor(sim){
  const orbits=sim.meta.satellites.map((_,s)=>Array.from({length:sim.N},(_,k)=>Array.from(sim.vec('pos_ecef',k,s))));
  this.view={frame:'earth-fixed-record',record_start_s:sim.meta.times[0],record_end_s:sim.meta.times.at(-1),orbits_xyz_km:orbits};
 }
 at(){return this.view}
}
