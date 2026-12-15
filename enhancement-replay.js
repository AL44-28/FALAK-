import {directionalRadio} from './directional-radio.js?v=user-packets-1';
import {packetWindowSeconds,packetOutcome,userPacketKey,userPacketWindow} from './packet-service.js?v=user-packets-1';
import {json2satrec, sgp4, gstime, eciToEcf} from './vendor/satellite/satellite.es.js';
import {ecef, geodetic, geometry} from './simulation.js?v=saudi-shell-2';
import {enhancementMetadata, normalCDF, normalPDF} from './enhancement-model.js?v=compare-100m';

const DAY = 86400;
const vector = ({x,y,z}) => [x,y,z];
async function readJSON(path) {
  const url=new URL(path,import.meta.url);
  const version=new URL(import.meta.url).searchParams.get('v');
  if(version)url.searchParams.set('v',version);
  const response = await fetch(url);
  if (!response.ok) throw Error('Could not load the constellation replay.');
  return response.json();
}

export function loadServiceComparison() {
  return readJSON('./data/enhancement/timing-comparison.json');
}

export function enhancementRadio(manifest, sharedRadio) {
  return {...sharedRadio, ...manifest.radio_overrides};
}

export function serviceAt(manifest, region, time) {
  const entries = manifest.service[region];
  return entries?.find(row => row.start <= time && time < row.end) ?? null;
}

export function saudiClock(manifest, seconds) {
  if (!Number.isFinite(seconds)) return '—';
  return new Date(Date.parse(manifest.epoch) + (seconds + 10800) * 1000).toISOString().slice(11,19);
}

export class BeamReplay {
  static async load() {
    const [manifest,catalog,meta,audit] = await Promise.all([
      readJSON('./data/enhancement/beam-schedule.json'), readJSON('./data/falak-15-satellites.omm.json'),
      readJSON('./data/meta.json'),readJSON('./data/enhancement/saudi-pass-audit.json')
    ]);
    const replay=new BeamReplay(manifest,catalog,enhancementRadio(manifest,meta.radio),audit);
    if(manifest.id!==audit.design_id)throw Error("Orbit and coverage records do not match.");
    return replay;
  }
  constructor(manifest,catalog,radio=null,audit=null) {
    this.radio=radio;this.audit=audit;
    this.manifest=manifest;
    this.satellites=enhancementMetadata(manifest).satellites;
    this.start=Date.parse(manifest.epoch);
    this.offset=(this.start-Date.parse(catalog[0].EPOCH+'Z'))/1000;
    this.records=manifest.satellites.map((sat,i)=>{
      if (catalog[i].OBJECT_NAME!=='SYNTHETIC '+sat.name) throw Error('Satellite catalog order mismatch');
      const radius=manifest.earth_radius_km+sat.altitude_km;
      const meanMotion=DAY*Math.sqrt(manifest.physical.mu_km3_s2/radius**3)/(2*Math.PI);
      return json2satrec({...catalog[i],MEAN_MOTION:meanMotion,INCLINATION:sat.inclination_deg,
        RA_OF_ASC_NODE:sat.raan_deg,MEAN_ANOMALY:sat.initial_phase_deg});
    });
    this.ground=new Map(manifest.users.map(u=>[u.id,ecef(u.lat,u.lon)]));
    this.groups=new Map(manifest.regions.map(r=>[r.name,manifest.users.filter(u=>u.region===r.name)]));
    this.centers=new Map(manifest.regions.map(region=>{
      const users=this.groups.get(region.name);
      return [region.name,[0,1,2].map(j=>users.reduce((n,u)=>n+this.ground.get(u.id)[j],0)/users.length)];
    }));
    this.usersById=new Map(manifest.users.map(u=>[u.id,u]));
    this.packetKeys=new Map(manifest.users.map(u=>[u.id,userPacketKey(u.id,radio?.seed??0)]));
    this.frames=new Map();
    this.distributions=new Map();
  }
  statesAt(time) {
    const g=gstime(new Date(this.start+time*1000));
    const minutes=(this.offset+time)/60;
    return this.records.map(record=>{
      const pv=sgp4(record,minutes);
      if (!pv.position || !pv.velocity) throw Error('Invalid orbital state');
      return {position:vector(eciToEcf(pv.position,g)), speed:Math.hypot(...vector(pv.velocity))};
    });
  }
  async loadDay() {
    if(!this.day)this.day=await this.loadTrajectory(DAY);
    return this.day;
  }
  async loadTrajectory(duration) {
    if(!Number.isFinite(duration)||duration<=0||duration>DAY)throw Error('Invalid replay duration');
    const m=this.manifest, ns=this.records.length, last=Math.ceil(duration/m.sample_seconds);
    const positions=new Float32Array((last+1)*ns*3);
    for(let k=0;k<=last;k++){
      const states=this.statesAt(k*m.sample_seconds);
      for(let i=0;i<ns;i++)positions.set(states[i].position,(k*ns+i)*3);
      if(k%1024===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    return {day:1,positions,endpoint:true,duration_s:duration};
  }
  frameAt(time) {
    const m=this.manifest, t=Math.floor(time/m.decision_step_s)*m.decision_step_s;
    let frame=this.frames.get(t);
    if(!frame){
      frame={time:t,states:this.statesAt(t),regions:new Map()};
      if(this.frames.size>=packetWindowSeconds+1)this.frames.delete(this.frames.keys().next().value);
      this.frames.set(t,frame);
    }
    return frame;
  }
  regionalAssignments(frame,region) {
    if(frame.regions.has(region))return frame.regions.get(region);
    const center=this.centers.get(region),entry=serviceAt(this.manifest,region,frame.time);
    const serving=entry?.satellite??-1;
    const counts=this.records.map(()=>({eligible:0,assigned:0}));
    const users=this.groups.get(region).map(u=>{
      const ground=this.ground.get(u.id);
      const links=frame.states.map(state=>geometry(state.position,ground,center));
      const eligible=links.flatMap((link,i)=>link.access?[i]:[]);
      for(const i of eligible)counts[i].eligible++;
      const best=eligible.reduce((a,b)=>a<0||links[b].elevation>links[a].elevation?b:a,-1);
      const assigned=serving>=0 && links[serving].access?serving:best;
      const covered=assigned>=0;
      const assignedRadio=directionalRadio(links[assigned],this.radio);
      if(covered)counts[assigned].assigned++;
      return {...u,links,visible:covered,assigned,assignedRadio,
        visible_satellites:eligible,best_satellite_index:best};
    });
    const assignments={entry,serving,users,counts,outcomes:new Map(),services:new Map()};
    frame.regions.set(region,assignments);
    return assignments;
  }
  packetService(frame,region,secondNow) {
    const assignment=this.regionalAssignments(frame,region);
    if(assignment.services.has(secondNow))return assignment.services.get(secondNow);
    const history=[],start=Math.max(0,secondNow-packetWindowSeconds+1);
    for(let second=secondNow;second>=start;second--){
      const sample=this.regionalAssignments(this.frameAt(second),region);
      if(!sample.outcomes.has(second)){
        sample.outcomes.set(second,Uint8Array.from(sample.users,u=>
          packetOutcome(this.packetKeys.get(u.id),u.assigned,second,u.assignedRadio)));
      }
      history.push({users:sample.users,outcomes:sample.outcomes.get(second)});
    }
    const bySatellite=this.records.map(()=>({connected:0,strong:0}));
    let connected=0,strong=0;
    const packets=assignment.users.map((u,i)=>{
      const result=userPacketWindow(history,i,u);
      if(result.connected){
        const sat=bySatellite[u.assigned];connected++;sat.connected++;
        if(result.strong){strong++;sat.strong++}
      }
      return result;
    });
    const service={packets,bySatellite,connected,strong};
    assignment.services.set(secondNow,service);
    return service;
  }
  satelliteUsersByRegion(time,selected) {
    const second=Math.floor(time),frame=this.frameAt(second);
    return this.manifest.regions.map(({name})=>{
      const {users,counts}=this.regionalAssignments(frame,name);
      const delivery=this.packetService(frame,name,second),sat=delivery.bySatellite[selected];
      // Keep the same user in each position around the city dial across handovers.
      const userStates=users.map((user,i)=>{
        const packet=delivery.packets[i];
        if(user.assigned!==selected)return packet.connected?'other':'idle';
        return packet.strong?'strong':packet.connected?'partial':'beam';
      });
      return {region:name,total:users.length,assigned:counts[selected].assigned,connected:sat.connected,
        strong:sat.strong,otherConnected:delivery.connected-sat.connected,userStates};
    });
  }
  snapshot(time,region,selected) {
    const second=Math.floor(time),frame=this.frameAt(second),{states}=frame;
    const {entry,serving,users:assignments,counts}=this.regionalAssignments(frame,region);
    const service=this.packetService(frame,region,second);
    const users=assignments.map(({links,...u},i)=>({...u,packets:service.packets[i],
      status:service.packets[i].strong?'Good':service.packets[i].connected?'Weak':'Outage',
      inspectedRadio:selected===u.assigned?u.assignedRadio:directionalRadio(links[selected],this.radio),
      selected_satellite_visible:links[selected].access,selected_satellite_elevation_deg:links[selected].elevation,
      elevations_deg:links.map(l=>l.elevation)}));
    const satellites=this.satellites.map((sat,i)=>{
      const p=states[i].position,[lat,lon]=geodetic(p);
      return {...sat,index:i,xyz_km:p,velocity_km_s:states[i].speed,lat,lon,
        access_users:counts[i].eligible};
    });
    const covered=users.filter(u=>u.visible).length;
    const {connected,strong}=service;
    return {time_s:frame.time,packet_time_s:second,satellites,users,serving,entry,
      counts:{covered,connected,strong,partial:connected-strong,beamOnly:covered-connected,uncovered:users.length-covered,total:users.length},footprint:[]};
  }
  links(snapshot,user) {
    if (!user?.visible)return [];
    const sat=snapshot.satellites[user.assigned],target=this.ground.get(user.id);
    return [{satellite_index:sat.index,user_id:user.id,target_xyz_km:target,color:sat.orbit_color,
      elevation_deg:user.elevations_deg[sat.index],range_km:Math.hypot(...sat.xyz_km.map((v,i)=>v-target[i]))}];
  }
  overflightsAt(t) {
    const overhead=[];
    for(const [index,sat] of (this.audit?.satellites??[]).entries()){
      const window=sat.overflights.find(([start,end])=>start<=t&&t<end);
      if(window)overhead.push({index,start:window[0],end:window[1]});
    }
    return overhead;
  }
  // The short dashed trail is the recent sub-satellite track inside the country.
  // A slight visual lift keeps the line above the surface mesh.
  groundTrails(snapshot,overhead,trajectory=this.day) {
    const m=this.manifest,step=m.sample_seconds,n=this.satellites.length;
    const onSurface=(p)=>{
      const [lat,lon]=geodetic(p);
      return ecef(lat,lon).map(v=>v*1.0008);
    };
    return overhead.map(({index,start})=>{
      const points=[];
      const first=Math.max(start,snapshot.time_s-100);
      for(let t=Math.ceil(first/step)*step;t<snapshot.time_s;t+=step){
        const offset=(t/step*n+index)*3;
        points.push(onSurface(trajectory.positions.subarray(offset,offset+3)));
      }
      points.push(onSurface(snapshot.satellites[index].xyz_km));
      return {satellite_index:index,points,color:snapshot.satellites[index].orbit_color};
    });
  }
  userDistribution(id) {
    if(this.distributions.has(id))return this.distributions.get(id);
    const m=this.manifest, user=this.usersById.get(id), ground=this.ground.get(id), center=this.centers.get(user.region);
    const open=new Array(this.records.length).fill(null), windows=[], step=m.sample_seconds;
    for(let k=0;k<=m.frames_per_day;k++){
      for(let i=0;i<open.length;i++){
        const offset=(k*open.length+i)*3;
        const covered=k<m.frames_per_day && geometry(this.day.positions.subarray(offset,offset+3),ground,center).access;
        if(covered && open[i]===null)open[i]=k*step;
        if(!covered && open[i]!==null){windows.push([i,open[i],k*step]);open[i]=null;}
      }
    }
    const record={user_id:id,region:user.region,
      before:accessDistribution(windows.filter(([i])=>i<m.original_count)),
      candidate:accessDistribution(windows)};
    this.distributions.set(id,record);return record;
  }
}

// Duration-weighted Gaussian pass windows, conditioned on this simulation day.
function accessDistribution(windows) {
  const duration=windows.reduce((s,[,a,b])=>s+b-a,0);
  const components=windows.map(([i,a,b])=>{
    const mu=(a+b)/7200, sigma=(b-a)/(3600*Math.sqrt(12));
    const truncation=normalCDF((24-mu)/sigma)-normalCDF(-mu/sigma);
    return {satellite:i+1,access_start_h:a/3600,access_end_h:b/3600,mu_h:mu,sigma_h:sigma,
      weight:(b-a)/duration,truncation_mass:truncation};
  });
  let first=0, second=0;
  for(const c of components){
    const a=-c.mu_h/c.sigma_h,b=(24-c.mu_h)/c.sigma_h,z=c.truncation_mass;
    const shift=(normalPDF(a)-normalPDF(b))/z, mean=c.mu_h+c.sigma_h*shift;
    const variance=c.sigma_h**2*(1+(a*normalPDF(a)-b*normalPDF(b))/z-shift**2);
    first+=c.weight*mean;second+=c.weight*(mean**2+variance);
  }
  const bins=Array.from({length:96},(_,i)=>{
    const start=i/4,end=start+.25;
    const normal_mass=components.reduce((s,c)=>s+c.weight*(normalCDF((end-c.mu_h)/c.sigma_h)-normalCDF((start-c.mu_h)/c.sigma_h))/c.truncation_mass,0);
    const spans=windows.map(([,a,b])=>[Math.max(a,start*3600),Math.min(b,end*3600)]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
    let union=0,total=0,last=0;
    for(const [a,b] of spans){union+=Math.max(0,b-Math.max(a,last));last=Math.max(last,b);total+=b-a;}
    return {bin_start_h:start,normal_mass,empirical_mass:duration?total/duration:0,geometric_coverage_fraction:union/900,mean_visible_satellites:total/900};
  });
  const uniformError=Array.from({length:8},(_,i)=>Math.abs(bins.slice(i*12,i*12+12).reduce((val,b)=>val+b.normal_mass,0)-1/8)).reduce((a,b)=>a+b,0)/2;
  return {components,bins,daily:{normal_mean_h:first,normal_variance_h2:Math.max(0,second-first**2),
    normal_uniform_tv_3h:uniformError,geometric_availability:bins.reduce((s,b)=>s+b.geometric_coverage_fraction,0)/96}};
}
