"""Deterministic, full-resolution orbital-angle refinement; never adopts a design.

Keep ten spacecraft, source mean motion/eccentricity/RF, and all users fixed.
Enumerate explicit RAAN/mean-anomaly offsets and propagate every trial with
Python SGP4. Score all 8,640 ten-second samples with the original packet-based
allocator. Protect all five regional availability means, network mean, and
expected two-way packet-exchange probability. Output includes independent
position fixtures for the browser's satellite.js validator.

Example:
 PYTHONPATH=../model-deps OMP_NUM_THREADS=4 python tools/refine_orbit_angles.py \
   --seed /tmp/falak-fine-angle-repair.json --steps .1,.2,.3 --sweeps 3 \
   --output /tmp/falak-refined-report.json --candidate-output /tmp/falak-refined-design.json

Before deployment, independently audit the candidate in JavaScript. A sampled
spacing check is not a collision-avoidance certificate. This tool neither
changes original OMM data nor overwrites data/orbit-design.json.
"""
from __future__ import annotations
import argparse,hashlib,json,tempfile,time
from pathlib import Path
import numpy as np
from sgp4.api import Satrec
from sgp4.omm import initialize
from optimize_joint_orbits import Evaluator
from optimize_phases import Model,ROOT,SETTINGS,minimum_separation


def main():
 ap=argparse.ArgumentParser(description=__doc__)
 ap.add_argument('--seed',required=True);ap.add_argument('--baseline',default=str(ROOT/'data/orbit-design.json'))
 ap.add_argument('--steps',default='.5,1,2');ap.add_argument('--sweeps',type=int,default=2)
 ap.add_argument('--objective',choices=['whole-day','reported-gap'],default='whole-day')
 ap.add_argument('--output',default='/tmp/falak-refined-report.json');ap.add_argument('--candidate-output',default='/tmp/falak-refined-design.json')
 args=ap.parse_args();began=time.time();model=Model();base=json.loads(Path(args.baseline).read_text());seed=json.loads(Path(args.seed).read_text())
 magnitudes=sorted(set(float(x)for x in args.steps.split(',')));assert all(0<x<=30 for x in magnitudes)and args.sweeps>0
 deltas=[-x for x in reversed(magnitudes)]+magnitudes
 def parameters(d):
  return {'raan_deg':list(d.get('raan_deg',model.raans.tolist())),'mean_anomaly_deg':list(d['mean_anomaly_deg']),'inclination_deg':list(d.get('inclination_deg',[float(r['INCLINATION'])for r in model.rows]))}
 original_parameters=parameters(base);initial=parameters(seed);current={k:v[:]for k,v in initial.items()}
 for value in current.values():assert len(value)==10 and all(np.isfinite(x)for x in value)
 _,jd,rotation=model.times_rotation(10)
 def propagate(p,s):
  row=dict(model.rows[s],RA_OF_ASC_NODE=str(p['raan_deg'][s]),INCLINATION=str(p['inclination_deg'][s]))
  return model.propagate(row,p['mean_anomaly_deg'][s],jd,rotation)
 def design(p):
  positions=np.array([propagate(p,s)for s in range(10)])
  return positions,np.array([model.links(x)for x in positions])
 def metrics(v):
  return {'minimum_user_availability':float(v[0]),'maximum_observed_user_outage_s':round(float(v[1]*86400)),'mean_availability':float(v[2]),'regional_mean_availability':v[3:8].tolist(),'mean_expected_exchange_probability':float(v[8]),'first_three_hours_maximum_user_outage_s':round(float(v[9]*86400)),'reported_Riyadh_interval_maximum_outage_s':round(float(v[10]*86400)),'first_three_hours_Riyadh_maximum_user_outage_s':round(float(v[11]*86400))}
 with tempfile.TemporaryDirectory(prefix='falak-angle-refine-')as tmp:
  ev=Evaluator(tmp);op,ol=design(original_parameters);baseline=ev.score(ol,op,np.arange(10),0)[0];floors=baseline[3:8]
  def violations(v):return float(np.maximum(0,floors-v[3:8]).sum()+max(0,baseline[2]-v[2])+max(0,baseline[8]-v[8]))
  def key(v):
   gaps=(v[10],v[9],v[1])if args.objective=='reported-gap'else(v[1],v[10],v[9])
   return(round(violations(v),12),*gaps,-v[0],-v[2])
  positions,links=design(current);best=ev.score(links,positions,np.arange(10),0)[0]
  print('Baseline',metrics(baseline),'seed',metrics(best),flush=True)
  changes=[];tested=0;sweeps_completed=0
  for sweep in range(args.sweeps):
   changed=False
   for kind in ['mean_anomaly_deg','raan_deg']:
    for satellite in range(10):
     proposals=[];ps=[];ls=[];ids=[]
     for delta in deltas:
      trial={k:v[:]for k,v in current.items()};trial[kind][satellite]=(trial[kind][satellite]+delta)%360
      p=propagate(trial,satellite);ps.append(p);ls.append(model.links(p));row=np.arange(10);row[satellite]=10+len(ps)-1;ids.append(row);proposals.append(trial)
     scores=ev.score(np.concatenate([links,np.array(ls)]),np.concatenate([positions,np.array(ps)]),ids,0);tested+=len(ids)
     valid=np.where(scores[:,0]>=0)[0]
     if not len(valid):continue
     i=min(valid,key=lambda q:key(scores[q]))
     if key(scores[i])<key(best):
      current=proposals[i];positions[satellite]=ps[i];links[satellite]=ls[i];best=scores[i].copy();changed=True
      record={'sweep':sweep+1,'satellite_index':satellite,'angle':kind,'value_deg':current[kind][satellite],'metrics':metrics(best)};changes.append(record);print('Improved',record,flush=True)
   sweeps_completed+=1
   if not changed:break
  separation=minimum_separation(positions,10)
  accepted=bool(np.all(best[3:8]>=floors-1e-12)and best[2]>=baseline[2]-1e-12 and best[8]>=baseline[8]-1e-12 and separation['distance_km']>=500)
  # Four independent Python SGP4 fixtures per spacecraft. Original stored
  # rotation matrices include the final endpoint at 86,400 seconds.
  fixtures=[];times=np.array([0,6000,43200,86400]);J=2440587.5+model.epoch.timestamp()/86400+times/86400;whole=np.floor(J);rot=model.rotations[times//10]
  for s in range(10):
   row=dict(model.rows[s],RA_OF_ASC_NODE=str(current['raan_deg'][s]),MEAN_ANOMALY=str(current['mean_anomaly_deg'][s]),INCLINATION=str(current['inclination_deg'][s]))
   sat=Satrec();initialize(sat,row);err,p,v=sat.sgp4_array(whole,J-whole);assert not np.any(err)
   ecef=np.einsum('tij,tj->ti',rot,p)
   for k,t in enumerate(times):fixtures.append({'time_s':int(t),'satellite_index':s,'position_ecef_km':ecef[k].tolist(),'velocity_teme_km_s':v[k].tolist()})
  candidate={'schema':1,'id':'deterministic-gap-repair-20261206','enabled':True,'baseline_source_omm_sha256':model.source_hash,'baseline_probability_sha256':model.manifest['sha256'],'users_sha256':model.users_hash,'source_omm_sha256':model.source_hash,**current,'crosscheck_samples':fixtures,'constraints':{'fixed_satellite_count':10,'fixed_mean_motion_rev_day':[float(r['MEAN_MOTION'])for r in model.rows],'fixed_eccentricity':[float(r['ECCENTRICITY'])for r in model.rows],'rf_parameters':model.radio,'minimum_sampled_separation_km':500},'method':'Deterministic angular coordinate refinement with Bernoulli availability and expected packet-exchange guards','limitations':['Synthetic design; not live spacecraft tracking.','Results are for the complete sampled study day, not a guaranteed future-day service level.','Outage lengths at the study boundary are censored by that boundary.','Spacing is sampled at10seconds, not a collision-avoidance certificate.','Instantaneous regional beam allocation does not model acquisition or handover delay.']}
  report={'method':candidate['method'],'input_seed':str(Path(args.seed).resolve()),'baseline_design_id':base.get('id'),'baseline_parameters':original_parameters,'seed_parameters':initial,'output_parameters':current,'source_omm_sha256':model.source_hash,'source_users_sha256':model.users_hash,'settings':SETTINGS,'radio':model.radio,'sample_interval_s':[0,86400],'step_s':10,'samples':8640,'reported_interval_s':[2370,3990],'objective':args.objective,'angle_offsets_deg':deltas,'sweeps_completed':sweeps_completed,'candidate_evaluations':tested,'baseline':metrics(baseline),'optimized':metrics(best),'protected_guards_pass':accepted,'minimum_sampled_separation':separation,'changes':changes,'elapsed_s':time.time()-began,'candidate_sha256':hashlib.sha256(json.dumps(candidate,sort_keys=True).encode()).hexdigest()}
  Path(args.output).write_text(json.dumps(report,indent=2)+'\n');Path(args.candidate_output).write_text(json.dumps(candidate,indent=2)+'\n')
  print('FINAL',json.dumps({k:report[k]for k in ['protected_guards_pass','candidate_evaluations','optimized','minimum_sampled_separation','elapsed_s']}),flush=True)
if __name__=='__main__':main()
