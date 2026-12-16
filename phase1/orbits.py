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
    fig = plt.figure(figsize=(12, 6.75))
    heading(fig, "Uninterrupted service by split")
    # The same five splits shown initially in the presentation.
    shown = sorted(sorted(winners, key=lambda a: (abs(a-best_a), a))[:5])
    caption = (f"{best_a} + {N-best_a} led {len(winners)} splits with "
               f"{service[best_a]:.2%} outage-free sessions. {len(shown)} splits shown.")
    fig.text(.5, .859, caption, color=TEXT, ha="center", size=14)
    ax = basic_axes(fig, top=.756, bottom=.17, arrows=False)
    ax.set_ylim(0, 1)
    ax.set_yticks(np.arange(6)/5)
    ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    ax.set_ylabel("Outage-free sessions (%)")
    ax.set_xlabel("Satellites in orbit A + orbit B")
    ax.set_xticks(range(len(shown)))
    ax.set_xticklabels([f"{a} + {N-a}" for a in shown])
    for x, a in enumerate(shown):
        color = GREEN if a == best_a else BLUE
        ax.bar(x, service[a], width=.55, color=color)
        ax.text(x, service[a]+.022, f"{service[a]:.2%}", ha="center",
                color=TEXT, weight="bold", size=14, clip_on=False)
    return fig

with plt.rc_context(STYLE):
    service_figure = plot_splits()
plt.show()
