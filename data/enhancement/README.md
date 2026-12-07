# Enhancement FALAK — derived physical orbit design

Design: `falak-saudi-33-20261207`. This dataset was regenerated from explicit physical
orbital elements by `tools/build_enhancement_design.py`. It is a derived design,
not the unchanged uploaded candidate. The original attachment's SHA-256 and
source-file provenance remain in `manifest.json`; `derived_design` identifies
the immediate reference, orbit CSV and any attached design study.

- 15 synthetic circular satellites; altitude(s) 1950 km;
  inclination(s) 33°.
- Spherical circular two-body dynamics with Earth rotation; no UTC epoch.
- The same 100 synthetic user locations and original `before` analysis.
- 40,320 samples per satellite at 15-second intervals across seven days.
- Geometric elevation threshold 10°; no RF reliability,
  packet capacity or implemented handover claim.

Candidate mean sampled user availability: 100.000000000%.
Worst-user availability: 100.000000000%.
Longest sampled user gap: 0 s.
Normal-versus-Uniform discrepancy change: -6.410514% reduction (negative means worse).
The original Normal/Uniform acceptance guard passes: False.

The PDF/CDF describes pass-time density, not connection probability. Every
candidate component is rebuilt from actual geometric pass windows. The comparison
called `before` is the attachment's preceding 1,950 km design, not SGP4 Mission Control.

Each day position file is gzip-compressed little-endian Float32 ECEF kilometres,
shape `[5760, 15, 3]`; the final stored time is 23:59:45. Never join
the last position to the first. Analysis shards preserve `before` rows and contain
regenerated candidate components, 15-minute bins and daily metrics. Checksums are
in the manifest. Downloadable CSVs are derived outputs except the unchanged users.

`validation.json` records numerical and preservation checks. If supplied,
`country-validation.json` reports sampled Saudi land-grid coverage. Sampling a grid
does not certify every land point or uninterrupted service between timestamps.
The study participates in design assessment; future performance is not certified.
