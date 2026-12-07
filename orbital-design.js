import {json2satrec,sgp4} from './vendor/satellite/satellite.es.js';

// A design changes initial mean anomalies and optional ascending nodes/inclinations.
// It never time-shifts old ECEF
// coordinates or rotates the Earth/track overlay to manufacture coverage.
const A=6378.137,E2=6.69437999014e-3,D=Math.PI/180;
const stateArrays=new Set(['pos_ecef','pos_teme','vel_teme','geodetic']);
function expandedArrays(manifest,sourceBuffer,satellites){
 const arrays={};let bytes=0;
 for(const [name,entry]of Object.entries(manifest.arrays)){
  if(entry.dtype!=='f8')throw Error('Unsupported orbital state encoding');
  const shape=stateArrays.has(name)?[manifest.samples,satellites,3]:[...entry.shape];
  const length=shape.reduce((a,b)=>a*b,1);
  arrays[name]={...entry,shape,length,offset:bytes};bytes+=length*8;
 }
 const buffer=new ArrayBuffer(bytes),arr={};
 for(const [name,entry]of Object.entries(arrays)){
  arr[name]=new Float64Array(buffer,entry.offset,entry.length);
  if(!stateArrays.has(name)){const source=manifest.arrays[name];arr[name].set(new Float64Array(sourceBuffer,source.offset,source.length))}
 }
 return{arrays,bytes,buffer,arr};
}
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
 const additions=design.additional_satellites??[];
 if(!Array.isArray(additions)||meta.satellites.length!==sourceOmm.length)throw Error('Invalid additional satellite definitions');
 const existingPlanesOnly=design.additional_orbit_policy==='existing-planes-only';
 if(design.additional_orbit_policy!==undefined&&!existingPlanesOnly)throw Error('Unsupported additional orbit policy');
 const ids=new Set(meta.satellites.map(s=>Number(s.id))),names=new Set(meta.satellites.map(s=>s.name));
 const baseOmm=sourceOmm.map((o,i)=>({...o,MEAN_ANOMALY:phases[i],...(nodes?{RA_OF_ASC_NODE:nodes[i]}:{}),...(inclinations?{INCLINATION:inclinations[i]}:{})}));
 const extraOmm=additions.map(s=>{
  if(!s||!Number.isInteger(s.id)||s.id<1||ids.has(s.id)||typeof s.name!=='string'||!s.name.trim()||names.has(s.name)||!s.omm||typeof s.omm!=='object')throw Error('Invalid or duplicate additional satellite identity');
  ids.add(s.id);names.add(s.name);
  const parent=s.parent_satellite_index;
  if(existingPlanesOnly&&(!Number.isInteger(parent)||parent<0||parent>=sourceOmm.length||s.parent_satellite_id!==Number(meta.satellites[parent].id)))throw Error('Additional satellite must identify an original parent orbit');
  const reference=existingPlanesOnly?baseOmm[parent]:sourceOmm[0];
  const o={...reference,...s.omm,OBJECT_NAME:'SYNTHETIC '+s.name,NORAD_CAT_ID:s.id};
  for(const [key,max,inclusive]of [['MEAN_ANOMALY',360,false],['RA_OF_ASC_NODE',360,false],['INCLINATION',90,true]]){
   const value=Number(o[key]);if(!Number.isFinite(value)||value<0||(inclusive?value>max:value>=max))throw Error('Invalid additional satellite orbital angle');o[key]=value;
  }
  for(const key of ['MEAN_MOTION','ECCENTRICITY','ARG_OF_PERICENTER','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT'])if(Number(o[key])!==Number(reference[key]))throw Error('Additional satellites must retain the reference orbital altitude and fixed elements');
  if(o.EPOCH!==reference.EPOCH)throw Error('Additional satellite epoch mismatch');
  if(existingPlanesOnly)for(const key of ['RA_OF_ASC_NODE','INCLINATION'])if(Number(o[key])!==Number(reference[key]))throw Error('Additional satellite must remain on its existing parent orbital plane');
  if(s.omm.NORAD_CAT_ID!==undefined&&Number(s.omm.NORAD_CAT_ID)!==s.id)throw Error('Additional satellite catalog identity mismatch');
  return o;
 });
 const omm=[...baseOmm,...extraOmm],records=omm.map(o=>json2satrec(o));
 const {buffer,arr,arrays,bytes}=expandedArrays(manifest,sourceBuffer,records.length);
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
 const fixtures=design.crosscheck_samples||[],checkedTimes=omm.map(()=>new Set());
 let maximumPositionError=0;
 for(const point of fixtures){
  const k=point.time_s/manifest.step_s,s=point.satellite_index;
  if(!Number.isInteger(k)||k<0||k>=manifest.samples||!Number.isInteger(s)||s<0||s>=records.length||!Array.isArray(point.position_ecef_km)||point.position_ecef_km.length!==3||!point.position_ecef_km.every(Number.isFinite))throw Error('Invalid orbital design crosscheck');
  const i=(k*records.length+s)*3;
  maximumPositionError=Math.max(maximumPositionError,Math.hypot(...point.position_ecef_km.map((v,j)=>arr.pos_ecef[i+j]-v)));
  checkedTimes[s].add(point.time_s);
 }
 if(maximumPositionError>.002)throw Error('Orbital design failed independent position crosscheck');
 const designKind=inclinations?'inclination-RAAN-and-phase':nodes?'RAAN-and-phase':'phase-only';
 const derivedManifest={...manifest,arrays,bytes,satellite_count:records.length,sha256:null,baseline_sha256:manifest.sha256,orbital_design:design,propagation:`SGP4 / satellite.js; ${designKind} design, original TEME-to-ITRS rotations`,baseline_crosscheck_max_error_km:manifest.crosscheck_max_error_km};
 delete derivedManifest.crosscheck_max_error_km;
 if(fixtures.length)derivedManifest.design_crosscheck={samples:fixtures.length,samples_per_satellite:checkedTimes.map(times=>times.size),maximum_position_error_km:maximumPositionError,tolerance_km:.002,basis:'Independent Python SGP4 fixtures'};
 const planeKey=o=>`${Number(o.RA_OF_ASC_NODE)}/${Number(o.INCLINATION)}`;
 const planes=[...new Set(baseOmm.map(planeKey))].sort((a,b)=>Number(a.split('/')[0])-Number(b.split('/')[0])||Number(a.split('/')[1])-Number(b.split('/')[1]));
 for(const o of extraOmm)if(!planes.includes(planeKey(o)))planes.push(planeKey(o));
 const oldPlanes=[...new Set(meta.satellites.map(s=>s.raan_deg))].sort((a,b)=>a-b);
 const palette=[...oldPlanes.map(raan=>meta.satellites.find(s=>s.raan_deg===raan).color),'#55d6a0','#ef8354','#e4eaf5','#78c2a4','#d4a6ed','#f0b86e','#79b5ed','#ea8fa7','#c5dd77','#65d6c2'];
 const planeColors=new Map(planes.map((key,i)=>[key,palette[i%palette.length]]));
 for(const [i,s]of additions.entries()){const key=planeKey(extraOmm[i]);if(!baseOmm.some(o=>planeKey(o)===key)&&typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color))planeColors.set(key,s.color)}
 const metadata=[...meta.satellites,...additions.map((s,i)=>({index:sourceOmm.length+i,id:s.id,name:s.name,arabic:s.arabic||s.name,official_name:'SYNTHETIC '+s.name,norad_id:s.id,synthetic:true,...(existingPlanesOnly?{parent_satellite_index:s.parent_satellite_index,parent_satellite_id:s.parent_satellite_id,parent_satellite_name:meta.satellites[s.parent_satellite_index].name}:{} )}))];
 const satellites=metadata.map((sat,i)=>{
  const j=i*3,p=arr.pos_teme.subarray(j,j+3),v=arr.vel_teme.subarray(j,j+3);
  const h=[p[1]*v[2]-p[2]*v[1],p[2]*v[0]-p[0]*v[2],p[0]*v[1]-p[1]*v[0]];
  const plane=planes.indexOf(planeKey(omm[i]));
  const color=planeColors.get(planeKey(omm[i]));
  return{...sat,...(nodes||inclinations||i>=sourceOmm.length?{raan_deg:Number(omm[i].RA_OF_ASC_NODE),plane:plane+1,color}:{}),orbit_color:color,mean_anomaly_deg:Number(omm[i].MEAN_ANOMALY),inclination_deg:Math.acos(h[2]/Math.hypot(...h))/D};
 });
 const replayDuration=meta.times.at(-1);
 // Baseline audit claims describe another trajectory and must stay explicitly
 // historical when this provenance accompanies active states in an export.
 const provenance={
  start_utc:meta.epoch,end_utc:new Date(epoch+manifest.duration_s*1000).toISOString(),
  samples:manifest.samples,cadence_s:manifest.step_s,duration_s:manifest.duration_s,
  propagator:derivedManifest.propagation,
  input:existingPlanesOnly?'Synthetic phase-only constellation extension: each added satellite uses an original adopted orbital plane and fixed elements; only its initial mean anomaly and identity differ. All positions are propagated with SGP4.':additions.length?'Synthetic expanded constellation; original spacecraft plus appended synthetic satellites. Source OMM orbital rates and RF settings are preserved; design angles are propagated with SGP4.':inclinations?'Synthetic orbital design; initial OMM phases, ascending nodes and inclinations are design variables. Mean motion and RF settings are preserved.':nodes?'Synthetic orbital design; initial OMM mean anomalies and ascending-node angles are changed.':'Synthetic phase-only orbital design; only initial OMM mean anomalies are changed.',
  window_selection:'Complete propagated analysis record; the shorter visual replay does not select or repeat analysis samples.',
  replay:{start_s:0,end_s:replayDuration,duration_s:replayDuration,cadence_s:manifest.step_s,samples:Math.floor(replayDuration/manifest.step_s)+1},
  baseline_omm_sha256:sourceHash,baseline_probability_sha256:manifest.sha256,
  orbital_design:design,baseline_provenance:meta.provenance,baseline_satellite_count:sourceOmm.length,active_satellite_count:records.length,additional_satellites:additions.length,
  limits:['Synthetic simulation, not live spacecraft tracking.',...(design.limitations||[])]
 };
 const planeMetadata=planes.map((key,i)=>{const [raan_deg,inclination_deg]=key.split('/').map(Number);return{index:i+1,raan_deg,inclination_deg,color:planeColors.get(key)}});
 return{buffer,omm,manifest:derivedManifest,meta:{...meta,satellites,planes:planeMetadata,provenance}};
}
