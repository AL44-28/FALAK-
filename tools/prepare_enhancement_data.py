"""Validate and package the supplied TE311 enhancement for a static web tab.

This converter preserves the attachment's circular-orbit geometry and statistical
results. It does not calculate RF reliability or modify the SGP4 mission dataset.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.special import ndtr

DAY = 86400
STEP = 15
RADIUS = 6371.0
MU = 398600.4418
EARTH_RATE = 7.2921159e-5
NAMES = ["Suhail", "Thurayya", "Shira", "Jawza", "Nasr", "Barq", "Shihab", "Afaq", "Madar", "Saraj", "Badr", "Hilal", "Najm", "Saqr", "Sama"]
ARABIC = ["سهيل", "الثريا", "الشعرى", "الجوزاء", "النسر", "برق", "شهاب", "آفاق", "مدار", "سراج", "بدر", "هلال", "نجم", "صقر", "سماء"]
COLORS = ["#F0A8CD", "#E8CA65", "#61DCE2", "#74ACFF", "#65C9BD", "#EF8354", "#AF91F2", "#F3D78D", "#A6B9D8", "#62BAA8", "#A7E6C7", "#E5A9A3", "#D2DF90", "#7DC5EA", "#D9B3E8"]


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value) -> bytes:
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def compressed_asset(out: Path, filename: str, data: bytes) -> dict:
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    (out / filename).write_bytes(packed)
    return {"file": filename, "bytes": len(data), "sha256": sha256(data),
            "compressed_bytes": len(packed), "compressed_sha256": sha256(packed)}


def circular_positions(orbits: pd.DataFrame, times: np.ndarray) -> np.ndarray:
    """Independent vectorized circular two-body + Earth rotation evaluation."""
    a = RADIUS + orbits.altitude_km.to_numpy()
    inc = np.deg2rad(orbits.inclination_deg.to_numpy())
    node = np.deg2rad(orbits.raan_deg.to_numpy())[None, :] - EARTH_RATE * times[:, None]
    phase = np.deg2rad(orbits.initial_phase_deg.to_numpy())[None, :] + np.sqrt(MU / a**3)[None, :] * times[:, None]
    x = a * (np.cos(node) * np.cos(phase) - np.sin(node) * np.sin(phase) * np.cos(inc))
    y = a * (np.sin(node) * np.cos(phase) + np.cos(node) * np.sin(phase) * np.cos(inc))
    z = a * np.sin(phase) * np.sin(inc)
    return np.stack((x, y, z), axis=-1)


def visible(positions: np.ndarray, users: pd.DataFrame) -> np.ndarray:
    lat, lon = np.deg2rad(users.lat.to_numpy()), np.deg2rad(users.lon.to_numpy())
    normal = np.stack((np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)), axis=-1)
    line = positions[:, :, None, :].astype(np.float64) - RADIUS * normal[None, None, :, :]
    sine = np.einsum("tsuj,uj->tsu", line, normal) / np.linalg.norm(line, axis=-1)
    return sine >= np.sin(np.deg2rad(10.0))


def longest_gap(mask: np.ndarray) -> int:
    change = np.diff(np.r_[False, ~mask, False].astype(np.int8))
    start, end = np.flatnonzero(change == 1), np.flatnonzero(change == -1)
    return int(np.max(end - start, initial=0)) * STEP


def read_rows(path: Path) -> list[dict]:
    return pd.read_csv(path).to_dict("records")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="Extracted falak_te311 directory")
    parser.add_argument("--archive", type=Path, required=True, help="Original supplied ZIP, for provenance")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "data/enhancement")
    args = parser.parse_args()
    source, out = args.source, args.output
    data = source / "data"
    out.mkdir(parents=True, exist_ok=True)
    metadata = json.loads((data / "metadata.json").read_text())
    if metadata["selected_design"] != "candidate" or not metadata["candidate_accepted"]:
        raise ValueError("This integration expects the accepted candidate in the supplied package")
    orbits = pd.read_csv(data / "enhanced_orbits.csv")
    before_orbits = pd.read_csv(source / "reproduce/input_orbits.csv")
    users = pd.read_csv(source / "reproduce/users.csv")
    components = pd.read_csv(data / "normal_components.csv.gz")
    bins = pd.read_csv(data / "time_bins.csv.gz")
    daily = pd.read_csv(data / "daily_metrics.csv")
    results = pd.read_csv(data / "user_results.csv")
    regions = pd.read_csv(data / "region_results.csv")
    component_groups = dict(tuple(components.groupby(["design", "user_id", "day"], sort=False)))
    bin_groups = dict(tuple(bins.groupby(["design", "user_id", "day"], sort=False)))
    daily_groups = dict(tuple(daily.groupby(["design", "user_id", "day"], sort=False)))
    with np.load(data / "enhanced_orbits.npz", allow_pickle=False) as source_npz:
        times = source_npz["time_s"].copy()
        positions = source_npz["pos_ecef"].copy()
        ids = source_npz["satellite_id"].copy()
    assert positions.shape == (40320, 15, 3) and positions.dtype == np.float32
    assert np.array_equal(ids, np.arange(1, 16))
    assert np.array_equal(times, np.arange(24 * DAY, 31 * DAY, STEP))
    assert np.isfinite(positions).all() and len(users) == 100
    assert np.all(orbits.altitude_km == 1950) and np.all(orbits.inclination_deg == 26)
    assert np.array_equal(orbits.satellite.to_numpy(), ids)
    assert users.source_id.nunique() == 100
    assert users.groupby("region").size().to_dict() == {"Abha": 10, "Dammam": 20, "Jeddah": 25, "Madinah": 15, "Riyadh": 30}

    # The existing mission stays intact. Establish whether these are the same
    # synthetic user coordinates before attaching existing labels to this tab.
    base_meta = json.loads((Path(__file__).resolve().parents[1] / "data/meta.json").read_text())
    base_users = {u["source_id"]: u for u in base_meta["users"]}
    assert all(u.source_id in base_users and u.region == base_users[u.source_id]["region"]
               and abs(u.lat - base_users[u.source_id]["lat"]) < 1e-10
               and abs(u.lon - base_users[u.source_id]["lon"]) < 1e-10
               for u in users.itertuples())

    exact_candidate = circular_positions(orbits, times)
    before_positions = circular_positions(before_orbits, times)
    position_error = np.linalg.norm(positions.astype(float) - exact_candidate, axis=-1)
    assert position_error.max() < .001
    coverage = {key: np.empty((len(times), 100), dtype=bool) for key in ("before", "candidate")}
    mismatched_quantized_access = 0
    maximum_density_mass_error = 0.0
    maximum_cdf_bin_error = 0.0
    maximum_component_parameter_error = 0.0
    checks = 0
    edges = np.arange(0.0, 24.00001, .25)
    n = DAY // STEP
    # Ten users per chunk keeps the geometry validation's memory bounded.
    for start in range(0, 100, 10):
        group = users.iloc[start:start + 10]
        original_mask = visible(exact_candidate, group)
        packaged_mask = visible(positions, group)
        mismatched_quantized_access += int(np.count_nonzero(original_mask != packaged_mask))
        for design, masks in (("candidate", packaged_mask), ("before", visible(before_positions, group))):
            any_access = masks.any(axis=1)
            coverage[design][:, start:start + len(group)] = any_access
            for local_index, user in enumerate(group.itertuples()):
                expected_result = results[(results.design == design) & (results.user_id == user.source_id)].iloc[0]
                np.testing.assert_allclose(any_access[:, local_index].mean(), expected_result.geometric_availability, atol=1e-12, rtol=0)
                assert longest_gap(any_access[:, local_index]) == expected_result.max_gap_s
                for d in range(1, 8):
                    key = (design, user.source_id, d)
                    q = component_groups[key]
                    b = bin_groups[key].sort_values("bin_start_h")
                    m = daily_groups[key].iloc[0]
                    assert len(b) == 96 and len(q) == m.windows
                    np.testing.assert_allclose(q.weight.sum(), 1, atol=2e-13, rtol=0)
                    duration = q.access_end_h.to_numpy() - q.access_start_h.to_numpy()
                    expected_mu = (q.access_start_h.to_numpy() + q.access_end_h.to_numpy()) / 2
                    expected_sigma = duration / np.sqrt(12)
                    maximum_component_parameter_error = max(maximum_component_parameter_error, float(np.max(np.abs(q.mu_h.to_numpy() - expected_mu))), float(np.max(np.abs(q.sigma_h.to_numpy() - expected_sigma))))
                    np.testing.assert_allclose(q.mu_h, expected_mu, atol=1e-12, rtol=0)
                    np.testing.assert_allclose(q.sigma_h, expected_sigma, atol=1e-12, rtol=0)
                    np.testing.assert_allclose(q.weight, duration / duration.sum(), atol=1e-12, rtol=0)
                    mu, sigma = q.mu_h.to_numpy(), q.sigma_h.to_numpy()
                    z = ndtr((24 - mu) / sigma) - ndtr(-mu / sigma)
                    np.testing.assert_allclose(q.truncation_mass, z, atol=1e-12, rtol=0)
                    cdf = ((ndtr((edges[:, None] - mu) / sigma) - ndtr(-mu / sigma)) * (q.weight.to_numpy() / z)).sum(axis=1)
                    masses = np.diff(cdf)
                    maximum_density_mass_error = max(maximum_density_mass_error, abs(float(masses.sum()) - 1))
                    maximum_cdf_bin_error = max(maximum_cdf_bin_error, float(np.max(np.abs(masses - b.normal_mass.to_numpy()))))
                    np.testing.assert_allclose(masses, b.normal_mass, atol=1e-12, rtol=0)
                    start_frame = (d - 1) * n
                    for sat in range(15):
                        pass_changes = np.diff(np.r_[False, masks[start_frame:start_frame + n, sat, local_index], False].astype(np.int8))
                        starts = np.flatnonzero(pass_changes == 1) * STEP / 3600
                        ends = np.flatnonzero(pass_changes == -1) * STEP / 3600
                        actual = q[q.satellite == sat + 1].sort_values("access_start_h")
                        np.testing.assert_allclose(actual.access_start_h, starts, atol=1e-12, rtol=0)
                        np.testing.assert_allclose(actual.access_end_h, ends, atol=1e-12, rtol=0)
                    raw_count = masks[start_frame:start_frame + n, :, local_index].sum(axis=1)
                    empirical = raw_count.reshape(96, 60).sum(axis=1)
                    empirical = empirical / empirical.sum()
                    actual_coverage = any_access[start_frame:start_frame + n, local_index].reshape(96, 60).mean(axis=1)
                    np.testing.assert_allclose(empirical, b.empirical_mass, atol=1e-12, rtol=0)
                    np.testing.assert_allclose(actual_coverage, b.geometric_coverage_fraction, atol=1e-12, rtol=0)
                    np.testing.assert_allclose(raw_count.reshape(96, 60).mean(axis=1), b.mean_visible_satellites, atol=1e-12, rtol=0)
                    normal_tv = float(.5 * np.abs(masses.reshape(8, 12).sum(axis=1) - .125).sum())
                    np.testing.assert_allclose(normal_tv, m.normal_uniform_tv_3h, atol=1e-12, rtol=0)
                    np.testing.assert_allclose(actual_coverage.mean(), m.geometric_availability, atol=1e-12, rtol=0)
                    checks += 1
        print(f"Validated {start + len(group)}/100 users", flush=True)
    assert mismatched_quantized_access == 0, "Stored float32 trajectory changes visibility classification"

    # Recalculate regional summaries rather than relying only on headline values.
    for row in regions.itertuples():
        sub = results[(results.design == row.design) & (results.region == row.region)]
        assert len(sub) == row.users
        for field, value in (("mean_availability", sub.geometric_availability.mean()),
                             ("worst_availability", sub.geometric_availability.min()),
                             ("max_gap_s", sub.max_gap_s.max()),
                             ("normal_uniform_tv_3h", sub.normal_uniform_tv_3h.mean())):
            np.testing.assert_allclose(getattr(row, field), value, atol=1e-12, rtol=0)

    days = []
    for day in range(1, 8):
        day_positions = np.ascontiguousarray(positions[(day - 1) * n:day * n], dtype="<f4")
        pos_file = compressed_asset(out, f"day-{day}.positions.f32.gz", day_positions.tobytes(order="C"))
        records = {}
        for user in users.itertuples():
            entry = {"region": user.region}
            for design in ("before", "candidate"):
                key = (design, user.source_id, day)
                entry[design] = {
                    "components": component_groups[key].to_dict("records"),
                    "bins": bin_groups[key].sort_values("bin_start_h").to_dict("records"),
                    "daily": daily_groups[key].to_dict("records")[0],
                }
            records[user.source_id] = entry
        analysis_file = compressed_asset(out, f"day-{day}.analysis.json.gz", json_bytes({"day": day, "users": records}))
        days.append({"day": day, "simulation_day": day + 23, "start_time_s": int(times[(day - 1) * n]),
                     "sample_seconds": STEP, "shape": [n, 15, 3],
                     "positions": pos_file["file"], "positions_asset": pos_file,
                     "analysis": analysis_file["file"], "analysis_asset": analysis_file})

    satellites = [{"id": int(row.satellite), "index": int(row.satellite) - 1,
                   "name": NAMES[int(row.satellite) - 1], "arabic": ARABIC[int(row.satellite) - 1],
                   "color": COLORS[int(row.satellite) - 1], "synthetic": True,
                   "altitude_km": float(row.altitude_km), "inclination_deg": float(row.inclination_deg),
                   "raan_deg": float(row.raan_deg), "initial_phase_deg": float(row.initial_phase_deg)}
                  for row in orbits.itertuples()]
    region_list = [{"name": r["name"], "lat": r["lat"], "lon": r["lon"], "color": r["color"],
                    "user_count": int((users.region == r["name"]).sum())} for r in base_meta["regions"]]
    overall = {}
    for design in ("before", "candidate"):
        selected = results[results.design == design]
        overall[design] = {"mean_geometric_availability": float(selected.geometric_availability.mean()),
                           "worst_geometric_availability": float(selected.geometric_availability.min()),
                           "max_gap_s": int(selected.max_gap_s.max()),
                           "normal_uniform_tv_3h": float(selected.normal_uniform_tv_3h.mean()),
                           "empirical_uniform_tv_3h": float(selected.empirical_uniform_tv_3h.mean()),
                           "covered_user_samples": int(coverage[design].sum()),
                           "total_user_samples": int(coverage[design].size)}
    improvement = 100 * (1 - overall["candidate"]["normal_uniform_tv_3h"] / overall["before"]["normal_uniform_tv_3h"])
    downloads = {}
    for name, location in (("enhanced_orbits.csv", data / "enhanced_orbits.csv"),
                           ("region_results.csv", data / "region_results.csv"),
                           ("user_results.csv", data / "user_results.csv"),
                           ("daily_metrics.csv", data / "daily_metrics.csv"),
                           ("users.csv", source / "reproduce/users.csv")):
        shutil.copyfile(location, out / name)
        b = (out / name).read_bytes()
        downloads[name] = {"file": name, "bytes": len(b), "sha256": sha256(b)}
    source_files = {}
    for name in ("enhanced_orbits.npz", "enhanced_orbits.csv", "region_results.csv", "user_results.csv", "daily_metrics.csv", "normal_components.csv.gz", "time_bins.csv.gz", "metadata.json"):
        raw = (data / name).read_bytes()
        source_files[name] = {"bytes": len(raw), "sha256": sha256(raw)}
    archive = args.archive.read_bytes()
    validation = {
        "schema": 1, "status": "passed", "source_archive_sha256": sha256(archive),
        "all_positions_finite": True, "original_float32_preserved": True,
        "maximum_position_difference_from_independent_model_km": float(position_error.max()),
        "visibility_changes_due_to_float32": mismatched_quantized_access,
        "validated_user_design_days": checks, "validated_geometry_user_samples_per_design": 4032000,
        "candidate_all_sampled_users_covered": bool(coverage["candidate"].all()),
        "all_normal_components_match_actual_pass_windows": True,
        "maximum_normal_component_parameter_error": maximum_component_parameter_error,
        "maximum_daily_normal_mass_error": maximum_density_mass_error,
        "maximum_normal_cdf_bin_error": maximum_cdf_bin_error,
        "original_user_coordinates_match": True, "summaries": overall,
        "limitations": ["Geometric visibility only; no RF service, packet capacity or handover result.",
                        "15-second samples do not certify uninterrupted coverage between samples.",
                        "Evaluation data also participated in acceptance; not independent future certification.",
                        "The before design belongs to this 1950 km attachment, not the site's SGP4 Mission Control baseline."]}
    (out / "validation.json").write_bytes(json_bytes(validation))
    manifest = {
        "schema": 1, "id": "falak-te311-normal-uniform-attachment-20261207", "title": "Enhancement FALAK",
        "source": {"filename": args.archive.name, "sha256": sha256(archive), "bytes": len(archive), "files": source_files},
        "metadata": metadata, "selected_design": "candidate", "epoch": metadata["epoch"],
        "earth_model": metadata["earth_model"], "earth_radius_km": RADIUS, "gravitational_parameter_km3_s2": MU,
        "physical": {"earth_radius_km": RADIUS, "mu_km3_s2": MU, "earth_rotation_rad_s": EARTH_RATE},
        "earth_rotation_rad_s": EARTH_RATE, "elevation_threshold_deg": 10,
        "sample_seconds": STEP, "frame_count": len(times), "frames_per_day": n,
        "start_time_s": int(times[0]), "last_time_s": int(times[-1]), "day_duration_s": DAY,
        "last_day_sample_s": DAY - STEP, "position_format": "little-endian float32; frame, satellite, xyz; ECEF km",
        "satellites": satellites, "users": [{"id": u.source_id, "region": u.region, "lat": u.lat, "lon": u.lon} for u in users.itertuples()],
        "regions": region_list, "days": days,
        "summaries": {"regions": regions.to_dict("records"), "users": results.to_dict("records"),
                      "overall": overall, "uniformity_error_reduction_percent": improvement},
        "downloads": downloads, "validation": "validation.json", "scope": validation["limitations"],
        "uniform_reference": {"start_h": 0, "end_h": 24, "pdf_per_h": 1 / 24, "mean_h": 12, "variance_h2": 48},
    }
    (out / "manifest.json").write_bytes(json_bytes(manifest))
    print(json.dumps({"output": str(out), "validation": validation, "uniformity_error_reduction_percent": improvement}, indent=2))


if __name__ == "__main__":
    main()
