# Each layout is identified by its zero-based row number (a 15-bit mask).
# A set bit assigns that satellite to orbit A. A clear bit assigns it to B.
from decimal import Decimal, ROUND_HALF_UP

def percentage(p):
    value = (Decimal(str(p)) * 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return f"{value}%"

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


# Take the best eligible assignment per split. Measure both events on the
# same user-seconds, using the A and B node masks for the selected satellites.
winners = {}
for mask, score in scores.items():
    a = bin(mask).count("1")
    if 0 < a < len(members) and (a not in winners or score > scores[winners[a]]):
        winners[a] = mask
top = sorted(winners, key=lambda a: scores[winners[a]], reverse=True)[:5]
nodes = rows("nodes")
results = []
for a in sorted(top):
    mask = winners[a]
    either, both = dict.fromkeys(city_users, 0), dict.fromkeys(city_users, 0)
    for r in nodes:
        A = int(r["start"]) & mask
        B = int(r["end"]) & ~mask
        if A or B:
            either[r["city"]] += int(r["user_seconds"])
        if A and B:
            both[r["city"]] += int(r["user_seconds"])
    assert all(both[c] == int(layouts[mask]["both_" + c]) for c in city_users)
    coverage = min(either[c] / (CHECKS * n) for c, n in city_users.items())
    b = len(members) - a
    results.append((a, b, coverage, scores[mask]))
    print(f"{a} + {b}   Coverage {coverage:.2%}   Joint visibility {percentage(scores[mask])}")

# --- Chart ---
def plot_splits(column, title, caption):
    fig = plt.figure(figsize=(11, 7.6))
    heading(fig, title, size=21, y=.964)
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
    ax.set_zlabel("Lowest city probability", labelpad=11, size=12)
    for row in results:
        a, b, p = row[0], row[1], row[column]
        color = GREEN if winners[a] == best else BLUE
        ax.bar3d(a - .30, b - .30, 0, .6, .6, p, color=color, shade=True)
        ax.text(a, b, p + .09, percentage(p), ha="center", weight="bold",
                color=color, size=11)
    return fig

with plt.rc_context(STYLE):
    coverage_figure = plot_splits(2, "Coverage Probability",
        "All five splits kept at least one orbit in view for every user over 100 minutes.")
    joint_figure = plot_splits(3, "Joint Visibility Probability",
        "8 + 7 led with 48.84% simultaneous visibility in its weakest city, Abha.")
plt.show()
