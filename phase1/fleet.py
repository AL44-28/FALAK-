# Each row uses the best fixed subset of n satellites for the weakest user.
# X_n counts visible satellites out of n for one user at a uniformly chosen second.
# N is the number of checks. N_0 counts checks with no satellite in view.
series = rows("fleet")
sizes = np.array([int(r["n"]) for r in series])
checks = np.array([int(r["checks"]) for r in series])
bins = [k for k in series[0] if k.startswith("n") and k[1:].isdigit()]
counts = np.array([[int(r[k]) for k in bins] for r in series])
assert np.array_equal(counts.sum(axis=1), checks)
pmf = counts / checks[:, None]
# Complement rule: P(X_n >= 1) = 1 - P(X_n = 0) = 1 - N_0/N
p_zero = pmf[:, 0]
visibility = 1 - p_zero
target = 0.90
first = np.flatnonzero(visibility >= target)
clear = np.flatnonzero(counts[:, 0] == 0)
if first.size:
    print(f"First to reach {target:.0%}: {sizes[first[0]]} satellites")
if clear.size:
    print(f"First with no observed visibility gaps: {sizes[clear[0]]} satellites")
for n, v in zip(sizes, visibility):
    print(f"{n:2}   {v:.2%}")

# --- Chart ---
def fleet():
    fig = plt.figure(figsize=(12, 6.75))
    heading(fig, "Fleet Size · Discrete PMF & Complement Rule")
    ax = basic_axes(fig, left=.103, right=.955, top=.803, bottom=.16, arrows=False)
    ax.set(xlim=(.7, 15.3), ylim=(0, 1.066), xticks=sizes, yticks=np.arange(11)/10)
    ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    ax.set_xlabel("Number of satellites, n")
    ax.set_ylabel("Lowest user visibility")
    ax.axhline(target, c=AMBER, ls=(0, (5, 4)), lw=1.7, label=f"{target:.0%} reference")
    ax.plot(sizes, visibility, "-o", color=BLUE, lw=2.25, ms=6.2, zorder=3)
    ax.fill_between(sizes, visibility, color=BLUE, alpha=.09)
    ax.text(.5, 1.06, "Best fixed subset  ·  100 users  ·  100 min  ·  Elevation ≥ 10°",
            ha="center", transform=ax.transAxes, color=LABEL, fontsize=13)
    for index, offset in [(first[0], (-82,-76)),(clear[0], (-38,-45))]:
        ax.plot(sizes[index], visibility[index], marker="o", color=GREEN, ms=10, zorder=4)
        ax.annotate(f"{sizes[index]} satellites\n{visibility[index]:.2%}",
                    (sizes[index],visibility[index]), xytext=offset, textcoords="offset points",
                    ha="center", va="top", color=GREEN, weight="bold", fontsize=13,
                    arrowprops=dict(arrowstyle="-",color=GREEN,shrinkB=7))
    ax.legend(loc="lower right")
    return fig

with plt.rc_context(STYLE):
    figure = fleet()
plt.show()
