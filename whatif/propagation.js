import {json2satrec,sgp4,gstime,eciToEcf} from '../vendor/satellite/satellite.es.js';
import {fleet,activePlanes,colors,letters,duration} from './model.js?v=globe-2';

export function record(template,sat){
  return json2satrec({...template,MEAN_MOTION:86400*sat.rate/(2*Math.PI),
    INCLINATION:sat.inc,RA_OF_ASC_NODE:sat.node,MEAN_ANOMALY:sat.phase});
}

// The globe and probability worker propagate the exact same satellite elements.
// A ring is the locus of phases at one instant, not a ground track over time.
export class Sky{
  constructor(m,template,design){
    this.epoch=Date.parse(m.epoch);
    this.offset=(this.epoch-Date.parse(template.EPOCH+'Z'))/1000;
    const satellites=fleet(m,design);
    this.records=satellites.map(s=>record(template,s));
    this.N=duration;
    this.sharedPlanes=activePlanes(design).map(({id})=>{
      const members=satellites.flatMap((sat,i)=>sat.id===id?[i]:[]);
      const first=satellites[members[0]];
      const samples=Array.from({length:120},(_,j)=>({phase:3*j,rec:record(template,{...first,phase:3*j})}));
      // Include every actual vehicle, even on an otherwise sparsely populated plane.
      for(const i of members)samples.push({phase:satellites[i].phase,i});
      samples.sort((a,b)=>a.phase-b.phase);
      return {index:id,color:colors[id],members,samples};
    });
    this.meta={regions:m.regions.map(r=>({...r})),planes:this.sharedPlanes,
      satellites:satellites.map(({id,alt},index)=>({index,plane:id,altitude_km:alt,
        orbit_color:colors[id],name:letters[id]+(1+index-satellites.findIndex(a=>a.id===id))}))};
  }
  idx(t){return Math.floor(t)}
  projectTime(t){
    const gst=gstime(new Date(this.epoch+1000*t)),minutes=(this.offset+t)/60;
    return rec=>{
      const {x,y,z}=eciToEcf(sgp4(rec,minutes).position,gst);
      return [x,y,z];
    };
  }
  vec(key,t,i){return this.projectTime(t)(this.records[i])}
  at(t){
    if(this.last?.time_s===t)return this.last;
    const propagate=this.projectTime(t);
    const positions=this.records.map(propagate);
    const planePaths=this.sharedPlanes.map(({index,color,members,samples})=>{
      const points=samples.map(({rec,i})=>rec?propagate(rec):positions[i]);
      points.push(points[0]);
      return {index,color,members,points};
    });
    return this.last={time_s:t,mode:'sgp4-planes',positions,planePaths};
  }
}
