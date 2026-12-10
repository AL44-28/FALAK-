"""Rebuild the Saudi overflight and gap audit for the same SGP4 replay as the dashboard."""
import json
import subprocess
from pathlib import Path

import numpy as np
from regional_handover import effective_schedule, handovers

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/enhancement"
manifest = json.loads((DATA / "beam-schedule.json").read_text())
radio = {**json.loads((ROOT / "data/meta.json").read_text())["radio"], **manifest.get("radio_overrides", {})}
step = manifest["decision_step_s"]
times = np.arange(0, 86400, step)
fleet = manifest["satellites"]
baseline = manifest["original_count"]
# Use the application's exact propagator, epoch, Earth rotation and orbital elements.
js = """
import fs from 'node:fs';
import {BeamReplay} from './enhancement-replay.js';
const read=p=>JSON.parse(fs.readFileSync(p));
const m=read('data/enhancement/beam-schedule.json');
const replay=new BeamReplay(m,read('data/falak-15-satellites.omm.json'));
const xyz=new Float64Array((86400+3600)/m.decision_step_s*m.satellites.length*3);
let i=0;
for(let s=-1800;s<88200;s+=m.decision_step_s)
  for(const state of replay.statesAt(s)){xyz.set(state.position,i);i+=3;}
process.stdout.write(Buffer.from(xyz.buffer));
"""
padded_times = np.arange(-1800, 88200, step)
padded = np.frombuffer(subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=ROOT), dtype=np.float64).reshape(len(padded_times), len(fleet), 3)
day = (padded_times >= 0) & (padded_times < 86400)
xyz = padded[day]
a, b = 6378.137, 6356.752314245
ecc2 = 1 - (b/a)**2

def geographic(points):
    x, y, z = points.T
    radial = np.hypot(x, y)
    lat = np.arctan2(z, radial*(1-ecc2))
    for _ in range(5):
        n = a/np.sqrt(1-ecc2*np.sin(lat)**2)
        lat = np.arctan2(z+ecc2*n*np.sin(lat), radial)
    return np.rad2deg(np.arctan2(y, x)), np.rad2deg(lat)

def inside(lon, lat, ring):
    mask = np.zeros(len(lon), dtype=bool)
    for (x1,y1),(x2,y2) in zip(ring, ring[1:]):
        if y1!=y2:
            mask ^= ((y1>lat)!=(y2>lat)) & (lon < x1+(x2-x1)*(lat-y1)/(y2-y1))
    return mask

def windows(mask):
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return [[int(i*step), int(j*step)] for i,j in edges.reshape(-1,2)]

def ground(user):
    lat,lon = np.deg2rad([user["lat"],user["lon"]])
    n = a/np.sqrt(1-ecc2*np.sin(lat)**2)
    return np.array([n*np.cos(lat)*np.cos(lon), n*np.cos(lat)*np.sin(lon), n*(1-ecc2)*np.sin(lat)])

def norm(v): return np.linalg.norm(v,axis=-1)

def max_gap(mask):
    return max((end-start for start,end in windows(mask)),default=0)

boundary = json.loads((ROOT/"assets/saudi.geojson").read_text())["features"][0]["geometry"]
polygons = [boundary["coordinates"]] if boundary["type"]=="Polygon" else boundary["coordinates"]
rows = []
for s, sat in enumerate(fleet):
    lon,lat = geographic(xyz[:,s])
    over = np.zeros(len(times),bool)
    for outer,*holes in polygons:
        mask = inside(lon,lat,outer)
        for hole in holes: mask &= ~inside(lon,lat,hole)
        over |= mask
    rows.append(dict(name=sat["name"],overflights=windows(over),region_gaps={}))
# Evaluate each user at every scheduled decision, including beam edge and elevation.
regions = {}
curves = {}
# On-axis range at which the weaker direction reaches the model SNR threshold.
bw=radio['phy_rate_bps']/2
noise=10*np.log10(1.380649e-23*bw)
ul=radio['ue_power_dbm']-30+radio['ue_gain_dbi']+radio['sat_gt_dbk']-noise
dl=radio['eirp_density_dbw_mhz']+10*np.log10(bw/1e6)+radio['ue_gain_dbi']-noise-10*np.log10(290)-radio['ue_nf_db']
snr_range=min(299792.458/(4*np.pi*radio[key])*10**((base-3)/20) for key,base in [('ul_hz',ul),('dl_hz',dl)])

# National grid visibility allows independent pointing. Scheduled footprints use only the
# assigned city beams. Sample the same national land grid every minute for both checks.
grid = np.load(DATA/"saudi-grid.npz")["points"]
grid_ground = np.array([ground(dict(lon=x,lat=y)) for x,y in grid])
grid_up = grid_ground / np.array([a*a,a*a,b*b])
grid_up /= norm(grid_up)[:,None]
stride = 60//step
grid_sat = xyz[::stride]
seen = np.zeros((2,len(grid)),bool)
illuminated = np.zeros(len(grid),bool)
reserved = np.zeros(xyz.shape[:2],dtype=np.uint8)
sin_min = np.sin(np.deg2rad(manifest["elevation_threshold_deg"]))
cos_max = np.cos(np.deg2rad(manifest["beamwidth_deg"]/2))
for s,sat in enumerate(fleet):
    for start in range(0,len(grid),128):
        sl = slice(start,start+128)
        delta = grid_sat[:,s,None,:]-grid_ground[sl]
        seen[sat["plane"],sl] |= ((delta*grid_up[sl]).sum(axis=-1) >= sin_min*norm(delta)).any(axis=0)

for region in manifest["regions"]:
    name = region["name"]
    users = [u for u in manifest["users"] if u["region"]==name]
    center = np.mean([ground(u) for u in users],axis=0)
    bore = center-xyz
    bore /= norm(bore)[:,:,None]
    rescued = np.zeros((len(times), len(fleet)), dtype=np.uint8)
    history, recovered, missed, max_base, max_new, design_success = 0,0,0,0,0,0
    peak_ul,peak_dl=float("-inf"),float("-inf")
    first_missing = None
    counts = np.zeros(padded.shape[:2],dtype=np.uint8)
    rf_counts = np.zeros_like(counts)
    padded_bore = center-padded
    padded_bore /= norm(padded_bore)[:,:,None]
    for user in users:
        g = ground(user)
        up = g/np.array([a*a,a*a,b*b]); up /= norm(up)
        direction = padded-g
        distance = norm(direction)
        direction /= distance[:,:,None]
        cos_off = -(direction*padded_bore).sum(axis=2)
        valid = (direction@up>=sin_min) & (cos_off>=cos_max)
        loss = 12*(np.rad2deg(np.arccos(np.clip(cos_off,-1,1)))/radio["beamwidth_deg"])**2
        counts += valid
        rf_counts += valid & (distance<=snr_range*10**(-loss/20))
    passes = []
    geometric = handovers(counts,padded_times,step)
    rf = handovers(rf_counts,padded_times,step,passes)
    manifest["service"][name] = effective_schedule(geometric,rf)
    connected_now=np.zeros(len(times),dtype=np.int16)
    user_rates=[]
    longest_rf=0
    assigned = np.full(len(times),-1,int)
    for e in manifest["service"][name]:
        assigned[(times>=e["start"])&(times<e["end"])] = -1 if e["satellite"] is None else e["satellite"]
    region_use = np.zeros(xyz.shape[:2],bool)
    active = np.flatnonzero(assigned >= 0)
    region_use[active,assigned[active]] = True
    for user in users:
        g = ground(user)
        up = g/np.array([a*a,a*a,b*b]); up /= norm(up)
        delta = xyz-g
        distance = norm(delta)
        direction = delta/distance[:,:,None]
        sine = direction@up
        cos_off = -np.sum(direction*bore,axis=2)
        valid = (sine>=np.sin(np.deg2rad(manifest["elevation_threshold_deg"]))) & (cos_off>=np.cos(np.deg2rad(manifest["beamwidth_deg"]/2)))
        ten = valid[:,:baseline].any(axis=1)
        any_sat = valid.any(axis=1)
        planned = (assigned>=0)&valid[np.arange(len(times)),np.maximum(0,assigned)]
        best = np.argmax(np.where(valid,sine,-2),axis=1)
        serving = np.where(planned,assigned,best)
        active = np.flatnonzero(any_sat)
        region_use[active,serving[active]] = True
        gaps = ~ten
        history += int(gaps.sum())
        recovered += int((gaps&any_sat).sum())
        missed += int((~any_sat).sum())
        max_base = max(max_base,max_gap(gaps));max_new = max(max_new,max_gap(~any_sat))
        if (~any_sat).any() and first_missing is None: first_missing=[user["id"],int(times[~any_sat][0])]
        single = valid.sum(axis=1)==1
        for s in range(len(fleet)):
            # Added craft: actually serves a ten-satellite gap. Original craft: sole available in the full fleet.
            event = (gaps if s>=baseline else single) & any_sat & (serving==s)
            rescued[:,s] += event.astype('uint8')
        # Check both SNR thresholds directly with the same per-beam density and receiver settings.
        ids=np.arange(len(times));d=distance[ids,serving]
        off=np.rad2deg(np.arccos(np.clip(cos_off[ids,serving],-1,1)))
        bw=radio['phy_rate_bps']/2; loss=12*(off/radio['beamwidth_deg'])**2
        fspl=lambda f:20*np.log10(4*np.pi*d*f/299792.458)
        k=10*np.log10(1.380649e-23)
        ul=radio['ue_power_dbm']-30+radio['ue_gain_dbi']+radio['sat_gt_dbk']-loss-fspl(radio['ul_hz'])-k-10*np.log10(bw)
        dl=radio['eirp_density_dbw_mhz']+10*np.log10(bw/1e6)-loss-fspl(radio['dl_hz'])+radio['ue_gain_dbi']-k-10*np.log10(290)-radio['ue_nf_db']-10*np.log10(bw)
        if any_sat.any():
            peak_ul=max(peak_ul,float(ul[any_sat].max()));peak_dl=max(peak_dl,float(dl[any_sat].max()))
        success=any_sat & (ul>=3) & (dl>=3)
        design_success += int(success.sum())
        connected_now+=success
        user_rates.append(int(success.sum())*step)
        longest_rf=max(longest_rf,max_gap(~success))
    changes=np.r_[0,np.flatnonzero(np.diff(connected_now))+1]
    curves[name]=dict(passes=passes,served=[[int(times[i]),int(connected_now[i])] for i in changes])

    reserved += region_use
    ti,si = np.nonzero(region_use[::stride])
    craft = grid_sat[ti,si]
    pointing = center-craft
    pointing /= norm(pointing)[:,None]
    for start in range(0,len(grid),128):
        sl = slice(start,start+128)
        direction = craft[:,None,:]-grid_ground[sl]
        direction /= norm(direction)[:,:,None]
        illuminated[sl] |= (((direction*grid_up[sl]).sum(axis=-1)>=sin_min) &
                             (-(direction*pointing[:,None,:]).sum(axis=-1)>=cos_max)).any(axis=0)
    for s in range(len(fleet)):
        spans=windows(rescued[:,s]>0)
        if spans:
            longest=max(spans,key=lambda w:w[1]-w[0])
            frame=int(np.argmax(rescued[longest[0]//step:longest[1]//step,s]))+longest[0]//step
            rows[s]["region_gaps"][name]=dict(start=longest[0],end=longest[1],sample=int(times[frame]),users=int(rescued[frame,s]),user_seconds=int(rescued[:,s].sum())*step,windows=spans)
    plane_seconds = [int(np.any(counts[day][:,lo:hi]>0,axis=1).sum())*step for lo,hi in [(0,8),(8,15)]]
    regions[name]=dict(min_rf_user_seconds=min(user_rates),longest_rf_outage_s=longest_rf,plane_beam_access_seconds=plane_seconds,peak_assigned_ul_snr_db=round(peak_ul,3),peak_assigned_dl_snr_db=round(peak_dl,3),users=len(users),baseline_gap_user_seconds=history*step,recovered_user_seconds=recovered*step,uncovered_user_seconds=missed*step,first_uncovered=first_missing,longest_baseline_gap_s=max_base,longest_new_gap_s=max_new,rf_passing_user_seconds=design_success*step)
# Each extra pointing occupies one spare beam for one scheduler slot. City
# assignments, including user-specific backups, already occupy their beams.
city_points = int(illuminated.sum())
sweeps = []
# Retain the validated pointings, including those between one-minute land-grid samples.
pinned = sorted((s for s in manifest["national_sweeps"] if s.get("pinned")), key=lambda s: s["start"])
for sweep in pinned:
    start, sat = sweep["start"], sweep["satellite"]
    k = start // step
    city_beams = int(reserved[k, sat])
    if start % step or sweep["end"] != start + step or city_beams >= manifest["beams_per_satellite"]:
        raise ValueError(f"Invalid beam reservation at {start} for spacecraft {sat}")
    position = xyz[k, sat]
    target = ground(sweep)
    aim = position - target
    aim /= norm(aim)
    up = target / np.array([a*a, a*a, b*b])
    if np.dot(aim, up / norm(up)) < np.sin(np.deg2rad(30)):
        raise ValueError(f"National pointing below 30 degrees at {start}")
    direction = position - grid_ground
    direction /= norm(direction)[:, None]
    covered = ((direction * grid_up).sum(axis=1) >= sin_min) & (direction @ aim >= cos_max)
    sweeps.append(dict(sweep, city_beams=city_beams, new_grid_points=int((covered & ~illuminated).sum())))
    illuminated |= covered
    reserved[k, sat] += 1
for k,positions in enumerate(grid_sat):
    if illuminated.all():
        break
    if k*60 < manifest.get("validated_duration_s", 0):
        continue
    for si,pos in enumerate(positions):
        if reserved[k*stride,si] >= manifest["beams_per_satellite"] or illuminated.all():
            continue
        missing = np.flatnonzero(~illuminated)
        direction = pos-grid_ground[missing]
        direction /= norm(direction)[:,None]
        elevation = (direction*grid_up[missing]).sum(axis=1)
        best = np.argmax(elevation)
        if elevation[best] < np.sin(np.deg2rad(30)):
            continue
        covered = (elevation>=sin_min) & (direction@direction[best]>=cos_max)
        illuminated[missing[covered]] = True
        lon,lat = grid[missing[best]]
        sweeps.append(dict(start=int(k*60),end=int(k*60+step),satellite=si,
                           lon=float(lon),lat=float(lat),city_beams=int(reserved[k*stride,si]),
                           new_grid_points=int(covered.sum())))
manifest["national_sweeps"] = sweeps
(DATA/"beam-schedule.json").write_text(json.dumps(manifest,separators=(',',':'),ensure_ascii=False)+'\n')
grid_check=dict(points=len(grid),step_s=60,ever_visible_by_plane=seen.sum(axis=1).tolist(),ever_in_scheduled_city_beams=city_points,ever_in_all_scheduled_beams=int(illuminated.sum()))
output=dict(grid=grid_check,design_id=manifest["id"],epoch=manifest["epoch"],step_s=step,original_count=baseline,regions=regions,satellites=rows)
(DATA/"saudi-pass-audit.json").write_text(json.dumps(output,separators=(',',':'))+'\n')
(DATA/"timing-passes.json").write_text(json.dumps(dict(design=manifest["id"],regions=curves),separators=(',',':'))+'\n')
print([(r["name"],len(r["overflights"]),len(r["region_gaps"])) for r in rows]);print(regions)
