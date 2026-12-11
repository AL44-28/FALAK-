// This module runs in the Enhancement Python worker only. Use the same one-second
// assignments and per-second packet windows as the live simulation.
import {BeamReplay} from '../enhancement-replay.js?v=one-second-1';

export function buildSeries(replay, seconds, progress=()=>{}){
  const users=replay.manifest.users, count=users.length, size=count*seconds;
  const index=new Map(users.map((u,i)=>[u.id,i]));
  const columns={
    serving_index:new Int8Array(size), status:new Uint8Array(size),
    ul_received:new Uint8Array(size), dl_received:new Uint8Array(size),
    connected:new Uint8Array(size)
  };
  for(const k of ['range_km','elevation_deg','ul_snr_db','dl_snr_db','ul_ber','dl_ber','ul_p_success','dl_p_success']){
    columns[k]=new Float64Array(size);
  }
  for(let t=0;t<seconds;t++){
    if(t%600===0)progress(t);
    const frame=replay.frameAt(t);
    for(const region of replay.groups.keys()){
      const {users:assigned,outcomes}=replay.regionalAssignments(frame,region);
      const {packets}=replay.packetService(frame,region,t), bits=outcomes.get(t);
      for(let j=0;j<assigned.length;j++){
        const user=assigned[j], link=user.assignedRadio, packet=packets[j];
        const k=index.get(user.id)*seconds+t;
        columns.serving_index[k]=user.assigned;
        columns.connected[k]=Number(packet.connected);
        columns.status[k]=packet.strong?2:packet.connected?1:0;
        columns.ul_received[k]=bits[j]&1;
        columns.dl_received[k]=(bits[j]>>1)&1;
        columns.range_km[k]=link?.range??NaN;
        columns.elevation_deg[k]=link?.elevation??NaN;
        columns.ul_snr_db[k]=link?.ul.snr??NaN;
        columns.dl_snr_db[k]=link?.dl.snr??NaN;
        columns.ul_ber[k]=link?.ul.ber??NaN;
        columns.dl_ber[k]=link?.dl.ber??NaN;
        columns.ul_p_success[k]=link?.ul.deliveryProbability??0;
        columns.dl_p_success[k]=link?.dl.deliveryProbability??0;
      }
    }
  }
  return columns;
}

let cached;
export async function prepareSeries(context,progress){
  if(!cached){
    const replay=await BeamReplay.load();
    const ids=replay.manifest.users.map(u=>u.id);
    if(context.meta.epoch!==replay.manifest.epoch||context.radio.seed!==replay.radio.seed||
       context.radio.phy_rate_bps!==replay.radio.phy_rate_bps||ids.join()!==context.data.users.map(u=>u.id).join())
      throw Error('The simulation changed. Reload FALAK before running the lab.');
    cached=buildSeries(replay,context.meta.duration_s,progress);
  }
  return cached;
}

// py.toPy converts typed arrays into memoryviews. Each run gets new Python
// arrays. Code in a notebook cannot modify the stored replay for the next run.
export const preparePython = `
users = data["users"]
satellites = data["satellites"]
regions = data["regions"]
handovers = data["handovers"]
time_s = np.arange(meta["duration_s"])
user_ids = [u["id"] for u in users]
series = {name: np.asarray(values).reshape(len(users), len(time_s))
          for name, values in _falak_columns.items()}
del _falak_columns
def history_for(user_id):
    """Serving-link record for one Enhancement user, in elapsed seconds."""
    i = user_ids.index(user_id)
    return dict(time_s=time_s, **{key: arr[i] for key, arr in series.items()})

history = history_for(user["id"])
plt.rcParams.update({"figure.facecolor":"#0b1720", "axes.facecolor":"#0b1720",
                     "savefig.facecolor":"#0b1720", "grid.alpha":0.24,
                     "axes.spines.top":False, "axes.spines.right":False})
`;
