# FALAK — five additional synthetic satellites

Release: 7 December 2026. Active design: `fifteen-satellite-extension-20261207`.
The constellation now contains **15 satellites, five regions and the same 100 users**.
The original ten adopted trajectories, user positions and RF specifications are unchanged.

## Importable data

| Local ID | Name | RAAN | Mean anomaly at OMM epoch | Inclination |
|---|---|---:|---:|---:|
| 1001 | Badr — بدر | 220° | 220° | 26° |
| 1002 | Hilal — هلال | 10° | 110° | 30° |
| 1003 | Najm — نجم | 30° | 300° | 24° |
| 1004 | Saqr — صقر | 290° | 90° | 30° |
| 1005 | Sama — سماء | 170° | 190° | 30° |

These are **synthetic simulation objects**, not real satellite ephemerides. The numeric
IDs 1001–1005 are local identifiers required by the parser, not assigned NORAD catalog IDs.
All five use mean motion **14.8 rev/day**, eccentricity **0.0000001**, argument of pericenter
**0°**, and the original zero drag/rate terms. Mean motion preserves the source altitude
regime (approximately 630 km); instantaneous geodetic altitude is not constant.

- Elements epoch: **2000-01-01T00:00:00Z**.
- Dashboard T+0: **2000-01-01T00:45:45Z**. Initial positions are propagated to this instant.
- [Five OMM records, CSV](../data/additional-satellites.omm.csv)
- [Five OMM records, JSON](../data/additional-satellites.omm.json)
- [Names, colors and OMM metadata](../data/additional-satellites.json)
- [Initial latitude/longitude/altitude](../data/additional-satellites.initial-positions.csv)
- [Complete adopted 15-satellite OMM, CSV](../data/falak-15-satellites.omm.csv)

The active browser loads `data/orbit-design.json`. It appends the five records to the
unchanged ten-object source and re-propagates all states with SGP4. Do not replace the
original source files with the 15-object export: that would append the additions twice.
The CSV/JSON exports are for external simulators or reviewing the complete adopted input.

## Course concepts and decision rule

Choose one user and one stored study-time interval uniformly. Let **X = 1** if that user
has an allocated link passing the geometric and 3 dB SNR conditions; otherwise X = 0.
The resulting variable is **Bernoulli**, and **E[X] = P(X = 1)** is modeled allocated
availability. **1 − E[X]** is the outage fraction. This does not assert independent
successive samples: orbital passages and nearby users are correlated.

Satellite availability is evaluated jointly at common timestamps; independent outage
probabilities are not multiplied. Packet delivery is a separate conditional expected value.
The physical orbit remains an SGP4 orbit, not a sample from a Poisson or Weibull law.

A finite deterministic search compared **3,895 proposals**. It enumerated a
20° RAAN/phase grid, then coordinate refinements and inclinations 22°, 24°, 26°, 28°, 30°.
The decision rule first satisfies a longest-gap constraint of 5,400 s in the first three
hours, then minimizes the full-day longest user outage, maximizes the weakest-user
availability, overall availability, and expected packet exchange. The full constellation
is evaluated after every proposed replacement. This is the best tested constrained design,
not proof of a global optimum. **No Monte Carlo design search is used.**

The first ten beam destinations retain the published ten-satellite policy. At each stored
sample the additional beams are assigned by exact enumeration, first maximizing eligible
user count, then expected joint UL/DL packet delivery. One regional beam per satellite is
retained. No original user's eligible link or packet probability is removed. The independent
check compared all **86,410 original beam assignments** against the published schedule.

## Measured results

| Window | Mean allocated availability: 10 → 15 | Longest observed user outage: 10 → 15 |
|---|---:|---:|
| Study day, 24 h | 7.1869% → 11.2414% | 53,930 → 8,510 s |
| First 3 h | 21.9120% → 24.1648% | 6,990 → 3,320 s |
| Visual replay, 100 min | 21.0500% → 23.9383% | 3,090 → 2,930 s |
| Following day, 24 h | 6.8089% → 10.8593% | 53,970 → 13,610 s |

| Region | Users | 24 h availability: 10 → 15 | Longest user outage: 10 → 15 |
|---|---:|---:|---:|
| Riyadh | 30 | 7.697% → 16.081% | 44,580 → 5,890 s |
| Jeddah | 25 | 9.786% → 14.103% | 41,470 → 6,160 s |
| Madinah | 15 | 3.045% → 3.657% | 53,930 → 7,370 s |
| Dammam | 20 | 7.069% → 8.418% | 44,570 → 6,160 s |
| Abha | 10 | 5.609% → 6.593% | 37,850 → 8,510 s |

The maximum observed study-day outage is **84.22% shorter**. This is a reduction in the
longest duration, **not an 84.22% reduction in outage probability**. The study-day outage
fraction changes from **92.8131% to 88.7586%**, a reduction of **4.0545 percentage points**.
The 90% coverage / ≤5% outage target remains **unmet** with these fixed RF and orbital-rate
constraints. No unavailable times or users are excluded from these figures.

Every user's availability is nondecreasing in the study and following-day records; all five
regional means improve. Both records use 10 s intervals and exclude their final endpoint.
A longer uninterrupted gap may exist outside an observation boundary. The 100-minute
visual replay and playback speed do not alter the 24-hour statistical record.

## Validation and scope

- Python SGP4 generated 60 independent position fixtures: all 15 spacecraft at T+0,
  6,000, 43,200 and 86,400 s. The browser checks a 2 m tolerance.
- Independent Python/C++ and JavaScript audits reproduce identical availability counts
  and maximum gaps. Their expected-exchange averages differ by only
  6.06e-11 in probability.
- Exact per-user comparison of 864,000 study user-time states found zero lost eligible
  states and zero decreased expected-delivery states.
- Smallest sampled spacecraft separation: **684.63 km** on the study
  day and **785.22 km** on the following day. This is a
  sampled design guard, not collision-avoidance certification.
- Radio settings remain 5° analysis elevation, 8.832° beamwidth, 3 dB SNR threshold,
  4 copies and the same source link budget. The source 10° reference remains a separate
  comparator; no power, gain, users or threshold was changed to obtain the gain.
- The orbit-design score uses the existing free-space/AWGN reference. Separate correlated
  shadowing, Weibull and Markov panels are not evidence of a fully implemented predictive
  handover protocol. Acquisition delay, switching cost, interference and aggregate
  finite-capacity queueing are not modeled by this design experiment.

Full machine-readable evidence: [search and following-day results](../data/additional-satellites-search.json)
and [actual deployed allocation audit](../data/connectivity-improvement.json).

## Reproduce

```bash
python tools/design_additional_satellites.py --baseline-design data/orbit-design-10-satellites.json --output-prefix /tmp/falak-added-five
node tools/audit_orbit_design.mjs data/orbit-design.json data/orbit-design-10-satellites.json /tmp/falak-fifteen
node tools/export_constellation.mjs
npm test
```

The search requires NumPy, Skyfield, sgp4 and g++; the published browser site requires no
Python server. The historical ten-satellite design and allocation are retained in
`data/orbit-design-10-satellites.json` and `data/allocation-schedule-10-satellites.json`.
