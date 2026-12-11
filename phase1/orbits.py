# Each layout is identified by its zero-based row number (a 15-bit mask).
# A set bit assigns that satellite to orbit A. A clear bit assigns it to B.
TARGET = 0.90
CHECKS = 6000  # One observation per user per second.
city_users = dict(Riyadh=30, Jeddah=25, Madinah=15, Dammam=20, Abha=10)
members = rows("members")
layouts = rows("layouts")
assert len(layouts) == 2 ** len(members)
scores = {}
for mask, row in enumerate(layouts):
    if int(row["min_connected_s"]) < CHECKS * TARGET or int(row["max_gap_s"]) > 10:
        continue
    # In each city, count checks at which BOTH orbits were visible.
    scores[mask] = min(int(row["both_" + city]) / (CHECKS * users)
                       for city, users in city_users.items())

best = max(scores, key=scores.get)
in_A = [s["satellite"] for s in members if best & int(s["bit"])]
in_B = [s["satellite"] for s in members if not best & int(s["bit"])]
print(f"{len(scores):,} of {len(layouts):,} assignments met both targets.")
print(f"Best minimum P(A=1, B=1) = {scores[best]:.2%}")
print(f"A ({len(in_A)}):", ", ".join(in_A))
print(f"B ({len(in_B)}):", ", ".join(in_B))

# Separate check for the 3D plot: P(at least one visible) = 1 - P(0,0).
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

# --- Chart ---
def joint_visibility():
    fig = plt.figure(figsize=(10.8, 8.95))
    heading(fig, "Visibility from the Joint PMF", size=21.2, y=.966)
    ax = fig.add_axes([-.019, .111, .912, .781], projection="3d")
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

with plt.rc_context(STYLE):
    figure = joint_visibility()
plt.show()
