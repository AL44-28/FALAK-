// TE311 experiment: geometric access in a spherical circular model.
// It is deliberately separate from Mission Control's SGP4 / RF simulation.
const DAY = 86400;
const RAD = Math.PI / 180;
const RELEASE_VERSION = new URL(import.meta.url).searchParams.get('v');
const COLORS = ['#95c8ff','#e8ca65','#55d6a0','#c5a2ef','#5dd4e4','#ef936f','#7ea6ff','#cbdc82','#eaa1be','#73d2b5','#edbb74','#99c1ee','#dd91b1','#aecb73','#6bd9cf'];
const SHELL_ORBIT_COLORS = ['#72B9FF','#89E3B5'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const finite = x => Number.isFinite(Number(x));

/** Accurate standard Normal CDF through the regularized gamma function. */
export function normalCDF(x) {
  if (x === Infinity) return 1;
  if (x === -Infinity) return 0;
  if (!Number.isFinite(x)) throw Error('Normal CDF requires a finite number');
  if (x === 0) return .5;
  if (Math.abs(x) < 1e-8) return .5 + x / Math.sqrt(2 * Math.PI);
  const z = x * x / 2;
  if (z > 745) return x < 0 ? 0 : 1;
  const a = .5, factor = Math.exp(-z + a * Math.log(z) - Math.log(Math.PI) / 2);
  let q;
  if (z < 1.5) {
    let term = 1 / a, sum = term, ap = a;
    for (let i = 1; i < 200; i++) {
      term *= z / ++ap; sum += term;
      if (Math.abs(term) < Math.abs(sum) * 2e-15) break;
    }
    q = 1 - sum * factor;
  } else {
    const tiny = 1e-300;
    let b = z + 1 - a, c = 1 / tiny, d = 1 / b, h = d;
    for (let i = 1; i < 200; i++) {
      const an = -i * (i - a); b += 2;
      d = an * d + b; if (Math.abs(d) < tiny) d = tiny;
      c = b + an / c; if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d; const delta = d * c; h *= delta;
      if (Math.abs(delta - 1) < 2e-15) break;
    }
    q = factor * h;
  }
  return clamp(x < 0 ? q / 2 : 1 - q / 2, 0, 1);
}

export function normalPDF(x, mu = 0, sigma = 1) {
  if (![x, mu, sigma].every(Number.isFinite) || sigma <= 0) throw Error('Invalid Normal parameters');
  return Math.exp(-.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
}

function checkedComponents(components) {
  if (!Array.isArray(components)) throw Error('Expected pass components');
  for (const c of components) {
    if (![c.mu_h,c.sigma_h,c.weight,c.truncation_mass].every(finite) || c.sigma_h <= 0 || c.weight < 0 || c.truncation_mass <= 0) throw Error('Invalid pass distribution');
  }
  return components;
}

export function dailyDistribution(components, times) {
  checkedComponents(components);
  const xx = Array.from(times), pdf = [], cdf = [];
  for (const t of xx) {
    if (!Number.isFinite(t)) throw Error('Invalid distribution time');
    let p = 0, f = 0;
    for (const c of components) {
      const w = c.weight / c.truncation_mass;
      if (t >= 0 && t <= 24) p += normalPDF(t, c.mu_h, c.sigma_h) * w;
      if (t > 0) f += (normalCDF((Math.min(24,t) - c.mu_h) / c.sigma_h) - normalCDF(-c.mu_h / c.sigma_h)) * w;
    }
    pdf.push(p); cdf.push(clamp(f,0,1));
  }
  return {times: xx, pdf, cdf};
}

export function localThreePasses(components, timeHour = 12, count = 600) {
  checkedComponents(components);
  if (!Number.isFinite(timeHour) || !Number.isInteger(count) || count < 2) throw Error('Invalid local distribution window');
  const selected = [], seen = new Set();
  for (const c of [...components].sort((a,b) => Math.abs(a.mu_h-timeHour)-Math.abs(b.mu_h-timeHour))) {
    if (seen.has(Number(c.satellite))) continue;
    selected.push(c); seen.add(Number(c.satellite)); if (selected.length === 3) break;
  }
  if (selected.length < 3) throw Error('Fewer than three distinct satellite passes');
  selected.sort((a,b) => a.mu_h-b.mu_h);
  const start_h = Math.max(0,Math.min(...selected.map(c=>c.access_start_h)));
  const end_h = Math.min(24,Math.max(...selected.map(c=>c.access_end_h)));
  if (!(end_h > start_h)) throw Error('Invalid pass interval');
  const mass = selected.reduce((s,c) => s + c.weight/c.truncation_mass * (normalCDF((end_h-c.mu_h)/c.sigma_h)-normalCDF((start_h-c.mu_h)/c.sigma_h)),0);
  if (!(mass > 0)) throw Error('Empty local pass distribution');
  const times = Array.from({length:count},(_,i)=>start_h+(end_h-start_h)*i/(count-1));
  const parts = selected.map(c=>({...c,pdf:times.map(t=>normalPDF(t,c.mu_h,c.sigma_h)*c.weight/c.truncation_mass/mass)}));
  return {start_h,end_h,times,components:parts,pdf:times.map((_,i)=>parts.reduce((s,c)=>s+c.pdf[i],0)),uniform_pdf:1/(end_h-start_h)};
}

export function aggregateThreeHourBins(bins) {
  if (!Array.isArray(bins) || bins.length !== 96) throw Error('A complete day requires 96 quarter-hour bins');
  const groups = Array.from({length:8},(_,i)=>({start_h:i*3,end_h:(i+1)*3,normal_mass:0,empirical_mass:0,geometric_coverage_fraction:0,mean_visible_satellites:0,uniform_mass:1/8,count:0}));
  const seen = new Set();
  for (const b of bins) {
    const index = Number(b.bin_start_h) / .25;
    if (!Number.isInteger(index) || index < 0 || index >= 96 || seen.has(index)) throw Error('Invalid or duplicate time bin');
    seen.add(index); const g = groups[Math.floor(index/12)];
    for (const key of ['normal_mass','empirical_mass','geometric_coverage_fraction','mean_visible_satellites']) {
      if (!finite(b[key]) || b[key] < 0) throw Error('Invalid time-bin metric');
      g[key] += Number(b[key]);
    }
    if (b.geometric_coverage_fraction > 1) throw Error('Invalid coverage fraction');
    g.count++;
  }
  return groups.map(({count,...g})=>({...g,geometric_coverage_fraction:g.geometric_coverage_fraction/count,mean_visible_satellites:g.mean_visible_satellites/count}));
}

function physical(manifest) {
  const p = manifest.physical || manifest.constants || {};
  return {radius: Number(p.earth_radius_km ?? manifest.earth_radius_km ?? 6371),mu: Number(p.mu_km3_s2 ?? p.gravitational_parameter_km3_s2 ?? manifest.gravitational_parameter_km3_s2 ?? 398600.4418),threshold: Number(manifest.elevation_threshold_deg ?? manifest.metadata?.elevation_threshold_deg ?? 10)};
}

export function geometricElevation(position, user, radius = 6371) {
  const lat = user.lat*RAD, lon = user.lon*RAD;
  const up = [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];
  const relative = position.map((x,i)=>x-radius*up[i]);
  const range = Math.hypot(...relative);
  return range > 0 ? Math.asin(clamp(relative.reduce((s,x,i)=>s+x*up[i],0)/range,-1,1))/RAD : -90;
}

export function enhancementMetadata(manifest) {
  const regionNames = (manifest.regions || [...new Set(manifest.users.map(u=>u.region))]).map(r=>typeof r==='string'?r:r.name??r.region);
  const users = manifest.users.map(u=>({...u,id:u.id??u.user_id,region_index:regionNames.indexOf(u.region)}));
  const regions = regionNames.map((name,i)=>{
    const original = manifest.regions?.find(r=>typeof r==='object'&&(r.name??r.region)===name)||{};
    const group = users.filter(u=>u.region===name);
    return {...original,name,index:i,user_count:group.length,lat:original.lat??group.reduce((s,u)=>s+u.lat,0)/group.length,lon:original.lon??group.reduce((s,u)=>s+u.lon,0)/group.length,color:original.color??COLORS[i]};
  });
  const satellites = manifest.satellites.map((s,i)=>{
    const color=s.color??COLORS[i%COLORS.length];
    const orbitColor=manifest.service?SHELL_ORBIT_COLORS[s.plane]:color;
    return {...s,index:i,plane:s.plane??i,color,orbit_color:orbitColor};
  });
  const planes = [];
  for (const sat of satellites) {
    if (!planes.some(plane=>plane.index===sat.plane)) planes.push({index:sat.plane,color:sat.orbit_color,raan_deg:sat.raan_deg,inclination_deg:sat.inclination_deg});
  }
  return {satellites,users,regions,planes,model:manifest.service?'SGP4':'spherical-circular-two-body',coverage_basis:'geometric'};
}

export function makeSceneSimulation(manifest, dayData, periodIndex = 0) {
  const fullDay = periodIndex === null;
  if (!fullDay && (!Number.isInteger(periodIndex) || periodIndex < 0 || periodIndex > 7)) throw Error('Invalid three-hour period');
  const step = Number(manifest.sample_seconds), ns = manifest.satellites.length;
  const duration = dayData.duration_s ?? DAY;
  const frames = Math.ceil(duration/step) + Number(!!dayData.endpoint);
  const N = fullDay ? frames : 10800 / step, offset = fullDay ? 0 : periodIndex*N;
  if (!Number.isInteger(N) || offset+N>frames || dayData.positions.length !== frames*ns*3) throw Error('Invalid enhancement position shape');
  const meta = {...enhancementMetadata(manifest),step_s:step,times:Array.from({length:N},(_,i)=>i*step),duration_s:(N-1)*step};
  const sharedPlanes=manifest.service?meta.planes.map(plane=>({
    ...plane,
    members:meta.satellites.filter(s=>s.plane===plane.index)
      .sort((a,b)=>a.initial_phase_deg-b.initial_phase_deg).map(s=>s.index)
  })):null;
  return {
    meta,N,sharedPlanes,periodIndex,periodStartSeconds:offset*step,replayDuration:fullDay&&dayData.endpoint?Math.min(duration,DAY-manifest.decision_step_s):(N-1)*step,
    trackSamples:10800/step,
    idx: t=>clamp(Math.floor((Number(t)||0)/step),0,N-1),
    vec(name,k,s) {
      if (name !== 'pos_ecef' || !Number.isInteger(k) || k<0 || k>=N || !Number.isInteger(s) || s<0 || s>=ns) throw Error('Invalid enhancement position request');
      const n=((offset+k)*ns+s)*3;
      return Array.from(dayData.positions.subarray(n,n+3));
    }
  };
}

export function geometricSnapshot(manifest, dayData, timeSecondsWithinDay, regionName='Madinah', selectedSatIndex=0) {
  const step=Number(manifest.sample_seconds),ns=manifest.satellites.length,meta=enhancementMetadata(manifest),{radius,mu,threshold}=physical(manifest);
  const k=clamp(Math.floor(Number(timeSecondsWithinDay)/step),0,manifest.frames_per_day-1);
  if (!Number.isFinite(k) || !Number.isInteger(selectedSatIndex) || selectedSatIndex<0 || selectedSatIndex>=ns) throw Error('Invalid enhancement selection');
  if (!meta.regions.some(r=>r.name===regionName)) throw Error('Unknown enhancement region');
  const positions=meta.satellites.map((_,i)=>Array.from(dayData.positions.subarray((k*ns+i)*3,(k*ns+i)*3+3)));
  const users=meta.users.filter(u=>u.region===regionName).map(u=>{
    const elevations=positions.map(p=>geometricElevation(p,u,radius));
    const visible_satellites=elevations.flatMap((e,i)=>e>=threshold?[i]:[]);
    const best=visible_satellites.length?visible_satellites.reduce((a,b)=>elevations[b]>elevations[a]?b:a):-1;
    return {...u,visible:best>=0,visible_satellites,elevations_deg:elevations,best_satellite_index:best,best_satellite_name:best>=0?meta.satellites[best].name:null,elevation_deg:best>=0?elevations[best]:Math.max(...elevations),selected_satellite_elevation_deg:elevations[selectedSatIndex],selected_satellite_visible:elevations[selectedSatIndex]>=threshold,status:best>=0?'Good':'Outage'};
  });
  const satellites=meta.satellites.map((s,i)=>{
    const p=positions[i],r=Math.hypot(...p),access_users=users.filter(u=>u.visible_satellites.includes(i)).length;
    return {...s,xyz_km:p,lat:Math.asin(clamp(p[2]/r,-1,1))/RAD,lon:Math.atan2(p[1],p[0])/RAD,altitude_km:r-radius,velocity_km_s:Math.sqrt(mu/(radius+Number(s.altitude_km))),access_users,visible:access_users>0};
  });
  const covered=users.filter(u=>u.visible).length;
  return {time_s:k*step,time_index:k,satellites,users,counts:{covered,uncovered:users.length-covered,total:users.length},footprint:[],threshold_deg:threshold,coverage_basis:'geometric'};
}

/** Actual geometric sight lines for one saved user, never an RF-success claim. */
export function geometricAccessLinks(snapshot, userId, radius = 6371) {
  if (!Number.isFinite(radius) || radius <= 0) throw Error('Invalid geometric Earth radius');
  const user = snapshot.users.find(u=>u.id===userId);
  if (!user) return [];
  const lat=user.lat*RAD,lon=user.lon*RAD;
  const target=[radius*Math.cos(lat)*Math.cos(lon),radius*Math.cos(lat)*Math.sin(lon),radius*Math.sin(lat)];
  const threshold=snapshot.threshold_deg??10;
  const links=[];
  for (const index of new Set(user.visible_satellites)) {
    const satellite=snapshot.satellites[index];
    if (!satellite) continue;
    // Recheck the exact recorded sample; do not use animated interpolation to
    // decide access or generate a replacement spacecraft position.
    const elevation=geometricElevation(satellite.xyz_km,user,radius);
    if (elevation < threshold) continue;
    links.push({satellite_index:index,user_id:user.id,target_xyz_km:[...target],color:satellite.orbit_color??satellite.color??'#55d6a0',elevation_deg:elevation,range_km:Math.hypot(...satellite.xyz_km.map((v,i)=>v-target[i]))});
  }
  return links;
}

async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) throw Error('Secure checksum support is required');
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}

// Browser fetch requires its global receiver. Injected readers remain ordinary
// callbacks and must not receive the EnhancementData instance as their `this`.
const requestFunction = fetcher => fetcher === globalThis.fetch
  ? fetcher.bind(globalThis)
  : (...args) => fetcher(...args);

export class EnhancementData {
  constructor(manifest, baseUrl = new URL('./data/enhancement/',import.meta.url), fetcher = globalThis.fetch) {
    if (manifest.schema!==1 || !Array.isArray(manifest.satellites) || !Array.isArray(manifest.users) || !Array.isArray(manifest.days) || !(manifest.sample_seconds>0) || manifest.frames_per_day*manifest.sample_seconds!==DAY) throw Error('Invalid enhancement manifest');
    this.manifest=manifest;this.baseUrl=new URL(baseUrl);this.fetcher=requestFunction(fetcher);this.cache=new Map();this.pending=new Map();
  }
  static async loadDaily(baseUrl, fetcher) {
    const data = await EnhancementData.load(baseUrl, fetcher, 'manifest-day-1.json');
    const m = data.manifest;
    if (m.days.length !== 1 || m.days[0].day !== 1 || m.frame_count !== m.frames_per_day ||
        m.country_audit?.samples !== m.frame_count || m.summaries.users.some(row => row.day !== 1)) {
      throw Error('Expected one complete day of enhancement data');
    }
    return data;
  }
  static async load(baseUrl = new URL('./data/enhancement/',import.meta.url), fetcher = globalThis.fetch, filename = 'manifest.json') {
    const url = new URL(filename,baseUrl);
    if (RELEASE_VERSION) url.searchParams.set('v',RELEASE_VERSION);
    const response=await requestFunction(fetcher)(url);
    if (!response.ok) throw Error('Could not load enhancement metadata');
    return new EnhancementData(await response.json(),baseUrl,fetcher);
  }
  async readGzip(name, rawHash, rawBytes, compressedHash) {
    if (typeof name!=='string'||! /^[a-zA-Z0-9._-]+$/.test(name)) throw Error('Invalid enhancement asset path');
    const response=await this.fetcher(new URL(name,this.baseUrl));
    if (!response.ok) throw Error('Could not load enhancement data: '+name);
    const compressed=await response.arrayBuffer();
    if (compressedHash && await sha256(compressed)!==compressedHash) throw Error('Enhancement compressed checksum mismatch');
    const raw=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (rawBytes!==undefined && raw.byteLength!==rawBytes) throw Error('Enhancement asset length mismatch');
    if (rawHash && await sha256(raw)!==rawHash) throw Error('Enhancement asset checksum mismatch');
    return raw;
  }
  async loadDay(day) {
    day=Number(day);
    if (this.cache.has(day)) {const value=this.cache.get(day);this.cache.delete(day);this.cache.set(day,value);return value;}
    if (this.pending.has(day)) return this.pending.get(day);
    const definition=this.manifest.days.find(d=>d.day===day);
    if (!definition) throw Error('Unknown enhancement day');
    const promise=(async()=>{
      const p=definition.positions_asset??{sha256:definition.sha256,bytes:definition.bytes,compressed_sha256:definition.compressed_sha256};
      const a=definition.analysis_asset??{sha256:definition.analysis_sha256,bytes:definition.analysis_bytes,compressed_sha256:definition.analysis_compressed_sha256};
      const [raw,analysisRaw]=await Promise.all([
        this.readGzip(definition.positions,p.sha256,p.bytes,p.compressed_sha256),
        this.readGzip(definition.analysis,a.sha256,a.bytes,a.compressed_sha256)
      ]);
      const count=this.manifest.frames_per_day*this.manifest.satellites.length*3;
      if (raw.byteLength!==count*4) throw Error('Invalid enhancement trajectory shape');
      const positions=new Float32Array(raw);
      if (new Uint8Array(new Uint32Array([1]).buffer)[0]!==1) {const view=new DataView(raw);for(let i=0;i<count;i++)positions[i]=view.getFloat32(i*4,true);}
      if (!positions.every(Number.isFinite)) throw Error('Non-finite enhancement positions');
      const analysis=JSON.parse(new TextDecoder().decode(analysisRaw));
      if (analysis.day!==day || !analysis.users || this.manifest.users.some(u=>!analysis.users[u.id??u.user_id]?.candidate||!analysis.users[u.id??u.user_id]?.before)) throw Error('Incomplete enhancement analysis');
      const value={day,definition,positions,analysis};
      this.cache.set(day,value);while(this.cache.size>2)this.cache.delete(this.cache.keys().next().value);
      return value;
    })().finally(()=>this.pending.delete(day));
    this.pending.set(day,promise);return promise;
  }
}
