# FALAK — five satellites on existing orbital planes

Release: 7 December 2026. Active design: `fifteen-existing-planes-20261207`.
The constellation contains **15 satellites on the ten existing adopted orbital planes**,
five regions and the same 100 users. The original ten trajectories, user positions and RF
specifications are unchanged. Each added spacecraft copies one existing parent orbit;
**only its initial mean anomaly changes**. No additional orbital plane is introduced.

## Importable data

| Local ID | Name | Existing parent orbit | RAAN | Inclination | Mean anomaly at OMM epoch |
|---|---|---|---:|---:|---:|
| 1001 | Badr — بدر | Shihab | 50° | 26.02° | 70° |
| 1002 | Hilal — هلال | Jawza | 120° | 26° | 340° |
| 1003 | Najm — نجم | Barq | 90° | 26.5° | 190° |
| 1004 | Saqr — صقر | Shihab | 50° | 26.02° | 220° |
| 1005 | Sama — سماء | Jawza | 120° | 26° | 10° |

The added spacecraft inherit the parent's RAAN, inclination, argument of pericenter,
mean motion, eccentricity, epoch and drag/rate terms. Their orbital color also matches
that parent. The only free physical design variable is initial mean anomaly; new names
and local IDs identify the distinct spacecraft.

These are **synthetic simulation objects**, not real satellite ephemerides. IDs 1001–1005
are local parser identifiers, not assigned NORAD catalog IDs. All five retain mean motion
**14.8 rev/day**, eccentricity **0.0000001**, argument of pericenter **0°**, and zero drag/rate
terms. The source altitude regime remains approximately 630 km; instantaneous geodetic
altitude is not constant.

- Elements epoch: **2000-01-01T00:00:00Z**.
- Dashboard T+0: **2000-01-01T00:45:45Z**. Initial positions are propagated to this instant.
- [Five OMM records, CSV](../data/additional-satellites.omm.csv)
- [Five OMM records, JSON](../data/additional-satellites.omm.json)
- [Names, parent-orbit assignments and OMM metadata](../data/additional-satellites.json)
- [Initial latitude/longitude/altitude](../data/additional-satellites.initial-positions.csv)
- [Complete adopted 15-satellite OMM, CSV](../data/falak-15-satellites.omm.csv)

The browser loads `data/orbit-design.json` with policy `existing-planes-only`. It appends
the five definitions to the unchanged ten-object source, validates each parent assignment,
and propagates all states with SGP4. Do not replace the original source with the complete
15-object export: that would append the additions twice. The exports are for external
simulators and review of the adopted physical input.

## Fixed display and orbital meaning

An **orbital plane** is defined in the inertial orbital model. Two spacecraft on the same
plane but at different phases generally do **not** follow one identical Earth-fixed ECEF
curve, because Earth rotates while they pass. Matching their parent orbital elements is
the physical same-plane constraint; forcing both onto a shifted copy of one ECEF curve
would change the geographic positions used for coverage calculations.

The dashboard therefore retains each spacecraft's recorded ECEF trajectory as a **fixed
guide** for the 100-minute replay. The guide is built once, and the icon moves along its
stored polyline using interpolation. It is not regenerated or rotated on playback ticks.
Spacecraft sharing a parent plane share its color. The Earth and camera remain fixed
during playback. **Focus** makes one camera adjustment to the selected spacecraft's
current position; it does not follow the spacecraft afterward. Users can still rotate or
zoom the view explicitly. These display choices do not alter the SGP4 positions or RF
calculations.

## Course concepts and decision rule

Choose a user and one stored study-time interval uniformly. Let **X = 1** if that user has
an allocated link passing the geometric and 3 dB SNR conditions; otherwise X = 0. This
variable is **Bernoulli**, and **E[X] = P(X = 1)** is modeled allocated availability.
**1 − E[X]** is the outage fraction. Successive samples are not assumed independent:
orbital passages and nearby users can be correlated.

Satellite availability is evaluated jointly at common timestamps. Independent outage
probabilities are not multiplied. Packet delivery is a separate conditional expected
value. An SGP4 orbital trajectory is not replaced by a Poisson or Weibull draw.

The finite deterministic search compared **3,935 proposals**. Its initial catalog
contains the ten adopted parent orbits, each sampled on a **10° mean-anomaly grid**. It
then replaces parent/phase choices and refines the phase locally by ±5° and ±10°.
**No new RAAN or inclination values are introduced: every addition exactly inherits its selected parent.**

The completed-design criterion first satisfies a longest-gap target of 5,400 s in the
first three hours, then minimizes the full-day longest user outage, maximizes the
weakest-user availability, overall availability and expected packet exchange. The final
fine-cadence design meets that first-three-hour target. This is the best tested finite
search, not proof of a global optimum. **No Monte Carlo design search is used.**

The first ten beam destinations retain the published ten-satellite policy. Added beams
are assigned by exact enumeration at each stored sample, first maximizing eligible-user
count and then expected joint UL/DL packet delivery. Each satellite retains at most one
regional beam. No original user's eligible link or packet probability is removed. The
independent baseline check compared all **86,410 original beam assignments** with the
published ten-satellite schedule.

## Measured results against the original ten-satellite system

| Window | Mean allocated availability: 10 → 15 | Longest observed user outage: 10 → 15 |
|---|---:|---:|
| Study day, 24 h | 7.1869% → 10.7380% | 53,930 → 49,810 s |
| First 3 h | 21.9120% → 31.3250% | 6,990 → 3,160 s |
| Visual replay, 100 min | 21.0500% → 29.4983% | 3,090 → 2,060 s |
| Following day, 24 h | 6.8089% → 10.1037% | 53,970 → 51,010 s |

| Region | Users | 24 h availability: 10 → 15 | Longest user outage: 10 → 15 |
|---|---:|---:|---:|
| Riyadh | 30 | 7.697% → 12.707% | 44,580 → 43,360 s |
| Jeddah | 25 | 9.786% → 13.969% | 41,470 → 37,240 s |
| Madinah | 15 | 3.045% → 5.810% | 53,930 → 49,810 s |
| Dammam | 20 | 7.069% → 9.399% | 44,570 → 44,570 s |
| Abha | 10 | 5.609% → 6.824% | 37,850 → 34,590 s |

The study-day outage fraction changes from **92.8131% to 89.2620%**, a reduction of
**3.5510 percentage points**. The longest observed gap decreases from 53,930 to 49,810 s,
about **7.64%**. The initial 100-minute replay improves from 21.05% to 29.4983% availability,
and its longest observed user gap falls from 3,090 to 2,060 s. These are different metrics
and observation windows; a shorter maximum gap is not the same as an equal percentage
reduction in outage probability.

Every user's availability is nondecreasing relative to the original ten-satellite baseline
in both the study and following-day records; all five regional means improve. Records
use 10 s intervals and exclude their final endpoint. Boundary gaps can extend outside
the observed window. Playback speed does not change any availability statistic.

## Tradeoff against the superseded fifteen-satellite release

The superseded `fifteen-satellite-extension-20261207` design introduced new planes and
achieved 11.2414% study-day availability and an 8,510 s maximum user outage. The current
existing-plane constraint produces **10.7380% availability and a 49,810 s maximum outage**.
Thus the current design is **worse over the full day than that superseded 15-satellite
design**, although its first-three-hour and 100-minute replay availability are higher.
It is adopted to meet the requested existing-plane constraint, not because it dominates
the previous design. New phases can fill gaps within available passes but cannot remove
all long intervals when the retained planes have no suitable service geometry.

The 90% coverage / ≤5% outage target remains **unmet**. No unavailable users or times are
removed to improve reported percentages. The previous release's 84.22% maximum-gap
reduction does **not** describe this active design.

## Validation and scope

- All additions must match the selected parent's fixed OMM elements; unmatched/new
  RAAN or inclination is rejected before propagation.
- Python SGP4 supplies 60 independent position fixtures: all 15 spacecraft at T+0,
  6,000, 43,200 and 86,400 s. Browser tolerance is 2 m.
- Independent Python/C++ and JavaScript audits agree exactly on availability counts
  and maximum gaps. Expected-exchange averages differ by 7.95e-11 in probability.
- Comparing all 864,000 study user-time states finds zero lost eligible states and
  zero decreased expected-delivery states against the original ten-satellite schedule.
- Smallest sampled spacecraft separation is **510.77 km** on the study day and
  **511.24 km** on the following day. This is a sampled design guard, not
  collision-avoidance certification.
- Radio settings remain 5° analysis elevation, 8.832° beamwidth, 3 dB SNR threshold,
  four copies and the same source link budget. The source 10° reference is a separate
  comparator; powers, gains, users and thresholds were not changed to obtain the gain.
- The design score uses the existing free-space/AWGN reference. Separate correlated
  shadowing, Weibull and Markov panels do not establish a fully implemented predictive
  handover protocol. Acquisition delay, switching cost, interference and aggregate
  finite-capacity queueing remain outside this design experiment.

Evidence: [search, parent assignments and following-day results](../data/additional-satellites-search.json)
and [deployed allocation audit](../data/connectivity-improvement.json).

## Reproduce

```bash
python tools/design_additional_satellites.py --baseline-design data/orbit-design-10-satellites.json --existing-planes-only --grid-deg 10 --initial-gap-target-s 5400 --output-prefix /tmp/falak-existing-five
node tools/audit_orbit_design.mjs data/orbit-design.json data/orbit-design-10-satellites.json /tmp/falak-existing-five
node tools/export_constellation.mjs
npm test
```

The search requires NumPy, Skyfield, sgp4 and g++; the browser site requires no Python
server. The ten-satellite reference is retained in `data/orbit-design-10-satellites.json`
and `data/allocation-schedule-10-satellites.json`.
