# FALAK probability dashboard · methods

The GitHub Pages application is a static client. No local Python server is required. The original Earth, spacecraft and user coordinates are retained. Original OMM elements and states remain archived unchanged as the comparison baseline. `probability-simulation.js` extends the original model; `simulation.js` and the original 100-minute binary remain available as archival inputs.

## Time and provenance

`tools/build_probability_data.py` propagates the original synthetic OMM elements for 24 hours from the existing mission epoch, 2000-01-01 00:45:45 UTC. Skyfield / SGP4 supply positions and WGS84 geographic coordinates. There are 8,641 states at a 10 s cadence, including both endpoints. Eight disjoint windows contain 1,080 left-endpoint samples each, `[0,10800)`, …, `[75600,86400)`. The final endpoint is retained in the analysis record, not counted twice in summaries.

The overlap with the original 6,001 one-second states is checked every 10 s: maximum position difference 0.000153 km. The browser verifies the binary SHA-256 before use. The instantaneous ECEF orbit curves retained in snapshot exports use satellite.js SGP4 and the same-epoch TEME-to-ITRS rotation; they agree with stored spacecraft positions within 0.002 km. Neither orbit altitude nor phase is exaggerated to improve coverage.

The globe animation uses a **100-minute replay interval**, 0–6000 s, from the active orbital design. The Earth-fixed overview and camera do not move automatically. `OrbitPlayback` constructs each satellite's complete recorded ECEF trajectory for this interval once, using the active design’s SGP4 states at 10 s spacing. These immutable paths retain the five orbital-plane colors; selecting a satellite changes emphasis, never geometry. They are open sampled trajectories, not artificially closed rings or time-zero guides. The current-time instantaneous curves remain available separately as `all_orbits_xyz_km` in scientific snapshot exports.

At every stored time the displayed marker equals its stored ECEF position. Between samples, linear interpolation on that satellite's own polyline gives smooth animation and guarantees that its center remains on its displayed path. The 10 s straight segments approximate the continuous physical curve and are used only for rendering; coverage, RF calculations and statistics still use the unmodified sampled states. Both renderers consume the same positions and immutable paths; WebGL geometry is cached. Playback, pause/resume, satellite selection, region selection and radio controls never regenerate the paths. The replay stops at its recorded end; it does not wrap a false connecting segment.

The eight **3-hour summaries are independent of the 100-minute animation**. Their selector uses the complete 24-hour propagated record. Choosing a reporting window does not move spacecraft or change the animation timeline, and the original cycle is never repeated to manufacture three-hour data. Source audit against the initial published commit confirms that `data/meta.json`, `data/omm.csv`, `data/simulation.bin.gz` and `data/users_100_irregular_synthetic.csv` were not modified by these display corrections. The archived 24-hour record is propagation of the baseline elements, not additional supplied observations. The active optimized design is separately re-propagated after changing only initial mean anomalies. Within the common interval the maximum position difference is 0.153 m. No improvement in coverage is claimed from a visualization correction. Phase-design improvements require the separate allocation audit described below.

Playback defaults to **100×**, with options from 1× to 100×. The selected speed is constant everywhere, including Saudi overpasses. At the default 100×, the complete 6,000 s recording takes 60 s of active playback; pausing or hiding the browser pauses that presentation clock. These are wall-clock presentation speeds only. Every three-hour analysis still uses all 1,080 ten-second samples regardless of playback speed; speeding up cannot increase reported connectivity.

The WebGL camera uses an adaptive near clipping plane, 0.00005–0.05 Earth radii according to camera distance, and a far plane of 30 radii. This avoids the severe depth quantization of the old fixed 0.00002 near plane that made the Earth and the 11 km cloud shell compete for the same depth values. A numerical depth-resolution regression covers overview and distant views; the CPU renderer is also visually reviewed. GPU rendering still depends on the visitor's browser and graphics device.

The user populations remain Riyadh 30, Jeddah 25, Madinah 15, Dammam 20 and Abha 10. Positions are synthetic clusters. Satellite names are project aliases, not claims of real telemetry.

## Probability-led decisions and phase design

Each engineering decision identifies a course concept, an explicit random variable and a measured before/after effect. Orbital dynamics remain physical calculations; randomness belongs to candidate search or the stated channel/traffic model.

The active phase selection uses uniform candidate sampling and an outage indicator. Select a user and recorded time uniformly, and let X=1 if that user has an eligible **allocated** link, otherwise X=0. Then X is Bernoulli and the empirical outage fraction is the sample mean of 1−X. Adjacent samples and users can be dependent; this mean does not assume iid Bernoulli trials or a binomial confidence interval.

`data/orbit-design.json` specifies the selected initial mean anomalies. The original five planes, inclination, mean motion, eccentricity, radio settings, users and one-beam allocator are retained. The browser derives all 24 hours with SGP4 and the original TEME-to-ITRS rotations. It never rotates or time-shifts old ECEF points. Those derived states feed both rendering and probability calculations. The full input design and baseline hash are included in the exported provenance.

The optimization experiment and its per-region/time-window validation are recorded in [ORBIT_OPTIMIZATION.md](ORBIT_OPTIMIZATION.md) and [the audit report](../data/orbit-optimization-report.json). This is the best feasible design found in a finite search under its listed constraints, not a proven global minimum or a continuous-service guarantee. Its before/after figures apply to the stated default settings and study interval.

## Coverage and expected service

The default minimum elevation is reduced from 10° to 5°. The original 8.832° beamwidth and original RF transmit parameters are retained. This expands geometric access, but low elevation can have poor SNR. Geometry and service must not be conflated.

Optional beamwidth increases use an explicitly assumed fixed-total-power antenna approximation: both satellite G/T and EIRP density lose `20 log10(new_width / original_width)` dB when both angular dimensions widen. This is a study antenna model, not a manufacturer antenna pattern. Free-space/AWGN calculations omit terrain, atmospheric attenuation, interference, scheduling congestion and terminal implementation effects.

A candidate is **eligible** when elevation and off-axis beam limits pass and the bottleneck UL/DL SNR is at least the selected threshold (default 3 dB). The 3 dB value is a scenario assumption, not a universal standard. The old RF design margin remains separately inspectable.

The regional map allocates each satellite to at most one regional beam, greedily maximizing additional expected successful users. Multiple satellites may serve one region. Each user takes its best eligible allocated link. This is a lightweight beam-selection heuristic, not a bandwidth scheduler or recorded handover protocol.

Map colors use **expected joint UL/DL packet success**, rather than replayed packet outcomes: Strong ≥ selected probability target (default 95%); Weak is eligible but below target; No connection has no allocated eligible link. Expected rates assume the existing offer of one unique 128-bit packet per second in each direction. The model does not claim measured throughput.

## Three-satellite conditional probability

For a user and time, A, B and C denote candidate eligibility **before allocation**. The joint table is the empirical PMF over all users in the selected region and all time samples in the selected 3-hour interval. Every state has equal weight. Nearby times and users are correlated; the count is not an iid sample size, and no binomial confidence interval is attached to it.

`P(B | A=0) = count(A=0,B=1) / count(A=0)`; similarly for C and their union. A zero conditioning denominator displays unavailable, not zero. Third-satellite conditional gain is `P(A=0,B=0,C=1) / P(A=0)`. The comparison row uses unconditional two-satellite and three-satellite availability; their difference is `P(A=0,B=0,C=1)` in percentage points.

The recommendation ranks B and C by conditional candidate availability in the observed window. “Set primary A” changes the analysis choice. It does not execute or validate a predictive handover protocol. These are descriptive replay statistics, not out-of-sample predictions. A longer reporting interval cannot physically improve the network.

## Per-satellite SNR PDF / CDF

These describe the selected user's bottleneck SNR over the selected 3-hour window, **conditioned on geometric access**. Inaccessible samples are excluded, never converted to zero SNR. The histogram is a density: total bin area equals one. The empirical CDF is a step function. Mean, population standard deviation and the fraction above the SNR threshold share this same conditioning set. Empty access windows have no distribution.

This distribution helps compare signal variability and how often an in-view link clears the assumed threshold. It is not a Poisson model of satellite movement. Deterministic orbital passages do not justify assuming independent, homogeneous Poisson arrivals.

## Time-varying process and autocorrelation

`SNR(t) = orbital_link_SNR(t) + Z(t)` in dB. Z is an assumed stationary, zero-mean Gaussian AR(1) shadowing sequence with standard deviation σ (default 1.5 dB), correlation time τ (20 s) and transition coefficient `exp(-10/τ)`. These are user-controlled assumptions, not fitted field measurements. The reproducible seed defaults to 2026.

The SNR plot shows the selected 3-hour interval and gaps outside geometric access. The ACF is computed from the simulated shadowing **residual**, removing the deterministic orbital trend. It uses the centered, fixed-denominator sample definition, so lag zero is one when variance is positive. Zero variance has undefined ACF. Residual values exist as a model even when a link is invisible; the ACF is not estimated from unobserved measurements.

## Remaining time and Weibull

At the selected eligible state, 2,000 independent seeded shadowing paths are simulated, conditioned on SNR being above threshold at the start. The orbital trend varies along each path. The first later sampled SNR below threshold is an event. Sampling is 10 s, so first-crossing times have up to one sample of timing resolution; sub-sample fades are not resolved.

Each trial stops at the last geometrically accessible sample or the 30-minute/record limit. A trial with no crossing is right-censored, never counted as a failure at that limit. Geometry loss is reported separately and forces link-loss probability to one for a horizon reaching its first inaccessible sample. Horizons beyond the simulation limit but before a known geometry loss display unavailable.

A two-parameter Weibull is fit by right-censored maximum likelihood, treating sampled crossing times as approximate event times. At least 20 observed crossings and three distinct event times are required. Sparse, constant or boundary solutions remain unavailable. This is an approximation to the simulated first-passage distribution, not an assertion that first passage must follow a Weibull law.

The displayed fitted mean is `λ Γ(1 + 1/k)`. It extrapolates a threshold-crossing distribution beyond the observed contact; it is **not** a guaranteed remaining service time and is not automatically truncated at loss of geometry. PDF/CDF show this fitted distribution. “Loss within horizon” uses the Monte Carlo fraction and geometry limit, not a hardcoded number. No earlier 42.8 s result is reused.

## Packet Bernoulli / binomial model

Uncoded QPSK/AWGN BER comes from the existing physical model. With independent bit errors, a single L-bit packet succeeds with `(1−BER)^L`. For n independent copies at fixed per-copy probability p, `K ~ Binomial(n,p)` and `P(K≥1)=1−(1−p)^n`. The PMF selector chooses UL or DL.

A successful two-direction exchange requires both directions: `[1−(1−pUL)^n] × [1−(1−pDL)^n]`, additionally assuming independence between directions. Minimum copies is the first n from 1 to 8 meeting the selected exchange target. No eligible link or unattainable target displays unavailable. Repeated packets in correlated fades need not be independent; these calculations are explicitly an independent-copy reference, not a diversity guarantee.

## Random input, LTI filter and power spectral density

The Receiver study applies **Part 2A — Basics of Stochastic Processes, slides 35–36** to a synthetic waveform at the selected satellite/user/time. Its Eb/N0 comes from the existing UL or DL RF budget. It does not use measured I/Q and does not replace the coverage or beam-allocation model. Run comparison freezes the selected snapshot; changing the selection, time, RF settings or direction invalidates the result.

The chain is IID QPSK → unit-energy root-raised-cosine (RRC) transmit pulse → complex AWGN → causal FIR front-end low-pass filter → matched RRC receiver → hard decisions. At the unchanged 200 kbit/s rate, the symbol rate is 100 ksymbol/s and the sample rate is 800 ksample/s. The RRC roll-off 0.35, span 10 symbols, eight samples/symbol, and 129-tap Hamming-windowed sinc front end are explicit receiver-study assumptions. They are not new spacecraft specifications. Timing and carrier are known; Doppler-estimation, coding and synchronization losses are not simulated.

Each run uses 8,192 scored QPSK symbols (16,384 bits, 128 full 128-bit packets), with additional guard symbols. The transmit clock phase is randomized uniformly over the eight sample phases; this gives a WSS ensemble away from finite-record edges. Symbol energy is one. For selected linear Eb/N0 = γ, complex noise variance is `1/(2γ)`, half in each quadrature. Linear convolution uses adequate zero-padding; combined filter delay is removed and edge symbols are excluded from decisions. All filter candidates receive exactly the same bits, timing phase and noise realization.

For uncorrelated signal and noise, the course relation is

`S_Y(f) = |H(f)|² [S_signal(f) + S_noise(f)]`.

The three plots show input signal/noise PSD, the front-end power response, and output signal/noise PSD. PSD values are normalized IQ amplitude²/Hz, not dBm. Complex two-sided Welch estimates use 512-sample periodic Hann windows, 50% overlap and no detrending. Raw real-part autocorrelation is shown separately; its zero lag is mean-square power. PSD integrals estimate that same power. A finite FIR does not have an ideal brick-wall response: expected output noise is `variance × sum(h²)`, with two-sided equivalent noise bandwidth `fs × sum(h²)` for the unit-DC-gain front end.

Observed BER and packet delivery are counted **after matched filtering**, while the plotted output PSD and signal/noise powers are **before the matched filter**. These are different observation points. Narrowing the front end can reject desired signal and introduce intersymbol interference, even when its displayed noise power falls.

The baseline already contains the matched RRC receiver. Its BER is checked against coherent QPSK AWGN theory, `0.5 erfc(sqrt(γ))`. Added filtering cannot be advertised as a free improvement over an ideal matched receiver. Candidate one-sided cutoffs are 0.25, 0.5, 0.675, 1 and 2 times the symbol rate. The study chooses the narrowest tested cutoff preserving at least 99% of deterministic RRC pulse energy, with normalized symbol-spaced ISI energy at most 0.001. These guards are explicit receiver-design assumptions. Observed bit and packet errors validate the comparison but never rank candidates, preventing selection of a lucky noise realization. This is a guarded front-end choice, not a claim of improved reliability over the matched baseline or a proven globally optimal receiver.

“Use recommended filter” changes this receiver study only. It does not change orbital states, transmit power, SNR thresholds, beam allocation or map coverage. No observed errors does not establish zero error probability; the UI reports the finite bit and packet counts. The earlier Gaussian-noise-only reference remains in `probability-spectrum.js` with its power/FFT regression tests, but the Receiver panel uses `qpsk-receiver.js`.

Primary implementation reference: [MathWorks raised-cosine receive filter](https://www.mathworks.com/help/comm/ref/raisedcosinereceivefilter.html). The course equations and the explicit receiver assumptions above determine the scope of the experiment.

## Exports and Python

JSON also includes the current receiver experiment, selected-link context, filter comparisons, finite error counts, PSD, correlation and theoretical powers. It captures source hash, model settings, selection, joint counts, SNR series, stochastic trace and any Monte Carlo/packet calculation with their own time/selection. CSV contains all ten satellites' selected-user samples for the chosen 3-hour window. `Python` retains all four existing code slots and the same storage keys/backup schema; code is saved in the browser, not back to GitHub. Python and plotting packages load only when Run is pressed.

## Reproduce and validate

- `npm test` — recorded path/marker alignment, immutable geometry, smooth playback, camera depth precision, source integrity, independent reporting windows, conditional events, normalized histograms/CDFs, autocorrelation, packet PMFs, censored Weibull fit unique beam allocation, FFT roundtrip/Parseval, Welch tone power, receiver-filter power/ACF, QPSK theoretical BER, finite-record delay alignment, signal distortion, common random records and zero-input handling.
- `python tools/build_probability_data.py` — rebuild with NumPy, Skyfield 1.55 and sgp4 2.27.
- `npm run dev` — optional static development preview. Visitors use the GitHub Pages URL.

Reference definitions: [NIST Weibull](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3668.htm), [NIST censored likelihood](https://www.itl.nist.gov/div898/handbook/apr/section4/apr412.htm), [NIST autocorrelation](https://www.itl.nist.gov/div898/handbook/eda/section3/eda35c.htm). The implementation choices above are FALAK study assumptions.
