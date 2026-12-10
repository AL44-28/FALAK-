# FALAK · فلك

D2D LEO mission simulation and probability experiments. The published application runs entirely in the browser: **https://al44-28.github.io/FALAK-/**.

- **Mission Control** uses the saved ten-spacecraft constellation and its allocation schedule for 100 users in five Saudi regions.
- Select a spacecraft to see its orbital speed, or open **Original Control** to inspect speeds for the full fleet at the selected time.
- Fixed recorded Earth-relative tracks and a stationary playback camera; Focus adjusts the view once.
- Compact user map with an expandable view; one analysis at a time.
- Paired SNR PDF/CDF, conditional three-satellite backup, Weibull threshold-crossing estimates, SNR/ACF and binomial packet delivery.
- Part 2A receiver experiment: random input, ideal LTI low-pass filter, PSD, correlation and power.
- The **Original Control** Python notebook supports browser-local Save, workspace import/export and .ipynb download.
- **★ Enhancement FALAK** replays one day with 15 spacecraft across two planes (8 + 7) and five simultaneous beams per spacecraft. Regional handovers use the outgoing pass’s μ + σ and successor visibility. The user map opens at the region level. A user outside the planned regional beam takes an eligible backup in the same time step. Select a spacecraft to jump to its Saudi overflight, next scheduled regional entry, or a verified gap it fills. Click a person for the assigned satellite, geometric range, directional SNR, BER and modelled goodput.
- The pass audit samples the synthetic day every two seconds. Overflight uses the WGS84 subpoint and the Saudi boundary. A gap filled by an added satellite is measured against the same first ten spacecraft. For an original satellite the gap example requires it to be the only eligible spacecraft. `python tools/audit_saudi_passes.py` regenerates the JSON with Node and NumPy. Five independently pointed regional beams assume the configured per-beam EIRP density. Two-way RF service requires both directional SNRs to reach 3 dB.

Historical experiments are documented in [Five satellites on existing planes](docs/FIFTEEN_SATELLITES.md) and [Normal/Uniform dataset](docs/ENHANCEMENT_FALAK.md).

## Validation

Run `npm test` (Node.js built-in test runner). For an optional local static preview, run `npm run dev`. Visitors do not need Python or a local server.

[Scientific methods and limitations](docs/PROBABILITY_MODEL.md) distinguish descriptive replay statistics, assumed random processes and proposed decisions. These simulations are not live telemetry or evidence of an implemented handover protocol. Geometry at low elevation does not guarantee packet service.

To reproduce the 24-hour states, run `python tools/build_probability_data.py` with NumPy, Skyfield 1.55 and sgp4 2.27. Original inputs and the original 100-minute data remain in the repository. GitHub Pages serves the root of `main`; `.nojekyll` keeps static assets unprocessed.
