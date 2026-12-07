"""Rebuild a derived Enhancement FALAK dataset from explicit physical orbits.

The supplied package remains the provenance ancestor. Its own `before` analysis
is copied unchanged. Only the candidate's circular-orbit positions and derived
geometric access-time statistics are rebuilt. Output must be a separate directory;
adopting that directory is a separate, deliberate release step.
"""
from __future__ import annotations

import argparse
import copy
import gzip
import json
import re
import shutil
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.special import ndtr

from prepare_enhancement_data import (
    DAY, STEP, RADIUS, MU, EARTH_RATE, circular_positions, compressed_asset,
    json_bytes, longest_gap, sha256,
)

ORBIT_COLUMNS = ["altitude_km", "inclination_deg", "raan_deg", "initial_phase_deg", "satellite"]
METRIC_COLUMNS = ["normal_uniform_tv_3h", "empirical_uniform_tv_3h",
                  "normal_uniform_cdf_max_error", "normal_mean_h", "normal_variance_h2"]


def unit_normals(lat, lon):
    la, lo = np.deg2rad(lat), np.deg2rad(lon)
    return np.column_stack((np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)))


def visibility_mask(positions, normals, elevation_deg=10.0):
    """Exact spherical elevation criterion, avoiding an enormous LOS xyz tensor."""
    sine = np.sin(np.deg2rad(elevation_deg))
    cosine = np.cos(np.deg2rad(elevation_deg))
    radius_squared = np.einsum("tsj,tsj->ts", positions, positions)
    threshold = RADIUS * cosine**2 + sine * np.sqrt(radius_squared - RADIUS**2 * cosine**2)
    dot = np.einsum("tsj,pj->tsp", positions, normals, optimize=True)
    return dot >= threshold[..., None]


def checked_asset(reference, descriptor):
    packed = (reference / descriptor["file"]).read_bytes()
    if sha256(packed) != descriptor["compressed_sha256"]:
        raise ValueError("Reference compressed checksum mismatch: " + descriptor["file"])
    raw = gzip.decompress(packed)
    if len(raw) != descriptor["bytes"] or sha256(raw) != descriptor["sha256"]:
        raise ValueError("Reference data checksum mismatch: " + descriptor["file"])
    return raw


def user_day_analysis(mask, user, day, elevation_deg):
    """One user's actual daily pass windows and their moment-matched densities."""
    edges = np.arange(0.0, 24.0001, .25)
    base = {"design": "candidate", "user_id": user["id"], "region": user["region"], "day": day}
    rows = []
    for sat in range(mask.shape[1]):
        changes = np.diff(np.r_[False, mask[:, sat], False].astype(np.int8))
        starts = np.flatnonzero(changes == 1) * STEP / 3600
        ends = np.flatnonzero(changes == -1) * STEP / 3600
        for start, end in zip(starts, ends):
            duration = float(end - start)
            mean, sigma = float((start + end) / 2), duration / np.sqrt(12)
            mass = float(ndtr((24 - mean) / sigma) - ndtr(-mean / sigma))
            rows.append({**base, "satellite": sat + 1, "access_start_h": float(start),
                         "access_end_h": float(end), "mu_h": mean, "sigma_h": float(sigma),
                         "duration_h": duration, "truncation_mass": mass})
    total_duration = sum(r["duration_h"] for r in rows)
    if total_duration <= 0:
        raise ValueError(f"No pass windows for {user['id']} on day {day}; density is undefined")
    for row in rows:
        row["weight"] = row["duration_h"] / total_duration
    mu = np.array([r["mu_h"] for r in rows])
    sigma = np.array([r["sigma_h"] for r in rows])
    weight = np.array([r["weight"] / r["truncation_mass"] for r in rows])
    masses = (np.diff(ndtr((edges[:, None] - mu) / sigma), axis=0) * weight).sum(axis=1)
    np.testing.assert_allclose(masses.sum(), 1, atol=2e-12, rtol=0)
    counts = mask.sum(axis=1)
    covered = counts > 0
    empirical = counts.reshape(96, 60).sum(axis=1)
    empirical = empirical / empirical.sum()
    geometric_fraction = covered.reshape(96, 60).mean(axis=1)
    mean_count = counts.reshape(96, 60).mean(axis=1)
    centers = (edges[:-1] + edges[1:]) / 2
    mean = float(masses @ centers)
    daily = {**base, "geometric_availability": float(covered.mean()),
             "normal_uniform_tv_3h": float(.5 * np.abs(masses.reshape(8, 12).sum(axis=1) - .125).sum()),
             "empirical_uniform_tv_3h": float(.5 * np.abs(empirical.reshape(8, 12).sum(axis=1) - .125).sum()),
             "normal_uniform_cdf_max_error": float(np.max(np.abs(np.cumsum(masses) - edges[1:] / 24))),
             "normal_mean_h": mean, "normal_variance_h2": float(masses @ ((centers - mean)**2)),
             "windows": len(rows)}
    bins = [{**base, "bin_start_h": float(edges[k]), "normal_mass": float(masses[k]),
             "empirical_mass": float(empirical[k]), "geometric_coverage_fraction": float(geometric_fraction[k]),
             "mean_visible_satellites": float(mean_count[k])} for k in range(96)]
    return {"components": rows, "bins": bins, "daily": daily}


def country_audit(positions, grid_path, threshold, times, satellites):
    with np.load(grid_path, allow_pickle=False) as archive:
        points = archive["points"].copy()
    if points.ndim != 2 or points.shape[1] != 2 or not np.isfinite(points).all():
        raise ValueError("Country grid must contain finite [longitude, latitude] points")
    normals = unit_normals(points[:, 1], points[:, 0])
    available = np.empty((len(times), len(points)), dtype=bool)
    each_satellite_ever_serves = np.zeros((len(satellites), len(points)), dtype=bool)
    min_visible = np.full(len(points), len(satellites), dtype=np.int16)
    max_visible = np.zeros(len(points), dtype=np.int16)
    per_satellite_active_samples = np.zeros(len(satellites), dtype=np.int64)
    for start in range(0, len(times), 256):
        masks = visibility_mask(positions[start:start + 256].astype(float), normals, threshold)
        count = masks.sum(axis=1)
        available[start:start + len(masks)] = count > 0
        each_satellite_ever_serves |= masks.any(axis=0)
        per_satellite_active_samples += masks.any(axis=2).sum(axis=0)
        min_visible = np.minimum(min_visible, count.min(axis=0))
        max_visible = np.maximum(max_visible, count.max(axis=0))
    rates = available.mean(axis=0)
    gaps = np.array([longest_gap(available[:, p]) for p in range(len(points))])
    worst = int(np.argmin(rates))
    return {"schema": 1, "scope": "Sampled geometric coverage of the supplied Saudi land grid; not RF reliability or a continuum guarantee",
            "grid_filename": grid_path.name, "grid_sha256": sha256(grid_path.read_bytes()),
            "points": len(points), "sample_seconds": STEP, "samples": len(times),
            "start_time_s": int(times[0]), "end_sample_time_s": int(times[-1]),
            "elevation_threshold_deg": threshold, "mean_grid_availability": float(rates.mean()),
            "worst_grid_availability": float(rates.min()), "maximum_grid_gap_s": int(gaps.max()),
            "all_grid_points_covered_at_every_sample": bool(available.all()),
            "minimum_visible_satellites": int(min_visible.min()), "maximum_visible_satellites": int(max_visible.max()),
            "worst_grid_point": {"lon": float(points[worst, 0]), "lat": float(points[worst, 1]),
                                 "availability": float(rates[worst]), "maximum_gap_s": int(gaps[worst])},
            "satellites": [{"id": sat["id"], "name": sat["name"],
                            "grid_points_ever_in_geometric_view": int(each_satellite_ever_serves[i].sum()),
                            "all_grid_points_seen_during_study": bool(each_satellite_ever_serves[i].all()),
                            "samples_with_any_saudi_grid_point_in_view": int(per_satellite_active_samples[i])}
                           for i, sat in enumerate(satellites)]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--orbits", type=Path, required=True, help="Explicit candidate physical orbit CSV")
    parser.add_argument("--reference", type=Path, default=Path(__file__).resolve().parents[1] / "data/enhancement")
    parser.add_argument("--output", type=Path, required=True, help="New temporary output directory; never the active reference")
    parser.add_argument("--design-id", required=True)
    parser.add_argument("--release-ready", action="store_true", help="Mark an explicitly selected design ready for adoption; default remains a study candidate")
    parser.add_argument("--country-grid", type=Path, help="NPZ points array, [longitude, latitude]")
    parser.add_argument("--design-report", type=Path, help="Selection/audit report bound to this candidate")
    parser.add_argument("--supporting-report", type=Path, action="append", default=[], help="Additional JSON evidence preserved with checksum; repeat as needed")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", args.design_id):
        raise ValueError("Design ID must be a filename-safe slug")
    reference, out = args.reference.resolve(), args.output.resolve()
    if out == reference or reference in out.parents:
        raise ValueError("Output must be separate from the active reference dataset")
    out.mkdir(parents=True, exist_ok=True)
    original_manifest_bytes = (reference / "manifest.json").read_bytes()
    old = json.loads(original_manifest_bytes)
    manifest = copy.deepcopy(old)
    orbits = pd.read_csv(args.orbits)
    # Search studies may use named spacecraft and phase_deg. Canonical exports
    # use the same names' local IDs and the explicit initial_phase_deg column.
    if "initial_phase_deg" not in orbits and "phase_deg" in orbits:
        orbits = orbits.rename(columns={"phase_deg": "initial_phase_deg"})
    if "satellite" not in orbits and "name" in orbits:
        name_to_id = {s["name"]: s["id"] for s in old["satellites"]}
        if not orbits.name.isin(name_to_id).all() or orbits.name.nunique() != len(old["satellites"]):
            raise ValueError("Candidate names must uniquely match the reference spacecraft")
        orbits["satellite"] = orbits.name.map(name_to_id)
    orbits = orbits.sort_values("satellite").reset_index(drop=True)
    if not set(ORBIT_COLUMNS).issubset(orbits.columns):
        raise ValueError("Missing required orbital columns")
    orbits = orbits[ORBIT_COLUMNS]
    if not np.isfinite(orbits.to_numpy()).all() or not np.array_equal(orbits.satellite, np.arange(1, len(old["satellites"]) + 1)):
        raise ValueError("Invalid physical orbital data or satellite IDs")
    if not ((orbits.altitude_km > 0).all() and (orbits.inclination_deg.between(0, 90)).all()
            and (orbits.raan_deg.between(0, 360, inclusive="left")).all()
            and (orbits.initial_phase_deg.between(0, 360, inclusive="left")).all()):
        raise ValueError("Orbital elements outside supported bounds")
    if old["sample_seconds"] != STEP or old["frames_per_day"] != DAY // STEP:
        raise ValueError("Unexpected reference sampling")
    if old["earth_radius_km"] != RADIUS or old["physical"]["mu_km3_s2"] != MU or old["earth_rotation_rad_s"] != EARTH_RATE:
        raise ValueError("Reference physical constants differ from this model")
    users = old["users"]
    normals = unit_normals([u["lat"] for u in users], [u["lon"] for u in users])
    times = np.arange(old["start_time_s"], old["last_time_s"] + STEP, STEP)
    exact = circular_positions(orbits, times)
    positions = exact.astype("<f4")
    n = old["frames_per_day"]
    union = np.empty((len(times), len(users)), dtype=bool)
    candidate_daily = []
    before_daily = []
    descriptors = []
    classification_changes = 0
    preserved_before_checks = 0
    for d, descriptor in enumerate(old["days"], start=1):
        raw = checked_asset(reference, descriptor["analysis_asset"])
        day_reference = json.loads(raw)
        block = positions[(d - 1) * n:d * n]
        mask = visibility_mask(block.astype(float), normals, old["elevation_threshold_deg"])
        exact_mask = visibility_mask(exact[(d - 1) * n:d * n], normals, old["elevation_threshold_deg"])
        classification_changes += int(np.count_nonzero(mask != exact_mask))
        union[(d - 1) * n:d * n] = mask.any(axis=1)
        per_user = {}
        for i, user in enumerate(users):
            candidate = user_day_analysis(mask[:, :, i], user, d, old["elevation_threshold_deg"])
            before = copy.deepcopy(day_reference["users"][user["id"]]["before"])
            per_user[user["id"]] = {"region": user["region"], "before": before, "candidate": candidate}
            assert before == day_reference["users"][user["id"]]["before"]
            preserved_before_checks += 1
            candidate_daily.append(candidate["daily"])
            before_daily.append(before["daily"])
        position_name = f"day-{d}.{args.design_id}.positions.f32.gz"
        analysis_name = f"day-{d}.{args.design_id}.analysis.json.gz"
        p = compressed_asset(out, position_name, np.ascontiguousarray(block).tobytes())
        a = compressed_asset(out, analysis_name, json_bytes({"day": d, "users": per_user}))
        descriptors.append({**descriptor, "positions": position_name, "analysis": analysis_name,
                            "positions_asset": p, "analysis_asset": a})
        print(f"Rebuilt day {d}/{len(old['days'])}", flush=True)

    daily_frame = pd.DataFrame(candidate_daily)
    candidate_results = []
    for i, user in enumerate(users):
        rows = daily_frame[daily_frame.user_id == user["id"]]
        candidate_results.append({"design": "candidate", "user_id": user["id"], "region": user["region"],
                                  "geometric_availability": float(union[:, i].mean()), "max_gap_s": longest_gap(union[:, i]),
                                  **{name: float(rows[name].mean()) for name in METRIC_COLUMNS}})
    before_results = copy.deepcopy([r for r in old["summaries"]["users"] if r["design"] == "before"])
    results = pd.DataFrame(before_results + candidate_results)
    candidate_frame = results[results.design == "candidate"]
    candidate_regions = []
    for name, group in candidate_frame.groupby("region"):
        candidate_regions.append({"design": "candidate", "region": name, "users": len(group),
                                  "mean_availability": float(group.geometric_availability.mean()),
                                  "worst_availability": float(group.geometric_availability.min()),
                                  "max_gap_s": int(group.max_gap_s.max()),
                                  "normal_uniform_tv_3h": float(group.normal_uniform_tv_3h.mean()),
                                  "empirical_uniform_tv_3h": float(group.empirical_uniform_tv_3h.mean()),
                                  "cdf_max_error": float(group.normal_uniform_cdf_max_error.mean()),
                                  "normal_mean_h": float(group.normal_mean_h.mean()),
                                  "normal_variance_h2": float(group.normal_variance_h2.mean())})
    before_regions = copy.deepcopy([r for r in old["summaries"]["regions"] if r["design"] == "before"])
    region_results = pd.DataFrame(before_regions + candidate_regions)
    overall = {"before": copy.deepcopy(old["summaries"]["overall"]["before"]),
               "candidate": {"mean_geometric_availability": float(union.mean()),
                             "worst_geometric_availability": float(union.mean(axis=0).min()),
                             "max_gap_s": int(candidate_frame.max_gap_s.max()),
                             "normal_uniform_tv_3h": float(candidate_frame.normal_uniform_tv_3h.mean()),
                             "empirical_uniform_tv_3h": float(candidate_frame.empirical_uniform_tv_3h.mean()),
                             "covered_user_samples": int(union.sum()), "total_user_samples": int(union.size)}}
    reduction = 100 * (1 - overall["candidate"]["normal_uniform_tv_3h"] / overall["before"]["normal_uniform_tv_3h"])
    acceptance = bool(overall["candidate"]["worst_geometric_availability"] >= overall["before"]["worst_geometric_availability"]
                      and overall["candidate"]["max_gap_s"] <= overall["before"]["max_gap_s"]
                      and overall["candidate"]["normal_uniform_tv_3h"] < overall["before"]["normal_uniform_tv_3h"])
    satellites = []
    for satellite, row in zip(old["satellites"], orbits.to_dict("records")):
        satellites.append({**satellite, **{k: float(row[k]) for k in ORBIT_COLUMNS if k != "satellite"}})
    orbit_bytes = orbits.to_csv(index=False).encode()
    (out / "enhanced_orbits.csv").write_bytes(orbit_bytes)
    results.to_csv(out / "user_results.csv", index=False)
    region_results.to_csv(out / "region_results.csv", index=False)
    pd.DataFrame(before_daily + candidate_daily).to_csv(out / "daily_metrics.csv", index=False)
    shutil.copyfile(reference / "users.csv", out / "users.csv")
    uploaded_orbits = reference / "uploaded_source_orbits.csv"
    if uploaded_orbits.exists():
        shutil.copyfile(uploaded_orbits, out / "uploaded_source_orbits.csv")
    elif not old.get("derived_design"):
        shutil.copyfile(reference / "enhanced_orbits.csv", out / "uploaded_source_orbits.csv")
    else:
        raise ValueError("Derived reference is missing its preserved uploaded orbit source")
    downloads = {}
    for name in ("enhanced_orbits.csv", "user_results.csv", "region_results.csv", "daily_metrics.csv", "users.csv", "uploaded_source_orbits.csv"):
        b = (out / name).read_bytes()
        downloads[name] = {"file": name, "bytes": len(b), "sha256": sha256(b)}
    model_error = float(np.linalg.norm(positions.astype(float) - exact, axis=-1).max())
    provenance = {"kind": "derived-physical-orbit-design", "reference_id": old["id"],
                  "reference_manifest_sha256": sha256(original_manifest_bytes),
                  "reference_metadata": copy.deepcopy(old["metadata"]),
                  "input_orbits_sha256": sha256(args.orbits.read_bytes()),
                  "published_orbits_sha256": sha256(orbit_bytes),
                  "tool": "tools/build_enhancement_design.py", "before_analysis_preserved": True,
                  "original_user_coordinates_preserved": True,
                  "changed_satellites": [{"id": a["id"], "name": a["name"],
                                          "before": {k: a[k] for k in ORBIT_COLUMNS if k != "satellite"},
                                          "after": {k: b[k] for k in ORBIT_COLUMNS if k != "satellite"}}
                                         for a, b in zip(old["satellites"], satellites)
                                         if any(a[k] != b[k] for k in ORBIT_COLUMNS if k != "satellite")]}
    provenance["geometry_differs_from_reference"] = bool(provenance["changed_satellites"])
    country = None
    if args.country_grid:
        print("Auditing Saudi grid", flush=True)
        country = country_audit(positions, args.country_grid, old["elevation_threshold_deg"], times, satellites)
        country["orbit_design_sha256"] = sha256(orbit_bytes)
        country["grid_source_filename"] = country["grid_filename"]
        country["grid_filename"] = "saudi-grid.npz"
        shutil.copyfile(args.country_grid, out / "saudi-grid.npz")
        (out / "country-validation.json").write_bytes(json_bytes(country))
        provenance["country_validation"] = "country-validation.json"
        provenance["country_grid"] = {"file": "saudi-grid.npz", "sha256": country["grid_sha256"]}
    if args.design_report:
        source_report = args.design_report.read_bytes()
        report = json.loads(source_report)
        if report.get("candidate_csv_sha256") != sha256(args.orbits.read_bytes()):
            raise ValueError("Design study is not bound to the input candidate CSV")
        (out / "design-study.json").write_bytes(source_report)
        provenance["design_study"] = {"file": "design-study.json", "sha256": sha256(source_report)}
    provenance["supporting_reports"] = []
    for path in args.supporting_report:
        report_bytes = path.read_bytes()
        json.loads(report_bytes)
        name = "evidence-" + path.name
        (out / name).write_bytes(report_bytes)
        provenance["supporting_reports"].append({"file": name, "sha256": sha256(report_bytes), "bytes": len(report_bytes)})
    scope = ["Geometric visibility only; RF service, packet capacity and handover are not evaluated.",
             "15-second samples do not certify continuous-time or entire-land-continuum coverage.",
             "This is a derived physical orbit design, not the unchanged uploaded candidate.",
             "The before comparison is the original attachment's 1950 km circular constellation, not SGP4 Mission Control.",
             "Study or evaluation data used for design acceptance does not certify future performance."]
    validation = {"schema": 1, "status": "passed", "design_id": args.design_id,
                  "all_positions_finite": bool(np.isfinite(positions).all()),
                  "maximum_position_difference_from_independent_model_km": model_error,
                  "visibility_changes_due_to_float32": classification_changes,
                  "validated_geometry_user_samples_per_design": int(union.size),
                  "candidate_all_sampled_users_covered": bool(union.all()),
                  "all_normal_components_match_actual_pass_windows": True,
                  "preserved_before_user_days": preserved_before_checks,
                  "original_user_coordinates_match": True, "summaries": overall,
                  "original_normal_uniform_acceptance_guard_passes": acceptance,
                  "limitations": scope}
    if country:
        validation["country_validation"] = "country-validation.json"
    manifest.update({"id": args.design_id, "days": descriptors, "satellites": satellites,
                     "derived_design": provenance, "downloads": downloads, "scope": scope,
                     "summaries": {"regions": region_results.to_dict("records"), "users": results.to_dict("records"),
                                   "overall": overall, "uniformity_error_reduction_percent": reduction},
                     "validation": "validation.json"})
    manifest["metadata"].update({"selected_design": "candidate", "candidate_accepted": bool(args.release_ready),
                                 "derived_design": True, "requires_release_adoption": not args.release_ready,
                                 "source_selection_days": old["metadata"].get("selection_days", []),
                                 "selection_days": old["metadata"].get("evaluation_days", []),
                                 "selection_day_note": "The regenerated study period participates in design assessment and acceptance; it is not held out for certification.",
                                 "moment_method": "Daily Normal-mixture mean and variance use the original 15-minute-bin midpoint approximation, not closed-form moments.",
                                 "original_normal_uniform_guard_passes": acceptance,
                                 "acceptance": "Physical orbit redesign; evaluate reported user and Saudi-grid geometry before explicit adoption. Not RF certification."})
    if country:
        manifest["country_validation"] = "country-validation.json"
        manifest["country_audit"] = {"file": "country-validation.json",
                                     "sha256": sha256((out / "country-validation.json").read_bytes()),
                                     "grid_points": country["points"],
                                     **{key: country[key] for key in ("samples", "sample_seconds", "elevation_threshold_deg", "scope", "mean_grid_availability",
                                         "worst_grid_availability", "maximum_grid_gap_s", "all_grid_points_covered_at_every_sample",
                                         "minimum_visible_satellites", "maximum_visible_satellites")}}
    (out / "manifest.json").write_bytes(json_bytes(manifest))
    (out / "validation.json").write_bytes(json_bytes(validation))
    altitude = ", ".join(f"{x:g}" for x in sorted(orbits.altitude_km.unique()))
    inclination = ", ".join(f"{x:g}" for x in sorted(orbits.inclination_deg.unique()))
    readme = f"""# Enhancement FALAK — derived physical orbit design

Design: `{args.design_id}`. This dataset was regenerated from explicit physical
orbital elements by `tools/build_enhancement_design.py`. It is a derived design,
not the unchanged uploaded candidate. The original attachment's SHA-256 and
source-file provenance remain in `manifest.json`; `derived_design` identifies
the immediate reference, orbit CSV and any attached design study.

- {len(satellites)} synthetic circular satellites; altitude(s) {altitude} km;
  inclination(s) {inclination}°.
- Spherical circular two-body dynamics with Earth rotation; no UTC epoch.
- The same {len(users)} synthetic user locations and original `before` analysis.
- {len(times):,} samples per satellite at {STEP}-second intervals across seven days.
- Geometric elevation threshold {old['elevation_threshold_deg']:g}°; no RF reliability,
  packet capacity or implemented handover claim.

Candidate mean sampled user availability: {100 * overall['candidate']['mean_geometric_availability']:.9f}%.
Worst-user availability: {100 * overall['candidate']['worst_geometric_availability']:.9f}%.
Longest sampled user gap: {overall['candidate']['max_gap_s']} s.
Normal-versus-Uniform discrepancy change: {reduction:.6f}% reduction (negative means worse).
The original Normal/Uniform acceptance guard passes: {acceptance}.

The PDF/CDF describes pass-time density, not connection probability. Every
candidate component is rebuilt from actual geometric pass windows. The comparison
called `before` is the attachment's preceding 1,950 km design, not SGP4 Mission Control.

Each day position file is gzip-compressed little-endian Float32 ECEF kilometres,
shape `[5760, {len(satellites)}, 3]`; the final stored time is 23:59:45. Never join
the last position to the first. Analysis shards preserve `before` rows and contain
regenerated candidate components, 15-minute bins and daily metrics. Checksums are
in the manifest. Downloadable CSVs are derived outputs except the unchanged users.

`validation.json` records numerical and preservation checks. If supplied,
`country-validation.json` reports sampled Saudi land-grid coverage. Sampling a grid
does not certify every land point or uninterrupted service between timestamps.
The study participates in design assessment; future performance is not certified.
"""
    (out / "README.md").write_text(readme)
    print(json.dumps({"output": str(out), "design_id": args.design_id,
                      "summaries": overall, "uniformity_error_reduction_percent": reduction,
                      "source_guard_passes": acceptance, "country": country}, indent=2))


if __name__ == "__main__":
    main()
