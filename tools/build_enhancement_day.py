"""Build a one-day browser index without changing any archived orbit data."""
import json
from pathlib import Path
from statistics import mean

import numpy as np

from build_enhancement_design import (RADIUS, STEP, checked_asset, country_audit,
                                      json_bytes, longest_gap, sha256,
                                      unit_normals, visibility_mask)

ROOT = Path(__file__).resolve().parents[1] / "data" / "enhancement"


def build():
    source = json.loads((ROOT / "manifest.json").read_bytes())
    day = source["days"][0]
    frames, satellites, dims = day["shape"]
    assert (day["day"], frames, satellites, dims) == (1, 5760, 15, 3)
    assert STEP == day["sample_seconds"] == source["sample_seconds"] == 15
    assert RADIUS == source["earth_radius_km"]
    pos = np.frombuffer(checked_asset(ROOT, day["positions_asset"]), "<f4").reshape(day["shape"])
    analysis = json.loads(checked_asset(ROOT, day["analysis_asset"]))
    assert analysis["day"] == 1
    times = day["start_time_s"] + np.arange(frames) * STEP
    users = source["users"]
    up = unit_normals([u["lat"] for u in users], [u["lon"] for u in users])
    seen = visibility_mask(pos.astype(float), up, source["elevation_threshold_deg"]).any(axis=1)
    rows, regions = [], []
    for i, user in enumerate(users):
        for design in ("before", "candidate"):
            daily = analysis["users"][user["id"]][design]["daily"]
            assert daily["day"] == 1 and daily["region"] == user["region"]
            row = {key: daily[key] for key in ("user_id", "region", "design", "day",
                                              "geometric_availability", "normal_uniform_tv_3h")}
            if design == "candidate":
                assert abs(row["geometric_availability"] - seen[:, i].mean()) < 1e-10
                row["max_gap_s"] = longest_gap(seen[:, i])
            rows.append(row)
    for region in source["regions"]:
        group = [r for r in rows if r["region"] == region["name"] and r["design"] == "candidate"]
        assert len(group) == region["user_count"]
        regions.append(dict(region=region["name"], design="candidate", users=len(group),
                            worst_availability=min(r["geometric_availability"] for r in group),
                            max_gap_s=max(r["max_gap_s"] for r in group),
                            normal_uniform_tv_3h=mean(r["normal_uniform_tv_3h"] for r in group)))
    country = country_audit(pos, ROOT / "saudi-grid.npz", source["elevation_threshold_deg"],
                            times, source["satellites"])
    country["day"] = 1
    country["positions_sha256"] = day["positions_asset"]["sha256"]
    audit = json_bytes(country)
    name = "country-day-1.json"
    (ROOT / name).write_bytes(audit)
    result = {key: source[key] for key in ("schema", "id", "title", "epoch", "earth_model",
              "earth_radius_km", "physical", "elevation_threshold_deg", "sample_seconds",
              "frames_per_day", "day_duration_s", "last_day_sample_s", "position_format",
              "satellites", "users", "regions", "scope")}
    result.update(frame_count=frames, start_time_s=int(times[0]), last_time_s=int(times[-1]),
                  days=[day], derived_design=True, summaries=dict(users=rows, regions=regions),
                  country_audit=dict(file=name, sha256=sha256(audit), grid_points=country["points"],
                                     samples=frames, worst_grid_availability=country["worst_grid_availability"],
                                     maximum_grid_gap_s=country["maximum_grid_gap_s"]))
    (ROOT / "manifest-day-1.json").write_bytes(json_bytes(result))
    print(result["country_audit"])
    avg = [mean(r["normal_uniform_tv_3h"] for r in rows if r["design"] == d)
           for d in ("candidate", "before")]
    print("Uniformity error reduction (%):", 100 * (1 - avg[0] / avg[1]))


if __name__ == "__main__":
    build()
