"""Deterministic fixed-height/RF feasibility audit; no random sampling or adoption.

Each inclination/mean-anomaly grid point uses source SGP4. For each regional
envelope, RAAN is maximized continuously by interval overlap at every stored
time. The envelope and union bounds relax beams/allocation, so they upper-bound
each user's availability within the tested inclination/phase family.
Run with numpy, sgp4, skyfield and g++/OpenMP installed:
  python tools/optimize_inclination.py --inclination-step 5 --phase-step 15
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
import tempfile
import time
import numpy as np
from sgp4.api import Satrec
from sgp4.omm import initialize
from optimize_phases import Model, Allocator, ROOT, SETTINGS


def best_raan(p,ground_teme,range_limit):
    """Exact interval-overlap maximum over a fixed RAAN for sampled positions."""
    x,y,z=p.T;gx,gy,gz=ground_teme.T
    aa=x*gx+y*gy;bb=x*gy-y*gx;cc=z*gz
    threshold=(np.sum(p*p,axis=1)+np.sum(ground_teme*ground_teme,axis=1)-range_limit**2)/2
    amplitude=np.hypot(aa,bb)
    with np.errstate(divide='ignore',invalid='ignore'):
        # Outward cosine tolerance prevents roundoff from excluding a touching
        # interval boundary. This deliberately makes the bound conservative.
        q=(threshold-cc)/amplitude-1e-12
    full=(q<=-1)|((amplitude<1e-12)&(threshold<=cc))
    possible=(q>-1)&(q<=1)&(amplitude>=1e-12)
    if not np.any(possible):return int(full.sum()),0.
    center=np.arctan2(bb[possible],aa[possible]);half=np.arccos(np.clip(q[possible],-1,1))
    start=(center-half)%(2*np.pi);end=(center+half)%(2*np.pi)
    initial=int(full.sum()+np.sum(start>end))
    angles=np.r_[start,end];delta=np.r_[np.ones(len(start),int),-np.ones(len(end),int)]
    # Closed eligibility intervals: process starts before ends at equal angles.
    order=np.lexsort((-delta,angles));counts=initial+np.cumsum(delta[order])
    at=int(np.argmax(counts))
    if counts[at]<initial:return initial,0.
    return int(counts[at]),float(np.rad2deg(angles[order][at]))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inclination-step',type=float,default=5.)
    parser.add_argument('--phase-step',type=float,default=15.)
    args=parser.parse_args();started=time.time();model=Model()
    R=model.radio;bw=R['phy_rate_bps']/2;K=1.380649e-23
    fspl=lambda f:20*math.log10(4*math.pi*f/299792.458)
    ul=R['ue_power_dbm']-30+R['ue_gain_dbi']+R['sat_gt_dbk']-fspl(R['ul_hz'])-10*math.log10(K)-10*math.log10(bw)
    dl=R['eirp_density_dbw_mhz']+10*math.log10(bw/1e6)-fspl(R['dl_hz'])+R['ue_gain_dbi']-10*math.log10(K)-10*math.log10(290*10**(R['ue_nf_db']/10))-10*math.log10(bw)
    ul_range=10**((ul-SETTINGS['threshold'])/20);dl_range=10**((dl-SETTINGS['threshold'])/20)
    rf_range=min(ul_range,dl_range)
    centers=model.centers
    spread=np.array([np.linalg.norm(model.ground[g]-centers[r],axis=1).max() for r,g in enumerate(model.groups)])
    seconds,jd,rot=model.times_rotation(10)
    whole=np.floor(jd);fraction=jd-whole
    # R maps TEME to ECEF, so ground vectors use its transpose.
    ground_teme=np.einsum('tij,ri->rtj',rot,centers)
    inclinations=np.arange(0,180+args.inclination_step/2,args.inclination_step)
    phases=np.arange(0,360,args.phase_step)
    results={kind:[{'available_samples':-1} for _ in range(5)] for kind in ['geometry','rf']}
    A=6378.137;E2=6.69437999014e-3;B=A*math.sqrt(1-E2)
    normal_offset=math.atan(E2/(2*math.sqrt(1-E2)))
    relaxed_elevation=math.radians(SETTINGS['minElevation'])-normal_offset
    total=len(inclinations)*len(phases);done=0;errors=0
    print('Deterministic SGP4 family',total,'inclination/phase pairs;8640 time samples;continuous RAAN maximization',flush=True)
    print('Optimistic RF range',rf_range,'km; regional envelope radii',spread.tolist(),flush=True)
    for inc in inclinations:
        for anomaly in phases:
            row=dict(model.rows[0],INCLINATION=str(float(inc)),RA_OF_ASC_NODE='0',MEAN_ANOMALY=str(float(anomaly)))
            sat=Satrec();initialize(sat,row);err,p,_=sat.sgp4_array(whole,fraction)
            if np.any(err):errors+=1;continue
            rs=np.linalg.norm(p,axis=1)
            # Conservative WGS84 geometry range: smallest surface radius and
            # the maximal geodetic/geocentric normal-angle difference.
            geometric=-B*np.sin(relaxed_elevation)+np.sqrt(rs*rs-B*B*np.cos(relaxed_elevation)**2)
            for r in range(5):
                for kind,limit in [('geometry',geometric+spread[r]),('rf',rf_range+spread[r])]:
                    count,node=best_raan(p,ground_teme[r],np.asarray(limit))
                    if count>results[kind][r]['available_samples']:
                        results[kind][r]=dict(available_samples=count,single_satellite_availability_fraction=count/len(seconds),
                            ten_satellite_union_upper_bound_fraction=min(1.,10*count/len(seconds)),
                            inclination_deg=float(inc),mean_anomaly_deg=float(anomaly),raan_deg=node)
            done+=1
        print('Inclination',float(inc),'complete;',done,'/',total,'best RF bound',
              [round(x['ten_satellite_union_upper_bound_fraction'],4) for x in results['rf']],flush=True)
    active=json.loads((ROOT/'data/orbit-design.json').read_text())
    raans=active.get('raan_deg',model.raans.tolist());anomalies=active['mean_anomaly_deg']
    positions=np.array([model.propagate(dict(row,RA_OF_ASC_NODE=str(float(node))),anomaly,jd,rot)
        for row,node,anomaly in zip(model.rows,raans,anomalies)])
    links=np.array([model.links(p) for p in positions])
    with tempfile.TemporaryDirectory(prefix='falak-inclination-audit-') as tmp:
        _,_,output=Allocator(tmp).score(links,np.arange(10),True)
    best=output[0];available=best>0;any_eligible=(links>0).any(axis=0)
    users=[dict(id=u['id'],region_index=u['region_index'],availability_fraction=float(available[:,i].mean()),
        optimistic_any_satellite_eligible_fraction=float(any_eligible[:,i].mean())) for i,u in enumerate(model.users)]
    regions=[dict(index=r,name=model.meta['regions'][r]['name'],users=len(g),envelope_radius_km=float(spread[r]),
        geometry_bound=results['geometry'][r],rf_bound=results['rf'][r]) for r,g in enumerate(model.groups)]
    report=dict(schema=1,id='deterministic-inclination-feasibility-20261206',enabled=False,adopted=False,
        source_omm_sha256=model.source_hash,users_sha256=model.users_hash,active_design_id=active['id'],
        target=dict(minimum_each_user_availability_fraction=.95,maximum_each_user_outage_fraction=.05,
                    geometric_coverage_floor_fraction=.90),
        method='Deterministic inclination/phase grid; continuous RAAN interval-overlap maximization; regional envelope and union bounds',
        numerical_boundary_tolerance=dict(cosine_outward=1e-12,purpose='Conservative inclusion of touching interval endpoints'),
        grid=dict(inclination_step_deg=args.inclination_step,phase_step_deg=args.phase_step,
                  inclination_range_deg=[0,180],phase_range_deg=[0,360],configurations=total,sgp4_errors=errors),
        evaluation=dict(epoch=model.meta['epoch'],duration_s=86400,step_s=10,samples=8640,sample_interval='[0,86400)'),
        fixed_inputs=dict(mean_motion_rev_day=14.8,eccentricity=1e-7,satellite_count=10,settings=SETTINGS,
            note='All source elements except tested inclination, RAAN and phase remain fixed. No altitude or RF setting changes.'),
        rf_range_bound=dict(ul_boresight_max_range_km=ul_range,dl_boresight_max_range_km=dl_range,
            limiting_max_range_km=rf_range,bottleneck='downlink',snr_threshold_db=SETTINGS['threshold']),
        regions=regions,
        active_actual_audit=dict(mean_availability_fraction=float(available.mean()),worst_user_availability_fraction=float(available.mean(axis=0).min()),
            best_user_availability_fraction=float(available.mean(axis=0).max()),users=users),
        interpretation='Each user is bounded by its regional envelope. For any ten satellites from the tested inclination/phase family, even independently optimal continuous RAANs cannot exceed the reported union bound. Beam limits, overlap, scheduling and separation are relaxed.',
        continuous_angle_scope='RAAN is maximized continuously at the sampled times. Inclination and mean anomaly remain a finite deterministic grid; this is not a certified global bound over all continuous angles.',
        limitations=['Bounds use 10-second samples, not continuous time.','No random proposals or stochastic orbital motion.',
            'The regional envelope deliberately increases the admissible range to cover all stored users.',
            'No new constellation is adopted; active source data and configuration remain unchanged.'],
        runtime_seconds=round(time.time()-started,3))
    assert not errors
    (ROOT/'data/inclination-search-report.json').write_text(json.dumps(report,indent=2)+'\n')
    print('FINAL bounds',[(r['name'],r['geometry_bound']['ten_satellite_union_upper_bound_fraction'],r['rf_bound']['ten_satellite_union_upper_bound_fraction']) for r in regions],flush=True)
    print('Actual worst user',report['active_actual_audit']['worst_user_availability_fraction'],'runtime',report['runtime_seconds'],flush=True)


if __name__=='__main__':main()
