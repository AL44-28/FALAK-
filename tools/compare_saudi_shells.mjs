/** Screen near-parallel 800 km designs at five city centres on a one-minute grid. */
import fs from 'node:fs';
import {BeamReplay} from '../enhancement-replay.js';
import {gstime} from '../vendor/satellite/satellite.es.js';

const read = file => JSON.parse(fs.readFileSync(new URL('../'+file, import.meta.url)));
const manifest = read('data/enhancement/beam-schedule.json');
const catalog = read('data/falak-15-satellites.omm.json');
const deg = Math.PI/180, earth = manifest.earth_radius_km, radius = earth+800;
const motion = Math.sqrt(manifest.physical.mu_km3_s2/radius**3)/deg;
const epoch = new Date(manifest.epoch);
const offset = (epoch-Date.parse(catalog[0].EPOCH+'Z'))/1000;
const gmst = gstime(epoch)/deg;
const minElevation = manifest.elevation_threshold_deg*deg;
const minDot = Math.cos(Math.acos(earth/radius*Math.cos(minElevation))-minElevation);
const cities = manifest.regions.map(({lat,lon}) => [
  Math.cos(lat*deg)*Math.cos(lon*deg),Math.cos(lat*deg)*Math.sin(lon*deg),Math.sin(lat*deg)
]);

function evaluate(inclination,separation,delay){
  // Ascending passages near 44 E and 24 N. Phase is specified at catalog epoch.
  const u = Math.asin(Math.sin(24*deg)/Math.sin(inclination*deg))/deg;
  const node = 44+gmst-Math.atan2(Math.cos(inclination*deg)*Math.sin(u*deg),Math.cos(u*deg))/deg;
  const satellites = manifest.satellites.map(s=>{
    const green = s.plane===1;
    const phase = u-(offset+100+(green?0:delay))*motion+(s.index-(green?11:4))*360/(green?7:8);
    return {...s,altitude_km:800,inclination_deg:inclination,
      raan_deg:Number((node+(green?1:-1)*separation/2).toFixed(3)),
      initial_phase_deg:(phase%360+360)%360};
  });
  const replay = new BeamReplay({...manifest,satellites},catalog);
  const minutes = cities.map(()=>0), gap = cities.map(()=>0);
  let longest = 0;
  for(let t=0;t<86400;t+=60){
    const positions = replay.statesAt(t).map(({position})=>{
      const length = Math.hypot(...position);
      return position.map(v=>v/length);
    });
    cities.forEach(([x,y,z],i)=>{
      if(positions.some(p=>p[0]*x+p[1]*y+p[2]*z>=minDot)){
        minutes[i]++;gap[i]=0;
      }else{
        longest=Math.max(longest,++gap[i]);
      }
    });
  }
  return {inclination,separation,delay,min_city_minutes:Math.min(...minutes),longest_gap_minutes:longest};
}

const results=[];
for(const inclination of [33,35,37]){
  for(const separation of [6,8,10]){
    for(const delay of [200,320,440])results.push(evaluate(inclination,separation,delay));
  }
}
results.sort((a,b)=>b.min_city_minutes-a.min_city_minutes || a.longest_gap_minutes-b.longest_gap_minutes);
console.table(results);
