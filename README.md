# FALAK · فلك

D2D LEO mission simulation and probability experiments. The published application runs entirely in the browser: **https://al44-28.github.io/FALAK-/**.

- Fifteen synthetic spacecraft, five regions and the same 100 clustered users.
- Ten preserved adopted orbital planes; five additions share existing parent planes with new initial phases. All trajectories are propagated for 24 hours with eight 3-hour summaries.
- Fixed recorded Earth-relative tracks and a stationary playback camera; Focus adjusts the view once.
- Compact user map with an expandable view; one analysis at a time.
- Paired SNR PDF/CDF, conditional three-satellite backup, Weibull threshold-crossing estimates, SNR/ACF and binomial packet delivery.
- Part 2A receiver experiment: random input, ideal LTI low-pass filter, PSD, correlation and power.
- Four Python notebooks, browser-local Save, import/export and plots; Python loads only when Run is pressed.
- **Enhancement FALAK** loads the supplied Normal/Uniform dataset in a separate tab: 15 circular satellites at 1,950 km, seven days of sampled geometric coverage, and access-time PDF/CDF analysis. [Dataset scope and interpretation](docs/ENHANCEMENT_FALAK.md).

[Five satellites on existing planes: OMM inputs, method and measured results](docs/FIFTEEN_SATELLITES.md). The current design improves the original ten-satellite system. It has longer full-day gaps than the superseded design with new planes; the 95% availability target remains unmet.

## Validation

Run `npm test` (Node.js built-in test runner). For an optional local static preview, run `npm run dev`. Visitors do not need Python or a local server.

[Scientific methods and limitations](docs/PROBABILITY_MODEL.md) distinguish descriptive replay statistics, assumed random processes and proposed decisions. These simulations are not live telemetry or evidence of an implemented handover protocol. Geometry at low elevation does not guarantee packet service.

To reproduce the 24-hour states, run `python tools/build_probability_data.py` with NumPy, Skyfield 1.55 and sgp4 2.27. Original inputs and the original 100-minute data remain in the repository. GitHub Pages serves the root of `main`; `.nojekyll` keeps static assets unprocessed.
