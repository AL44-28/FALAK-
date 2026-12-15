// Custom designs use the same SGP4 epoch, ground geometry and directional
// link budget as FALAK. This sandbox estimates per-packet probabilities,
// not the trailing 10-second packet-window metric in Phase II.
import {record} from './propagation.js?v=globe-2';
import {sgp4,gstime,eciToEcf} from '../vendor/satellite/satellite.es.js';
import {ecef,geometry} from '../simulation.js?v=saudi-shell-2';
import {directionalRadio} from '../directional-radio.js?v=user-packets-1';
import {duration,fleet,userCount,validDesign} from './model.js?v=globe-2';

export class Engine{
  constructor({manifest:m,template,radio}){
    this.manifest=m;
    this.template=template;
    this.radio={...radio,...m.radio_overrides};
    this.epoch=Date.parse(m.epoch);
    this.offset=(this.epoch-Date.parse(template.EPOCH+'Z'))/1000;
    this.rotation=Float64Array.from({length:duration},(_,t)=>gstime(new Date(this.epoch+1000*t)));
    this.sites=m.regions.map(r=>ecef(r.lat,r.lon));
    this.cache=new Map();
    // One full-speed channel per beam in each direction, with repeated copies.
    const {phy_rate_bps,packet_bits,copies,packets_per_second_per_user}=this.radio;
    this.capacity=Math.floor(phy_rate_bps/(packet_bits*copies*packets_per_second_per_user));
  }
  track(sat){
    const key=[sat.alt,sat.inc,sat.node,sat.phase].join(',');
    const cached=this.cache.get(key);
    if(cached){this.cache.delete(key);this.cache.set(key,cached);return cached}
    const rec=record(this.template,sat);
    const n=this.sites.length;
    const elevation=new Float32Array(duration*n),chance=new Float32Array(duration*n);
    for(let t=0;t<duration;t++){
      const pos=sgp4(rec,(this.offset+t)/60)?.position;
      if(!pos)throw Error('Orbit propagation failed.');
      const {x,y,z}=eciToEcf(pos,this.rotation[t]);
      for(let i=0;i<n;i++){
        const g=this.sites[i],dx=x-g[0],dy=y-g[1],dz=z-g[2];
        // Skip only locations far below the local horizon. Near the
        // horizon always apply the site's exact WGS84 elevation test.
        if(dx*g[0]+dy*g[1]+dz*g[2]<0)continue;
        const link=geometry([x,y,z],g,g);
        if(!link.access)continue;
        elevation[t*n+i]=link.elevation;
        chance[t*n+i]=directionalRadio(link,this.radio).exchangeProbability;
      }
    }
    const entry={elevation,chance};
    this.cache.set(key,entry);
    if(this.cache.size>64)this.cache.delete(this.cache.keys().next().value);
    return entry;
  }
  run(s){
    if(!validDesign(s,this.sites.length))throw Error('Invalid constellation settings.');
    const satellites=fleet(this.manifest,s),tracks=satellites.map(a=>this.track(a)),n=s.users.length;
    const active=s.users.flatMap((v,i)=>v?[i]:[]),users=userCount(s);
    const assigned=new Int8Array(duration*n).fill(-1),linked=new Uint16Array(duration);
    const slots=new Uint8Array(tracks.length),wait=new Uint16Array(n);
    const pmf=new Float64Array(tracks.length+1),city=new Float64Array(n);
    const samples=new Uint8Array(duration*n),masks=new Uint8Array(duration*n);
    const history=new Float32Array(duration);
    let success=0;
    for(let t=0;t<duration;t++){
      slots.fill(s.beams);
      // Longest wait first, then rotate ties. Each active city can
      // receive one beam. Excess demand shares the slots round-robin.
      active.sort((a,b)=>wait[b]-wait[a]||((a+t)%n)-((b+t)%n));
      let deliveries=0;
      for(const i of active){
        const k=t*n+i;
        let visible=0,best=-1,p=0;
        for(let j=0;j<tracks.length;j++){
          const tr=tracks[j];
          if(!tr.elevation[k])continue;
          visible++;masks[k]|=1<<satellites[j].id;
          if(slots[j]&&tr.chance[k]>0&&(tr.chance[k]>p||
              (tr.chance[k]===p&&tr.elevation[k]>tracks[best].elevation[k]))){
            best=j;p=tr.chance[k];
          }
        }
        samples[k]=visible;
        pmf[visible]+=s.users[i];
        if(best<0){wait[i]++;continue}
        slots[best]--;wait[i]=0;
        assigned[k]=best;
        const count=Math.min(s.users[i],this.capacity);
        linked[t]+=count;
        city[i]+=count*p;
        deliveries+=count*p;
      }
      success+=deliveries;
      history[t]=deliveries/users;
    }
    for(const i of active)city[i]/=s.users[i]*duration;
    for(let i=0;i<pmf.length;i++)pmf[i]/=duration*users;
    return {assigned,linked,history,samples,masks,pmf,city,probability:success/(duration*users),capacity:this.capacity};
  }
}
