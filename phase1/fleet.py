# Count visible satellites under a planning assumption of independence.
series = rows("fleet")
FLEET_P = float(series[0]["assumed_p"])
TARGET = float(series[0]["target"])
sizes = np.array([int(row["n"]) for row in series])
visibility = 1 - (1 - FLEET_P) ** sizes
np.testing.assert_allclose(visibility, [float(r["P_at_least_one_visible"]) for r in series])

first = int(np.flatnonzero(visibility >= TARGET)[0])
for i in (first - 1, first):
    print(f"{sizes[i]} satellites: {visibility[i]:.2%}")
print(f"First fleet to reach {TARGET:.0%}: {sizes[first]} satellites")

# --- Chart ---
def fleet():
    fig = plt.figure(figsize=(12, 6.75))
    heading(fig, "Binomial Distribution — Fleet Size")
    ax = basic_axes(fig, left=.100, right=.960, arrows=False, top=.838, bottom=.157)
    n = np.arange(23)
    prob = 1 - (1-FLEET_P)**n
    ax.set(xlim=(-.25, 22.32), ylim=(0, 1.024), xticks=n[::2], yticks=np.arange(11)/10)
    ax.yaxis.set_major_formatter(FormatStrFormatter("%.1f"))
    ax.grid(axis="x", alpha=.38)
    ax.vlines(n, 0, prob, colors=BLUE, alpha=.31, lw=1.05)
    line, = ax.plot(n, prob, "-o", c=BLUE, lw=2.1, ms=5.4, zorder=3, clip_on=False,
                    label=rf"$P(X_n\geq 1)=1-(1-{FLEET_P:g})^n$")
    target = ax.axhline(TARGET, c=AMBER, ls=(0, (5.8,3.4)), lw=1.7,
                       label=f"{TARGET:.0%} target", zorder=2.8)
    ax.set_xlabel(r"Total satellites in the fleet, $n$")
    ax.set_ylabel("Probability of at least one visible satellite")
    first = int(np.flatnonzero(prob >= TARGET)[0])
    for i, color, x, y, align in [
        (first-1, LABEL, 11.45, .635, "right"),
        (first, GREEN, 17.24, .714, "left")]:
        ax.plot(i, prob[i], marker="o", ms=9.2 if i==first else 8,
                mec=BG, mew=1.3, c=GREEN if i==first else BLUE, zorder=5)
        ax.annotate(f"{i} satellites\n{prob[i]:.2%}", xy=(i,prob[i]),
                    xytext=(x,y), va="center", ha=align, color=color,
                    weight="bold" if i==first else "normal", fontsize=13,
                    linespacing=1.15, zorder=4,
                    bbox=dict(boxstyle="round,pad=.25", fc=BG, ec="none", alpha=.97),
                    arrowprops=dict(arrowstyle="-", shrinkB=6, shrinkA=2, color=color,
                                    relpos=(1 if i<first else 0, .95), lw=1.2))
    ax.legend(handles=[line,target], loc="lower right", bbox_to_anchor=(.997,.013),
              handlelength=2.6, labelspacing=.55, facecolor=BG, framealpha=.95,
              edgecolor="none", frameon=True, fontsize=12)
    return fig

with plt.rc_context(STYLE):
    figure = fleet()
plt.show()
