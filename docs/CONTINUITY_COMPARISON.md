# Two-satellite versus three-satellite continuity

The presentation panel compares candidate-link eligibility for the **same selected user, same full three-hour window and same RF settings**. It uses the existing SGP4 dataset. It does not move a satellite, combine received powers, perform a handover, or change the network allocator.

At each stored instant let A, B and C be Bernoulli eligibility indicators. The two-satellite result is A OR B; the three-satellite result is A OR B OR C. Their sample means estimate time availability on the declared record. Dependence is preserved by counting simultaneous states.

The additional eligible fraction is P(A=0,B=0,C=1). Conditional gap rescue is P(C=1 | A=0,B=0), computed as n001/(n000+n001), with an undefined result when the denominator is zero. These are different quantities. Neither is packet-delivery reliability.

**Find best C** compares all eight remaining recorded satellites and maximizes the additional eligible fraction for the selected user/window. It uses the complete record and is therefore a retrospective comparison, not a future prediction or a validated operational controller. It changes the comparison's third satellite, not its orbital elements. Other users, regions and windows may obtain a different winner.

The signal plot shows calculated SNR only when the geometric limits are satisfied. Missing contact is not drawn as zero SNR. The timeline holds each stored state for the sample interval; no samples are removed and the final endpoint is excluded. Longest outage is measured inside the selected window, so a run touching a boundary may continue beyond it. Exported outage runs retain those censoring flags.

Candidate eligibility precedes beam allocation, handover acquisition time and packet success. Actual regional service remains separately displayed in the user map. The former Network design diagnostic screen has been removed from navigation and the presentation view. Full-day diagnostic reports remain unchanged in the repository.
