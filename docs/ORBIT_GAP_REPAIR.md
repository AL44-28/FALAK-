# Orbital gap repair and conditional link transitions

The deployed design changes physical RAAN, initial mean anomaly and inclination,
then re-propagates the original synthetic OMM with SGP4. Ten spacecraft, mean
motion, eccentricity, RF settings, 100 user coordinates and the complete study
record remain fixed. The original design is archived in
`data/orbit-design-before-gap-repair.json`. This release is a **limited gap repair**,
not a claim of 90% coverage or outage below 5%.

## Decision concepts

For a uniformly selected saved user-time state, let X=1 if an eligible link is
actually allocated. Its empirical Bernoulli mean E[X] is allocated availability.
The samples are correlated; this does not assert an iid Bernoulli process.
For each link, the existing independent-copy Bernoulli/Binomial model supplies
the expected successful two-direction packet exchange. Geometry, SNR and the
one-regional-beam-per-satellite limit remain hard constraints.

Deterministic angle grids, coupled plane changes and coordinate refinement compare
these quantities and consecutive outage lengths. No random or Monte Carlo design
search is used in this release. Evenly spaced angles are candidates, not a
probability law or a guarantee of continuous coverage. Satellite link events are
evaluated jointly on the same samples, not multiplied as independent events.

The guarded allocator prioritizes underserved eligible users using
`region_weight / (1 + previous allocated eligible samples)`, subject to at least
the previous packet-greedy allocator's expected delivery **at each frame of the
same design**. This guard protects aggregate expected delivery, not every user's
delivery. On the accepted record all allocation frames were solved exactly; the
guard leaves the packet-greedy assignments unchanged except possible equal-score
ties. The measured improvement is from the orbital design, not an invented
allocator gain.

## Measured comparison

Both designs use all 8,640 ten-second intervals in [0, 86,400), all 100 users and
the same reference link settings. The UI retains the final position at 86,400 s,
but that endpoint is not counted as another interval.

| Metric | Before | Adopted |
|---|---:|---:|
| Allocated eligible user-time | 7.1784% | 7.1869% |
| Expected successful UL/DL exchange | 4.0621% | 4.0860% |
| Minimum user availability | 3.0093% | 3.0324% |
| Longest observed user outage in 24 h | 58,460 s | 53,930 s |
| Riyadh reported interval: longest outage | 1,620 s | 540 s |
| Riyadh reported interval: allocated availability | 0% | 38.2716% |
| Direct beam-region changes in 24 h | 134 | 136 |

The reported interval is T+00:39:30–01:06:30. The adopted design splits its old
27-minute interruption; its longest remaining interruption is 9 minutes.
This is not the longest interruption over the entire three-hour window or day.

| Region | Before: 24 h mean availability | Adopted |
|---|---:|---:|
| Riyadh | 7.6968% | 7.6968% |
| Jeddah | 9.7778% | 9.7861% |
| Madinah | 3.0363% | 3.0448% |
| Dammam | 7.0556% | 7.0689% |
| Abha | 5.5833% | 5.6088% |

Tradeoffs are retained in the export: Abha's longest day interruption increases
from 35,600 to 37,850 s; some individual users regress. The longest interruption
among all users in the first three hours increases from 6,390 to 6,990 s.
The target of 95% availability per user is **not met**.

## Independent checks and generalization

Forty Python SGP4 fixtures cover every satellite at 0, 6,000, 43,200 and 86,400 s.
The browser checks agreement within 0.002 km. Minimum sampled separation is
1,331.19 km; this is not continuous conjunction certification. Playback uses
fixed recorded tracks, and each marker follows its corresponding track.

An independent five-second evaluation recomputes the Earth-frame transforms at
the actual sample times. Overall availability, packet delivery and longest gap
still improve, but Jeddah's mean availability declines by 0.064583 percentage
points. In the separate following-day ten-second evaluation, the overall
availability and expected delivery improve, and the longest gap falls by 6,690 s;
Jeddah and Abha decline by 0.291667 and 0.260417 percentage points respectively.
Thus the all-five-region mean constraint holds on the original ten-second
optimization record only. It is not a robust guarantee for arbitrary times or
future days. See `data/orbit-gap-validation.json` for both complete comparisons.

No handover signaling, acquisition delay, interference, finite-capacity queue or
real traffic measurements are added. RF eligibility and packet reliability remain
different metrics. Sparse contacts and unobserved record boundaries do not become
successful service; censored outage intervals remain identified in the audit.

## Markov / conditional probability

The handover panel now estimates the next ten-second candidate-link state from
observed transition counts. Its conditioning state includes Strong/Weak/Outage,
elevation band and rising/setting motion. State labels alone are not assumed to
satisfy the Markov property. No stationary-distribution or multi-step matrix-power
claim is made.

Live estimates use only transitions whose endpoints precede the selected time.
Rows with fewer than 20 observations remain unsupported. At T+0 there is no fitted
history. Known next-step geometry can veto a link; it cannot create a connection.
The displayed pooled 3×3 matrix is descriptive; forecasts use the conditioned row.

A separate model fits 0–12 h and evaluates 12–24 h. Its eligibility Brier score,
persistence benchmark and training-base-rate benchmark use the same supported
held-out transitions. A poor score is shown rather than suppressed. This is
candidate-link analysis, not evidence that a complete predictive handover protocol
has run or that Markov changed the orbital geometry.

## Reproduction

The source record and SHA-256 identities are included in the audit. Generate the
production comparison and compressed schedule without changing the active files:

```sh
node tools/audit_orbit_design.mjs data/orbit-design.json data/orbit-design-before-gap-repair.json /tmp/falak-audit
npm test
```

`allocation-schedule.json` is bound to the source checksum, exact orbital
elements, user checksum, sample clock, RF configuration and independent SGP4
position checks. The audit's propagated-buffer hash and the runtime hash are
retained separately: recomputed floating-point arrays need not be byte-identical
across JavaScript engines. The downloaded source and allocation bytes still pass
strict SHA-256 checks. Configuration changes invalidate the schedule and recompute the
chronological allocator. Seeking backwards cannot borrow allocation history from
later times. `connectivity-improvement.json` preserves regional/user results,
outage boundaries and switching counts; it is also included in the UI export.

The deterministic refinement can be replayed using its recorded seed, angle grid,
fixed inputs and full adverse validation results (NumPy, SGP4, Skyfield and g++
are required):

```sh
python tools/refine_orbit_inclinations.py --replay-report data/orbit-angle-refinement.json --output /tmp/falak-refinement.json --validate
```

The preceding grouped RAAN/phase experiment used 1,304 cached trajectories at
60-second cadence and 41,467 candidate evaluations across three sweeps, followed
by six ten-second finalists. To rebuild that grid, run
`tools/optimize_joint_orbits.py --group-search --sweeps 3 --finalists 6 --baseline data/orbit-design-before-gap-repair.json`.
Its cache is created automatically and requires about 1.55 GB. Screening gains
were not accepted without the separate ten-second JavaScript allocation audit.
