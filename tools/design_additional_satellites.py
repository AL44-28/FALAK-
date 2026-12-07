"""Deterministically add five synthetic LEO spacecraft to a fixed ten-satellite design.

No existing trajectory, user coordinate, RF input or clock is changed. The old
ten packet-greedy beams are frozen at every sample. Added beams maximize newly
eligible users, then expected packet exchanges, by exact enumeration. Thus an
added beam cannot take service away from an existing user. A finite RAAN/phase
grid is searched for shorter worst-user outages; no Monte Carlo design search.
With --existing-planes-only, every added object copies an adopted parent orbit
and only its initial mean anomaly is varied; no new orbital plane is created.

Requires NumPy, sgp4, Skyfield and g++ (same environment as the other studies).
python tools/design_additional_satellites.py \
  --baseline-design data/orbit-design-10-satellites.json \
  --existing-planes-only --output-prefix /tmp/falak-added-five
"""
from __future__ import annotations
import argparse, ctypes, hashlib, json, subprocess, tempfile, time
from pathlib import Path
import numpy as np
from optimize_phases import Model, ROOT, SETTINGS, Allocator

NAMES=[('Badr','بدر','#B8EF8C'),('Hilal','هلال','#7DC8FF'),('Najm','نجم','#FFD76E'),('Saqr','صقر','#FF9A76'),('Sama','سماء','#B9A7FF')]
CPP=r'''
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <functional>
const int bounds[6]={0,30,55,70,90,100};
extern "C" void evaluate(int D,int T,int K,const int* ids,const double* p,const double* baseline,const unsigned char* safe,const unsigned char* pair,int C,double* scores,double* detailed){
 #pragma omp parallel for schedule(dynamic)
 for(int d=0;d<D;d++){
  double* out=scores+d*14;bool valid=true;
  for(int a=0;a<K;a++){int id=ids[d*K+a];if(!safe[id])valid=false;for(int b=0;b<a;b++)if(!pair[id*C+ids[d*K+b]])valid=false;}
  if(!valid){out[0]=-1;continue;}
  double counts[100]={},runs[100]={},longest[100]={},firstRuns[100]={},firstLongest[100]={},regionP[5]={};
  for(int t=0;t<T;t++){
   double best[100],winning[100];const double* ps[5];int feasible[5][5],length[5]={},active[5],A=0;
   int eligible=0;double expected=0;
   for(int u=0;u<100;u++){best[u]=baseline[t*100+u];winning[u]=best[u];eligible+=best[u]>0;expected+=best[u];}
   for(int a=0;a<K;a++){
    ps[a]=p+(int64_t(ids[d*K+a])*T+t)*100;
    for(int r=0;r<5;r++){bool available=false;for(int u=bounds[r];u<bounds[r+1];u++)available|=ps[a][u]>0;if(available)feasible[a][length[a]++]=r;}
    if(length[a])active[A++]=a;
   }
   int winnerN=eligible;double winnerP=expected;
   std::function<void(int,int,double)> visit=[&](int level,int n,double sum){
    if(level==A){if(n>winnerN||(n==winnerN&&sum>winnerP+1e-12)){winnerN=n;winnerP=sum;std::copy(best,best+100,winning);}return;}
    const int a=active[level];
    for(int rr=0;rr<length[a];rr++){
     const int r=feasible[a][rr];double saved[30];int addN=0;double addP=0;
     for(int u=bounds[r];u<bounds[r+1];u++){saved[u-bounds[r]]=best[u];double value=std::max(best[u],ps[a][u]);addN+=best[u]==0&&value>0;addP+=value-best[u];best[u]=value;}
     visit(level+1,n+addN,sum+addP);
     for(int u=bounds[r];u<bounds[r+1];u++)best[u]=saved[u-bounds[r]];
    }
   };
   visit(0,eligible,expected);
   for(int u=0;u<100;u++){if(winning[u]>0){counts[u]++;runs[u]=0;}else runs[u]++;longest[u]=std::max(longest[u],runs[u]);if(t<T/8){firstRuns[u]=winning[u]>0?0:firstRuns[u]+1;firstLongest[u]=std::max(firstLongest[u],firstRuns[u]);}if(detailed)detailed[(int64_t(d)*T+t)*100+u]=winning[u];}
   for(int r=0;r<5;r++)for(int u=bounds[r];u<bounds[r+1];u++)regionP[r]+=winning[u]/(T*(bounds[r+1]-bounds[r]));
  }
  out[0]=*std::min_element(counts,counts+100)/T;out[1]=*std::max_element(longest,longest+100)*86400/T;
  for(int r=0;r<5;r++){for(int u=bounds[r];u<bounds[r+1];u++)out[3+r]+=counts[u]/(T*(bounds[r+1]-bounds[r]));out[8+r]=regionP[r];out[2]+=out[3+r]*(bounds[r+1]-bounds[r])/100;}
  out[13]=*std::max_element(firstLongest,firstLongest+100)*86400/T;
 }
}
'''

class ExtraAllocator:
 def __init__(self,directory):
  cpp=Path(directory)/'extras.cpp';library=Path(directory)/'extras.so';cpp.write_text(CPP)
  subprocess.run(['g++','-O3','-std=c++17','-shared','-fPIC','-fopenmp',str(cpp),'-o',str(library)],check=True)
  self.lib=ctypes.CDLL(str(library));self.lib.evaluate.argtypes=[ctypes.c_int]*3+[ctypes.c_void_p]*5+[ctypes.c_int]+[ctypes.c_void_p]*2
 def evaluate(self,links,base,ids,safe,pair,details=False):
  links=np.ascontiguousarray(links);base=np.ascontiguousarray(base);ids=np.ascontiguousarray(ids,dtype=np.int32);safe=np.ascontiguousarray(safe,dtype=np.uint8);pair=np.ascontiguousarray(pair,dtype=np.uint8)
  if ids.ndim==1:ids=ids[None,:]
  scores=np.zeros((len(ids),14));out=np.empty((len(ids),len(base),100))if details else None
  self.lib.evaluate(len(ids),len(base),ids.shape[1],ids.ctypes.data,links.ctypes.data,base.ctypes.data,safe.ctypes.data,pair.ctypes.data,len(links),scores.ctypes.data,out.ctypes.data if details else None)
  return scores,out

def orbit_rows(model,design):
 return [dict(row,RA_OF_ASC_NODE=str(design.get('raan_deg',model.raans)[s]),INCLINATION=str(design.get('inclination_deg',[float(r['INCLINATION'])for r in model.rows])[s]),MEAN_ANOMALY=str(design['mean_anomaly_deg'][s]))for s,row in enumerate(model.rows)]

def trajectories(model,rows,step,day=0):
 _,jd,rotation=model.times_rotation(step,day)
 xyz=np.array([model.propagate(row,float(row['MEAN_ANOMALY']),jd,rotation)for row in rows])
 return xyz,np.array([model.links(p)for p in xyz])

def separation_masks(candidates,existing,minimum=500):
 n=len(candidates);safe=np.ones(n,np.uint8);pair=np.eye(n,dtype=np.uint8)^1
 for i in range(n):
  safe[i]=all(np.min(np.linalg.norm(candidates[i]-p,axis=1))>=minimum for p in existing)
  for j in range(i):pair[i,j]=pair[j,i]=np.min(np.linalg.norm(candidates[i]-candidates[j],axis=1))>=minimum
 return safe,pair

def separation(positions,step):
 best=dict(distance_km=float('inf'))
 for i in range(len(positions)):
  for j in range(i):
   distance=np.linalg.norm(positions[i]-positions[j],axis=1);k=int(np.argmin(distance))
   if distance[k]<best['distance_km']:best=dict(distance_km=float(distance[k]),satellite_indices=[j,i],time_s=k*step)
 return best

def summarize(p,model,step):
 available=p>0;count=available.sum(axis=0);runs=np.zeros(100,int);longest=np.zeros(100,int)
 for row in available:runs=np.where(row,0,runs+step);longest=np.maximum(longest,runs)
 return dict(samples=len(p),mean_availability=float(available.mean()),minimum_user_availability=float(count.min()/len(p)),maximum_user_outage_s=int(longest.max()),mean_expected_exchange=float(p.mean()),per_user_availability=(count/len(p)).tolist(),per_user_maximum_outage_s=longest.tolist(),regions=[dict(name=model.meta['regions'][r]['name'],users=len(ids),mean_availability=float(available[:,ids].mean()),minimum_user_availability=float((count[ids]/len(p)).min()),maximum_user_outage_s=int(longest[ids].max()),mean_expected_exchange=float(p[:,ids].mean()))for r,ids in enumerate(model.groups)])

def score_key(v):
 # Prioritize long interruption repair, then the weakest-user availability.
 return (v[1],-v[0],-v[2],-float(np.dot(v[8:13],[.30,.25,.15,.20,.10])))

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--baseline-design',type=Path,default=ROOT/'data/orbit-design.json');ap.add_argument('--output-prefix',required=True,type=Path);ap.add_argument('--grid-deg',type=int,default=20);ap.add_argument('--existing-planes-only',action='store_true',help='Keep every added satellite on an existing parent orbital plane; search mean anomaly only');ap.add_argument('--initial-gap-target-s',type=int,default=5400);ap.add_argument('--comparison-report',type=Path);ap.add_argument('--comparison-design-id');ap.add_argument('--skip-next-day',action='store_true');args=ap.parse_args()
 complete_key=lambda v:(max(0,v[13]-args.initial_gap_target_s),)+score_key(v)
 begin=time.time();model=Model();design=json.loads(args.baseline_design.read_text());rows=orbit_rows(model,design)
 if design.get('additional_satellites'):raise ValueError('The baseline must contain exactly the original ten satellites')
 if 360%args.grid_deg:raise ValueError('Grid must divide 360 degrees')
 if args.existing_planes_only:
  newrows=[dict(row,MEAN_ANOMALY=str(m),_parent_index=parent)for parent,row in enumerate(rows)for m in range(0,360,args.grid_deg)]
  entries=[(float(row['RA_OF_ASC_NODE']),float(row['MEAN_ANOMALY']),float(row['INCLINATION']))for row in newrows]
 else:
  entries=[(float(r),float(m),26.0)for r in range(0,360,args.grid_deg)for m in range(0,360,args.grid_deg)]
  newrows=[dict(model.rows[0],RA_OF_ASC_NODE=str(r),MEAN_ANOMALY=str(m),INCLINATION=str(i))for r,m,i in entries]
 with tempfile.TemporaryDirectory(prefix='falak-additional-')as tmp:
  oldAllocator=Allocator(tmp);extra=ExtraAllocator(tmp)
  baseXYZ,baseLinks=trajectories(model,rows,60);base=oldAllocator.score(baseLinks,np.arange(10),details=True)[2][0]
  print('Building',len(newrows),'candidate trajectories',flush=True)
  xyz,links=trajectories(model,newrows,60);safe,pair=separation_masks(xyz,baseXYZ)
  chosen=[];trace=[];proposals=0
  for slot in range(5):
   candidates=[chosen+[i]for i in range(len(entries))if safe[i]and i not in chosen and all(pair[i,j]for j in chosen)]
   scores,_=extra.evaluate(links,base,candidates,safe,pair);proposals+=len(candidates)
   valid=[i for i,v in enumerate(scores)if v[0]>=0]
   if not valid:raise ValueError('No separated candidate left')
   best=min(valid,key=lambda i:score_key(scores[i]));chosen=candidates[best]
   trace.append(dict(slot=slot+1,indices=chosen.copy(),angles=[entries[i]for i in chosen],score=scores[best].tolist(),tested=len(candidates)))
   print('Selected',slot+1,entries[chosen[-1]],'gap',scores[best,1],'availability',scores[best,2],flush=True)
  # Refine complete five-spacecraft design on the same deterministic catalog.
  for sweep in range(2):
   changed=False
   for slot in range(5):
    others=chosen[:slot]+chosen[slot+1:]
    candidates=[chosen[:slot]+[i]+chosen[slot+1:]for i in range(len(entries))if safe[i]and i not in others and all(pair[i,j]for j in others)]
    scores,_=extra.evaluate(links,base,candidates,safe,pair);proposals+=len(candidates)
    best=min(range(len(candidates)),key=lambda i:complete_key(scores[i]));new=candidates[best]
    if new!=chosen:changed=True;chosen=new;print('Coordinate',sweep,slot,score_key(scores[best]),flush=True)
   if not changed:break
  selected=[newrows[i]for i in chosen]
  # Local angular/inclination refinement remains a finite deterministic search.
  # Assess a complete design for every replacement, retaining the incumbent.
  refinement=[];fineCandidates=[selected.copy()]
  for sweep in range(2):
   changed=False
   for slot in range(5):
    current=selected[slot];r0=float(current['RA_OF_ASC_NODE']);m0=float(current['MEAN_ANOMALY']);i0=float(current['INCLINATION'])
    if args.existing_planes_only:
     options=[dict(current,MEAN_ANOMALY=str((m0+dm)%360))for dm in [-10,-5,0,5,10]]
    else:
     options=[dict(current,RA_OF_ASC_NODE=str((r0+dr)%360),MEAN_ANOMALY=str((m0+dm)%360),INCLINATION=str(inc))for dr in [-10,0,10]for dm in [-10,0,10]for inc in sorted(set([22.,24.,26.,28.,30.,i0]))]
    catalog=selected+options;lx,ll=trajectories(model,catalog,60);ls,lp=separation_masks(lx,baseXYZ)
    candidates=[list(range(5))]+[list(range(slot))+[5+j]+list(range(slot+1,5))for j in range(len(options))if ls[5+j]and all(lp[5+j,k]for k in range(5)if k!=slot)]
    scores,_=extra.evaluate(ll,base,candidates,ls,lp);proposals+=len(candidates)
    valid=[i for i,v in enumerate(scores)if v[0]>=0]
    best=min(valid,key=lambda i:complete_key(scores[i]));winner=candidates[best][slot]
    if winner!=slot:
     selected[slot]=catalog[winner];changed=True
     fineCandidates.append(selected.copy())
     refinement.append(dict(sweep=sweep,slot=slot,raan_deg=float(selected[slot]['RA_OF_ASC_NODE']),mean_anomaly_deg=float(selected[slot]['MEAN_ANOMALY']),inclination_deg=float(selected[slot]['INCLINATION']),score=scores[best].tolist()))
     print('Local',sweep,slot,refinement[-1],flush=True)
   if not changed:break
  # Fine checks use original 10-second transforms, never coarse time shifts.
  fineBaseXYZ,fineBaseLinks=trajectories(model,rows,10);fineBase=oldAllocator.score(fineBaseLinks,np.arange(10),details=True)[2][0]
  rejectedFineCandidates=0
  for selected in reversed(fineCandidates):
   fineXYZ,fineLinks=trajectories(model,selected,10);fineSafe,finePair=separation_masks(fineXYZ,fineBaseXYZ)
   fineScore,fineP=extra.evaluate(fineLinks,fineBase,np.arange(5),fineSafe,finePair,True)
   if fineScore[0,0]>=0:break
   rejectedFineCandidates+=1
  else:raise ValueError('All checked coarse designs fail the fine separation guard')
  adopted=fineP[0]
  if not np.all(adopted+1e-12>=fineBase):raise AssertionError('An added satellite reduced existing service')
  before=summarize(fineBase,model,10);after=summarize(adopted,model,10)
  validation=None
  if not args.skip_next_day:
   bx,bl=trajectories(model,rows,10,1);bp=oldAllocator.score(bl,np.arange(10),details=True)[2][0]
   nx,nl=trajectories(model,selected,10,1);ns,npair=separation_masks(nx,bx)
   # Report following-day separation even if it falls below the study guard.
   _,npbest=extra.evaluate(nl,bp,np.arange(5),np.ones(5,np.uint8),np.ones((5,5),np.uint8),True)
   validation=dict(day=1,start_s=86400,end_exclusive_s=172800,step_s=10,baseline=summarize(bp,model,10),adopted=summarize(npbest[0],model,10),minimum_separation=separation(np.concatenate([bx,nx]),10),all_user_time_packet_probabilities_non_decreasing=bool(np.all(npbest[0]+1e-12>=bp)))
  sourceOmm=json.loads((ROOT/'data/probability/omm.json').read_text());additional=[]
  for s,(row,(name,arabic,color))in enumerate(zip(selected,NAMES)):
   parent=row.get('_parent_index')
   omm=dict(sourceOmm[parent if parent is not None else 0],OBJECT_NAME='SYNTHETIC '+name,NORAD_CAT_ID=1001+s,RA_OF_ASC_NODE=float(row['RA_OF_ASC_NODE']),MEAN_ANOMALY=float(row['MEAN_ANOMALY']),INCLINATION=float(row['INCLINATION']))
   item=dict(id=1001+s,name=name,arabic=arabic,color=color,omm=omm)
   if parent is not None:
    item.update(parent_satellite_index=parent,parent_satellite_id=model.meta['satellites'][parent]['id'],parent_satellite_name=model.meta['satellites'][parent]['name'])
    for key in ['RA_OF_ASC_NODE','INCLINATION','ARG_OF_PERICENTER','MEAN_MOTION','ECCENTRICITY','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT']:
     if float(omm[key])!=float(rows[parent][key]):raise AssertionError('Added spacecraft leaves its existing parent orbital elements')
   additional.append(item)
  times=np.array([0,6000,43200,86400]);jd=2440587.5+model.epoch.timestamp()/86400+times/86400;rotation=model.rotations[times//10]
  fixtures=[]
  for s,row in enumerate(rows+selected):
   positions=model.propagate(row,float(row['MEAN_ANOMALY']),jd,rotation)
   fixtures.extend(dict(time_s=int(t),satellite_index=s,position_ecef_km=p.tolist())for t,p in zip(times,positions))
  output=dict(schema=1,baseline_design_id=design['id'],source_omm_sha256=model.source_hash,baseline_probability_sha256=model.manifest['sha256'],users_sha256=model.users_hash,settings=SETTINGS,additional_satellites=additional,crosscheck_samples=fixtures)
  if args.existing_planes_only:output['additional_orbit_policy']='existing-planes-only'
  report=dict(schema=1,method=('Deterministic existing-parent-plane and mean-anomaly search with exact extra-beam allocation'if args.existing_planes_only else 'Deterministic finite RAAN/phase grid and coordinate refinement with exact extra-beam allocation'),existing_planes_only=args.existing_planes_only,parent_satellite_indices=[row.get('_parent_index')for row in selected],concepts=['Bernoulli availability indicator','Expected value','Joint user-time availability'],baseline_design_id=design['id'],source_omm_sha256=model.source_hash,users_sha256=model.users_hash,settings=SETTINGS,grid_deg=args.grid_deg,initial_3h_gap_target_s=args.initial_gap_target_s,rejected_fine_candidates=rejectedFineCandidates,initial_inclination_deg=None if args.existing_planes_only else 26,local_inclination_grid_deg=[]if args.existing_planes_only else [22,24,26,28,30],local_refinement=refinement,coarse_step_s=60,fine_step_s=10,duration_s=86400,tested_proposals=proposals,selection_trace=trace,selected_angles=[[float(row[k])for k in ['RA_OF_ASC_NODE','MEAN_ANOMALY','INCLINATION']]for row in selected],baseline=before,adopted=after,first_3h=dict(baseline=summarize(fineBase[:1080],model,10),adopted=summarize(adopted[:1080],model,10)),replay_100min=dict(baseline=summarize(fineBase[:600],model,10),adopted=summarize(adopted[:600],model,10)),minimum_separation=separation(np.concatenate([fineBaseXYZ,fineXYZ]),10),all_user_time_packet_probabilities_non_decreasing=True,validation_next_day=validation,elapsed_s=time.time()-begin,limitations=['Synthetic design inputs; not real spacecraft ephemerides or assigned NORAD catalog identifiers.','Best tested finite-grid design, not a global optimum.','Stored samples bound observed intervals; acquisition/switching delay, interference and finite traffic capacity are not modeled.','Minimum separation is sampled, not a collision-avoidance certification.','Added beams preserve existing allocation rather than reallocating the original ten spacecraft.'])
  report['initial_3h_gap_target_met']=report['first_3h']['adopted']['maximum_user_outage_s']<=args.initial_gap_target_s
  if args.existing_planes_only:
   report['preserved_orbital_elements']=['RA_OF_ASC_NODE','INCLINATION','ARG_OF_PERICENTER','MEAN_MOTION','ECCENTRICITY','EPOCH','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT']
   report['existing_plane_assignment']=[dict(name=s['name'],parent_satellite_index=s['parent_satellite_index'],parent_satellite_id=s['parent_satellite_id'],parent_satellite_name=s['parent_satellite_name'])for s in additional]
  if args.comparison_report:
   other=json.loads(args.comparison_report.read_text())
   keys=['mean_availability','minimum_user_availability','maximum_user_outage_s','mean_expected_exchange']
   compact=lambda value:{key:value[key]for key in keys}
   report['alternative_design_comparison']=dict(method='Previous fifteen-satellite release with added orbital planes'if args.existing_planes_only else 'Unconstrained whole-day gap-first local search',design_id=args.comparison_design_id,selected_angles=other['selected_angles'],full_24h=compact(other['adopted']),first_3h=compact(other['first_3h']['adopted']),replay_100min=compact(other['replay_100min']['adopted'])if other.get('replay_100min')else None,next_day=compact(other['validation_next_day']['adopted'])if other.get('validation_next_day')else None,adoption_reason='The user requires the five additions to occupy existing orbital planes. Only the added mean anomalies are adjustable; this constraint can worsen whole-day gaps versus the superseded design with new planes. No superiority over the previous fifteen-satellite release is claimed.'if args.existing_planes_only else 'The balanced search also improves the initial replay and first three hours. Both finite searches improve all user-time probabilities over the same frozen ten-satellite baseline; neither is a global optimum.')
  args.output_prefix.parent.mkdir(parents=True,exist_ok=True)
  Path(str(args.output_prefix)+'.design.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
  Path(str(args.output_prefix)+'.report.json').write_text(json.dumps(report,indent=2)+'\n')
  print(json.dumps(dict(baseline=before['mean_availability'],adopted=after['mean_availability'],gap_before=before['maximum_user_outage_s'],gap_after=after['maximum_user_outage_s'],elapsed_s=time.time()-begin)),flush=True)
if __name__=='__main__':main()
