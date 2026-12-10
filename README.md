# FALAK · فلك

D2D LEO mission simulation and probability experiments. The published application runs entirely in the browser: **https://al44-28.github.io/FALAK-/**.

- **Mission Control** uses the saved ten-spacecraft constellation and its allocation schedule for 100 users in five Saudi regions.
- Select a spacecraft to see its orbital speed, or open **Original Control** to inspect speeds for the full fleet at the selected time.
- Original Mission Control displays the recorded Earth-relative tracks. A dashed line follows a satellite with beam access to the selected region.
- The original user map spans the dashboard below the globe. The Saudi map marks each active crossing with a dashed ground track. Click a person for individual link data or expand the map.
- Paired SNR PDF/CDF, conditional three-satellite backup, Weibull threshold-crossing estimates, SNR/ACF and binomial packet delivery.
- Part 2A receiver experiment: random input, ideal LTI low-pass filter, PSD, correlation and power.
- The **Original Control** Python notebook supports browser-local Save, workspace import/export and .ipynb download.
- **★ Enhancement FALAK** replays one day with 15 spacecraft across two planes (8 + 7) and five simultaneous beams per spacecraft. Regional handovers use the outgoing pass’s μ + σ and successor visibility. The user map opens at the region level. A user outside the planned regional beam takes an eligible backup in the same time step. Select a spacecraft to jump to its Saudi overflight, next scheduled regional entry, or a verified gap it fills. Click a person for the assigned satellite, geometric range, directional SNR, BER and modelled goodput.
- The enhanced globe draws both orbits on one nominal 800 km shell. Both curves follow the positions of their members at the playback time. The view opens during a recorded green Saudi crossing. A marker and a short dashed ground track show where the spacecraft passes over Saudi land. A separate dashed line shows beam access to the selected region or user. Amber users have a beam, green users meet both RF thresholds, and red users have no beam.
- Both planes use 35° inclination. Their ascending nodes are 110.953° and 120.953°. The regional map traces two separate land crossings from their recorded subpoints, with individual entry times. The city-centre screening script, `node tools/compare_saudi_shells.mjs`, compares 27 nearby designs. It uses inclinations of 33°, 35° and 37°, node separations of 6°, 8° and 10°, and three phase offsets. The selected design maximized the least-visible city’s one-minute geometric availability among those candidates, then minimized the longest sampled interruption.
- Saudi land coverage is checked at 3,219 grid points every minute. The scheduled city beams reach 2,507 distinct points. A further 29 two-second pointings use spare beams to reach the remaining 712, with at most five simultaneous beams per satellite including city backups. The dashboard displays their ground targets. These figures count points reached at least once in the simulated day. Urban RF availability is assessed separately at two-second intervals.
- The pass audit samples the synthetic day every two seconds. Overflight uses the WGS84 subpoint and the Saudi boundary. A gap filled by an added satellite is measured against the same first ten spacecraft. For an original satellite the gap example requires it to be the only eligible spacecraft. `python tools/audit_saudi_passes.py` regenerates the JSON with Node and NumPy. Five independently pointed beams assume the configured per-beam EIRP density. Two-way RF service requires both directional SNRs to reach 3 dB.

[Time-varying coverage](timing.html) compares all 75 satellite–city pairs. Every two seconds the RF pass weight is the fraction of a city’s fixed users meeting both 3 dB link thresholds for that satellite. Its weighted temporal mean and standard deviation define the outgoing handover trigger. The Gaussian reference is clipped to the actual pass. The measured network curve counts each served user once. A geometric schedule keeps a beam where only geometric access remains.

The starting elements and baseline schedule are from commit `c17cbf6`. A 30-second screen evaluated 195 common plane delays on a 60-second offset grid. Per-satellite adjustments kept the plane membership, nodes, inclination and height fixed, with at least half the nominal spacing between neighbouring satellites on each plane. Candidate time series were ranked by the least-served city and checked for an eligible successor at μ + σ in every city. Finalists were propagated at two-second resolution. The selected delays are in `phase_delay_s` for every satellite. A control keeps the old phases and applies the updated handover rule to isolate the timing effect. A separate simulation beginning one day later used the same phases and recomputed the handovers. The reported probabilities are empirical user-time fractions for those two synthetic days.

Historical experiments are documented in [Five satellites on existing planes](docs/FIFTEEN_SATELLITES.md) and [Normal/Uniform dataset](docs/ENHANCEMENT_FALAK.md).

## Validation

Run `npm test` (Node.js built-in test runner). For an optional local static preview, run `npm run dev`. Visitors do not need Python or a local server.

[Scientific methods and limitations](docs/PROBABILITY_MODEL.md) distinguish descriptive replay statistics, assumed random processes and proposed decisions. These simulations are not live telemetry or evidence of an implemented handover protocol. Geometry at low elevation does not guarantee packet service.

To reproduce the 24-hour states, run `python tools/build_probability_data.py` with NumPy, Skyfield 1.55 and sgp4 2.27. Original inputs and the original 100-minute data remain in the repository. GitHub Pages serves the root of `main`; `.nojekyll` keeps static assets unprocessed.
