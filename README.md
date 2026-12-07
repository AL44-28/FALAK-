# FALAK · فلك

D2D LEO mission simulation and probability experiments. The published application runs entirely in the browser: **https://al44-28.github.io/FALAK-/**.

- Fifteen synthetic spacecraft, five regions and the same 100 clustered users.
- Ten preserved adopted trajectories plus five added spacecraft, propagated for 24 hours with eight 3-hour summaries.
- Compact user map with an expandable view; one analysis at a time.
- Paired SNR PDF/CDF, conditional three-satellite backup, Weibull threshold-crossing estimates, SNR/ACF and binomial packet delivery.
- Part 2A receiver experiment: random input, ideal LTI low-pass filter, PSD, correlation and power.
- Four Python notebooks, browser-local Save, import/export and plots; Python loads only when Run is pressed.

[Five added satellites: OMM inputs, method and measured results](docs/FIFTEEN_SATELLITES.md). The additions reduce long gaps; the 95% availability target is not met.

## Validation

Run `npm test` (Node.js built-in test runner). For an optional local static preview, run `npm run dev`. Visitors do not need Python or a local server.

[Scientific methods and limitations](docs/PROBABILITY_MODEL.md) distinguish descriptive replay statistics, assumed random processes and proposed decisions. These simulations are not live telemetry or evidence of an implemented handover protocol. Geometry at low elevation does not guarantee packet service.

To reproduce the 24-hour states, run `python tools/build_probability_data.py` with NumPy, Skyfield 1.55 and sgp4 2.27. Original inputs and the original 100-minute data remain in the repository. GitHub Pages serves the root of `main`; `.nojekyll` keeps static assets unprocessed.
