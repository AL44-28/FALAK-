import {ecef,geometry} from './simulation.js?v=saudi-shell-2';

// In the regional view, track the inspected craft when it can see the region,
// otherwise follow the scheduled craft or the highest visible one.
export function regionTrackingLink(snapshot, region, beamCenter, limits, preferred) {
  const target=ecef(region.lat,region.lon);
  const candidates=snapshot.satellites.flatMap(s=>{
    if(!s.access_users)return [];
    const g=geometry(s.xyz_km,target,beamCenter);
    if(g.elevation<limits.minElevation || g.off_axis>limits.beamwidth/2)return [];
    return [{satellite_index:s.index,region:region.name,target_xyz_km:target,
      elevation_deg:g.elevation,range_km:g.range,color:s.orbit_color??s.color}];
  });
  candidates.sort((a,b)=>b.elevation_deg-a.elevation_deg);
  for(const index of preferred){
    const link=candidates.find(candidate=>candidate.satellite_index===index);
    if(link)return [link];
  }
  return candidates.slice(0,1);
}

function insideCountry(rings,lon,lat){
  let inside=false;
  for(const ring of rings){
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [x,y]=ring[i],[px,py]=ring[j];
      if((y>lat)!==(py>lat) && lon<x+(px-x)*(lat-y)/(py-y))inside=!inside;
    }
  }
  return inside;
}

// Both the original globe and its Saudi map use the same recorded subpoints.
export function recordedGroundTrails(sim,snapshot,rings){
  const step=Math.max(1,Math.round(10/sim.meta.step_s));
  const start=Math.max(0,sim.idx(snapshot.time_s-100));
  const tracks=[];
  for(const sat of snapshot.satellites){
    const coordinates=[];
    for(let k=snapshot.time_index;k>=start;k-=step){
      const [lat,lon]=sim.vec('geodetic',k,sat.index);
      if(!insideCountry(rings,lon,lat))break;
      coordinates.push([lon,lat]);
    }
    if(!coordinates.length)continue;
    coordinates.reverse();
    const points=coordinates.map(([lon,lat])=>ecef(lat,lon).map(v=>v*1.0008));
    tracks.push({satellite_index:sat.index,name:sat.name,color:sat.orbit_color??sat.color,coordinates,points});
  }
  return tracks;
}
