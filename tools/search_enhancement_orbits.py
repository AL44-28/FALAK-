#!/usr/bin/env python3
"""Reproduce the deterministic Saudi-access refinement adopted on 2026-12-07.

Requires NumPy. This script only writes to --output-dir; it never changes the
active dashboard. The captured seed is the result of a preceding deterministic
phase-only screen. Its original uploaded elements and provenance are included
in the output so the seed is explicit, rather than a hidden random choice.

Example:
    python tools/search_enhancement_orbits.py --output-dir /tmp/falak-search

This is a finite local coordinate search, not Monte Carlo and not a proof of a
global optimum. The Bernoulli connection indicator is evaluated over sampled
user-time states. Geometry is circular two-body motion in an Earth-rotating
frame; coverage means elevation >= 10 degrees, not an RF service guarantee.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
from pathlib import Path

os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")
import numpy as np


SOURCE_RAAN = [64, 165, 124, 214, 248, 167, 259, 94, 59, 320, 30, 348, 353, 260, 205]
SOURCE_PHASE = [7, 119, 205, 332, 230, 65, 119, 290, 70, 15, 150, 294, 240, 175, 288]
SEED_PHASE = [7, 124, 205, 342, 215, 70, 109, 290, 70, 15, 150, 299, 235, 160, 298]


def inside_ring(query: np.ndarray, ring: np.ndarray) -> np.ndarray:
    """Even-odd point inclusion, matching the independent territory audit."""
    inside = np.zeros(len(query), dtype=bool)
    for a, b in zip(ring[:-1], ring[1:]):
        if a[1] == b[1]:
            continue
        crosses = (a[1] > query[:, 1]) != (b[1] > query[:, 1])
        edge_lon = (b[0] - a[0]) * (query[:, 1] - a[1]) / (b[1] - a[1]) + a[0]
        inside ^= crosses & (query[:, 0] < edge_lon)
    return inside


def screening_points(root: Path, manifest: dict) -> tuple[np.ndarray, int]:
    geo = json.loads((root / "assets/saudi.geojson").read_text())
    ring = np.asarray(geo["features"][0]["geometry"]["coordinates"][0], float)
    # The source screen selects integer-degree interior points from the audited
    # 0.25-degree lattice and includes every original polygon boundary vertex.
    lons = np.arange(np.floor(ring[:, 0].min()), np.ceil(ring[:, 0].max()) + 1)
    lats = np.arange(np.floor(ring[:, 1].min()), np.ceil(ring[:, 1].max()) + 1)
    xx, yy = np.meshgrid(lons, lats)
    query = np.column_stack((xx.ravel(), yy.ravel()))
    territory = np.unique(np.concatenate((query[inside_ring(query, ring)], ring[:-1])), axis=0)
    users = np.asarray([[u["lon"], u["lat"]] for u in manifest["users"]], float)
    return np.concatenate((users, territory)), len(users)


def refine(root: Path, output_dir: Path) -> dict:
    manifest_path = root / "data/enhancement/manifest.json"
    manifest = json.loads(manifest_path.read_text())
    names = [s["name"] for s in manifest["satellites"]]
    if len(names) != 15:
        raise ValueError("This recorded search requires the fifteen-satellite source design.")
    points, user_count = screening_points(root, manifest)
    lon, lat = np.deg2rad(points[:, 0]), np.deg2rad(points[:, 1])
    up = np.column_stack((np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)))
    times = np.arange(24 * 86400, 31 * 86400, 60.0)
    radius, altitude, mu, earth_rotation = 6371.0, 1950.0, 398600.4418, 7.2921159e-5
    semimajor = radius + altitude
    mean_motion = np.sqrt(mu / semimajor**3)
    inclination = np.deg2rad(33.0)
    elevation = np.deg2rad(10.0)
    cutoff = np.cos(np.arccos(radius / semimajor * np.cos(elevation)) - elevation)
    raan, phase = np.asarray(SOURCE_RAAN, float), np.asarray(SEED_PHASE, float)

    def visibility(sat: int, trial_phase=None, trial_raan=None) -> np.ndarray:
        argument = np.deg2rad(phase[sat] if trial_phase is None else trial_phase) + mean_motion * times
        node = np.deg2rad(raan[sat] if trial_raan is None else trial_raan) - earth_rotation * times
        cz, sz, co, so = np.cos(argument), np.sin(argument), np.cos(node), np.sin(node)
        position = np.column_stack((co * cz - so * sz * np.cos(inclination),
                                    so * cz + co * sz * np.cos(inclination),
                                    sz * np.sin(inclination)))
        return position @ up.T >= cutoff

    def score(missing: np.ndarray) -> tuple[int, int, int]:
        losses = missing.sum(axis=0)
        # Lexicographic objective: protect city users, then worst territory
        # location, then the sum over territory locations. No artificial fills.
        return (int(losses[:user_count].sum()), int(losses[user_count:].max()),
                int(losses[user_count:].sum()))

    masks = np.asarray([visibility(s) for s in range(15)])
    counts = masks.sum(axis=0, dtype=np.int16)
    best = score(counts == 0)
    stages = []
    for stage_name, sweep_limit, moves in [
        ("coarse", 5, [-10, -5, -2, 2, 5, 10]),
        ("fine", 20, [-5, -2, -1, 1, 2, 5]),
    ]:
        accepted, evaluations = [], 0
        initial_score = best
        for sweep in range(sweep_limit):
            changed = False
            for dimension in ("raan", "phase"):
                for sat in range(15):
                    rest = counts - masks[sat]
                    essential = rest == 0
                    candidate_best, choice = best, None
                    for delta in moves:
                        trial = visibility(sat,
                            trial_phase=(phase[sat] + delta) % 360 if dimension == "phase" else None,
                            trial_raan=(raan[sat] + delta) % 360 if dimension == "raan" else None)
                        candidate_score = score(essential & ~trial)
                        evaluations += 1
                        if candidate_score < candidate_best:
                            candidate_best, choice = candidate_score, (delta, trial)
                    if choice is not None:
                        delta, trial = choice
                        counts, masks[sat] = rest + trial, trial
                        elements = raan if dimension == "raan" else phase
                        elements[sat] = (elements[sat] + delta) % 360
                        best, changed = candidate_best, True
                        accepted.append({"sweep": sweep, "dimension": dimension,
                                         "satellite": names[sat], "delta": delta, "score": best})
                    if best == (0, 0, 0):
                        break
                if best == (0, 0, 0):
                    break
            if not changed or best == (0, 0, 0):
                break
        stages.append({"name": stage_name, "moves_deg": moves, "sweep_limit": sweep_limit,
                       "initial_score": initial_score, "final_score": best,
                       "evaluations": evaluations, "accepted_moves": accepted})
        print(stage_name, "evaluations", evaluations, "score", best, flush=True)

    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / "candidate_orbits.csv"
    with output.open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["name", "altitude_km", "inclination_deg", "raan_deg", "phase_deg"])
        writer.writerows([names[s], 1950, 33, raan[s], phase[s]] for s in range(15))
    report = {
        "method": "Deterministic local coordinate search; no random proposals",
        "model": {"earth_radius_km": radius, "altitude_km": altitude, "inclination_deg": 33,
                  "mu_km3_s2": mu, "earth_rotation_rad_s": earth_rotation, "elevation_min_deg": 10},
        "seed": {"source_inclination_deg": 26, "source_raan_deg": SOURCE_RAAN,
                 "source_phase_deg": SOURCE_PHASE, "starting_phase_deg": SEED_PHASE,
                 "provenance": "Captured result of deterministic phase-only screen at 33 degrees; "
                               "phase offsets -45..45 degrees in 5-degree steps, six coordinate sweeps, "
                               "days 24..30 at 180 seconds, 48 sampled Saudi/user locations."},
        "screening": {"day_start": 24, "day_end_exclusive": 31, "sample_seconds": 60,
                      "users": user_count, "territory_points": len(points) - user_count,
                      "score": best, "user_availability": 1 - best[0] / (user_count * len(times)),
                      "worst_territory_availability": 1 - best[1] / len(times)},
        "stages": stages, "raan_deg": raan.tolist(), "phase_deg": phase.tolist(),
        "candidate_sha256": hashlib.sha256(output.read_bytes()).hexdigest(),
        "limitations": "Screening is sampled geometry only. Independently validate the full 0.25-degree "
                       "territory grid, boundary, all users at 15 seconds, and held-out day 31. "
                       "No continuous-time, RF-capacity, or collision-avoidance guarantee.",
    }
    (output_dir / "search_provenance.json").write_text(json.dumps(report, indent=2) + "\n")
    print(output)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    refine(args.root.resolve(), args.output_dir.resolve())
