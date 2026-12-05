"""Propagate unchanged FALAK OMM elements for eight real 3-hour windows.

Run: python tools/build_probability_data.py
Dependencies: numpy, skyfield, sgp4. Visitors need no local Python.
"""
from pathlib import Path
from datetime import datetime, timezone
import csv, gzip, hashlib, json
import numpy as np
from skyfield.api import EarthSatellite, load, wgs84
from skyfield.framelib import itrs
from skyfield.sgp4lib import TEME

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data' / 'probability'
OUT.mkdir(exist_ok=True)
meta = json.loads((ROOT/'data/meta.json').read_text())
rows = list(csv.DictReader((ROOT/'data/omm.csv').open()))
ts = load.timescale(builtin=True)
epoch = datetime.fromisoformat(meta['epoch'].replace('Z', '+00:00'))
seconds = np.arange(0, 86401, 10)
t0 = ts.from_datetime(epoch)
times = ts.tt_jd(t0.tt + seconds/86400)
N = len(seconds)
arrays = {name:np.empty((N,10,3),dtype='<f8') for name in ['pos_ecef','pos_teme','vel_teme','geodetic']}
for s,row in enumerate(rows):
    sat = EarthSatellite.from_omm(ts,row)
    g = sat.at(times)
    assert all(m is None for m in g.message), g.message
    arrays['pos_ecef'][:,s] = g.frame_xyz(itrs).km.T
    lat,lon = wgs84.latlon_of(g)
    arrays['geodetic'][:,s] = np.array([lat.degrees,lon.degrees,wgs84.height_of(g).km]).T
    # SGP4 epoch input is UTC, not UT1. Use explicit UTC Julian dates.
    jd = 2440587.5 + epoch.timestamp()/86400 + seconds/86400
    whole = np.floor(jd); frac=jd-whole
    err,p,v = sat.model.sgp4_array(whole,frac)
    assert not np.any(err), err
    arrays['pos_teme'][:,s], arrays['vel_teme'][:,s] = p,v
    print('SGP4:',row['OBJECT_NAME'],flush=True)
rotation = np.einsum('abn,cbn->nac',itrs.rotation_at(times),TEME.rotation_at(times))
arrays['teme_to_itrs'] = rotation.astype('<f8')
raw=bytearray();desc={}
for name,a in arrays.items():
    assert np.isfinite(a).all(),name
    while len(raw)%8:raw.append(0)
    desc[name]={'offset':len(raw),'shape':list(a.shape),'length':int(a.size),'dtype':'f8'}
    raw.extend(a.tobytes())
(OUT/'states.bin.gz').write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
original=gzip.decompress((ROOT/'data/simulation.bin.gz').read_bytes())
d=meta['binary']['arrays']['pos_ecef']
old=np.frombuffer(original,dtype='<f8',count=d['length'],offset=d['offset']).reshape(-1,10,3)
error=float(np.max(np.linalg.norm(arrays['pos_ecef'][:601]-old[::10],axis=-1)))
assert error<.002,error
manifest={'schema':1,'epoch':meta['epoch'],'step_s':10,'duration_s':86400,'window_s':10800,'samples':N,'arrays':desc,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'source_omm_sha256':hashlib.sha256((ROOT/'data/omm.csv').read_bytes()).hexdigest(),'crosscheck_max_error_km':error,'propagation':'SGP4 / Skyfield WGS84 ITRS; unchanged original OMM elements','synthetic':True}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
for row in rows:
    for key in row:
        if key not in ('OBJECT_NAME','OBJECT_ID','EPOCH','CLASSIFICATION_TYPE'):
            row[key]=float(row[key])
(OUT/'omm.json').write_text(json.dumps(rows,indent=2)+'\n')
print('Validated',N,'samples; original overlap error',error,'km',flush=True)
