"""Replayable, deterministic inclination refinement and independent validation.

Requires the same numpy/sgp4/skyfield/g++ environment as optimize_phases.py.
The design and baseline JSON files must provide ten RAAN, mean anomaly and
inclination values. Source OMM, mean motion, RF and users are never rewritten.

Example:
  python tools/refine_orbit_inclinations.py --design seed.json \
    --baseline baseline.json --output study.json --validate
  python tools/refine_orbit_inclinations.py --replay-report study.json \
    --output replay.json --validate

The finite-grid search minimizes regional/expected-delivery deficits first,
then observed maximum outage among feasible designs. It is not a global
optimum, a Monte Carlo search, or a continuity guarantee. Validation reports
all differences, including regressions; it never becomes another search step.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import tempfile
import time

import numpy as np
from optimize_phases import Model, SETTINGS, minimum_separation
from probe_inclination_design import Evaluator


def fixed_design(value, model):
    result = {key: list(value[key]) for key in ['raan_deg', 'mean_anomaly_deg']}
    result['inclination_deg'] = list(value.get('inclination_deg',
                                    [float(r['INCLINATION']) for r in model.rows]))
    for key, upper in [('raan_deg', 360), ('mean_anomaly_deg', 360),
                       ('inclination_deg', 180)]:
        array = np.asarray(result[key], float)
        if array.shape != (10,) or not np.all(np.isfinite(array)) or np.any(array < 0) or np.any(array >= upper):
            raise ValueError(f'Invalid {key}: expected ten physical angles')
    return result


def times_and_rotation(model, step, day=0):
    if day == 0 and step % 10 == 0:
        return model.times_rotation(step, day)
    # The stored rotation array is sampled at 10 s. Never floor its indices
    # when validating at 5 s: recompute the actual rotations independently.
    from skyfield.api import load
    from skyfield.framelib import itrs
    from skyfield.sgp4lib import TEME
    seconds = np.arange(day * 86400, (day + 1) * 86400, step)
    jd = 2440587.5 + model.epoch.timestamp() / 86400 + seconds / 86400
    timescale = load.timescale(builtin=True)
    epoch = timescale.from_datetime(model.epoch)
    times = timescale.tt_jd(epoch.tt + seconds / 86400)
    rotation = np.einsum('abn,cbn->nac', itrs.rotation_at(times), TEME.rotation_at(times))
    return seconds, jd, rotation


def propagate(model, design, jd, rotation):
    positions = np.array([
        model.propagate(dict(model.rows[s],
                             INCLINATION=str(design['inclination_deg'][s]),
                             RA_OF_ASC_NODE=str(design['raan_deg'][s])),
                        design['mean_anomaly_deg'][s], jd, rotation)
        for s in range(10)])
    return positions, np.array([model.links(p) for p in positions])


def batch_score(evaluator, links, positions, designs):
    ids = np.ascontiguousarray(designs, dtype=np.int32)
    output = np.zeros((len(ids), 14))
    evaluator.lib.score(len(ids), links.shape[1], 0, ids.ctypes.data,
                        links.ctypes.data, positions.ctypes.data, output.ctypes.data)
    return output


def compare(baseline, candidate):
    delta = dict(
        regional_mean_availability=(np.array(candidate['regional_mean_availability']) -
                                    baseline['regional_mean_availability']).tolist(),
        mean_availability=candidate['mean_availability'] - baseline['mean_availability'],
        mean_expected_exchange=candidate['mean_expected_exchange'] - baseline['mean_expected_exchange'],
        maximum_user_gap_s=candidate['maximum_user_gap_s'] - baseline['maximum_user_gap_s'])
    return dict(difference=delta,
                all_regions_nonregression=all(v >= -1e-12 for v in delta['regional_mean_availability']),
                expected_exchange_nonregression=delta['mean_expected_exchange'] >= -1e-12,
                maximum_gap_improves=delta['maximum_user_gap_s'] < 0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--design', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--replay-report', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--offsets', default='-.05,-.02,-.01,0,.01,.02,.05')
    parser.add_argument('--sweeps', type=int, default=3)
    parser.add_argument('--beam', type=int, default=6)
    parser.add_argument('--step', type=int, default=10)
    parser.add_argument('--validate', action='store_true')
    args = parser.parse_args()
    began = time.time()
    model = Model()
    if args.replay_report:
        previous = json.loads(args.replay_report.read_text())
        experiment = previous['experiment']
        if previous['source_omm_sha256'] != model.source_hash or previous['users_sha256'] != model.users_hash:
            raise ValueError('Replay source hashes do not match the current unchanged dataset')
        radio_hash = hashlib.sha256(json.dumps(model.radio, sort_keys=True).encode()).hexdigest()
        if previous.get('radio_sha256', radio_hash) != radio_hash or previous.get('settings', SETTINGS) != SETTINGS:
            raise ValueError('Replay RF or network settings do not match the recorded study')
    else:
        if not args.design or not args.baseline:
            parser.error('Supply --design and --baseline, or --replay-report')
        experiment = dict(initial_design=json.loads(args.design.read_text()),
                          baseline_design=json.loads(args.baseline.read_text()),
                          offsets_deg=[float(x) for x in args.offsets.split(',')],
                          sweeps=args.sweeps, beam=args.beam, step_s=args.step)
    initial = fixed_design(experiment['initial_design'], model)
    baseline_design = fixed_design(experiment['baseline_design'], model)
    offsets = sorted(set(experiment['offsets_deg']))
    sweeps, beam, step = (experiment[k] for k in ['sweeps', 'beam', 'step_s'])
    if 0 not in offsets or not 1 <= sweeps <= 20 or not 1 <= beam <= 20 or step < 10 or step % 10 or 86400 % step:
        raise ValueError('Invalid finite-grid parameters')
    if any(not 0 < inc + offset < 180 for inc in initial['inclination_deg'] for offset in offsets):
        raise ValueError('An inclination trial leaves its physical domain')
    experiment.update(initial_design=initial, baseline_design=baseline_design)
    _, jd, rotation = times_and_rotation(model, step)
    with tempfile.TemporaryDirectory(prefix='falak-inclination-refine-') as temporary:
        evaluator = Evaluator(temporary)
        base_positions, base_links = propagate(model, baseline_design, jd, rotation)
        observed_reference = evaluator.score(base_links, base_positions, 0)
        reference = experiment.get('reference_metrics', observed_reference)
        for name in ['regional_mean_availability', 'mean_expected_exchange']:
            if not np.allclose(reference[name], observed_reference[name], atol=1e-10, rtol=0):
                raise ValueError('Stored reference disagrees with the re-propagated baseline')
        experiment['reference_metrics'] = reference
        floors = np.array(reference['regional_mean_availability'])
        packet_floor = reference['mean_expected_exchange']
        entries = [(s, round(initial['inclination_deg'][s] + offset, 4))
                   for s in range(10) for offset in offsets]
        positions = np.ascontiguousarray([
            model.propagate(dict(model.rows[s], INCLINATION=str(inc),
                                 RA_OF_ASC_NODE=str(initial['raan_deg'][s])),
                            initial['mean_anomaly_deg'][s], jd, rotation)
            for s, inc in entries])
        links = np.ascontiguousarray([model.links(p) for p in positions])
        width = len(offsets)
        pool = [tuple(s * width + offsets.index(0) for s in range(10))]
        evaluated, trace = {}, []

        def objective(values):
            if values[0] < 0:
                return (2, 1e9, 1e9)
            ratios = np.r_[values[3:8] / floors, values[8] / packet_floor]
            deficit = np.maximum(0, 1 - ratios)
            feasible = np.all(ratios >= 1)
            return (0 if feasible else 1,
                    values[1] if feasible else float(np.sum(deficit ** 2)), -values[2])

        for sweep in range(sweeps):
            proposals = set(pool)
            for row in pool:
                for satellite in range(10):
                    for k in range(width):
                        trial = list(row)
                        trial[satellite] = satellite * width + k
                        proposals.add(tuple(trial))
            missing = sorted(proposals - evaluated.keys())
            if missing:
                scores = batch_score(evaluator, links, positions, missing)
                # Protect against accidental multi-design output-stride errors.
                single = batch_score(evaluator, links, positions, missing[:1])[0]
                assert np.array_equal(single, scores[0])
                evaluated.update(zip(missing, scores))
            pool = sorted(proposals, key=lambda row: objective(evaluated[row]))[:beam]
            trace.append(dict(sweep=sweep + 1, new_designs=len(missing),
                              best_score=evaluated[pool[0]].tolist(),
                              inclination_deg=[entries[i][1] for i in pool[0]]))
            print('Sweep', sweep + 1, 'tested', len(missing), 'score', objective(evaluated[pool[0]]), flush=True)
        finalists = []
        for row in sorted(evaluated, key=lambda r: objective(evaluated[r]))[:beam]:
            design = dict(initial, inclination_deg=[entries[i][1] for i in row])
            xyz, p = propagate(model, design, jd, rotation)
            metrics = evaluator.score(p, xyz, 0)
            comparison = compare(reference, metrics)
            finalists.append(dict(design=design, metrics=metrics, comparison=comparison,
                                  sampled_minimum_separation=minimum_separation(xyz, step)))
        validation = []
        if args.validate:
            final_design = finalists[0]['design']
            for day, cadence in [(0, 5), (1, 10)]:
                _, validation_jd, validation_rotation = times_and_rotation(model, cadence, day)
                values = []
                for design in [baseline_design, final_design]:
                    xyz, p = propagate(model, design, validation_jd, validation_rotation)
                    values.append(evaluator.score(p, xyz, 0))
                validation.append(dict(day=day, step_s=cadence, start_s=day * 86400,
                                       end_exclusive_s=(day + 1) * 86400,
                                       baseline=values[0], candidate=values[1],
                                       **compare(*values)))
    report = dict(schema=1, method='Deterministic finite-grid coordinate refinement',
                  concepts=['Bernoulli eligibility indicator', 'Empirical expected value'],
                  source_omm_sha256=model.source_hash, users_sha256=model.users_hash,
                  radio_sha256=hashlib.sha256(json.dumps(model.radio, sort_keys=True).encode()).hexdigest(),
                  settings=SETTINGS, experiment=experiment, designs_tested=len(evaluated),
                  trace=trace, finalists=finalists, validation=validation,
                  elapsed_s=time.time() - began,
                  limitations=['Refined on one day; following-day and half-step results are validation, including any regressions.',
                               'Mean motion, eccentricity, source OMM, user coordinates and RF settings are fixed.',
                               'Screening uses expected-packet greedy allocation; adopted UI policy needs its independent JavaScript audit.',
                               'No global optimum or 95% availability claim. Sampled pair separation is not collision certification.'])
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + '\n')
    print('Saved', args.output, flush=True)


if __name__ == '__main__':
    main()
