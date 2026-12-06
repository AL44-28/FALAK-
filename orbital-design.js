import {json2satrec,sgp4} from './vendor/satellite/satellite.es.js';

// A design changes initial mean anomalies and optional ascending nodes/inclinations.
// It never time-shifts old ECEF
// coordinates or rotates the Earth/track overlay to manufacture coverage.
const A=6378.137,E2=6.69437999014e-3,D=Math.PI/180;
export function deriveOrbitalDesign(meta,manifest,sourceBuffer,sourceOmm,design){
 if(design.schema!==1||design.enabled!==true)throw Error('Unsupported orbital design');
 const sourceHash=design.baseline_source_omm_sha256||design.source_omm_sha256;
 if(sourceHash!==manifest.source_omm_sha256)throw Error('Orbital design source mismatch');
 if(design.baseline_probability_sha256&&design.baseline_probability_sha256!==manifest.sha256)throw Error('Orbital design dataset mismatch');
 const phases=design.mean_anomaly_deg;
 if(!Array.isArray(phases)||phases.length!==sourceOmm.length||!phases.every(p=>Number.isFinite(p)&&p>=0&&p<360))throw Error('Invalid orbital phases');
 const nodes=design.raan_deg;
 if(nodes!==undefined&&(!Array.isArray(nodes)||nodes.length!==sourceOmm.length||!nodes.every(p=>Number.isFinite(p)&&p>=0&&p<360)))throw Error('Invalid orbital ascending nodes');
 const inclinations=design.inclination_deg;
 if(inclinations!==undefined&&(!Array.isArray(inclinations)||inclinations.length!==sourceOmm.length||!inclinations.every(p=>Number.isFinite(p)&&p>=0&&p<=90)))throw Error('Invalid orbital inclinations');
 const omm=sourceOmm.map((o,i)=>({...o,MEAN_ANOMALY:phases[i],...(nodes?{RA_OF_ASC_NODE:nodes[i]}:{}),...(inclinations?{INCLINATION:inclinations[i]}:{})}));
 const records=omm.map(o=>json2satrec(o)),buffer=sourceBuffer.slice(0),arr={};
 for(const [key,d]of Object.entries(manifest.arrays))arr[key]=new Float64Array(buffer,d.offset,d.length);
 const epoch=Date.parse(meta.epoch),offset=omm.map(o=>(epoch-Date.parse(o.EPOCH.endsWith('Z')?o.EPOCH:o.EPOCH+'Z'))/60000);
 for(let k=0;k<manifest.samples;k++){
  const r=arr.teme_to_itrs.subarray(k*9,k*9+9);
  for(let s=0;s<records.length;s++){
   const result=sgp4(records[s],offset[s]+k*manifest.step_s/60);
   if(!result.position||!result.velocity||records[s].error)throw Error('Orbital design propagation failed');
   const p=result.position,v=result.velocity,i=(k*records.length+s)*3;
   arr.pos_teme.set([p.x,p.y,p.z],i);arr.vel_teme.set([v.x,v.y,v.z],i);
   const x=r[0]*p.x+r[1]*p.y+r[2]*p.z,y=r[3]*p.x+r[4]*p.y+r[5]*p.z,z=r[6]*p.x+r[7]*p.y+r[8]*p.z;
   arr.pos_ecef.set([x,y,z],i);
   const horizontal=Math.hypot(x,y);let lat=Math.atan2(z,horizontal*(1-E2)),n;
   for(let j=0;j<10;j++){n=A/Math.sqrt(1-E2*Math.sin(lat)**2);lat=Math.atan2(z+E2*n*Math.sin(lat),horizontal)}
   n=A/Math.sqrt(1-E2*Math.sin(lat)**2);
   arr.geodetic.set([lat/D,Math.atan2(y,x)/D,horizontal/Math.cos(lat)-n],i);
  }
 }
 const fixtures=design.crosscheck_samples||[];
 let maximumPositionError=0;
 for(const point of fixtures){
  const k=point.time_s/manifest.step_s,s=point.satellite_index;
  if(!Number.isInteger(k)||k<0||k>=manifest.samples||!Number.isInteger(s)||s<0||s>=records.length||!Array.isArray(point.position_ecef_km)||point.position_ecef_km.length!==3||!point.position_ecef_km.every(Number.isFinite))throw Error('Invalid orbital design crosscheck');
  const i=(k*records.length+s)*3;
  maximumPositionError=Math.max(maximumPositionError,Math.hypot(...point.position_ecef_km.map((v,j)=>arr.pos_ecef[i+j]-v)));
 }
 if(maximumPositionError>.002)throw Error('Orbital design failed independent position crosscheck');
 const designKind=inclinations?'inclination-RAAN-and-phase':nodes?'RAAN-and-phase':'phase-only';
 const derivedManifest={...manifest,sha256:null,baseline_sha256:manifest.sha256,orbital_design:design,propagation:`SGP4 / satellite.js; ${designKind} design, original TEME-to-ITRS rotations`,baseline_crosscheck_max_error_km:manifest.crosscheck_max_error_km};
 delete derivedManifest.crosscheck_max_error_km;
 if(fixtures.length)derivedManifest.design_crosscheck={samples:fixtures.length,maximum_position_error_km:maximumPositionError,tolerance_km:.002,basis:'Independent Python SGP4 fixtures'};
 const planeKey=o=>`${Number(o.RA_OF_ASC_NODE)}/${Number(o.INCLINATION)}`;
 const planes=[...new Set(omm.map(planeKey))].sort((a,b)=>Number(a.split('/')[0])-Number(b.split('/')[0])||Number(a.split('/')[1])-Number(b.split('/')[1]));
 const oldPlanes=[...new Set(meta.satellites.map(s=>s.raan_deg))].sort((a,b)=>a-b);
 const palette=[...oldPlanes.map(raan=>meta.satellites.find(s=>s.raan_deg===raan).color),'#55d6a0','#ef8354','#e4eaf5','#78c2a4','#d4a6ed'];
 const satellites=meta.satellites.map((sat,i)=>{
  const j=i*3,p=arr.pos_teme.subarray(j,j+3),v=arr.vel_teme.subarray(j,j+3);
  const h=[p[1]*v[2]-p[2]*v[1],p[2]*v[0]-p[0]*v[2],p[0]*v[1]-p[1]*v[0]];
  const plane=planes.indexOf(planeKey(omm[i]));
  return{...sat,...(nodes||inclinations?{raan_deg:Number(omm[i].RA_OF_ASC_NODE),plane:plane+1,color:palette[plane%palette.length]}:{}),mean_anomaly_deg:phases[i],inclination_deg:Math.acos(h[2]/Math.hypot(...h))/D};
 });
 const replayDuration=meta.times.at(-1);
 // Baseline audit claims describe another trajectory and must stay explicitly
 // historical when this provenance accompanies active states in an export.
 const provenance={
  start_utc:meta.epoch,end_utc:new Date(epoch+manifest.duration_s*1000).toISOString(),
  samples:manifest.samples,cadence_s:manifest.step_s,duration_s:manifest.duration_s,
  propagator:derivedManifest.propagation,
  input:inclinations?'Synthetic orbital design; initial OMM phases, ascending nodes and inclinations are design variables. Mean motion and RF settings are preserved.':nodes?'Synthetic orbital design; initial OMM mean anomalies and ascending-node angles are changed.':'Synthetic phase-only orbital design; only initial OMM mean anomalies are changed.',
  window_selection:'Complete propagated analysis record; the shorter visual replay does not select or repeat analysis samples.',
  replay:{start_s:0,end_s:replayDuration,duration_s:replayDuration,cadence_s:manifest.step_s,samples:Math.floor(replayDuration/manifest.step_s)+1},
  baseline_omm_sha256:sourceHash,baseline_probability_sha256:manifest.sha256,
  orbital_design:design,baseline_provenance:meta.provenance,
  limits:['Synthetic simulation, not live spacecraft tracking.',...(design.limitations||[])]
 };
 return{buffer,omm,manifest:derivedManifest,meta:{...meta,satellites,provenance}};
}
