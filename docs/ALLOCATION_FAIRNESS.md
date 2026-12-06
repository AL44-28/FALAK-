# Deterministic allocation and per-user availability

This comparison preserves the active ten-satellite design, all 100 user positions, the radio payload, the 3 dB eligibility threshold, and the one-regional-beam-per-satellite resource limit. It samples the entire day at 10-second spacing, retaining all eight three-hour windows. No Monte Carlo sampling is used.

For each user and stored instant, a Bernoulli indicator equals one when an allocated eligible link exists. The empirical mean of that indicator is the user's availability. The target is **at least 95% for every user**, not only an aggregate mean.

## Compared decisions

- **Current:** greedy incremental expected packet-exchange delivery.
- **Cumulative fairness:** enumerate feasible instantaneous assignments; maximize expected available users weighted by the reciprocal of one plus their preceding available-sample count.
- **Rare-contact weighting:** enumerate assignments with weights equal to the reciprocal of each user's total candidate contact samples. This policy uses full-record knowledge.
- **Optimistic upper bound:** let every satellite serve all eligible regions simultaneously. This deliberately ignores beam conflicts and cannot be adopted as the current hardware policy.

The two fairness policies optimize the stated instantaneous weighted expectations. Neither is claimed to solve the global minimum-user-availability problem exactly. Correlated users/time samples are not assumed iid.

## Whole-day results

| Policy | Mean availability | Lowest user | Expected exchange success | Mean UL / DL per user | Users meeting 95% |
|---|---:|---:|---:|---:|---:|
| Current greedy expected delivery | 7.1784% | 3.0093% | 4.0621% | 7.784 / 5.211 bit/s | 0 |
| Cumulative availability fairness | 7.4576% | 3.5301% | 2.3605% | 6.525 / 3.039 bit/s | 0 |
| Rare-contact weighted availability | 8.5708% | 0.5671% | 3.0217% | 7.975 / 3.888 bit/s | 0 |
| Any satellite upper bound; ignores beam conflicts | 16.7402% | 15.2083% | 7.0868% | 17.188 / 9.111 bit/s | 0 |

Expected goodput uses the existing one unique 128-bit packet/s per direction offer and independent-copy delivery model. It is not measured throughput or a capacity/queue simulation.

## Lowest-user availability in each region

| Region | Current | Cumulative fairness | Rare-contact weighting | Optimistic upper bound |
|---|---:|---:|---:|---:|
| Riyadh | 7.6968% | 9.9306% | 16.0417% | 16.0417% |
| Jeddah | 9.7338% | 8.1250% | 11.4120% | 18.0671% |
| Madinah | 3.0093% | 4.8958% | 0.5671% | 16.2500% |
| Dammam | 7.0255% | 6.6551% | 2.7546% | 15.2083% |
| Abha | 5.5671% | 3.5301% | 2.3032% | 19.0046% |

Neither proposed fairness policy improves every user. Cumulative fairness improves the lowest user slightly but reduces expected exchange delivery and worsens several regions. Rare-contact weighting increases the mean while substantially worsening the minimum. **Neither policy is adopted automatically.**

Even the optimistic conflict-free upper bound leaves the least-covered user at only 15.2083%. Therefore changing allocation alone cannot reach 95% for every user under this fixed active geometry and RF model. This conclusion applies to the specified design and record, not every conceivable constellation.

The independent exhaustive instantaneous audit (`tools/audit_allocation.mjs`) also finds no expected-delivery improvement over the current allocator on this record. Optimizing mere eligibility instead increases weak links while reducing successful exchanges.

## Reproduce

```sh
node tools/compare_fair_allocation.mjs > data/allocation-design-comparison.json
```

The [machine-readable report](../data/allocation-design-comparison.json) retains individual user results, regional results, all three-hour windows, source hashes and assumptions. Runtime policy is unchanged by this audit.
