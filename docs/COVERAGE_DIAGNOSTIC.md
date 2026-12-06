# Why the published phase-only design has high outage

This is a **historical diagnostic** of `phase-search-20261206`, published in
commit `b7c012319d2f66d4e3bd4c2fe4213842df160d97`, before the subsequent search over
orbital-plane angles. It must not be displayed as a result for a later design.
The exact counts, eight three-hour windows, settings and input hashes are in
[coverage-diagnostic.json](../data/coverage-diagnostic.json).

The audit uses the actual JavaScript geometry, RF and beam-allocation engine:
all 100 saved users at 8,640 ten-second instants in `[0,86400)`, starting at
2000-01-01 00:45:45 UTC. Each three-hour window contains 1,080 instants. The
settings remain minimum elevation 5°, full beamwidth 8.832°, bottleneck SNR
threshold 3 dB, four packet copies per direction and a 95% Strong target.
There is no sampled shadowing in this comparison.

## Availability limits and achieved service

| Stage | User-time states | Fraction of all user-time states |
|---|---:|---:|
| At least one geometric candidate | 267,826 | 30.9984% |
| At least one SNR-eligible candidate, before allocation | 144,635 | 16.7402% |
| At least one allocated eligible link | 62,021 | 7.1784% |

The first two rows are upper bounds under the fixed positions and radio
settings, not achieved network availability. Changing the allocator alone
cannot make the final row exceed the second row. Even unlimited RF performance
cannot exceed the first row while retaining these geometry limits and positions.

The total 92.8216% outage separates into mutually exclusive causes:

| Cause | User-time states | Fraction of all user-time states |
|---|---:|---:|
| No geometric candidate | 596,174 | 69.0016% |
| A geometric candidate exists, but none meets the SNR threshold | 123,191 | 14.2582% |
| An eligible candidate exists, but none is allocated to the region | 82,614 | 9.5618% |

Every user-time state with at least one above-elevation candidate also has
at least one candidate satisfying the configured regional beam limit. Widening
the beam therefore offers no improvement in the any-satellite geometric upper
bound for these existing clustered users; its fixed-power antenna-gain penalty
can reduce radio performance.

At every user-time state with geometry, the best-SNR candidate is downlink
limited. Under the current EIRP-density model, reducing PHY rate alone does not
improve downlink SNR: transmitted downlink power and receiver noise bandwidth
scale together. Rate adaptation must not be presented as a verified solution
without changing and validating the relevant link assumptions.

## Regional results and a rejected policy

| Region | Geometry upper bound | SNR-eligible upper bound | Published allocation | Coverage-first greedy |
|---|---:|---:|---:|---:|
| Riyadh | 30.5567% | 16.0718% | 7.6968% | 16.0498% |
| Jeddah | 32.2014% | 18.1009% | 9.7778% | 10.2611% |
| Madinah | 30.1698% | 16.2778% | 3.0363% | 0.3395% |
| Dammam | 29.3958% | 15.2483% | 7.0556% | 3.9884% |
| Abha | 33.7639% | 19.0208% | 5.5833% | 2.5625% |
| All users | 30.9984% | 16.7402% | 7.1784% | 8.4851% |

The counterfactual greedy policy prioritizes the number of newly connected
users, then expected packet delivery. Its aggregate improves, but three regions
worsen; it is therefore **not adopted** as a broadly beneficial improvement.

A second local search tried moving one satellite's beam to another region and
swapping two satellite assignments. Every candidate had to preserve each
region's eligible-user count and expected-delivery sum at that instant. No
improving move or swap was found in any of the 8,640 frames. This is a local
search result, not a proof of globally optimal allocation.

## Packet-copy counterfactual

Keeping the published beam assignment, geometry, thresholds and users fixed:

| Metric | Four copies | Eight copies |
|---|---:|---:|
| Allocated link availability | 7.1784% | 7.1784% |
| Strong user-time fraction | 2.1806% | 3.3778% |
| Expected successful two-direction exchanges | 4.0621% | 4.6128% |

The independent-copy Bernoulli/Binomial model improves delivery reliability
while doubling copy workload. It does not create geometric access or an
eligible link. Aggregate satellite capacity, queues, transmission overhead and
correlated fades are not modeled here, so this counterfactual is not a capacity-
validated recommendation to double all traffic.

## Concepts and engineering implications

The outage decomposition is an application of disjoint events and the law of
total probability. Conditional probabilities can separately diagnose RF
eligibility given geometry and allocation given eligibility. Expected value
provides the common before/after score. Population weights are derived from
the actual 30/25/15/20/10 user counts.

The limiting geometry justifies evaluating a new orbital-plane design under
explicit authorization, followed by the same full-day and regional tests.
Any improved design must have its own report; the historical upper bounds above
must not silently follow it. Poisson traffic arrivals, more packet repetitions,
a longer summary window or faster playback cannot remove the current absence
of a line-of-sight satellite. None of these sampled user-time states is assumed
to be independent, and no iid confidence interval is inferred from their count.
