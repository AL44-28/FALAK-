# Enhancement FALAK — supplied TE311 dataset

This directory is a browser conversion of `FALAK_TE311_Normal_Uniform (6).zip`.
The original archive and individual source-file SHA-256 values are recorded in
`manifest.json`. `tools/prepare_enhancement_data.py` reproduces the conversion.
The original Mission Control SGP4 data is not replaced.

## Model and scope

- 15 synthetic circular satellites at 1,950 km and 26° inclination.
- Spherical Earth, radius 6,371 km; circular two-body motion and Earth rotation.
- The same 100 saved synthetic user coordinates across the five regions.
- Geometric visibility requires elevation of at least 10°.
- Seven evaluation days, source simulation days 24–30; no absolute UTC epoch.
- 40,320 recorded positions per satellite, at 15-second intervals.

The candidate covers all 4,032,000 sampled user-time states geometrically.
This is **not** an RF reliability, packet-delivery, capacity or handover result.
Continuous visibility between sampled instants is not certified. The evaluation
record also participated in design acceptance, so it is not independent
certification of future performance.

The comparison named `before` is the supplied package's preceding **15-satellite,
1,950 km circular model**. It is not the existing SGP4 Mission Control design.
The supplied comparison has a 30-second maximum sampled gap; the candidate has
zero. Mean Normal-versus-Uniform three-hour mass discrepancy decreases by
15.2429275%. Changing altitude and dynamics means these results must not be
presented as a matched RF comparison with the original dashboard.

## Browser data

`manifest.json` contains the user/region/satellite definitions, source provenance,
all seven day descriptors and reported summaries. IDs 1–15 are local IDs, mapped
in order to the existing FALAK names; they are not assigned NORAD catalog IDs.

Each `day-N.positions.f32.gz` expands to exactly 1,036,800 bytes: a little-endian
Float32 array of shape `[5760, 15, 3]`, indexed by time, satellite and ECEF xyz,
in kilometres. The supplied Float32 values are preserved exactly. Local times
are 0, 15, …, 86,385 s; add the day's `start_time_s` for source-relative time.
The data has no endpoint at 86,400 s; do not join the last and first positions.

Each `day-N.analysis.json.gz` contains `{day, users}`. Each user key (`U001`, …)
has `region`, `before` and `candidate`. Each design contains original `components`,
`bins` and `daily` CSV rows. Bins are 15-minute aggregations of 15-second samples;
twelve bins form one three-hour display interval. Aggregation does not change
the underlying geometry or improve the measured availability.

The PDFs and CDFs represent **geometric access-time density**: real pass windows
are approximated with moment-matched Normal components, conditioned on the day
and weighted by pass duration. They are not SNR distributions or connection
probabilities. The Uniform reference is `U(0, 24 h)`, with density `1/24 h⁻¹`.

Downloadable CSV files preserve the original source bytes. Position and analysis
descriptors include SHA-256 values for compressed and expanded bytes. The
independent geometry and probability checks are recorded in `validation.json`.

## Reproduce

```bash
python tools/prepare_enhancement_data.py \
  --source /path/to/extracted/falak_te311 \
  --archive '/path/to/FALAK_TE311_Normal_Uniform (6).zip'
```

The converter requires NumPy, pandas and SciPy. The published browser tab does
not need Python or a server.
