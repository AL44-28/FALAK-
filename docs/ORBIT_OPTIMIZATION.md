# Phase redistribution and outage probability

This experiment changes the ten satellites' initial mean anomalies to reduce
the empirical probability of **no allocated eligible connection**. It preserves
the existing five orbital planes, each satellite's other OMM elements, the
mission epoch, all 100 user positions, RF parameters, and the existing greedy
one-regional-beam-per-satellite allocation rule. It is a synthetic design study.

The active phase vector, reproducibility parameters, source hashes and full
before/after results are in [`orbit-design.json`](../data/orbit-design.json).
The independent report is
[`orbit-optimization-report.json`](../data/orbit-optimization-report.json).
The original OMM CSV and recorded datasets remain the baseline; they are not
rewritten by this study. A changed mean anomaly is referenced to each OMM's
epoch, 2000-01-01 00:00 UTC. The common evaluation starts at
2000-01-01 00:45:45 UTC. Every candidate is freshly propagated with SGP4.

## Results of the committed design

The search used seed **20261206** and 6,000 Uniform phase proposals. Of these,
1,866 passed the sampled separation filter and were scored with the complete
allocator; 91 also passed the regional outage constraint. Three grid refinement
sweeps, twelve separately propagated finalists and 120 fine phase proposals
produced the committed design. Search and final audit both used 10-second
samples; no coarse result was accepted without the full-resolution constraints.

| Study-day metric | Original phases | Selected phases |
|---|---:|---:|
| Allocated connection outage | 93.6586% | 92.8216% |
| Outage user-time states, of 864,000 | 809,210 | 801,979 |
| Expected packet exchange failure | 96.3321% | 95.9379% |
| Minimum sampled spacecraft separation | 669.317 km | 1,342.104 km |

The absolute outage reduction is **0.8369 percentage points**, or 7,231 fewer
outage user-time states. Every region improves on the study day; the Madinah
improvement is only eight states and should not be presented as a large gain.

| Region | Study day: before | Study day: after | Following day: before | Following day: after |
|---|---:|---:|---:|---:|
| Riyadh | 93.5899% | 92.3032% | 93.7022% | 93.1250% |
| Jeddah | 91.2903% | 90.2222% | 91.2102% | 90.2023% |
| Madinah | 96.9699% | 96.9637% | 96.7785% | 97.3835% |
| Dammam | 93.8194% | 92.9444% | 93.7269% | 93.6337% |
| Abha | 94.4965% | 94.4167% | 94.1817% | 94.3646% |
| All 100 users | 93.6586% | 92.8216% | 93.5935% | 93.2588% |

The following-day overall outage improves, but **Madinah and Abha worsen on
that validation day**. There is no all-days regional improvement guarantee.
On the optimized day, windows 0 and 7 improve, windows 1, 2, 5 and 6 worsen,
and windows 3 and 4 retain 100% outage. Every three-hour result is retained in
the JSON report. Optimizing the full-day expected outage does not guarantee
that each shorter period improves, and the remaining outage is substantial.

| Satellite | Fixed RAAN | Original mean anomaly | Selected mean anomaly |
|---|---:|---:|---:|
| Suhail | 105° | 290° | 150° |
| Thurayya | 60° | 20° | 249° |
| Shira | 90° | 150° | 196° |
| Jawza | 30° | 317° | 299° |
| Nasr | 90° | 340° | 0° |
| Barq | 90° | 30° | 14° |
| Shihab | 45° | 298° | 68° |
| Afaq | 60° | 279° | 260° |
| Madar | 105° | 160° | 115° |
| Saraj | 90° | 310° | 179° |

## Course concepts and their precise roles

| Concept | Role in the experiment | Meaning of the displayed result |
|---|---|---|
| Uniform distribution | Independent proposals draw each initial phase from `U_s ~ Uniform[0,360)` and quantize it to the 10° search grid. | All 36 initial phase bins have equal proposal probability. This is a search distribution, not random satellite motion. |
| Bernoulli random variable | Select one stored user-time state uniformly; `Z=1` when that user has no eligible allocated link and `Z=0` otherwise. | This binary event defines connection outage. The sequence of events over time need not be independent. |
| Expected value | `P_out = E[Z]`; the empirical estimate is the number of outage states divided by the number of user-time states. | The optimization minimizes the average fraction of users without a connection over the complete study day. |
| Monte Carlo | A fixed seed generates thousands of phase proposals, each scored by the same propagation, RF and allocation model. | More tested designs can find a better candidate. The result is the best feasible design tested, without a global-optimum claim. |
| Conditional probability | Packet exchange success is evaluated conditional on an eligible link; candidate backup probabilities remain conditional on the selected primary being unavailable. | Packet success, backup eligibility and allocated network availability answer different questions and retain separate labels. |
| Bernoulli/binomial packet model | Independent packet copies give `P(at least one success)=1-(1-p)^n`; UL and DL delivery probabilities multiply under their stated independence assumption. | Expected exchange failure is a secondary design metric. It is not substituted for the binary outage count. |

## Objective, allocation and equal comparisons

For a sampled user `u` and time `t`, a link is eligible when elevation is at
least 5°, off-axis angle is at most 4.416° for the unchanged 8.832° beam, and
the bottleneck UL/DL SNR is at least 3 dB. These are the application's default
scenario settings. Packet copies remain four and the Strong target remains
95%. The original link-budget equations and BER approximation are retained.

For each time, the current allocator repeatedly assigns one unused satellite
to the region with the largest added expected packet delivery. A satellite
has at most one regional beam. Each user takes its best eligible link among
the satellites allocated to its region. Strict comparison and satellite/region
iteration order preserve the existing tie handling.

With `p*_(u,t)` denoting this selected exchange-success probability, zero
means no allocated eligible link under these settings. The primary objective is

\[
\widehat P_{out} = \frac{\sum_t\sum_u \mathbf{1}\{p^*_{u,t}=0\}}
{8,640\times100}.
\]

The secondary metric, used only after the outage count, is

\[
\widehat E[\text{exchange failure}] =
\frac{\sum_t\sum_u (1-p^*_{u,t})}{8,640\times100}.
\]

An eligible Weak link is **not** counted as connection outage, even when its
packet exchange reliability is poor. Conversely, an excellent unallocated
candidate does not give a user a working beam. The three-satellite backup
PMF in the probability panel describes candidate eligibility before allocation
and is not the objective of this network optimization.

Every stored user has equal weight. Therefore regional outage probabilities
are combined with population weights 30%, 25%, 15%, 20% and 10% for Riyadh,
Jeddah, Madinah, Dammam and Abha. The same users, same instants and same radio
settings are used before and after. In addition to minimizing total outage,
every region must have no more outage states than the baseline on the study
day. This prevents reducing the aggregate by worsening a smaller population.

The separation constraint requires at least 500 km between every spacecraft
pair at all tested 10-second study-day samples. This preserves the existing
sampled design constraint. It is not a continuous-time conjunction or
collision-avoidance certification.

## Reproducible search and audit

`tools/optimize_phases.py` records the random seed, proposal count, successful
constraint filters, grid spacing, coordinate-refinement count and source SHA-256
hashes. It uses NumPy for propagation/link preparation and a temporary compiled
evaluator for the unchanged greedy allocation. The compiled loops use the same
strict comparisons and user summation order as the JavaScript application.

Reproduction requires Python with NumPy, `sgp4` and Skyfield installed, plus
`g++` with OpenMP support. The committed run used:

```sh
OMP_NUM_THREADS=4 python tools/optimize_phases.py --seed 20261206 --candidates 6000 --step 10 --finalists 12
```

The script creates its compiled evaluator in a temporary directory and writes
only the design and report JSON files. It never rewrites the source OMM CSV,
the baseline metadata, the users CSV or either binary orbital dataset.

The final study and the committed search use 10-second samples over
`[0,86400)`: 8,640 instants and 864,000 user-time states. The endpoint at 86,400 s
is used in the propagation crosscheck but is not counted as a second day sample.
Eight disjoint three-hour windows contain exactly 1,080 instants each. Each
window has complete network and regional before/after metrics; improvement of
the full-day objective does not imply improvement of every individual window.

The final phases are also audited over the following 24 hours. That day is not
used to select or refine the design; its results are reported separately and
may differ from the optimized day. Reported SGP4 fixtures cover all ten
satellites at 0, 6,000, 43,200 and 86,400 seconds for independent browser
position and velocity checks. The source baseline is crosschecked against the
original stored Earth-fixed positions.

The Monte Carlo phase search is separate from the existing Gaussian AR(1)
shadowing simulation and Weibull crossing-time fit. No sampled shadowing is
added to the design objective. The phase study keeps the existing deterministic
free-space/AWGN candidate-link model so that the before/after difference comes
from orbital phase choices under the same connection and allocation rules.

## Independent application audit

`node tools/evaluate_orbital_design.mjs data/orbit-design.json` evaluates the
actual JavaScript link and allocation engine. Its baseline and optimized outage
fractions match the independent Python report exactly for the overall day,
all five regions and all eight reporting windows. Expected packet exchange
failure agrees within 2e-10. In the audited Node runtime, the selected design's binary SHA-256 is
`dba5678f49231155f78aea375d26c089087a318968f20ef9bd33f7e6241c89bf`.
Derived floating-point bytes can differ between JavaScript runtimes. Exports
record the hash of the actual buffer used. At startup the browser checks all
40 independent position fixtures and rejects errors above 2 metres; the maximum
error is available in Model & data. The phase integration tests check all 40 independent position fixtures within
2 metres, preserve original input files, and ensure replay paths remain fixed.

## Interpretation and limits

The empirical probability answers: **If one of these users and one of these
stored times were selected uniformly, how often would that user have no
allocated eligible connection?** It is not a measured probability for an
operational constellation, a universal long-run guarantee, or a claim that
adjacent 10-second samples are independent. Nearby users and satellite
availability are correlated. Multiplying individual satellite outage
probabilities would require independence that is not assumed here. No iid
binomial confidence interval is inferred from the 864,000 pooled states.

The five existing clustered orbital planes can leave long simultaneous gaps.
Changing phase does not move those planes or increase transmit power. The
report retains every zero-coverage window and every unfavorable validation
result. Geometry/RF eligibility omits terrain, weather, interference, beam
slew, acquisition, capacity scheduling and handover delay. The independent
packet-copy reference model also does not represent correlated fading.

The 100-minute visual replay is only a view of the selected design. The
optimization uses the entire day and all five populations; selecting an
attractive opening frame cannot improve its reported score.

## Subsequent RAAN-and-phase search: no additional design adopted

The subsequent authorized search also varied the five plane RAANs, preserving
inclination, mean motion, other OMM inputs, users, RF settings and the allocator.
It tested both the existing plane populations and two satellites per plane.
Seed 20261207 generated 6,000 Uniform grid proposals; 2,281 passed the sampled
500 km spacing filter and were scored at 60-second cadence. Four refinement
sweeps scored another 1,441 spacing-safe candidates. Twenty-four finalists were
audited at 10 seconds, followed by 108 exact local RAAN/phase proposals around
the retained design.

**No additional candidate passed both total improvement and no regional
worsening against the published phase design.** The active design remains
unchanged: 92.8216435% exact study-day outage, with the same regional and
following-day results above. This negative search result does not prove that
the current design is globally optimal. The disabled, unadopted trial is saved
separately in [orbit-plane-search-report.json](../data/orbit-plane-search-report.json).

The best unconstrained random proposal illustrates why aggregate geometry or
plane dispersion is insufficient. The following comparison uses the **same
60-second screening cadence** for both designs; these are not final 10-second
adoption results.

| Population | Published phase design | Best unconstrained random proposal |
|---|---:|---:|
| Riyadh | 92.2917% | 92.3611% |
| Jeddah | 90.2000% | 90.0000% |
| Madinah | 96.9444% | 97.5694% |
| Dammam | 93.1944% | 93.0729% |
| Abha | 94.3194% | 95.1389% |
| All users | 92.8500% | 92.9722% |

On the 1,304-state screening catalog, a single satellite can serve at most
0.916667 eligible users on average, even if it always chooses the region with
the most eligible users. Adding ten such individual maxima gives a relaxed
**9.1667% availability upper bound on that sampled catalog**. This calculation
ignores overlapping service and separation constraints and even relaxes the
actual expected-packet allocator. It is an optimistic catalog bound, not a
continuous-angle, all-time or general hardware capacity theorem.

`tools/optimize_planes.py` preserves a resumable temporary catalog and writes a
review-only trial by default. Its separate `--adopt` path requires exact overall
improvement and regional non-worsening. The reported run used 6,000 proposals,
60-second screening and 12 retained grid finalists plus diverse random
finalists. No baseline or active orbital data was replaced by this rejected
experiment.
