# 03A. Each user's four joint counts refer to the same 100-minute window.
TARGET = 0.90
CHECKS = 6000
city_users = dict(Riyadh=30, Jeddah=25, Madinah=15, Dammam=20, Abha=10)
members = rows("members")
# The plot follows one sequence of additions, keeping existing slots fixed.
by_split = {}
for r in rows("visibility"):
    split = int(r["orbit_A"]), int(r["orbit_B"])
    states = [int(r["n" + k]) for k in ("00", "01", "10", "11")]
    assert sum(states) == CHECKS
    by_split.setdefault(split, []).append(states)
JOINT = []
for (a, b), users in by_split.items():
    assert len(users) == 100
    worst = max(users, key=lambda counts: counts[0])
    JOINT.append([a, b, *worst])
    print(f"{a} + {b}: {1 - worst[0] / sum(worst):.2%} minimum visibility")


# 03B. Hold the fleet at 15. A set bit in the layout ID assigns a satellite
# to A. For each split, keep one qualifying assignment with the highest
# minimum simultaneous visibility across the five cities.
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
def joint_visibility():
    fig = plt.figure(figsize=(10.8, 8.95))
    heading(fig, "Visibility from the Joint PMF", size=21.2, y=.966)
    fig.text(.5, .90, "At 8 + 7, every user saw at least one satellite for all 100 minutes.",
             color="white", ha="center", fontsize=13)
    ax = fig.add_axes([-.019, .101, .912, .75], projection="3d")
    ax.set_proj_type("ortho")
    ax.view_init(25, -48)
    ax.set_box_aspect((8,7,6.35), zoom=1.19)
    rows = np.asarray(JOINT)
    x, y = rows[:,0], rows[:,1]
    states = rows[:,2:]
    probs = states / states.sum(axis=1, keepdims=True)
    z = 1 - probs[:,0]
    assert np.allclose(probs.sum(axis=1), 1)
    ax.set(xlim=(.35,8.65), ylim=(.35,7.65), zlim=(0,1),
           xticks=range(1,9), yticks=range(1,8), zticks=[0,.25,.5,.75,.9,1])
    ax.zaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    for axis in (ax.xaxis, ax.yaxis, ax.zaxis):
        axis.set_pane_color(to_rgba(BG, 0))
        axis._axinfo["grid"].update(color=to_rgba(GRID,.9),linewidth=.68,linestyle="-")
        axis.line.set_color(AXIS)
        axis.line.set_linewidth(.9)
    ax.tick_params(labelsize=12, pad=2)
    ax.tick_params(axis="z", pad=5)
    ax.set_xlabel("Satellites in orbit A", labelpad=11, fontsize=13.5)
    ax.set_ylabel("Satellites in orbit B", labelpad=11, fontsize=13.5)
    ax.zaxis.set_rotate_label(False)
    ax.set_zlabel("Lowest user probability of visibility", labelpad=20,
                  rotation=90, fontsize=13.5)
    ax.plot([.35,.35,8.65], [.35,7.65,7.65], [TARGET]*3,
            ls=(0,(4,4)), lw=1.1, color=AMBER, alpha=.9, zorder=.2)
    w = .425
    faces = ["#207A5D","#95F3C4","#3ECA91","#338867","#39AC80","#198763"]
    ax.bar3d(x-w/2, y-w/2, np.zeros_like(z), w,w,z,
             shade=False, color=faces*len(z), edgecolor="#0D5D47", linewidth=.30,
             zsort="average", clip_on=False)
    return fig

def plot_splits():
    fig = plt.figure(figsize=(11, 7.6))
    heading(fig, "Uninterrupted Service by Split", size=21, y=.964)
    caption = (f"{best_a} + {len(members)-best_a} led {len(winners)} tested splits with "
               f"{service[best_a]:.2%} outage-free sessions. Five splits shown.")
    fig.text(.5, .886, caption, color="white", ha="center", size=13)
    ax = fig.add_axes([.01, .075, .98, .71], projection="3d")
    ax.set_proj_type("ortho")
    ax.view_init(21, -135)
    ax.set_box_aspect((5, 5, 4.15), zoom=1.2)
    ax.set(xlim=(5.5, 10.5), ylim=(4.5, 9.5), zlim=(0, 1),
           xticks=range(6, 11), yticks=range(5, 10), zticks=[0, .25, .50, .75, 1])
    ax.zaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    for axis in (ax.xaxis, ax.yaxis, ax.zaxis):
        axis.set_pane_color(to_rgba("#122637", .60))
        axis._axinfo["grid"].update(color=to_rgba(GRID, .9), linewidth=.7)
        axis.line.set_color(AXIS)
    ax.set_xlabel("Satellites in orbit A", labelpad=10, size=12)
    ax.set_ylabel("Satellites in orbit B", labelpad=10, size=12)
    ax.set_zlabel("Outage-free sessions", labelpad=11, size=12)
    for a in range(6, 11):
        b, p = len(members) - a, service[a]
        color = GREEN if winners[a] == best else BLUE
        ax.bar3d(a - .30, b - .30, 0, .6, .6, p, color=color, shade=True)
        ax.text(a, b, p + .09, f"{p:.2%}", ha="center", weight="bold",
                color=color, size=11)
    return fig

with plt.rc_context(STYLE):
    visibility_figure = joint_visibility()
    service_figure = plot_splits()
plt.show()
