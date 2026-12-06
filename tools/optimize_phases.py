"""Reproducible phase-only Monte Carlo design study; never rewrites source OMM.

Run with numpy, sgp4, skyfield and a g++ compiler with OpenMP installed:
    python tools/optimize_phases.py --candidates 6000

Random phase proposals use U~Uniform[0,360), quantized to a 10-degree search
grid. Each proposal is evaluated with the existing expected-packet greedy
one-beam allocation. The default search and final reports use all
8,640 left endpoints at 10 seconds. This is a best-tested design, not proof
of a global minimum. A temporary compiled evaluator only accelerates the
unchanged allocation arithmetic; no generated executable is committed.
"""
from __future__ import annotations

import argparse
import csv
import ctypes
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import time

import numpy as np
from sgp4.api import Satrec
from sgp4.omm import initialize

ROOT = Path(__file__).resolve().parents[1]
SEED = 20261206
SETTINGS = dict(minElevation=5, beamwidth=8.832, threshold=3, copies=4,
                target=.95, sigma=1.5, tau=20, seed=2026)
REGION_COUNTS = [30, 25, 15, 20, 10]
STARTS = np.r_[0, np.cumsum(REGION_COUNTS)]

# The loops and strict > tie handling match ProbabilitySimulation.frameAt.
CPP = r'''
#include <algorithm>
#include <cstdint>
extern "C" void evaluate(int D,int T,const int* ids,const double* p,
 const double* sums,int64_t* counts,double* failures,double* output){
 const int bounds[6]={0,30,55,70,90,100};
 #pragma omp parallel for schedule(dynamic)
 for(int d=0;d<D;d++){
  int64_t count[5]={0,0,0,0,0};double fail[5]={0,0,0,0,0};
  for(int t=0;t<T;t++){
   const double* ps[10];double gain[10][5],best[100]={};bool used[10]={};
   for(int s=0;s<10;s++){
    int64_t ix=int64_t(ids[d*10+s])*T+t;
    ps[s]=p+ix*100;
    for(int r=0;r<5;r++)gain[s][r]=sums[ix*5+r];
   }
   for(int pass=0;pass<10;pass++){
    double winning=1e-12;int ws=-1,wr=-1;
    for(int s=0;s<10;s++)if(!used[s])for(int r=0;r<5;r++)
     if(gain[s][r]>winning){winning=gain[s][r];ws=s;wr=r;}
    if(ws<0)break;used[ws]=true;
    for(int u=bounds[wr];u<bounds[wr+1];u++)best[u]=std::max(best[u],ps[ws][u]);
    for(int s=0;s<10;s++)if(!used[s]){
     double x=0;for(int u=bounds[wr];u<bounds[wr+1];u++)x+=std::max(0.0,ps[s][u]-best[u]);
     gain[s][wr]=x;
    }
   }
   for(int r=0;r<5;r++)for(int u=bounds[r];u<bounds[r+1];u++){
    count[r]+=best[u]==0;fail[r]+=1-best[u];
    if(output)output[(int64_t(d)*T+t)*100+u]=best[u];
   }
  }
  for(int r=0;r<5;r++){counts[d*5+r]=count[r];failures[d*5+r]=fail[r];}
 }
}
'''


class Allocator:
    def __init__(self, directory: str):
        cpp = Path(directory)/'allocation.cpp'
        library = Path(directory)/'allocation.so'
        cpp.write_text(CPP)
        subprocess.run(['g++', '-O3', '-std=c++17', '-fopenmp', '-shared',
                        '-fPIC', str(cpp), '-o', str(library)], check=True)
        self.lib = ctypes.CDLL(str(library))
        self.lib.evaluate.argtypes = [ctypes.c_int, ctypes.c_int] + [ctypes.c_void_p]*6
        self.lib.evaluate.restype = None

    def score(self, links, candidates, details=False):
        p = np.ascontiguousarray(links, dtype=np.float64)
        ids = np.ascontiguousarray(candidates, dtype=np.int32).reshape(-1, 10)
        # np.sum may use pairwise summation; explicit accumulation matches JS.
        sums = np.zeros((*p.shape[:2], 5), dtype=np.float64)
        for r in range(5):
            for u in range(STARTS[r], STARTS[r+1]):
                sums[:, :, r] += p[:, :, u]
        counts = np.zeros((len(ids), 5), dtype=np.int64)
        fail = np.zeros((len(ids), 5), dtype=np.float64)
        out = np.empty((len(ids), p.shape[1], 100)) if details else None
        self.lib.evaluate(len(ids), p.shape[1], ids.ctypes.data,
                          p.ctypes.data, sums.ctypes.data, counts.ctypes.data,
                          fail.ctypes.data, out.ctypes.data if details else None)
        return counts, fail, out


def erfc(x):
    """The exact Numerical Recipes approximation used in simulation.js."""
    z = np.abs(x)
    t = 1/(1+.5*z)
    r = t*np.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+
        t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+
        t*(-.82215223+t*.17087277)))))))))
    return np.where(x >= 0, r, 2-r)


class Model:
    def __init__(self):
        self.meta = json.loads((ROOT/'data/meta.json').read_text())
        self.rows = list(csv.DictReader((ROOT/'data/omm.csv').open()))
        self.source_hash = hashlib.sha256((ROOT/'data/omm.csv').read_bytes()).hexdigest()
        self.users_hash = hashlib.sha256((ROOT/'data/users_100_irregular_synthetic.csv').read_bytes()).hexdigest()
        self.epoch = datetime.fromisoformat(self.meta['epoch'].replace('Z', '+00:00'))
        self.manifest = json.loads((ROOT/'data/probability/manifest.json').read_text())
        raw = gzip.decompress((ROOT/'data/probability/states.bin.gz').read_bytes())
        assert hashlib.sha256(raw).hexdigest() == self.manifest['sha256']
        d = self.manifest['arrays']['teme_to_itrs']
        self.rotations = np.frombuffer(raw, '<f8', d['length'], d['offset']).reshape(d['shape'])
        d = self.manifest['arrays']['pos_ecef']
        self.baseline_positions = np.frombuffer(raw, '<f8', d['length'], d['offset']).reshape(d['shape'])
        self.baseline_phases = np.array([float(row['MEAN_ANOMALY']) for row in self.rows])
        self.raans = np.array([float(row['RA_OF_ASC_NODE']) for row in self.rows])
        self.planes = sorted(set(self.raans))
        self.radio = self.meta['radio']
        self.users = self.meta['users']
        self.groups = [np.array([i for i,u in enumerate(self.users) if u['region_index']==r]) for r in range(5)]
        assert [list(g) for g in self.groups] == [list(range(STARTS[r], STARTS[r+1])) for r in range(5)]
        A = 6378.137
        E2 = 6.69437999014e-3
        la, lo = np.deg2rad([[u['lat'],u['lon']] for u in self.users]).T
        n = A/np.sqrt(1-E2*np.sin(la)**2)
        self.ground = np.array([n*np.cos(la)*np.cos(lo), n*np.cos(la)*np.sin(lo), n*(1-E2)*np.sin(la)]).T
        self.normal = self.ground/np.array([A*A, A*A, A*A*(1-E2)])
        self.normal /= np.linalg.norm(self.normal, axis=1)[:,None]
        self.centers = np.array([self.ground[g].mean(0) for g in self.groups])
        self.user_centers = self.centers[[u['region_index'] for u in self.users]]

    def times_rotation(self, step, day=0):
        seconds = np.arange(day*86400, (day+1)*86400, step)
        jd = 2440587.5+self.epoch.timestamp()/86400+seconds/86400
        if day == 0:
            rotation = self.rotations[seconds//10]
        else:
            from skyfield.api import load
            from skyfield.framelib import itrs
            from skyfield.sgp4lib import TEME
            ts = load.timescale(builtin=True)
            t0 = ts.from_datetime(self.epoch)
            t = ts.tt_jd(t0.tt+seconds/86400)
            rotation = np.einsum('abn,cbn->nac', itrs.rotation_at(t), TEME.rotation_at(t))
        return seconds, jd, rotation

    def propagate(self, row, phase, jd, rotation):
        value = dict(row, MEAN_ANOMALY=str(float(phase)))
        sat = Satrec()
        initialize(sat, value)
        whole = np.floor(jd)
        err, p, _ = sat.sgp4_array(whole, jd-whole)
        assert not np.any(err), err
        return np.einsum('tij,tj->ti', rotation, p)

    def links(self, pos):
        R = self.radio
        delta = pos[:,None,:]-self.ground
        distance = np.linalg.norm(delta, axis=-1)
        elevation = np.rad2deg(np.arcsin(np.clip(np.sum(delta*self.normal,axis=-1)/distance,-1,1)))
        bore = self.user_centers-pos[:,None,:]
        bore /= np.linalg.norm(bore,axis=-1)[...,None]
        off = np.rad2deg(np.arccos(np.clip(np.sum(-delta/distance[...,None]*bore,axis=-1),-1,1)))
        loss = 12*(off/SETTINGS['beamwidth'])**2
        bw = R['phy_rate_bps']/2
        fspl = lambda f:20*np.log10(4*np.pi*distance*f/299792.458)
        ul = R['ue_power_dbm']-30+R['ue_gain_dbi']+R['sat_gt_dbk']-loss-fspl(R['ul_hz'])-10*np.log10(1.380649e-23)
        dl = R['eirp_density_dbw_mhz']+10*np.log10(bw/1e6)-loss-fspl(R['dl_hz'])+R['ue_gain_dbi']-10*np.log10(1.380649e-23)-10*np.log10(290*10**(R['ue_nf_db']/10))
        snr = np.minimum(ul,dl)-10*np.log10(bw)
        eligible = (elevation>=SETTINGS['minElevation']) & (off<=SETTINGS['beamwidth']/2) & (snr>=SETTINGS['threshold'])
        ub = .5*erfc(np.sqrt(10**((ul-10*np.log10(R['phy_rate_bps']))/10)))
        db = .5*erfc(np.sqrt(10**((dl-10*np.log10(R['phy_rate_bps']))/10)))
        pu = np.exp(R['packet_bits']*np.log1p(-ub))
        pd = np.exp(R['packet_bits']*np.log1p(-db))
        with np.errstate(divide='ignore'):
            p = -np.expm1(SETTINGS['copies']*np.log1p(-pu)) * -np.expm1(SETTINGS['copies']*np.log1p(-pd))
        return np.where(eligible,p,0)

    def design(self, phases, step=10, day=0):
        _, jd, rotation = self.times_rotation(step,day)
        pos = np.array([self.propagate(row,phase,jd,rotation) for row,phase in zip(self.rows,phases)])
        links = np.array([self.links(p) for p in pos])
        return pos,links


def separation_matrix(positions):
    n = len(positions)
    result = np.zeros((n,n))
    for i in range(n):
        v = np.sqrt(np.min(np.sum((positions[i+1:]-positions[i])**2,axis=-1),axis=-1))
        result[i,i+1:] = v
        result[i+1:,i] = v
    return result


def minimum_separation(positions, step):
    best = dict(distance_km=float('inf'))
    for i in range(10):
        for j in range(i+1,10):
            d = np.linalg.norm(positions[i]-positions[j],axis=1)
            k = int(np.argmin(d))
            if d[k] < best['distance_km']:
                best = dict(distance_km=float(d[k]),satellite_indices=[i,j],time_s=k*step)
    return best


def report_metrics(best, model, step=10):
    outage = best==0
    result = dict(samples=len(best),user_time_states=int(best.size),
                  outage_user_time_states=int(outage.sum()),outage_fraction=float(outage.mean()),
                  expected_exchange_failure_fraction=float((1-best).mean()),
                  strong_fraction=float((best>=SETTINGS['target']).mean()),
                  weak_fraction=float(((best>0)&(best<SETTINGS['target'])).mean()))
    result['regions'] = [dict(index=r,name=model.meta['regions'][r]['name'],users=len(g),
       outage_user_time_states=int(outage[:,g].sum()),outage_fraction=float(outage[:,g].mean()),
       expected_exchange_failure_fraction=float((1-best[:,g]).mean())) for r,g in enumerate(model.groups)]
    result['windows'] = []
    for w in range(8):
        a,b=w*10800//step,(w+1)*10800//step
        selected=best[a:b]
        result['windows'].append(dict(index=w,start_s=w*10800,end_exclusive_s=(w+1)*10800,
          samples=b-a,user_time_states=int(selected.size),outage_user_time_states=int((selected==0).sum()),
          outage_fraction=float((selected==0).mean()),expected_exchange_failure_fraction=float((1-selected).mean()),
          regions=[dict(index=r,name=model.meta['regions'][r]['name'],outage_user_time_states=int((selected[:,g]==0).sum()),
             outage_fraction=float((selected[:,g]==0).mean()),expected_exchange_failure_fraction=float((1-selected[:,g]).mean())) for r,g in enumerate(model.groups)]))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidates',type=int,default=6000)
    parser.add_argument('--seed',type=int,default=SEED)
    parser.add_argument('--step',type=int,default=10)
    parser.add_argument('--finalists',type=int,default=32)
    parser.add_argument('--skip-next-day',action='store_true')
    args=parser.parse_args()
    assert args.candidates>=2000 and args.step%10==0 and 10800%args.step==0
    started=time.time()
    model=Model()
    rng=np.random.default_rng(args.seed)
    phase_grid=np.arange(0.,360.,10.)
    entries=[(plane,float(phase)) for plane in model.planes for phase in phase_grid]
    for pair in zip(model.raans,model.baseline_phases):
        if pair not in entries:entries.append(pair)
    index={pair:i for i,pair in enumerate(entries)}
    _,jd,rotation=model.times_rotation(args.step)
    rows_by_plane={float(row['RA_OF_ASC_NODE']):row for row in model.rows}
    print('Preparing',len(entries),'phase/plane states at',args.step,'s',flush=True)
    positions=[];links=[]
    for i,(plane,phase) in enumerate(entries):
        p=model.propagate(rows_by_plane[plane],phase,jd,rotation)
        positions.append(p);links.append(model.links(p))
        if (i+1)%40==0: print('Prepared',i+1,'states',flush=True)
    positions=np.array(positions);links=np.array(links)
    distances=separation_matrix(positions)
    base=np.array([index[pair] for pair in zip(model.raans,model.baseline_phases)],dtype=np.int32)
    # Continuous uniform draws are explicitly quantized before grid evaluation.
    proposed=np.floor(rng.uniform(0,360,(args.candidates,10))/10)*10
    candidates=np.array([[index[(plane,phase)] for plane,phase in zip(model.raans,row)] for row in proposed],dtype=np.int32)
    pair_i,pair_j=np.triu_indices(10,1)
    safe=(distances[candidates[:,pair_i],candidates[:,pair_j]].min(axis=1)>=500)
    valid=candidates[safe]
    print('Monte Carlo:',len(candidates),'draws;',len(valid),'pass sampled 500 km constraint',flush=True)
    with tempfile.TemporaryDirectory(prefix='falak-phase-') as tmp:
        evaluator=Allocator(tmp)
        counts,fail,_=evaluator.score(links,np.vstack([base,valid]))
        base_counts=counts[0]
        feasible=np.all(counts[1:]<=base_counts,axis=1)
        order=sorted(np.where(feasible)[0],key=lambda i:(int(counts[i+1].sum()),float(fail[i+1].sum())))
        print('No-region-worsening candidates:',len(order),'baseline counts',base_counts.tolist(),flush=True)
        if not order:raise RuntimeError('No feasible randomized design; increase candidate budget')
        top=valid[order[:args.finalists]]
        # Discrete local proposals around several promising designs. Each is
        # still scored with the complete beam allocator and all search times.
        pools=[top]
        for sweep in range(3):
            perturb=[]
            for row in top[:6]:
                for s in range(10):
                    plane,phase=entries[row[s]]
                    for delta in [-20.,-10.,10.,20.]:
                        new=row.copy();new[s]=index[(plane,(phase+delta)%360)];perturb.append(new)
            local=np.unique(np.array(perturb),axis=0)
            safe=(distances[local[:,pair_i],local[:,pair_j]].min(axis=1)>=500)
            local=local[safe]
            cc,ff,_=evaluator.score(links,local)
            ok=np.all(cc<=base_counts,axis=1)
            pools.append(local[ok])
            merged=np.unique(np.vstack(pools),axis=0)
            mc,mf,_=evaluator.score(links,merged)
            oo=sorted(range(len(merged)),key=lambda i:(int(mc[i].sum()),float(mf[i].sum())))
            top=merged[oo[:args.finalists]]
            print('Local sweep',sweep+1,'best search outage',float(mc[oo[0]].sum()/(len(jd)*100)),flush=True)
        # Never transfer a coarse result into the interface without full-day
        # ten-second audit. Both source baseline and each finalist are audited.
        bp,bl=model.design(model.baseline_phases)
        _,_,bo=evaluator.score(bl,np.arange(10),True)
        baseline=report_metrics(bo[0],model)
        baseline['minimum_sampled_pair_separation']=minimum_separation(bp,10)
        crosscheck=float(np.max(np.linalg.norm(bp.transpose(1,0,2)-model.baseline_positions[:-1],axis=-1)))
        assert crosscheck<.002,crosscheck
        exact=[]
        for rank,row in enumerate(top):
            phases=np.array([entries[x][1] for x in row])
            p,l=model.design(phases)
            sep=minimum_separation(p,10)
            if sep['distance_km']<500:
                print('Rejected finalist',rank+1,'spacing',sep['distance_km'],flush=True)
                continue
            c,f,o=evaluator.score(l,np.arange(10),True)
            base_exact=np.array([x['outage_user_time_states'] for x in baseline['regions']])
            if np.any(c[0]>base_exact):
                print('Rejected finalist',rank+1,'regional increments',(c[0]-base_exact).tolist(),flush=True)
                continue
            exact.append((int(c.sum()),float(f.sum()),phases,report_metrics(o[0],model),sep))
            print('Exact finalist',rank+1,'outage',float(c.sum()/(8640*100)),flush=True)
        if not exact:raise RuntimeError('No finalist meets exact ten-second constraints')
        exact.sort(key=lambda x:(x[0],x[1]))
        _,_,chosen,optimized,sep=exact[0]
        optimized['minimum_sampled_pair_separation']=sep
        # One-degree coordinate refinement uses the full ten-second day. The
        # final design must keep every region at or below the baseline outage.
        refined_tested=0
        current_positions,current_links=model.design(chosen)
        _,fine_jd,fine_rotation=model.times_rotation(10)
        for sweep in range(2):
            changed=False
            for s in rng.permutation(10):
                options=[];new_positions=[];new_links=[];trials=[]
                for delta in [-4.,-2.,-1.,1.,2.,4.]:
                    trial=chosen.copy();trial[s]=(trial[s]+delta)%360
                    changed_position=model.propagate(model.rows[s],trial[s],fine_jd,fine_rotation)
                    p=current_positions.copy();p[s]=changed_position
                    sep=minimum_separation(p,10)
                    if sep['distance_km']<500:continue
                    new_positions.append(changed_position);new_links.append(model.links(changed_position));trials.append((trial,sep))
                if not trials:continue
                lib=np.concatenate([current_links,np.array(new_links)],axis=0)
                ids=np.tile(np.arange(10),(len(trials),1))
                ids[:,s]=np.arange(10,10+len(trials))
                cc,ff,oo=evaluator.score(lib,ids,True);refined_tested+=len(trials)
                for q,(trial,sep) in enumerate(trials):
                    if np.any(cc[q]>base_exact):continue
                    key=(int(cc[q].sum()),float(ff[q].sum()))
                    if key<(optimized['outage_user_time_states'],optimized['expected_exchange_failure_fraction']*864000):
                        options.append((key,trial,report_metrics(oo[q],model),sep,q))
                if options:
                    _,chosen,optimized,sep,q=min(options,key=lambda x:x[0]);optimized['minimum_sampled_pair_separation']=sep;changed=True
                    current_positions[s]=new_positions[q];current_links[s]=new_links[q]
            print('Fine sweep',sweep+1,'outage',optimized['outage_fraction'],flush=True)
            if not changed:break
        validation=None
        if not args.skip_next_day:
            from datetime import timedelta
            validation={'evaluation':dict(epoch=(model.epoch+timedelta(days=1)).isoformat().replace('+00:00','Z'),
                mission_offset_s=86400,duration_s=86400,step_s=10,sample_interval='[0,86400)',
                time_origin='All window and separation time_s values are relative to this validation-day epoch',
                used_for_optimization=False)}
            for name,phases in [('baseline',model.baseline_phases),('optimized',chosen)]:
                p,l=model.design(phases,day=1)
                _,_,o=evaluator.score(l,np.arange(10),True)
                validation[name]=report_metrics(o[0],model)
                validation[name]['minimum_sampled_pair_separation']=minimum_separation(p,10)
            print('Next-day outage:',validation['baseline']['outage_fraction'],'->',validation['optimized']['outage_fraction'],flush=True)
    crosscheck_samples=[]
    sample_seconds=np.array([0,6000,43200,86400])
    sample_jd=2440587.5+model.epoch.timestamp()/86400+sample_seconds/86400
    for s,(row,phase) in enumerate(zip(model.rows,chosen)):
        sat=Satrec();initialize(sat,dict(row,MEAN_ANOMALY=str(float(phase))))
        whole=np.floor(sample_jd);err,p,v=sat.sgp4_array(whole,sample_jd-whole)
        assert not np.any(err)
        pe=np.einsum('tij,tj->ti',model.rotations[sample_seconds//10],p)
        for j,second in enumerate(sample_seconds):
            crosscheck_samples.append(dict(time_s=int(second),satellite_index=s,
              position_ecef_km=pe[j].tolist(),velocity_teme_km_s=v[j].tolist()))
    search=dict(seed=args.seed,random_candidates=args.candidates,random_candidates_passing_distance=int(len(valid)),
        random_candidates_scored=int(len(valid)),
        random_candidates_passing_regional_constraint=int(len(order)),phase_grid_deg=10,
        phase_distribution='U_s independently Uniform[0,360); candidate M_s=10 floor(U_s/10) degrees',
        search_step_s=args.step,final_step_s=10,finalists_audited=len(top),fine_candidates_evaluated=refined_tested,
        method='Seeded Monte Carlo grid proposals, coordinate refinement, exact 10-second audit and fine coordinate refinement',
        objective='Minimize allocated user-time outage count, then expected exchange failure; each region no worse than baseline',
        global_optimum_claim=False)
    constraints=dict(satellite_count=10,region_counts=REGION_COUNTS,fixed_raan_deg=model.raans.tolist(),
        fixed_inclination_deg=[float(r['INCLINATION']) for r in model.rows],
        minimum_accepted_sampled_pair_separation_km=500,regional_outage_no_worsening=True,
        unchanged=['Every OMM field except MEAN_ANOMALY','mission epoch','user coordinates and populations','radio parameters',
                   'default probability settings','greedy one-regional-beam-per-satellite allocation','100-minute replay duration'],
        regional_constraint_scope='Optimized study day only; next-day regional changes are reported without a no-worsening guarantee',
        separation_interpretation='Minimum over the sampled study day; not continuous-time conjunction certification')
    report=dict(schema=1,id='phase-search-20261206',baseline_source_omm_sha256=model.source_hash,
        baseline_probability_sha256=model.manifest['sha256'],users_sha256=model.users_hash,
        source_omm_sha256=model.source_hash,crosscheck_samples=crosscheck_samples,
        baseline_mean_anomaly_deg=model.baseline_phases.tolist(),mean_anomaly_deg=chosen.tolist(),
        search=search,constraints=constraints,evaluation=dict(epoch=model.meta['epoch'],duration_s=86400,step_s=10,
          sample_interval='[0,86400)',windows=8,samples_per_window=1080,settings=SETTINGS),
        metrics=dict(baseline=baseline,optimized=optimized),validation_next_day=validation,
        baseline_propagation_crosscheck_max_error_km=crosscheck,
        duration_seconds=round(time.time()-started,3),
        limitations=['Best tested feasible phase design, not a certified global optimum.',
          'Optimization day is in-sample; the next day is a separately reported audit and was not optimized.',
          'Outage means no allocated eligible link, not failure of every transmitted packet.',
          'Uniform user-time sampling defines the reported empirical probability; adjacent times and nearby users are dependent.',
          'Fixed clustered orbital planes can leave long common gaps that phase changes cannot eliminate.',
          'The original free-space/AWGN assumptions exclude terrain, weather, interference, beam slew, acquisition, bandwidth scheduling and handover delay.',
          'The 500 km separation condition is sampled and is not a collision-avoidance certification.'])
    design={k:v for k,v in report.items() if k not in ['duration_seconds']}
    design.update(enabled=True,report_file='data/orbit-optimization-report.json',methodology_file='docs/ORBIT_OPTIMIZATION.md')
    (ROOT/'data/orbit-optimization-report.json').write_text(json.dumps(report,indent=2)+'\n')
    (ROOT/'data/orbit-design.json').write_text(json.dumps(design,indent=2)+'\n')
    print('Chosen phases:',chosen.tolist(),flush=True)
    print('Exact outage:',baseline['outage_fraction'],'->',optimized['outage_fraction'],flush=True)
    print('Finished in',round(time.time()-started,1),'seconds',flush=True)


if __name__=='__main__':main()
