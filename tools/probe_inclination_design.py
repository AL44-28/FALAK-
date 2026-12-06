"""Deterministic inclination screening, preserving source OMM, RF and users.

Tests supplied RAAN/phase designs over the explicit inclination grid, 24 hours
at 60 seconds, then re-propagates finalists at 10 seconds. This is a temporary
design study. No active data or dashboard configuration is changed.
"""
from __future__ import annotations
import argparse,ctypes,json,subprocess,tempfile,time
from pathlib import Path
import numpy as np
from optimize_phases import Model,ROOT,SETTINGS,minimum_separation
# Screening-only allocator; same strict marginal-gain/tie ordering as phase tools.
CPP = r'''
#include <algorithm>
#include <cstdint>
#include <cmath>
extern "C" void score(int D,int T,int policy,const int* ids,const double* p,const double* xyz,double* out){
 const int bounds[6]={0,30,55,70,90,100};
 #pragma omp parallel for schedule(dynamic)
 for(int d=0;d<D;d++){
  double* o=out+d*14;bool safe=true;
  for(int a=0;a<10&&safe;a++)for(int b=a+1;b<10&&safe;b++){
   const double* pa=xyz+int64_t(ids[d*10+a])*T*3;const double* pb=xyz+int64_t(ids[d*10+b])*T*3;
   for(int t=0;t<T;t++){double ds=0;for(int k=0;k<3;k++){double v=pa[t*3+k]-pb[t*3+k];ds+=v*v;}if(ds<250000){safe=false;break;}}
  }
  if(!safe){o[0]=-1;continue;}
  double count[100]={},run[100]={},longest[100]={},expected[100]={};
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
   for(int u=0;u<100;u++){expected[u]+=best[u];if(best[u]>0){count[u]++;run[u]=0;}else run[u]++;longest[u]=std::max(longest[u],run[u]);}
  }
  o[0]=*std::min_element(count,count+100)/T;o[1]=*std::max_element(longest,longest+100)/T;o[2]=0;o[8]=0;
  for(int u=0;u<100;u++){o[2]+=count[u]/(100*T);o[8]+=expected[u]/(100*T);}
  for(int r=0;r<5;r++){o[3+r]=0;o[9+r]=0;for(int u=bounds[r];u<bounds[r+1];u++){o[3+r]+=count[u]/((bounds[r+1]-bounds[r])*T);o[9+r]+=expected[u]/((bounds[r+1]-bounds[r])*T);}}
 }
}
'''

class Evaluator:
 def __init__(self,directory):
  cpp=Path(directory)/'inclination.cpp';lib=Path(directory)/'inclination.so';cpp.write_text(CPP)
  subprocess.run(['g++','-O3','-std=c++17','-shared','-fPIC','-fopenmp',str(cpp),'-o',str(lib)],check=True)
  self.lib=ctypes.CDLL(str(lib));self.lib.score.argtypes=[ctypes.c_int,ctypes.c_int,ctypes.c_int]+[ctypes.c_void_p]*4
 def score(self,p,xyz,policy,ids=None):
  p=np.ascontiguousarray(p);xyz=np.ascontiguousarray(xyz);ids=np.arange(10,dtype=np.int32)if ids is None else np.ascontiguousarray(ids,dtype=np.int32);out=np.zeros((1,14))
  self.lib.score(1,p.shape[1],policy,ids.ctypes.data,p.ctypes.data,xyz.ctypes.data,out.ctypes.data)
  v=out[0]
  return dict(sampled_separation_guard_passed=bool(v[0]>=0),minimum_user_availability=float(v[0]),maximum_user_gap_s=float(v[1]*86400),mean_availability=float(v[2]),regional_mean_availability=v[3:8].tolist(),mean_expected_exchange=float(v[8]),regional_mean_expected_exchange=v[9:14].tolist())

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);ap.add_argument('--baseline-audit',required=True,type=Path);ap.add_argument('--protected-designs',required=True,type=Path);ap.add_argument('--joint-designs',required=True,type=Path);ap.add_argument('--finalists',type=int,default=8);args=ap.parse_args()
 begin=time.time();model=Model();active=json.loads((ROOT/'data/orbit-design.json').read_text());old=json.loads(args.baseline_audit.read_text())['baseline']
 assert all(abs(float(r['MEAN_MOTION'])-14.8)<1e-8 for r in model.rows)
 floors=np.array([r['mean_availability']for r in old['regions']]);expected_floor=old['mean_expected_exchange'];maxgap=old['maximum_observed_gap_s']
 designs=[dict(name='active',raan_deg=active.get('raan_deg',model.raans.tolist()),mean_anomaly_deg=active['mean_anomaly_deg'])]
 protected=json.loads(args.protected_designs.read_text())['candidate']
 designs.extend(dict(name=f'protected-{i}',raan_deg=r['raan_deg'],mean_anomaly_deg=r['mean_anomaly_deg']) for i,r in enumerate(protected[1:3],1))
 joint=json.loads(args.joint_designs.read_text())['candidates']
 designs.extend(dict(name=f'joint-{i}',raan_deg=r['raan_deg'],mean_anomaly_deg=r['mean_anomaly_deg'])for i,r in enumerate(joint[1:4],1))
 def propagate(design,inclination,step):
  _,jd,rot=model.times_rotation(step)
  xyz=np.array([model.propagate(dict(model.rows[s],INCLINATION=str(inclination),RA_OF_ASC_NODE=str(design['raan_deg'][s])),design['mean_anomaly_deg'][s],jd,rot)for s in range(10)])
  return xyz,np.array([model.links(p)for p in xyz])
 def decorate(rec):
  v=rec['metrics'];rec['regional_slack']=float(np.min(np.array(v['regional_mean_availability'])-floors));rec['packet_slack']=v['mean_expected_exchange']-expected_floor
  rec['passes_guards']=bool(v['sampled_separation_guard_passed'] and rec['regional_slack']>=-1e-12 and rec['packet_slack']>=-1e-12 and v['maximum_user_gap_s']<maxgap)
  return rec
 coarse=[];fine=[]
 with tempfile.TemporaryDirectory(prefix='falak-inclination-')as temp:
  evaluator=Evaluator(temp)
  for design in designs:
   for inclination in [22,23,24,25,26,28]:
    xyz,links=propagate(design,inclination,60)
    for policy in [0,1,2]:
     rec=decorate(dict(**design,inclination_deg=[inclination]*10,policy=policy,step_s=60,metrics=evaluator.score(links,xyz,policy)))
     coarse.append(rec)
    print(design['name'],inclination,'best-slack',round(max(r['regional_slack']for r in coarse[-3:]),6),'best-mean',round(max(r['metrics']['mean_availability']for r in coarse[-3:]),6),'elapsed',round(time.time()-begin,1),flush=True)
  ranked=sorted(coarse,key=lambda r:(not r['passes_guards'],-r['regional_slack'],r['metrics']['maximum_user_gap_s'],-r['packet_slack']))
  picked=ranked[:args.finalists]
  # Include the best long-gap candidate with all-region near-protection if any.
  eligible=[r for r in coarse if r['regional_slack']>=-.002 and r['packet_slack']>=0 and r['metrics']['sampled_separation_guard_passed']]
  if eligible:
   best=min(eligible,key=lambda r:r['metrics']['maximum_user_gap_s'])
   if best not in picked:picked.append(best)
  for rec in picked:
   xyz,links=propagate(rec,rec['inclination_deg'][0],10)
   value=decorate(dict(**{k:rec[k]for k in ['name','raan_deg','mean_anomaly_deg','inclination_deg','policy']},step_s=10,metrics=evaluator.score(links,xyz,rec['policy']),sampled_minimum_separation=minimum_separation(xyz,10)))
   fine.append(value);print('FINE',value['name'],value['inclination_deg'][0],value['policy'],value['passes_guards'],value['metrics'],flush=True)
 report=dict(method='Explicit finite inclination enumeration with fixed RAAN/phase candidates; no RNG or Monte Carlo search',duration_s=86400,screening_step_s=60,validation_step_s=10,baseline=old,settings=SETTINGS,coarse=coarse,fine=fine,elapsed_s=time.time()-begin,source_omm_sha256=model.source_hash,users_sha256=model.users_hash,limitations=['Greedy quota allocation is a screening surrogate; final candidate needs exact JavaScript policy audit.','Availability remains empirical and no 95% claim is made.','All RF parameters, users, mean motion and eccentricity stay fixed; input OMM is never rewritten.','Pair separation is sampled, not collision certification.'])
 report['baseline'].pop('per_user',None)
 Path(args.output).write_text(json.dumps(report,indent=2)+'\n');print('Saved',args.output,flush=True)
if __name__=='__main__':main()
