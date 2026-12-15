import {packetOutcome, packetWindowSeconds, userPacketKey, userPacketWindow} from '../packet-service.js';

function counters(count) {
  return Array.from({length:count}, () => ({connected:0, gap:0, longest:0}));
}

function record(user, connected) {
  if (connected) {
    user.connected++;
    user.gap=0;
  } else {
    user.gap++;
    user.longest=Math.max(user.longest,user.gap);
  }
}

function summarize(users, duration, maxGap, minPercent) {
  return {
    least_connected_s:Math.min(...users.map(u=>u.connected)),
    longest_outage_s:Math.max(...users.map(u=>u.longest)),
    users_passing:users.filter(u=>u.longest<=maxGap && 100*u.connected/duration>=minPercent).length
  };
}

// Use each design's own assignments. Measure identical one-second, two-way exchanges.
export function measurePacketService(original, enhanced, onRegionSample) {
  const manifest=enhanced.manifest, duration=original.replayDuration;
  const maxGap=10, minPercent=90, seed=enhanced.radio.seed;
  if (duration!==6000 || original.meta.epoch!==manifest.epoch || original.baseRadio.seed!==seed) {
    throw Error('Comparison clocks or packet seeds differ');
  }
  const regions=manifest.regions.map(({name})=>{
    const r=original.meta.regions.findIndex(v=>v.name===name);
    const group=enhanced.groups.get(name);
    if (r<0 || original.groups[r].length!==group.length) throw Error('Region membership differs: '+name);
    const keys=group.map((user,i)=>{
      const other=original.meta.users[original.groups[r][i]];
      if (other.source_id!==user.id || other.lat!==user.lat || other.lon!==user.lon) throw Error('Mismatched user '+user.id);
      return userPacketKey(user.id,seed);
    });
    return {name,r,keys,history:[],original:counters(group.length),enhancement:counters(group.length)};
  });
  let previousFrame=-1;
  for (let t=0;t<duration;t++) {
    const frame=original.idx(t), enhancedFrame=enhanced.frameAt(t);
    for (const group of regions) {
      if (frame!==previousFrame) {
        group.links=original.regionSnapshot(t,group.r).users.map(u=>({
          assigned:u.serving_index??-1,
          assignedRadio:u.serving_index==null?null:{
            connected:true,ul:{deliveryProbability:u.ul_delivery_fraction},dl:{deliveryProbability:u.dl_delivery_fraction}
          }
        }));
      }
      const links=group.links;
      const outcomes=Uint8Array.from(links,(link,i)=>packetOutcome(group.keys[i],link.assigned,t,link.assignedRadio));
      group.history.unshift({users:links,outcomes});
      if (group.history.length>packetWindowSeconds) group.history.pop();
      const enhancedPackets=enhanced.packetService(enhancedFrame,group.name,t).packets;
      for (let i=0;i<links.length;i++) {
        record(group.original[i],userPacketWindow(group.history,i,links[i]).connected);
        record(group.enhancement[i],enhancedPackets[i].connected);
      }
      // Optional read-only snapshot for the Phase II charts, after both scores are updated.
      onRegionSample?.(t,group,enhanced.regionalAssignments(enhancedFrame,group.name));
    }
    previousFrame=frame;
  }
  const result=users=>summarize(users,duration,maxGap,minPercent);
  return {
    design:manifest.id,epoch:manifest.epoch,duration_s:duration,step_s:1,packet_seed:seed,
    target_outage_s:maxGap,target_connectivity_pct:minPercent,users:manifest.users.length,
    original:result(regions.flatMap(g=>g.original)),enhancement:result(regions.flatMap(g=>g.enhancement)),
    regions:Object.fromEntries(regions.map(g=>[g.name,{
      users:g.keys.length,original:result(g.original),enhancement:result(g.enhancement)
    }]))
  };
}
