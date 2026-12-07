# Enhancement FALAK

This separate tab imports the user-supplied **FALAK_TE311_Normal_Uniform (6).zip**.
It does not replace Mission Control's SGP4 trajectories, radio model, allocation,
saved Python workspaces, or historical results.

## Adopted data

- 15 synthetic circular satellites at 1,950 km and 26° inclination.
- The same 100 saved user coordinates in five regions: Riyadh 30, Jeddah 25,
  Madinah 15, Dammam 20, and Abha 10.
- Spherical Earth, radius 6,371 km; two-body circular propagation with Earth
  rotation. This package is **not SGP4** and has no absolute UTC epoch.
- Geometric visibility requires elevation of at least 10°. No antenna beam,
  link budget, SNR, capacity allocation, packet success, or handover protocol is
  evaluated by this dataset.
- Seven evaluation days (relative simulation days 24–30), 40,320 samples at
  15-second intervals per user. A three-hour display window does not change the
  underlying sampling or the full evaluation record.

Satellite IDs 1–15 are mapped, in order, to Suhail, Thurayya, Shira, Jawza, Nasr,
Barq, Shihab, Afaq, Madar, Saraj, Badr, Hilal, Najm, Saqr, and Sama. These are
simulation identities, not assigned NORAD catalog numbers.

## What the results mean

| Package design | Mean sampled geometric coverage | Worst-user coverage | Longest sampled gap | Mean 3-hour Normal/Uniform discrepancy |
|---|---:|---:|---:|---:|
| Package reference (`before`) | 99.99900794% | 99.99503968% | 30 s | 0.02001779983 |
| Adopted design (`candidate`) | 100% | 100% | 0 s | 0.01696650111 |

The discrepancy is reduced by **15.2429%**. The `before` design is another
15-satellite, 1,950-km design inside the uploaded package. It is **not** the
630-km SGP4 Mission Control baseline. These numbers must not be presented as a
like-for-like improvement of the original radio system.

The 100% figure means at least one satellite meets the geometric elevation
criterion at every evaluated sample. It is not a guarantee of continuous-time
coverage, a measured RF connection rate, or certification of future service.
The evaluation days were also used to accept the candidate.

## Probability plots

For each actual access interval [a,b], the package matches the Normal mean and
variance to a uniformly sampled access time: mean (a+b)/2 and variance
(b-a)²/12. Normal components are conditioned on the displayed analysis domain
and weighted by actual window duration. Their mixture is an **access-time
density**, not a probability of successful connection at a specific time.

The daily reference is Uniform(0,24): density 1/24 per hour, CDF t/24, expected
time 12 h, and variance 48 h². The eight three-hour probability masses are
compared with 1/8 using half the sum of absolute differences. Coverage is
calculated separately from the union of actual geometric visibility masks.
Normal tails never create additional physical coverage.

The local three-pass plot uses three actual windows from distinct satellites
nearest the selected time. It is a local conditional illustration; the daily
PDF and CDF use every daily pass for the selected user.

## Browser integration

Data are loaded only when the new tab is opened. Day files retain the supplied
Float32 ECEF coordinates; geometry uses the supplied spherical Earth model.
Each three-hour replay uses an immutable recorded trajectory. Earth and camera
do not automatically rotate or follow a spacecraft. Selecting a new day or
window explicitly loads that part of the record.

`data/enhancement/manifest.json` records inputs, file hashes, physical constants,
labels, and summaries. The conversion and verification command is implemented
in `tools/prepare_enhancement_data.py`. The normal dashboard and the enhanced
dataset have separate controls, clocks, and calculations.
