# Deterministic audit of the 95% per-user availability target

The requested maximum 5% outage is evaluated as **at least 95% eligible,
allocated availability for every stored user**. The separate geometric-coverage
target is 90%. Satellite count, RF parameters and source mean motion/eccentricity
remain fixed. This audit varies only inclination, RAAN and initial mean anomaly;
it does not adopt a new constellation.

The method uses deterministic comparisons, not Monte Carlo proposals. Physical
motion remains SGP4. Preserving the source mean motion and eccentricity retains
the orbital size inputs; the small natural variations of osculating radius in
SGP4 are computed rather than replaced by an artificially constant height.

## Result and its exact scope

The refined audit tests **5,256 inclination/phase pairs**: inclination 0–180°
in 2.5° increments and mean anomaly 0–355° in 5° increments. For each pair it
maximizes RAAN **continuously**, using all 8,640 ten-second study-day samples.

The table is an optimistic upper bound for **each user in the named region**,
allowing ten independently selected trajectories from that family. It removes
beam competition, ignores overlap and separation constraints, and allows
individually optimal RAANs. Consequently it is more permissive than the actual
network.

| Region | Geometry-only upper bound | RF-eligible upper bound |
|---|---:|---:|
| Riyadh | 55.09% | 21.99% |
| Jeddah | 57.52% | 22.69% |
| Madinah | 55.21% | 21.99% |
| Dammam | 53.94% | 21.53% |
| Abha | 59.61% | 23.38% |

Neither target can be attained within this tested inclination/phase family,
even under these optimistic relaxations. **This is not a certified global
impossibility proof over every continuous inclination and phase.** RAAN is
optimized continuously; the other two angles remain a finite deterministic
grid. The conclusion also concerns the sampled study day, not all future days
or sub-sample events.

The unchanged active constellation's actual worst-user availability is **3.0093%**.
The report retains the actual availability and optimistic any-satellite
eligibility fraction for all 100 users. No target-compliant active configuration
has been produced or claimed.

## How the course concepts drive the decision

For a user and a uniformly selected stored time, define the Bernoulli indicator

\[
A_u(t)=\mathbf 1\{\text{user }u\text{ has an eligible allocated link at }t\}.
\]

The relevant decision criterion is the minimum user expected availability,

\[
\min_u E[A_u],\qquad
\widehat E[A_u]=\frac1{8640}\sum_t A_u(t).
\]

This applies the course's Bernoulli-variable and expected-value concepts
(*Part 1B: Probability and Random Variables*, pp. 3, 12–13). It does not assert
that adjacent times are independent Bernoulli trials. A high network mean does
not establish the required minimum for every user.

Let (E_{u,s}) be the event that satellite (s) can satisfy the relaxed
eligibility condition. Allocation can only reduce the event that at least one
candidate exists. The probability union inequality gives

\[
P(A_u=1)\le P\left(\bigcup_{s=1}^{10}E_{u,s}\right)
\le\sum_{s=1}^{10}P(E_{u,s})
\le\min(1,10p^{\max}_r),\quad u\in r.
\]

No independence assumption is needed. The maxima may be attained by different
angles for different regions; the method deliberately allows that favorable
relaxation. As a diagnostic, the Dammam bound would require at least **45**
individually best satellites from this tested family to reach 95%, even before
allocation. This is a necessary bound under the stated family, not a sufficient
design, a change to the fixed ten-satellite requirement, or a general satellite
count theorem.

## Physical and numerical construction

At zero off-axis antenna loss, the preserved 3 dB threshold permits an uplink
range of 1,830.738 km and a downlink range of **1,370.625 km**. The downlink
therefore determines the optimistic RF range. Antenna loss is nonnegative, so
this boresight calculation cannot underestimate the allowable range.

For each region, the ground-point mean is surrounded by a ball containing every
saved user. Its radius is the maximum distance of a user from that mean.
Increasing the allowable satellite-to-center range by this radius follows the
triangle inequality and bounds every user's eligibility. Geometry-only bounds
also relax the WGS84 normal-angle difference and use the smallest Earth radius,
making their range limit conservative.

For a fixed inclination and phase, changing RAAN rotates the SGP4 TEME position
about its z axis. At each time the range condition has the form

\[
a_t\cos\Omega+b_t\sin\Omega\ge c_t.
\]

This defines a circular interval of admissible RAANs. Sorting interval endpoints
finds the maximum number of simultaneously satisfied sample conditions over a
fixed RAAN for the whole day. Wrapped intervals are handled explicitly.
A small outward cosine tolerance includes floating-point boundary cases.
Independent checks of the SGP4 rotational relationship agreed within

\[
6.23\times10^{-11}\ \mathrm{km}.
\]

## Reproduction and next decision

Run with NumPy, `sgp4`, Skyfield and a C++ compiler with OpenMP available:

```sh
OMP_NUM_THREADS=4 python tools/optimize_inclination.py --inclination-step 2.5 --phase-step 5
```

The disabled report is
[inclination-search-report.json](../data/inclination-search-report.json).
It records source hashes, exact sample counts, best envelope angles, all user
results and numerical assumptions. Source data and the active orbital design
remain unchanged.

The strongest next feasibility step is a certified continuous-angle envelope
for inclination and phase, rather than claiming that another unverified angle
choice meets 95%. Under the current restrictions, the implemented dashboard
must show the target as unmet. Historical randomized searches remain historical
records and are not relabeled as this deterministic audit.
