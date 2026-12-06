"""Seeded five-plane RAAN and phase optimization under the existing RF model.

Requires numpy, sgp4, skyfield, and g++ with OpenMP. Run:
OMP_NUM_THREADS=4 python tools/optimize_planes.py --candidates 6000

Uniform grid proposals test both the current plane populations and two satellites
per plane. Screening uses 60 s; final evaluation/refinement use all 10 s states.
Original OMM, radio, user coordinates and binary data are never rewritten.
The default writes a temporary review report; --adopt also writes the active
design only when exact overall improvement and regional non-worsening pass.
"""
from __future__ import annotations
import argparse
import ctypes
from datetime import timedelta
import json
from pathlib import Path
import tempfile
import time
import numpy as np
from sgp4.api import Satrec
from sgp4.omm import initialize
import optimize_phases as phase

ROOT=phase.ROOT
IDENTIFIER='plane-phase-search-20261206'
SEED=20261207
DISTANCE_CPP=r'''
extern "C" void spacing(int D,int T,const int* ids,const double* xyz,double limit,unsigned char* safe){
 #pragma omp parallel for schedule(dynamic)
 for(int d=0;d<D;d++){
  bool ok=true;
  for(int a=0;a<10 && ok;a++)for(int b=a+1;b<10 && ok;b++){
   const double* p=xyz+int64_t(ids[d*10+a])*T*3;
   const double* q=xyz+int64_t(ids[d*10+b])*T*3;
   for(int t=0;t<T;t++){
    double x=p[t*3]-q[t*3],y=p[t*3+1]-q[t*3+1],z=p[t*3+2]-q[t*3+2];
    if(x*x+y*y+z*z<limit*limit){ok=false;break;}
   }
  }
  safe[d]=ok;
 }
}
'''
phase.CPP += DISTANCE_CPP


class Evaluator(phase.Allocator):
    def __init__(self,directory):
        super().__init__(directory)
        self.lib.spacing.argtypes=[ctypes.c_int,ctypes.c_int,ctypes.c_void_p,ctypes.c_void_p,ctypes.c_double,ctypes.c_void_p]
        self.lib.spacing.restype=None
    def safe(self,positions,candidates,limit=500):
        p=np.ascontiguousarray(positions,dtype=np.float64)
        ids=np.ascontiguousarray(candidates,dtype=np.int32).reshape(-1,10)
        safe=np.zeros(len(ids),dtype=np.uint8)
        self.lib.spacing(len(ids),p.shape[1],ids.ctypes.data,p.ctypes.data,limit,safe.ctypes.data)
        return safe.astype(bool)


def design(model,raans,phases,step=10,day=0):
    _,jd,rotation=model.times_rotation(step,day)
    positions=np.array([model.propagate(dict(row,RA_OF_ASC_NODE=str(float(raan))),m,jd,rotation)
        for row,raan,m in zip(model.rows,raans,phases)])
    return positions,np.array([model.links(p) for p in positions])


def read_baseline():
    old=json.loads((ROOT/'data/orbit-design.json').read_text())
    if old['id']==IDENTIFIER:
        return old['previous_design'],old['metrics']['original']
    baseline={k:old[k] for k in ['id','mean_anomaly_deg']}
    baseline['raan_deg']=old['raan_deg'] if 'raan_deg' in old else old['constraints']['fixed_raan_deg']
    baseline['metrics']=old['metrics']['optimized']
    return baseline,old['metrics']['baseline']


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--candidates',type=int,default=6000)
    ap.add_argument('--seed',type=int,default=SEED)
    ap.add_argument('--step',type=int,default=60)
    ap.add_argument('--finalists',type=int,default=32)
    ap.add_argument('--fine-sweeps',type=int,default=2)
    ap.add_argument('--adopt',action='store_true',help='Write active design only after a strict all-region improvement audit')
    args=ap.parse_args();assert args.candidates>=2000 and args.step%10==0
    begin=time.time();model=phase.Model();previous,original=read_baseline()
    old_raans=np.array(previous['raan_deg']);old_phases=np.array(previous['mean_anomaly_deg'])
    old_groups=np.array([sorted(set(old_raans)).index(x) for x in old_raans])
    rng=np.random.default_rng(args.seed)
    grid=np.arange(0.,360.,10.)
    entries=[(float(r),float(m)) for r in grid for m in grid]
    for pair in zip(old_raans,old_phases):
        if pair not in entries:entries.append(pair)
    lookup={pair:i for i,pair in enumerate(entries)}
    _,jd,rot=model.times_rotation(args.step)
    cache=Path(tempfile.gettempdir())/('falak-plane-catalog-'+model.source_hash[:12]+'-'+str(args.step))
    cache.mkdir(exist_ok=True)
    complete=cache/'complete.json'
    reuse=complete.exists() and json.loads(complete.read_text())==[list(x) for x in entries]
    partial=(cache/'positions.npy').exists() and (cache/'links.npy').exists()
    positions=np.lib.format.open_memmap(cache/'positions.npy',mode='r' if reuse else 'r+' if partial else 'w+',dtype=np.float64,shape=(len(entries),len(jd),3))
    links=np.lib.format.open_memmap(cache/'links.npy',mode='r' if reuse else 'r+' if partial else 'w+',dtype=np.float64,shape=(len(entries),len(jd),100))
    print('Catalog:',len(entries),'RAAN/phase states;',len(jd),'times; bytes',links.nbytes,flush=True)
    if not reuse:
        ready=np.linalg.norm(positions[:,0,:],axis=1)>6000
        missing=np.where(~ready)[0];resume=max(0,int(missing[0] if len(missing) else len(entries))-1) if partial else 0
        print('Resuming catalog at',resume,flush=True)
        for i in range(resume,len(entries)):
            raan,m=entries[i]
            p=model.propagate(dict(model.rows[0],RA_OF_ASC_NODE=str(raan)),m,jd,rot)
            positions[i]=p;links[i]=model.links(p)
            if (i+1)%180==0:print('Prepared',i+1,'/',len(entries),flush=True)
        positions.flush();links.flush();complete.write_text(json.dumps(entries))
    else:print('Reusing validated phase catalog',flush=True)
    baseline_ids=np.array([lookup[pair] for pair in zip(old_raans,old_phases)],np.int32)
    candidates=[];groups=[];types=[]
    for q in range(args.candidates):
        g=old_groups if q<args.candidates//2 else np.repeat(np.arange(5),2)
        # Every plane's marginal proposal is uniform; distinct planes are drawn
        # without replacement. Individual phases are independent uniform bins.
        rr=rng.choice(grid,5,replace=False)
        mm=np.floor(rng.uniform(0,360,10)/10)*10
        candidates.append([lookup[(rr[g[s]],mm[s])] for s in range(10)])
        groups.append(g);types.append('previous populations' if q<args.candidates//2 else 'two per plane')
    candidates=np.array(candidates,np.int32);groups=np.array(groups,np.int32)
    random_feasible=0;local_tested=0
    with tempfile.TemporaryDirectory(prefix='falak-planes-') as tmp:
        ev=Evaluator(tmp);safe=ev.safe(positions,candidates)
        candidates=candidates[safe];groups=groups[safe]
        print('Spacing-safe random proposals',len(candidates),'of',args.candidates,flush=True)
        bc,bf,_=ev.score(links,baseline_ids)
        coarse_baseline_counts=bc[0].copy()
        op,ol=design(model,model.raans,model.baseline_phases,step=args.step)
        original_counts,_,_=ev.score(ol,np.arange(10));coarse_bounds=original_counts[0]
        cc,ff,_=ev.score(links,candidates)
        best_any=int(np.argmin(cc.sum(1)))
        unconstrained_fraction=float(cc[best_any].sum()/(len(jd)*100))
        unconstrained_regions=(cc[best_any]/(len(jd)*np.array(phase.REGION_COUNTS))).tolist()
        print('Unconstrained best random outage',unconstrained_fraction,'regional counts',cc[best_any].tolist(),flush=True)
        feasible=np.all(cc<=coarse_bounds,axis=1)&(cc.sum(1)<bc.sum())
        random_feasible=int(feasible.sum())
        order=sorted(np.where(feasible)[0],key=lambda i:(int(cc[i].sum()),float(ff[i].sum())))
        print('All-regions feasible:',len(order),'best',float(cc[order[0]].sum()/(len(jd)*100)) if order else None,
            'baseline',float(bc.sum()/(len(jd)*100)),flush=True)
        if not order:
            order=sorted(range(len(candidates)),key=lambda i:(int(np.maximum(0,cc[i]-coarse_bounds).sum()),int(cc[i].sum()),float(ff[i].sum())))[:args.finalists]
            print('Refining least-violation candidates; current design remains fallback',flush=True)
        best_rows=candidates[order[:args.finalists]];best_groups=groups[order[:args.finalists]]
        pool={tuple(row):g.copy() for row,g in zip(best_rows,best_groups)}
        # Coordinate search changes either one phase or an entire physical
        # plane's RAAN, preserving five distinct planes and its membership.
        for sweep in range(4):
            proposals={}
            for row,g in zip(best_rows[:8],best_groups[:8]):
                for s in range(10):
                    r,m=entries[row[s]]
                    for delta in [-20.,-10.,10.,20.]:
                        trial=row.copy();trial[s]=lookup[(r,(m+delta)%360)];proposals[tuple(trial)]=g
                for group in range(5):
                    ids=np.where(g==group)[0];r=entries[row[ids[0]]][0]
                    other={entries[row[s]][0] for s in range(10) if g[s]!=group}
                    for delta in [-30.,-20.,-10.,10.,20.,30.]:
                        new=(r+delta)%360
                        if new in other:continue
                        trial=row.copy()
                        for s in ids:trial[s]=lookup[(new,entries[row[s]][1])]
                        proposals[tuple(trial)]=g
            local=np.array(list(proposals),np.int32);safe=ev.safe(positions,local)
            local=local[safe];local_tested+=len(local)
            c,f,_=ev.score(links,local);ok=np.all(c<=coarse_bounds,axis=1)
            for row in local[ok]:pool[tuple(row)]=proposals[tuple(row)].copy()
            merged=np.array(list(pool),np.int32);c,f,_=ev.score(links,merged)
            oo=sorted(range(len(merged)),key=lambda i:(int(np.maximum(0,c[i]-coarse_bounds).sum()),int(c[i].sum()),float(f[i].sum())))
            best_rows=merged[oo[:args.finalists]];best_groups=np.array([pool[tuple(row)] for row in best_rows])
            print('Grid refinement',sweep+1,'best outage',float(c[oo[0]].sum()/(len(jd)*100)),flush=True)
        # Keep diverse random candidates too: tight coarse fairness boundaries
        # must not crowd every exact finalist into the same fragile neighborhood.
        exact_pool={tuple(row):g.copy() for row,g in zip(best_rows,best_groups)}
        for i in order[:16]:exact_pool[tuple(candidates[i])]=groups[i].copy()
        del links,positions
        bp,bl=design(model,old_raans,old_phases)
        bc,bf,bo=ev.score(bl,np.arange(10),True)
        exact_bounds=bc[0]
        baseline=phase.report_metrics(bo[0],model);baseline['minimum_sampled_pair_separation']=phase.minimum_separation(bp,10)
        selected=[(int(bc.sum()),float(bf.sum()),old_raans.copy(),old_phases.copy(),old_groups.copy(),baseline.copy(),baseline['minimum_sampled_pair_separation'])]
        for rank,(row,g) in enumerate(exact_pool.items()):
            raans=np.array([entries[x][0] for x in row]);phases=np.array([entries[x][1] for x in row])
            p,l=design(model,raans,phases);sep=phase.minimum_separation(p,10)
            if sep['distance_km']<500:continue
            c,f,o=ev.score(l,np.arange(10),True)
            if np.any(c[0]>exact_bounds) or c.sum()>=bc.sum():continue
            selected.append((int(c.sum()),float(f.sum()),raans,phases,g,phase.report_metrics(o[0],model),sep))
            print('Exact finalist',rank+1,'outage',float(c.sum()/864000),flush=True)
        _,_,raans,phases,chosen_groups,optimized,sep=min(selected,key=lambda q:q[:2]);optimized['minimum_sampled_pair_separation']=sep
        current_positions,current_links=design(model,raans,phases)
        _,fine_jd,fine_rot=model.times_rotation(10);fine_tested=0
        for sweep in range(args.fine_sweeps):
            changed=False
            actions=[('raan',int(g)) for g in rng.permutation(5)]+[('phase',int(s)) for s in rng.permutation(10)]
            for kind,index in actions:
                members=np.array([index]) if kind=='phase' else np.where(chosen_groups==index)[0]
                options=[];additional_links=[];additional_positions=[];candidate_ids=[];trial_values=[]
                shifts=[-30.,-20.,-10.,-5.,-2.,-1.,1.,2.,5.,10.,20.,30.] if kind=='raan' else [-4.,-2.,-1.,1.,2.,4.]
                for delta in shifts:
                    rr=raans.copy();mm=phases.copy()
                    if kind=='phase':mm[index]=(mm[index]+delta)%360
                    else:
                        rr[members]=(rr[members]+delta)%360
                        if len(set(rr))!=5:continue
                    pp=current_positions.copy();newp=[];newl=[]
                    for s in members:
                        pos=model.propagate(dict(model.rows[s],RA_OF_ASC_NODE=str(float(rr[s]))),mm[s],fine_jd,fine_rot)
                        pp[s]=pos;newp.append(pos);newl.append(model.links(pos))
                    separation=phase.minimum_separation(pp,10)
                    if separation['distance_km']<500:continue
                    ids=np.arange(10)
                    for j,s in enumerate(members):ids[s]=10+len(additional_links)+j
                    additional_links.extend(newl);additional_positions.append(newp);candidate_ids.append(ids)
                    trial_values.append((rr,mm,separation))
                if not trial_values:continue
                lib=np.concatenate([current_links,np.array(additional_links)],axis=0)
                c,f,o=ev.score(lib,candidate_ids,True);fine_tested+=len(trial_values)
                for q,(rr,mm,separation) in enumerate(trial_values):
                    if np.any(c[q]>exact_bounds):continue
                    key=(int(c[q].sum()),float(f[q].sum()))
                    oldkey=(optimized['outage_user_time_states'],optimized['expected_exchange_failure_fraction']*864000)
                    if key<oldkey:options.append((key,q,rr,mm,separation,phase.report_metrics(o[q],model)))
                if options:
                    _,q,raans,phases,sep,optimized=min(options,key=lambda x:x[0]);optimized['minimum_sampled_pair_separation']=sep;changed=True
                    for j,s in enumerate(members):current_positions[s]=additional_positions[q][j];current_links[s]=lib[candidate_ids[q][s]]
            print('Fine refinement',sweep+1,'outage',optimized['outage_fraction'],flush=True)
            if not changed:break
        validation={'evaluation':dict(epoch=(model.epoch+timedelta(days=1)).isoformat().replace('+00:00','Z'),
            mission_offset_s=86400,duration_s=86400,step_s=10,time_origin='Validation-day epoch; window/separation times restart at zero',used_for_optimization=False)}
        for name,rr,mm in [('baseline',old_raans,old_phases),('optimized',raans,phases)]:
            p,l=design(model,rr,mm,day=1);_,_,o=ev.score(l,np.arange(10),True)
            validation[name]=phase.report_metrics(o[0],model);validation[name]['minimum_sampled_pair_separation']=phase.minimum_separation(p,10)
        print('Next-day outage',validation['baseline']['outage_fraction'],'->',validation['optimized']['outage_fraction'],flush=True)
    fixtures=[];seconds=np.array([0,6000,43200,86400]);jd=2440587.5+model.epoch.timestamp()/86400+seconds/86400
    for s,(row,r,m) in enumerate(zip(model.rows,raans,phases)):
        sat=Satrec();initialize(sat,dict(row,RA_OF_ASC_NODE=str(float(r)),MEAN_ANOMALY=str(float(m))))
        whole=np.floor(jd);err,p,v=sat.sgp4_array(whole,jd-whole);assert not np.any(err)
        xyz=np.einsum('tij,tj->ti',model.rotations[seconds//10],p)
        for q,t in enumerate(seconds):fixtures.append(dict(time_s=int(t),satellite_index=s,position_ecef_km=xyz[q].tolist(),velocity_teme_km_s=v[q].tolist()))
    plane_order=sorted(set(raans));plane_index=[plane_order.index(r)+1 for r in raans]
    improved=optimized['outage_user_time_states']<baseline['outage_user_time_states']
    report=dict(schema=1,id=IDENTIFIER,enabled=bool(args.adopt and improved),
        status='improving_feasible_candidate_found' if improved else 'no_improving_feasible_design_found',
        retained_design_id=previous['id'],
        baseline_source_omm_sha256=model.source_hash,source_omm_sha256=model.source_hash,
        baseline_probability_sha256=model.manifest['sha256'],users_sha256=model.users_hash,
        mean_anomaly_deg=phases.tolist(),raan_deg=raans.tolist(),plane_index=plane_index,
        baseline_mean_anomaly_deg=old_phases.tolist(),baseline_raan_deg=old_raans.tolist(),previous_design=previous,
        baseline_label='Previously published optimized phases; original five-plane RAANs',original_label='Original archived orbital design',
        method='Uniform Monte Carlo proposals for five RAANs and ten phases, constrained allocation scoring and coordinate refinement',
        search=dict(seed=args.seed,random_candidates=args.candidates,random_candidates_scored=len(candidates),
            random_candidates_meeting_screen_and_improvement=random_feasible,phase_grid_deg=10,raan_grid_deg=10,
            proposal_groups=['Previous plane populations','Two satellites per plane'],local_candidates_scored=local_tested,
            finalists_audited=len(exact_pool),fine_candidates_evaluated=fine_tested,search_step_s=args.step,final_step_s=10,
            phase_distribution='Uniform[0,360) quantized to 10 degrees',raan_distribution='Five distinct uniformly sampled 10-degree RAAN bins without replacement',
            objective='Minimize allocated user-time outage, then expected packet exchange failure; final design has no region worse than previous published phase design',
            coarse_screen='Exploratory coarse screen permits original-baseline regional bounds; adoption and fine refinement enforce the stricter previous-design bounds',
            unconstrained_best_random_outage_fraction=unconstrained_fraction,
            unconstrained_best_random_region_outage_fraction=unconstrained_regions,
            coarse_baseline_outage_fraction=float(coarse_baseline_counts.sum()/(86400/args.step*100)),
            coarse_baseline_region_outage_fraction=(coarse_baseline_counts/(86400/args.step*np.array(phase.REGION_COUNTS))).tolist(),
            global_optimum_claim=False),
        constraints=dict(satellite_count=10,plane_count=5,region_counts=phase.REGION_COUNTS,
            fixed_inclination_deg=[26.]*10,fixed_mean_motion_rev_day=[14.8]*10,
            minimum_accepted_sampled_pair_separation_km=500,regional_outage_no_worsening=True,
            regional_constraint_scope='Each region and total outage no worse than previous published phase design; subsequent-day results are separate',
            changed=['RA_OF_ASC_NODE','MEAN_ANOMALY'],
            unchanged=['All other OMM elements','mission epoch','users and populations','RF parameters and thresholds','one-beam greedy allocator'],
            separation_interpretation='Sampled separation only; not continuous-time conjunction certification'),
        evaluation=dict(epoch=model.meta['epoch'],duration_s=86400,step_s=10,sample_interval='[0,86400)',windows=8,samples_per_window=1080,settings=phase.SETTINGS),
        metrics=dict(original=original,baseline=baseline,optimized=optimized),validation_next_day=validation,crosscheck_samples=fixtures,
        limitations=['Best tested feasible design; no global-optimum claim.','Regional no-worsening is enforced on the optimized study day only.',
            'One regional beam per satellite; no traffic-capacity, queue, acquisition or handover-delay model.',
            'Current free-space/AWGN RF model, same 3 dB bottleneck-SNR threshold and existing users.',
            'Fixed physical SGP4 motion; no random runtime motion or playback-dependent coverage.',
            'Availability states are correlated; empirical pooled probability is not an iid confidence statement.'],
        report_file='data/orbit-optimization-report.json',methodology_file='docs/ORBIT_OPTIMIZATION.md',duration_seconds=round(time.time()-begin,2))
    trial_path=Path(tempfile.gettempdir())/'falak-plane-trial.json'
    report['adopted']=bool(args.adopt and improved)
    trial_path.write_text(json.dumps(report,indent=2)+'\n')
    if args.adopt:
        assert optimized['outage_user_time_states']<baseline['outage_user_time_states'],'No improvement to adopt'
        assert all(a['outage_user_time_states']<=b['outage_user_time_states'] for a,b in zip(optimized['regions'],baseline['regions']))
        for file in ['data/orbit-design.json','data/orbit-optimization-report.json']:(ROOT/file).write_text(json.dumps(report,indent=2)+'\n')
    print('FINAL RAANS',raans.tolist(),'PHASES',phases.tolist(),flush=True)
    print('FINAL OUTAGE',baseline['outage_fraction'],'->',optimized['outage_fraction'],'elapsed',time.time()-begin,flush=True)


if __name__=='__main__':main()
