# Course concepts behind the FALAK model

The organizing rule is **data → mathematical model → decision**, as introduced
in *Part 1A: Probability and Random Variables*, page 2. Each choice must identify
its input, assumptions, equation and validation. Physical orbital elements and
hardware limits remain physical inputs; probability describes uncertainty,
variation, reliability and the consequences of design choices. It does not
justify making every physical quantity random.

References below use verified PDF page numbers from the supplied course notes.
“Current” describes implemented behavior. “Next stage” is a proposal, not a
claim that the running simulator already models traffic congestion or queues.

## The six requested design elements

| Element | Current implementation and appropriate course connection | Next stage or boundary |
|---|---|---|
| **Orbital angles** | The current extension selects an existing parent plane for each of five added satellites and searches only their initial mean anomalies. Parent RAAN, inclination and the other orbital elements remain fixed. It evaluates allocated Bernoulli availability and expected packet delivery over the full saved record: *Part 1B: Probability and Random Variables (DRV & CRV)*, pp. 3, 12–13; relative frequency: *Part 1A*, pp. 2–4. | No Monte Carlo design search is used in this release. Even spacing is a candidate, not a Uniform random-variable model or coverage guarantee. Mean motion, eccentricity, RF and users remain fixed. Historical Monte Carlo phase-search results remain archived as historical results. |
| **Satellite speed** | Position and physical velocity come from SGP4; displayed physical speed is the velocity-vector magnitude. The separate 100× setting advances the presentation clock. It cannot improve any coverage statistic. | If a speed summary is useful, use the empirical mean/variance of physical speed over a clearly defined sample of times (*Part 1B*, p. 3). This describes the propagated motion; it does not replace orbital dynamics with random speeds. |
| **Satellite distribution and allocation** | Fifteen satellites on the ten existing adopted planes: the original ten trajectories are preserved; each addition inherits a parent orbit and changes only initial mean anomaly after deterministic phase search. Bernoulli eligibility and expected value score the design and added-beam allocation (*Part 1B*, p. 3). One beam per satellite remains fixed. | All original ten beam assignments are preserved at the reference settings. Study-day and following-day per-user service is nondecreasing against that ten-satellite baseline. The existing-plane restriction worsens full-day gaps compared with the superseded 15-satellite design with new planes; the 95% target remains unmet. See [FIFTEEN_SATELLITES.md](FIFTEEN_SATELLITES.md). |
| **User distribution** | The 100 saved coordinates and counts—Riyadh 30, Jeddah 25, Madinah 15, Dammam 20, Abha 10—are fixed scenario data. Selecting a user uniformly induces a regional PMF with those population proportions. PMFs, marginalization and expectation provide the correct weighted network KPI (*Part 1B*, p. 3; *Part 1C*, p. 3). | These users have not been redrawn from a spatial distribution, and their locations were not optimized to improve coverage. Any later spatial uncertainty experiment must state its population model and preserve a common baseline comparison. |
| **Sent packets and repetitions** | The offer is one unique 128-bit packet per second per direction. A packet's modeled success is Bernoulli; independent copies at fixed success probability give a Binomial count. The model uses the probability of at least one successful copy, not the number of copies as unique throughput (*Part 1B*, pp. 12–13, 21–22). | Current offered arrivals are fixed, and active-map goodput is an expectation. A Poisson arrival process is the proposed next step, grounded in *Part 2A: Basics of Stochastic Processes*, pp. 25–34, especially the packet-arrival example on p. 31. |
| **Satellite capacity** | One beam per satellite is an implemented resource limit. The 200 kbit/s PHY rate enters the RF link budget; it is not currently enforced as an aggregate satellite traffic-service capacity. | Introduce an explicit documented capacity and use the Poisson CDF tail to quantify overload risk, rather than accepting demand solely because its mean fits. CDFs and Poisson counts: *Part 1B*, pp. 3, 28; Poisson mean/variance: *Part 1C*, p. 20. This capacity decision and admission policy are not yet implemented. |

For the implemented outage objective, choose a user and a study-day sample
uniformly and define $Z=1$ when there is no eligible **allocated** link.
Then

\[
P_{out}=E[Z],\qquad
\widehat P_{out}=\frac{\sum_{u,t}Z_{u,t}}{N_uN_t},\qquad
\widehat P_{out}=\sum_r\frac{N_r}{N_u}\widehat P_{out,r}.
\]

This is a Bernoulli random variable for the selected state. The full time
sequence is not asserted to be an iid Bernoulli process: adjacent samples and
nearby users can be dependent. The distinction matters because *Part 2A*, p. 24
explicitly defines the Bernoulli **process** using iid trials. The current five-satellite extension protects the original ten beam assignments
and compares all users over the full study day and a separate following day. Its five additions use existing parent planes, with phase as the only free orbital element.
See [FIFTEEN_SATELLITES.md](FIFTEEN_SATELLITES.md). Historical ten-satellite
regressions remain documented in [ORBIT_GAP_REPAIR.md](ORBIT_GAP_REPAIR.md). The previous phase-only experiment
is retained in [ORBIT_OPTIMIZATION.md](ORBIT_OPTIMIZATION.md).

## Proposed traffic and capacity decision

For a fixed allocation interval of duration $\Delta$, model a user's unique
packet arrivals as

\[
A_u\sim\operatorname{Poisson}(\mu_u),\qquad
\mu_u=\int_t^{t+\Delta}\lambda_u(\tau)\,d\tau.
\]

The constant-rate case has $\mu_u=\lambda_u\Delta$, with mean and variance
both $\mu_u$. This applies the course's arrival model; it is an explicit traffic
assumption to validate, not a model of satellite passages. Rates must come from
documented demand inputs or a clearly labeled scenario, with no invented values.

If the assigned users' arrival processes are independent, their aggregate count
is Poisson with mean $\mu_s=\sum_u\mu_u$. For fixed packet length $L$, fixed
copy count $n$, and a specified available capacity $C_s$ in bit/s in one
direction, the interval can accommodate

\[
q_s=\left\lfloor\frac{C_s\Delta}{nL}\right\rfloor
\quad\text{unique packets},\qquad
P_{overload}=P(A_s>q_s)=1-F_{\mathrm{Poisson}}(q_s;\mu_s).
\]

A capacity or admission decision can require $P_{overload}\le\varepsilon$,
where the risk target $\varepsilon$ is an explicit design requirement.
Evaluate uplink and downlink resources separately unless a documented shared
resource model says otherwise. Capacity, usable interval, protocol overhead and
the treatment of unavailable links must be specified before reporting a result.
The existing PHY rate must not silently become an aggregate capacity assumption.

Repetition produces a workload of $nA_s$ copies; those copies are not independent
new Poisson arrivals. Packet reliability remains a separate conditional model:

\[
p_{packet}=(1-\mathrm{BER})^L,\qquad
P(K\ge1)=1-(1-p_{packet})^n,\qquad K\sim\operatorname{Binomial}(n,p_{packet}).
\]

Thus copies can improve delivery reliability while increasing resource demand.
An overload-tail probability is not automatically a packet-drop probability or
queueing-delay estimate. Those require an explicit admission, buffer and service
policy. The next implementation should first report offered unique packets,
copy workload, admitted packets and expected delivered unique packets separately.

## Channel variability and handover

| Item | Implemented course connection | Interpretation boundary |
|---|---|---|
| **RF noise and correlation** | The RF reference uses AWGN. A separate Gaussian AR(1) residual illustrates correlated SNR fluctuations. *Part 2A*, p. 8 gives an AWGN example; p. 9 gives an exponentially correlated process example. | The AR(1) parameters are explicit assumptions. The correlated residual is not white noise and is not currently injected into the orbital-design objective. |
| **SNR distributions** | Empirical PDF/CDF, mean and standard deviation describe the selected user's SNR conditional on geometric access. | These are conditional sampled distributions; inaccessible times are not zero-SNR observations. |
| **Backup selection** | The joint availability PMF and $P(B\text{ available}\mid A\text{ unavailable})$ apply conditional probability and joint distributions: *Part 1A*, p. 6; *Part 1C*, pp. 3, 5, 11. | Candidate availability is measured before beam allocation. Satellite events are dependent, so their outage probabilities are not multiplied as independent events. The recommendation is descriptive, not a validated handover protocol. |
| **Remaining connection time** | Seeded channel trials estimate threshold-crossing risk; a censored Weibull fit summarizes suitable simulated samples. Weibull lifetime modeling appears in *Part 2A*, p. 19. | That course example does not establish that an orbital contact must follow a Weibull law. Geometry loss is separate; acquisition delay, switching cost and a predictive handover policy remain unmodeled. |
| **Receiver spectrum** | The selected-link QPSK + AWGN study applies random-input LTI filtering, PSD and raw autocorrelation from *Part 2A*, pp. 35–36. Input/output signal and noise powers are checked alongside observed bits and packet errors after matched filtering. | It is a synthetic short-block receiver experiment. The matched receiver is the reference; a finite-record filter choice does not establish general BER gain or change network coverage. |
| **Conditional transitions / Markov** | The handover panel counts ten-second link-state transitions, conditioned on state, elevation band and rising/setting motion. Current estimates use only past observations; a separate 12-hour fit is tested on the next 12 hours. | Markov is an additional transition model, not a verified reference to a supplied lecture page. Its assumptions are checked through held-out scores; it neither changes the orbit nor implements a full handover protocol. |

The implementation order is: expose the model/assumption behind each existing
KPI; add and validate packet-arrival accounting; define capacity and evaluate
overload tails; then introduce admission or handover policies with explicit
costs. Re-run common before/after scenarios after each substantive model change.
Existing phase-search results remain results of their historical fixed-offer model,
and must not be relabeled as congestion-aware optimization.


## Historical ten-satellite gap repair and current Markov study

The historical ten-satellite gap-repair release changed the adopted angles, published a verified allocation schedule and added past-only conditional transition estimates. The measured reported Riyadh interval falls from a 27-minute continuous outage to a longest remaining outage of 9 minutes. This does not solve all service gaps or meet the 95% availability target. Complete before/after and adverse validation results are in [ORBIT_GAP_REPAIR.md](ORBIT_GAP_REPAIR.md). The prior phase-search provenance remains historical and has not been relabeled as deterministic search.

For the current extension, enumerate the retained parent orbits and a fixed grid of initial mean anomalies; re-propagate each candidate with SGP4 while preserving its parent RAAN, inclination, mean motion and other fixed elements. Evaluate the empirical **joint** event that all candidate links are unavailable, then run the actual one-beam allocator. The Bernoulli outage indicator's expected value is the allocated outage fraction. Select on worst-user availability, regional non-regression and longest outage as well as the population-weighted mean. The parent-plane constraint prevents using new orientations to fill otherwise inaccessible portions of the day. Even spacing is a design candidate, not a random Uniform law or a guarantee of continuous service. Do not multiply satellite outage probabilities as if orbital passes were independent.

A Markov model can describe conditional transitions among Strong, Weak and Outage and help rank feasible handover candidates. It does not generate a new orbit or make a below-horizon satellite available. A current quality label alone need not contain enough history: elevation, rising/setting phase and recent signal trend may matter. Fit transition counts at a stated time step, preserve zero-count uncertainty, and validate on a separate time period before using transition forecasts. Do not apply one stationary transition matrix throughout a day without checking that assumption. Feasibility and beam conflicts remain hard constraints.

Reference: [MIT — finite-state Markov chains and the Markov property](https://ocw.mit.edu/courses/res-6-012-introduction-to-probability-spring-2018/f02929e77a4e43c43c97fcd78d114674_hsQnmrHbbms.pdf).

## Fixed display versus physical orbital planes

The active `fifteen-existing-planes-20261207` design contains no new orbital planes.
Different phases on one inertial plane generally produce different Earth-fixed ECEF
trajectories because Earth rotates during the pass. The dashboard keeps each recorded
trajectory guide fixed and places its spacecraft on that guide; it does not rotate the
overlay or project coordinates onto an unrelated path. Parent-plane colors are shared.
The playback camera stays fixed, and Focus changes the view once. These presentation
choices do not change statistical inputs or improve physical availability.
