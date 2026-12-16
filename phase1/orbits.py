# 03. Orbit allocation with a fixed fleet. Each labeled orbit must be used.
from math import comb
TARGET = 0.90
CHECKS = 6000
city_users = dict(Riyadh=30, Jeddah=25, Madinah=15, Dammam=20, Abha=10)
members = rows("members")
N = len(members)
assignments = {k: comb(N, k) for k in range(1, N)}
assert sum(assignments.values()) == 2**N - 2
# A set bit in the layout ID assigns a satellite to A. For each split,
# keep the assignment with the highest minimum overlap across cities.
layouts = rows("layouts")
assert len(layouts) == 2 ** len(members)
scores = {}
for mask, row in enumerate(layouts):
    if mask in (0, len(layouts) - 1):
        continue  # A two-orbit assignment needs at least one satellite in each orbit.
    if int(row["min_connected_s"]) < CHECKS * TARGET or int(row["max_gap_s"]) > 10:
        continue
    # In each city, count checks at which BOTH orbits were visible.
    scores[mask] = min(int(row["both_" + city]) / (CHECKS * users)
                       for city, users in city_users.items())

winners = {}
for mask, score in scores.items():
    a = bin(mask).count("1")
    if a not in winners or score > scores[winners[a]]:
        winners[a] = mask
print(f"{len(scores):,} of {len(layouts)-2:,} two-orbit assignments met both targets.")

# Compare uninterrupted service over the same 100 seeds and 100 users.
# split_trials also includes assignments for stricter thresholds and a swap.
trials = {}
for row in rows("split_trials"):
    mask, seed = int(row["layout_id"]), int(row["seed"])
    samples = trials.setdefault(mask, {})
    assert seed not in samples and int(row["users"]) == 100
    samples[seed] = int(row["uninterrupted"])
    assert samples[seed] == sum(int(row[city]) for city in city_users)

service = {}
for a, mask in sorted(winners.items()):
    samples = trials[mask]
    assert len(samples) == 100 and samples.keys() == trials[winners[1]].keys()
    service[a] = sum(samples.values()) / (len(samples) * sum(city_users.values()))
    print(f"{a} + {len(members)-a}   ID {mask}   {service[a]:.2%} outage-free")
best_a = max(service, key=lambda a: (service[a], scores[winners[a]], -winners[a]))
best = winners[best_a]
print("A:", ", ".join(s["satellite"] for s in members if best & int(s["bit"])))
print("B:", ", ".join(s["satellite"] for s in members if not best & int(s["bit"])))

# --- Chart ---
def plot_splits():
    fig = plt.figure(figsize=(14, 7.5))
    heading(fig, "Uninterrupted service by split")
    caption = (f"With {N} satellites fixed, {best_a} + {N-best_a} led {len(winners)} splits "
               f"with {service[best_a]:.2%} outage-free sessions.")
    fig.text(.5, .87, caption, color=TEXT, ha="center", size=14)
    # Looking along the A + B diagonal gives all columns the same baseline.
    ax = fig.add_axes([.04, .14, .92, .7], projection="3d", computed_zorder=False)
    ax.set_proj_type("ortho")
    ax.view_init(elev=13, azim=-45)
    ax.set_box_aspect((1, 1, .44), zoom=2.14)
    ax.set(xlim=(0, N), ylim=(N, 0), zlim=(0, 1))
    ax.set_axis_off()
    def segment(start, end, color=GRID, **kwargs):
        ax.plot(*zip(start, end), color=color, lw=.9, clip_on=False, **kwargs)
    def label(x, y, z, s, color=LABEL, size=11, **kwargs):
        ax.text(x, y, z, s, color=color, size=size, ha="center",
                va="center", clip_on=False, zorder=5, **kwargs)
    for k in range(N+1):
        segment((0, k, 0), (N, k, 0))
        segment((k, 0, 0), (k, N, 0))
        if 0 < k < N:
            label(k, N+.38, -.049, str(k), GREEN if k == best_a else TICK)
            label(N+.38, k, -.049, str(k), GREEN if k == N-best_a else TICK)
    for t in range(0, 101, 20):
        segment((0, N, t/100), (N, 0, t/100), AXIS if t == 0 else GRID)
        label(-.48, N+.48, t/100, f"{t}%")
    segment((0, N, 0), (0, N, 1), AXIS)
    label(N/2, N+1.25, -.18, "Satellites in orbit A", size=13)
    label(N+1.25, N/2, -.18, "Satellites in orbit B", size=13)
    label(1.2, N-1.2, 1.13, "Outage-free sessions (%)", size=13)
    label(N-1, 1, 1.13, f"A + B = {N}", size=13)
    segment((best_a, N-best_a, 0), (best_a, N, 0), GREEN, ls="--")
    segment((best_a, N-best_a, 0), (N, N-best_a, 0), GREEN, ls="--")
    for a, p in sorted(service.items()):
        b = N - a
        light, dark, cap = (("#48d099", "#198363", "#a1ffda") if a == best_a else
                            ("#629ee9", "#325f9e", "#abd5ff"))
        ax.bar3d(a-.37, b-.37, 0, .74, .74, p, zorder=3, clip_on=False,
                 color=[dark, cap, dark, light, light, dark], shade=False)
        label(a, b, p+.065, f"{p:.2%}", GREEN if a == best_a else TEXT, weight="bold")
        label(a, b, .055, f"{a}+{b}", TEXT, weight="bold", size=10)
    return fig

with plt.rc_context(STYLE):
    service_figure = plot_splits()
plt.show()
