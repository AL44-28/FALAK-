# Enhancement FALAK

This separate tab retains the user-supplied **FALAK_TE311_Normal_Uniform (6).zip**
as its provenance ancestor. The active design, `falak-saudi-33-20261207`, is a
**derived physical orbit design** evaluated across Saudi Arabia. It is not the
unchanged uploaded candidate. Mission Control's SGP4 trajectories, radio model,
allocation, saved Python workspaces and historical results remain separate.

## Active physical model

- 15 synthetic circular satellites at **1,950 km** and **33° inclination**.
- The same 100 saved user coordinates: Riyadh 30, Jeddah 25, Madinah 15,
  Dammam 20 and Abha 10.
- Spherical Earth with radius 6,371 km; circular two-body propagation with Earth
  rotation. This model is **not SGP4** and has no absolute UTC epoch.
- Geometric visibility requires elevation of at least 10°. No RF link budget,
  SNR, antenna beam, packet capacity or implemented handover is evaluated.
- Seven study days, source-relative days 24–30: 40,320 samples at 15-second
  intervals. Source-relative day 31 was evaluated separately.

IDs 1–15 map to Suhail, Thurayya, Shira, Jawza, Nasr, Barq, Shihab, Afaq, Madar,
Saraj, Badr, Hilal, Najm, Saqr and Sama. These are local synthetic identities,
not assigned NORAD catalog IDs. The current physical angles are in
[`enhanced_orbits.csv`](../data/enhancement/enhanced_orbits.csv). The uploaded
26° design is preserved in
[`uploaded_source_orbits.csv`](../data/enhancement/uploaded_source_orbits.csv).

## Saudi territory and saved users

| Metric | Uploaded 26° candidate | Derived 33° design | Separate next day |
|---|---:|---:|---:|
| Worst sampled Saudi grid-point availability | 96.875% | 99.866071% | 99.861111% |
| Longest sampled Saudi grid-point gap | 660 s | 120 s | 60 s |
| Saved 100 users: sampled availability | 100% | 100% | 100% |
| Saved users: longest sampled gap | 0 s | 0 s | 0 s |

The territory check uses **3,219 locations**, including points along Saudi
Arabia's boundary, at 15-second intervals. The derived design's mean grid-point
availability is **99.995343%**. Every individual satellite reaches every tested
location on each evaluated study day; this means a geometric access opportunity
at some time during the day, not simultaneous country-wide coverage by each
satellite. The country-wide union still has short gaps at some tested locations.

The 100% user figure concerns only the saved user locations and sampled instants.
It must not be relabeled 100% continuous coverage of all Saudi land or successful
RF connectivity. A finite grid cannot certify an entire geographical continuum;
sampling also cannot certify access between timestamps. Study or evaluation data
used to accept a design does not guarantee future performance.

The full [country audit](../data/enhancement/country-validation.json) and
[seven-day / next-day study](../data/enhancement/design-study.json) preserve the
scope and remaining gaps. The independent stored-Float32 check compares
**133,822,080 user/grid/time union states** against the Float64 study and finds
zero differences. Daily per-satellite coverage counts also match the independent
review. The minimum sampled satellite separation is **1,548.568 km**; it is a
sampled check, not collision-avoidance certification.

## Probability method and tradeoff

A Bernoulli indicator records whether at least one satellite meets the geometric
criterion for a selected location and time. Its empirical expected value is the
sampled availability. A **deterministic coordinate search** of RAAN and initial
phase prioritized user and Saudi-territory outage indicators; no Monte Carlo
search was used. The physical inclination was changed from 26° to 33°. Altitude,
number of satellites, elevation threshold and saved users were retained.

Normal/Uniform plots remain descriptive evaluations of actual access windows.
For each interval [a,b], a Normal component is moment-matched to a uniformly
sampled pass time: mean (a+b)/2 and variance (b−a)²/12. Components are conditioned
on the displayed domain and weighted by window duration. Their mixture is an
**access-time density**, not connection probability at an instant. Normal tails
never create additional geometric coverage.

The daily Uniform reference is U(0,24 h), with density 1/24 per hour, CDF t/24,
mean 12 h and variance 48 h². Eight three-hour probability masses are compared
with 1/8 using half the sum of absolute differences. Daily Normal-mixture means
and variances preserve the original 15-minute-bin midpoint approximation.

| Access-time comparison | Mean three-hour Normal/Uniform discrepancy |
|---|---:|
| Attachment's earlier reference (`before`) | 0.02001779983 |
| Uploaded 26° candidate | 0.01696650111 |
| Active 33° candidate | 0.02130104362 |

**The active discrepancy is 6.4105% worse than `before`**: the stored reduction
is −6.4105%. This design prioritizes Saudi-territory geometric coverage, so the
original Normal/Uniform improvement guard no longer passes. The negative result
is retained; it must not be displayed as a positive uniformity improvement.
The `before` reference is the attachment's own 15-satellite, 1,950 km constellation,
not the 630 km SGP4 Mission Control baseline. Its original analyses are preserved.

## Browser behavior

The live tab reads only [the first day](../data/enhancement/manifest-day-1.json)
of the archived study. Its 5,760 timestamps are 00:00:00 through 23:59:45
at 15-second intervals. Run `python tools/build_enhancement_day.py` to reproduce
the daily index and [country audit](../data/enhancement/country-day-1.json)
from the original positions, user analyses and grid. The study tables above
are archival, not the daily dashboard KPIs.

Data load only when the enhancement tab opens. Every candidate position and
statistical component was rebuilt from the adopted physical CSV. Unique
versioned day filenames and SHA-256 checks prevent mixing old and new data.
The 24-hour replay shows immutable three-hour segments of the recorded Earth-relative trajectories;
Earth and camera do not automatically rotate or follow a spacecraft.
The time slider covers all samples. Jump to moves to a three-hour boundary without a reload.

**All 15 paths are visible by default.** Selected and geometrically visible
spacecraft receive emphasis; contextual paths remain thinner. Selecting a user,
region or window chooses the visible satellite with highest elevation for
inspection. Manual selection is preserved during playback. The candidate strip,
labels and sight-line rays always use the selected user's actual elevation mask,
including when the inspected satellite is unavailable. These rays are geometric
line of sight, not RF beams or an implemented handover.

A reproducible check is evaluation day 1, Madinah user U056 at 00:00:00:
Hilal has elevation **10.912940°**, and Najm **17.309559°**. Najm is the highest
visible satellite and has range **3,782.672269 km**. Suhail is below the horizon
and must not be drawn as that user's access satellite.

## Reproduction and evidence

- [`manifest.json`](../data/enhancement/manifest.json): active elements, users,
  physical constants, file checksums, source ancestry and report bindings.
- [`validation.json`](../data/enhancement/validation.json): regenerated candidate
  checks, original-reference preservation and geometric scope.
- [`float32-country-validation.json`](../data/enhancement/float32-country-validation.json):
  exact agreement with independent Float64 union masks.
- [`search provenance`](../data/enhancement/evidence-search_provenance.json),
  [`user and separation checks`](../data/enhancement/evidence-falak-raan-refined-users-verification.json),
  and [`daily satellite country checks`](../data/enhancement/evidence-falak-final-saudi-33-per-satellite.json).

`tools/search_enhancement_orbits.py` reproduces the selected orbit search.
`tools/build_enhancement_design.py` rebuilds candidate geometry, Normal components,
PDF/CDF bins, CSV summaries and the Saudi-grid audit into a separate output
folder. It preserves all original `before` analysis and user coordinates.
`tools/prepare_enhancement_data.py` remains the original attachment importer.
The published application needs no Python server.
