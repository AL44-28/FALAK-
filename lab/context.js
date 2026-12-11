export const STORAGE_KEY='falak.enhancement.lab.v1';
export const SCHEMA='falak.enhancement.work.v1';

export function choose(replay,duration,state){
  const region=replay.groups.has(state.region)?state.region:replay.groups.keys().next().value;
  const group=replay.groups.get(region);
  return {
    region,user:group.find(u=>u.id===state.user)?.id??group[0].id,
    sat:Number.isInteger(state.sat)&&replay.satellites[state.sat]?state.sat:0,
    time:Math.min(duration-1,Math.max(0,Math.floor(Number(state.time)||0)))
  };
}

export function labContext(replay,duration,state){
  const selection=choose(replay,duration,state);
  const {time,region,sat,user}=selection, m=replay.manifest;
  const shots=m.regions.map(r=>replay.snapshot(time,r.name,sat));
  const all=new Map(shots.flatMap(s=>s.users).map(u=>[u.id,u]));
  const users=m.users.map(({id})=>{
    const u=all.get(id);
    return {id,region:u.region,lat:u.lat,lon:u.lon,visible:u.visible,
      serving_index:u.assigned,serving_satellite:m.satellites[u.assigned]?.name??null,
      status:u.status,connected:u.packets.connected,packets:u.packets,
      assignedRadio:u.assignedRadio,inspectedRadio:u.inspectedRadio,visible_satellites:u.visible_satellites};
  });
  const satellites=shots[0].satellites.map((s,index)=>({
    name:s.name,index,orbit:m.satellites[index].plane===0?'A':'B',lat:s.lat,lon:s.lon,
    velocity_km_s:s.velocity_km_s,
    connected_users:users.filter(u=>u.connected&&u.serving_index===index).length
  }));
  const regions=m.regions.map((r,i)=>({name:r.name,lat:r.lat,lon:r.lon,
    counts:shots[i].counts,scheduled_satellite:satellites[shots[i].serving]?.name??null}));
  const handovers=regions.flatMap(r=>m.service[r.name].flatMap((entry,i,list)=>
    (i===0||entry.start<=0||entry.start>=duration)?[]:[{
      region:r.name,time_s:entry.start,trigger_s:entry.previous_trigger,
      outgoing:satellites[list[i-1].satellite]?.name??null,incoming:satellites[entry.satellite]?.name??null
    }])).sort((a,b)=>a.time_s-b.time_s);
  const area=regions.find(r=>r.name===region),regionUsers=users.filter(u=>u.region===region);
  const meta={mode:'Enhancement',epoch:m.epoch,duration_s:duration,step_s:1,
    decision_step_s:m.decision_step_s,beams_per_satellite:m.beams_per_satellite,
    region_counts:Object.fromEntries(regions.map(r=>[r.name,r.counts.total]))};
  return {meta,selection,radio:{...replay.radio},history:{},
    data:{mode:meta.mode,time_s:time,assignment_time_s:shots[0].time_s,users,satellites,regions,handovers},
    user:users.find(u=>u.id===user),region:area,satellite:satellites[sat],region_users:regionUsers,
    network:{users:regionUsers,counts:area.counts}};
}

export function validateWork(work,replay,duration){
  if(work?.schema!==SCHEMA||typeof work.source!=='string'||work.source.length>250000||
    typeof work.title!=='string'||work.title.length>70||!work.selection)
    throw Error('Choose a Python file or an Enhancement Lab export.');
  const selection=choose(replay,duration,work.selection);
  if(Object.keys(selection).some(k=>selection[k]!==work.selection[k]))
    throw Error('The saved selection does not match this replay.');
  return {schema:SCHEMA,title:work.title,source:work.source,selection};
}
