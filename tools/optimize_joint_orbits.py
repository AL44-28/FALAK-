"""Deterministic RAAN/phase search with cumulative Bernoulli-availability weights.

This is a design experiment, not a deployment command. It preserves the input
mean motion, eccentricity, inclination, RF parameters and all user positions.
Uniform angle grids are enumerated, never randomly sampled. SGP4 is re-run for
finalists. A greedy weighted allocation is only a screening surrogate; final
adoption requires the JavaScript allocation-policy audit at 10-second cadence.

Requires NumPy, sgp4, Skyfield, and a C++17/OpenMP compiler (g++).
A missing catalog is generated automatically using physical SGP4 propagation.
The 36 x 36 grid plus exact baseline angles consumes about 1.5 GB of disk and
can take several minutes on the first run; later runs reuse its validated,
input-fingerprinted cache. --cache-dir controls its location. No cache is a
prerequisite. Mixed inclinations are refined separately after this coarse scan.

Run: PYTHONPATH=../model-deps OMP_NUM_THREADS=4 python tools/optimize_joint_orbits.py
Reproduce the adopted design's coarse seed: add --group-search --sweeps 3
--baseline ORIGINAL_DESIGN.json --finalists 6. This enumerates grouped angle
updates, not random samples; it does not adopt or publish any candidate.
"""
from __future__ import annotations
import argparse,ctypes,hashlib,json,subprocess,tempfile,time
from pathlib import Path
import numpy as np
from optimize_phases import Model,ROOT,SETTINGS,minimum_separation

CPP=r'''
#include <algorithm>
#include <cstdint>
#include <cmath>
extern "C" void score(int D,int T,int policy,const int* ids,const double* p,const double* xyz,double* out){
 const int bounds[6]={0,30,55,70,90,100};
 #pragma omp parallel for schedule(dynamic)
 for(int d=0;d<D;d++){
  double* o=out+d*12;bool safe=true;
  for(int a=0;a<10&&safe;a++)for(int b=a+1;b<10&&safe;b++){
   const double* pa=xyz+int64_t(ids[d*10+a])*T*3;const double* pb=xyz+int64_t(ids[d*10+b])*T*3;
   for(int t=0;t<T;t++){double ds=0;for(int k=0;k<3;k++){double v=pa[t*3+k]-pb[t*3+k];ds+=v*v;}if(ds<250000){safe=false;break;}}
  }
  if(!safe){o[0]=-1;continue;}
  double count[100]={},run[100]={},longest[100]={},runFirst[100]={},longestFirst[100]={},runGap[30]={},longestGap[30]={};
  for(int t=0;t<T;t++){
   const double* ps[10];double best[100]={},w[100];bool used[10]={};
   for(int u=0;u<100;u++)w[u]=1/(1+count[u]);
   if(policy==2){const double quota[5]={.07696759259259259/30,.09777777777777778/25,.030362654320987656/15,.07055555555555555/20,.05583333333333333/10};for(int r=0;r<5;r++)for(int u=bounds[r];u<bounds[r+1];u++)w[u]*=quota[r]/quota[4];}
   for(int s=0;s<10;s++)ps[s]=p+(int64_t(ids[d*10+s])*T+t)*100;
   for(int pass=0;pass<10;pass++){
    int ws=-1,wr=-1,bn=0;double bw=0,bp=0;
    for(int s=0;s<10;s++)if(!used[s])for(int r=0;r<5;r++){
     double weight=0,pr=0;int n=0;for(int u=bounds[r];u<bounds[r+1];u++){if(ps[s][u]>0&&best[u]==0){weight+=w[u];n++;}pr+=std::max(0.0,ps[s][u]-best[u]);}
     if(policy==0){weight=pr;n=0;}
     if(weight>bw+1e-12||(std::abs(weight-bw)<=1e-12&&(n>bn||(n==bn&&pr>bp+1e-12)))){ws=s;wr=r;bw=weight;bn=n;bp=pr;}
    }
    if(ws<0)break;used[ws]=true;for(int u=bounds[wr];u<bounds[wr+1];u++)best[u]=std::max(best[u],ps[ws][u]);
   }
   for(int u=0;u<100;u++){if(t<T/8){runFirst[u]=best[u]>0?0:runFirst[u]+1;longestFirst[u]=std::max(longestFirst[u],runFirst[u]);}if(u<30&&double(t)*86400/T>=2370&&double(t)*86400/T<3990){runGap[u]=best[u]>0?0:runGap[u]+1;longestGap[u]=std::max(longestGap[u],runGap[u]);}o[8]+=best[u]/(100*T);if(best[u]>0){count[u]++;run[u]=0;}else run[u]++;longest[u]=std::max(longest[u],run[u]);}
  }
  o[9]=*std::max_element(longestFirst,longestFirst+100)/T;o[10]=*std::max_element(longestGap,longestGap+30)/T;o[11]=*std::max_element(longestFirst,longestFirst+30)/T;
  o[0]=*std::min_element(count,count+100)/T;o[1]=*std::max_element(longest,longest+100)/T;o[2]=0;
  for(int u=0;u<100;u++)o[2]+=count[u]/(100*T);
  for(int r=0;r<5;r++){o[3+r]=0;for(int u=bounds[r];u<bounds[r+1];u++)o[3+r]+=count[u]/((bounds[r+1]-bounds[r])*T);}
 }
}
'''
class Evaluator:
 def __init__(self,tmp):
  cpp=Path(tmp)/'joint.cpp';so=Path(tmp)/'joint.so';cpp.write_text(CPP)
  subprocess.run(['g++','-O3','-std=c++17','-shared','-fPIC','-fopenmp',str(cpp),'-o',str(so)],check=True)
  self.lib=ctypes.CDLL(str(so));self.lib.score.argtypes=[ctypes.c_int,ctypes.c_int,ctypes.c_int]+[ctypes.c_void_p]*4
 def score(self,p,xyz,ids,policy=1):
  p=np.ascontiguousarray(p);xyz=np.ascontiguousarray(xyz);ids=np.ascontiguousarray(ids,dtype=np.int32).reshape(-1,10);out=np.zeros((len(ids),12))
  self.lib.score(len(ids),p.shape[1],policy,ids.ctypes.data,p.ctypes.data,xyz.ctypes.data,out.ctypes.data);return out

def catalog_inputs(model, active):
 """The original deterministic grid, plus exact non-grid baseline angles."""
 raans=active.get('raan_deg',model.raans.tolist());phases=active['mean_anomaly_deg']
 inclinations=active.get('inclination_deg',[float(row['INCLINATION'])for row in model.rows])
 if len(set(inclinations))!=1:
  raise ValueError('Coarse catalog requires a common inclination; use --baseline with the original uniform-inclination design. Use refine_orbit_angles.py for mixed-inclination finalists.')
 fixed=['EPOCH','MEAN_MOTION','ECCENTRICITY','ARG_OF_PERICENTER','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT']
 for field in fixed:
  if len({row[field]for row in model.rows})!=1:
   raise ValueError('Shared coarse catalog requires identical source '+field+' for all satellites')
 prototype=dict(model.rows[0],INCLINATION=str(inclinations[0]))
 entries=[(float(r),float(m))for r in range(0,360,10)for m in range(0,360,10)]
 for pair in zip(map(float,raans),map(float,phases)):
  if pair not in entries:entries.append(pair)
 metadata={'schema':1,'source_omm_sha256':model.source_hash,'users_sha256':model.users_hash,'probability_states_sha256':model.manifest['sha256'],'settings':SETTINGS,'radio':model.radio,'inclination_deg':inclinations[0],'duration_s':86400,'step_s':60,'entries':[list(x)for x in entries]}
 return prototype,entries,metadata


def ensure_catalog(model,prototype,entries,metadata,cache):
 """Build a missing/stale catalog; mark complete only after both arrays flush."""
 cache=Path(cache);marker=cache/'metadata.json'
 if marker.exists():
  try:
   if json.loads(marker.read_text())==metadata:
    xyz=np.load(cache/'positions.npy',mmap_mode='r');links=np.load(cache/'links.npy',mmap_mode='r')
    if xyz.shape==(len(entries),1440,3)and links.shape==(len(entries),1440,100)and xyz.dtype==np.float64 and links.dtype==np.float64:
     print('Reusing SGP4 catalog',cache,flush=True);return xyz,links
  except (OSError,ValueError,KeyError):pass
 cache.mkdir(parents=True,exist_ok=True);marker.unlink(missing_ok=True)
 xyz=np.lib.format.open_memmap(cache/'positions.npy',mode='w+',dtype=np.float64,shape=(len(entries),1440,3))
 links=np.lib.format.open_memmap(cache/'links.npy',mode='w+',dtype=np.float64,shape=(len(entries),1440,100))
 _,jd,rotation=model.times_rotation(60)
 print('Building SGP4 catalog:',len(entries),'trajectories;',round((xyz.nbytes+links.nbytes)/1e9,2),'GB;',cache,flush=True)
 for i,(raan,phase)in enumerate(entries):
  trajectory=model.propagate(dict(prototype,RA_OF_ASC_NODE=str(raan)),phase,jd,rotation)
  xyz[i]=trajectory;links[i]=model.links(trajectory)
  if (i+1)%100==0 or i+1==len(entries):print('Catalog',i+1,'/',len(entries),flush=True)
 xyz.flush();links.flush();del xyz,links
 (cache/'complete.json').write_text(json.dumps(entries)+'\n')
 pending=cache/'metadata.pending.json';pending.write_text(json.dumps(metadata,sort_keys=True,indent=2)+'\n');pending.replace(marker)
 return np.load(cache/'positions.npy',mmap_mode='r'),np.load(cache/'links.npy',mmap_mode='r')


def group_search(args,model,active,entries,lookup,xyz,p,base):
 """Replay the coupled-RAAN-group search that supplied the final fine seed."""
 began=time.time();rr=active.get('raan_deg',model.raans.tolist());groups=[[i for i,r in enumerate(rr)if r==raan]for raan in sorted(set(rr))]
 with tempfile.TemporaryDirectory(prefix='falak-group-')as tmp:
  ev=Evaluator(tmp);original=ev.score(p,xyz,base,0)[0];floors=original[3:8]
  def key(v):return(round(float(np.maximum(0,floors-v[3:8]).sum()+max(0,original[2]-v[2])+max(0,original[8]-v[8])),10),v[1],-v[0],-v[2])
  pool=[tuple(base)];records=[];counts=[]
  for sweep in range(args.sweeps):
   proposals=set(pool)
   for row in pool:
    for group in groups:
     for dr in range(0,360,10):
      for dm in range(0,360,10):
       q=list(row)
       for satellite in group:
        r,m=entries[row[satellite]];q[satellite]=lookup[(float((round(r/10)*10+dr)%360),float((round(m/10)*10+dm)%360))]
       proposals.add(tuple(q))
   ids=np.array(sorted(proposals),np.int32);scores=ev.score(p,xyz,ids,0);indices=sorted(np.where(scores[:,0]>=0)[0],key=lambda i:key(scores[i]));pool=[tuple(ids[i])for i in indices[:3]];counts.append(len(ids))
   for i in indices[:4]:records.append((key(scores[i]),tuple(ids[i]),scores[i].tolist()))
   print('Group sweep',sweep+1,'tested',len(ids),'best',key(scores[indices[0]]),scores[indices[0]].tolist(),flush=True)
  seen=set();out=[];_,jd,rotation=model.times_rotation(10)
  inclinations=active.get('inclination_deg',[float(row['INCLINATION'])for row in model.rows])
  for metric,row,coarse in sorted(records):
   if row in seen:continue
   seen.add(row);raans=[entries[x][0]for x in row];phases=[entries[x][1]for x in row]
   positions=np.array([model.propagate(dict(model.rows[s],RA_OF_ASC_NODE=str(raans[s]),INCLINATION=str(inclinations[s])),phases[s],jd,rotation)for s in range(10)])
   links=np.array([model.links(x)for x in positions]);fine=ev.score(links,positions,np.arange(10),0)[0]
   out.append({'raan_deg':raans,'mean_anomaly_deg':phases,'inclination_deg':inclinations,'coarse':coarse,'fine':fine.tolist(),'separation':minimum_separation(positions,10)})
   if len(out)==args.finalists:break
  report={'method':'Deterministic coupled original-plane RAAN and phase enumeration','original':original.tolist(),'candidate':out,'groups':groups,'catalog_entries':len(entries),'grid_deg':list(range(0,360,10)),'coarse_step_s':60,'fine_step_s':10,'duration_s':86400,'sweep_proposal_counts':counts,'tested_proposals_including_repeat_sweeps':sum(counts),'source_omm_sha256':model.source_hash,'users_sha256':model.users_hash,'baseline_design_id':active.get('id'),'elapsed_s':time.time()-began,'limitations':['Coarse guard success requires independent finer-cadence validation.','No random or Monte Carlo design search.','No deployment or source-data mutation.']}
  Path(args.output).write_text(json.dumps(report,indent=2)+'\n');print('Saved',args.output,flush=True)


def protected_search(args,model,active,entries,lookup,xyz,p,base):
 """Coordinate search preserving each original regional availability estimate."""
 began=time.time();policy=args.policy
 with tempfile.TemporaryDirectory(prefix='falak-protected-')as tmp:
  ev=Evaluator(tmp);original=ev.score(p,xyz,base,0)[0];floors=original[3:8]+args.margin
  print('Original coarse score',original.tolist(),'regional margin',args.margin,flush=True)
  def key(v):
   violation=np.maximum(0,floors-v[3:8]).sum()+max(0,original[2]+args.margin-v[2])+max(0,original[8]-v[8])
   return(round(float(violation),10),v[1],-v[0],-v[2])
  pool={tuple(base)}
  if args.seed_file:
   previous=json.loads(Path(args.seed_file).read_text())
   for c in previous.get('candidate',previous.get('candidates',[]))[:3]:
    pairs=list(zip(c['raan_deg'],c['mean_anomaly_deg']))
    if all(tuple(x)in lookup for x in pairs):pool.add(tuple(lookup[tuple(x)]for x in pairs))
  records=[];tested=0
  for sweep in range(args.sweeps):
   trials=set(pool)
   for row in sorted(pool):
    for satellite in range(10):
     for entry in range(len(entries)):
      q=list(row);q[satellite]=entry;trials.add(tuple(q))
   keys=np.array(sorted(trials),np.int32);scores=ev.score(p,xyz,keys,policy);tested+=len(keys)
   idx=sorted(np.where(scores[:,0]>=0)[0],key=lambda i:key(scores[i]));pool={tuple(keys[i])for i in idx[:2]}
   for i in idx[:4]:records.append((key(scores[i]),tuple(keys[i]),scores[i].tolist()))
   print('Protected sweep',sweep+1,'tested',len(keys),'best',key(scores[idx[0]]),scores[idx[0]].tolist(),'elapsed',time.time()-began,flush=True)
  selected=[];seen=set()
  for metric,row,score in sorted(records):
   if row not in seen:seen.add(row);selected.append((row,score))
   if len(selected)>=args.finalists:break
  fine=[];_,jd,rot=model.times_rotation(10)
  for row,score in [(tuple(base),original.tolist())]+selected:
   raans=[entries[x][0]for x in row];phases=[entries[x][1]for x in row]
   pos=np.array([model.propagate(dict(model.rows[s],RA_OF_ASC_NODE=str(raans[s]),INCLINATION=str(active.get('inclination_deg',[float(r['INCLINATION'])for r in model.rows])[s])),phases[s],jd,rot)for s in range(10)])
   links=np.array([model.links(x)for x in pos]);value=ev.score(links,pos,np.arange(10),policy)[0]
   record={'raan_deg':raans,'mean_anomaly_deg':phases,'policy':policy,'coarse':score,'fine':value.tolist(),'separation':minimum_separation(pos,10)};fine.append(record)
   print('Fine finalist',len(fine)-1,value.tolist(),flush=True)
  report={'method':'Deterministic coordinate enumeration with regional availability floors','policy':policy,'source_omm_sha256':model.source_hash,'source_users_sha256':model.users_hash,'baseline_design_id':active['id'],'settings':SETTINGS,'sample_interval':'[0,86400)','coarse_step_s':60,'fine_step_s':10,'baseline_region_floors':floors.tolist(),'tested_coordinate_proposals':tested,'candidate':fine,'elapsed_s':time.time()-began,'limitations':['Allocation screening is greedy; exact JavaScript policy audit is required.','Coarse feasibility is not final acceptance: every regional floor must pass on the fine audit.','No random sampling or Monte Carlo design search.','No source dataset or active design was changed.','Minimum separation uses stored samples and is not collision certification.']}
  Path(args.output).write_text(json.dumps(report,indent=2)+'\n');print('Saved',args.output,flush=True)

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',default='/tmp/falak-joint-orbit-candidates.json');ap.add_argument('--finalists',type=int,default=8);ap.add_argument('--protected',action='store_true');ap.add_argument('--policy',type=int,choices=[0,1,2],default=2);ap.add_argument('--margin',type=float,default=0.0);ap.add_argument('--sweeps',type=int,default=4);ap.add_argument('--seed-file');ap.add_argument('--baseline',default=str(ROOT/'data/orbit-design.json'));ap.add_argument('--cache-dir');ap.add_argument('--catalog-only',action='store_true');ap.add_argument('--group-search',action='store_true');args=ap.parse_args()
 began=time.time();model=Model();active=json.loads(Path(args.baseline).read_text());raans=active.get('raan_deg',model.raans.tolist());phases=active['mean_anomaly_deg']
 prototype,entries,metadata=catalog_inputs(model,active)
 fingerprint=hashlib.sha256(json.dumps(metadata,sort_keys=True).encode()).hexdigest()[:16]
 cache=Path(args.cache_dir)if args.cache_dir else Path(tempfile.gettempdir())/('falak-sgp4-catalog-'+fingerprint+'-60')
 xyz,p=ensure_catalog(model,prototype,entries,metadata,cache);lookup={x:i for i,x in enumerate(entries)}
 # Check the cached model against freshly propagated active sample trajectories.
 _,jd,rot=model.times_rotation(60)
 base=np.array([lookup[(float(r),float(m))]for r,m in zip(raans,phases)],np.int32)
 for s in [0,4,9]:
  q=model.propagate(dict(model.rows[s],RA_OF_ASC_NODE=str(raans[s]),INCLINATION=prototype['INCLINATION']),phases[s],jd,rot)
  assert np.max(np.linalg.norm(q-xyz[base[s]],axis=1))<.002
  assert np.allclose(model.links(q),p[base[s]],atol=1e-10,rtol=1e-10)
 if args.catalog_only:return
 if args.group_search:return group_search(args,model,active,entries,lookup,xyz,p,base)
 if args.protected:return protected_search(args,model,active,entries,lookup,xyz,p,base)
 candidates={tuple(base):'active baseline'}
 def add(rr,mm,name):
  rr=np.mod(np.round(np.array(rr)/10)*10,360);mm=np.mod(np.round(np.array(mm)/10)*10,360)
  ids=tuple(lookup[(float(r),float(m))]for r,m in zip(rr,mm));candidates.setdefault(ids,name)
 # Systematic finite families: no RNG, no Monte Carlo design search.
 for r0 in range(0,360,30):
  for m0 in range(0,360,30):
   for f in [0,1,2,3,4,5]:
    add([r0+36*s for s in range(10)],[m0+36*f*s for s in range(10)],'ten spaced planes')
   for f in [0,1,2,3,4]:
    add([r0+72*(s//2)for s in range(10)],[m0+180*(s%2)+36*f*(s//2)for s in range(10)],'five paired planes')
   for f in [0,1,2,3]:
    add([r0+90*(s//3)for s in range(10)],[m0+120*(s%3)+30*f*(s//3)for s in range(10)],'three triples and one')
 with tempfile.TemporaryDirectory(prefix='falak-joint-')as tmp:
  ev=Evaluator(tmp);keys=np.array(list(candidates),np.int32);scores=ev.score(p,xyz,keys)
  def order(scores):return sorted(np.where(scores[:,0]>=0)[0],key=lambda i:(-scores[i,0],scores[i,1],-scores[i,2]))
  idx=order(scores);print('Enumerated',len(keys),'safe',len(idx),'best',scores[idx[0]].tolist(),'elapsed',time.time()-began,flush=True)
  pool={tuple(keys[i]):candidates[tuple(keys[i])]for i in idx[:12]};pool[tuple(base)]='active baseline'
  # Coordinate refinement of the strongest seeds; change a physical angle,
  # then re-evaluate all stored times with the same unchanged RF model.
  for sweep in range(2):
   trials=dict(pool)
   for row in list(pool)[:4]:
    for s in range(10):
     r,m=entries[row[s]]
     for dr,dm in [(d,0)for d in [-30,-20,-10,10,20,30]]+[(0,d)for d in [-30,-20,-10,10,20,30]]:
      pair=((r+dr)%360,(m+dm)%360)
      if pair in lookup:
       q=list(row);q[s]=lookup[pair];trials[tuple(q)]='deterministic angle refinement'
   keys=np.array(list(trials),np.int32);scores=ev.score(p,xyz,keys);idx=order(scores)
   pool={tuple(keys[i]):trials[tuple(keys[i])]for i in idx[:12]}
   print('Refinement',sweep+1,'tested',len(keys),'best',scores[idx[0]].tolist(),'elapsed',time.time()-began,flush=True)
  records=[]
  chosen=[tuple(base)]+list(pool)[:args.finalists]
  for rank,row in enumerate(chosen):
   rr=[entries[x][0]for x in row];mm=[entries[x][1]for x in row]
   _,finejd,finerot=model.times_rotation(10)
   positions=np.array([model.propagate(dict(model.rows[s],RA_OF_ASC_NODE=str(rr[s]),INCLINATION=str(active.get('inclination_deg',[float(r['INCLINATION'])for r in model.rows])[s])),mm[s],finejd,finerot)for s in range(10)])
   links=np.array([model.links(x)for x in positions]);score=ev.score(links,positions,np.arange(10))[0]
   rec={'name':'active baseline'if rank==0 else pool[row],'raan_deg':rr,'mean_anomaly_deg':mm,'screening_policy':'cumulative inverse available-count weights; greedy marginal assignment','fine_score':{'minimum_user_availability':score[0],'maximum_user_outage_s':score[1]*86400,'mean_availability':score[2],'regional_mean_availability':score[3:8].tolist(),'expected_exchange':score[8]},'sampled_minimum_separation':minimum_separation(positions,10)}
   records.append(rec);print('Exact',rank,rec['fine_score'],flush=True)
  report={'method':'Deterministic angular-family enumeration and coordinate refinement','sampling':{'duration_s':86400,'step_s':10},'settings':SETTINGS,'baseline_design_id':active['id'],'source_omm_sha256':model.source_hash,'candidates':records,'elapsed_s':time.time()-began,'limitations':['Greedy weighted allocation is a screening surrogate; audit with actual allocation-policy.js before adoption.','No source OMM, RF parameters, user locations, mean motion or active design was rewritten.','No design reaches the requested 95% guarantee unless an independent exact audit verifies it.','Spacing is sampled; not a collision certification.']}
  Path(args.output).write_text(json.dumps(report,indent=2)+'\n');print('Saved',args.output,flush=True)
if __name__=='__main__':main()
