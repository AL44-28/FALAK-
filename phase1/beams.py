# Pass means at least 90% connected time AND no single outage over 10 seconds.
trials = rows("beams")
BOTH_TARGETS = []
for b in range(1, 6):
    group = [r for r in trials if int(r["beams"]) == b]
    assert len(group) == len({r["seed"] for r in group}) == 100
    USER_RUNS = sum(int(r["users"]) for r in group)
    assert USER_RUNS == 10000
    count = sum(int(r["passed"]) for r in group)
    BOTH_TARGETS.append(count)
    longest = max(int(r["max_gap_s"]) for r in group)
    unit = "beam" if b == 1 else "beams"
    print(f"{b} {unit}: {count / USER_RUNS:.0%} passed, longest outage {longest} s")

first = BOTH_TARGETS.index(USER_RUNS) + 1
print(f"First count that met both targets for all user sessions: {first}")

# --- Chart ---
def beams():
    fig = plt.figure(figsize=(12, 6.75))
    heading(fig, "Conditional Probability by Beam Count",size=21.4)
    ax = basic_axes(fig, top=.830, left=.116, bottom=.166)
    percentages(ax, 1.117)
    n = np.arange(1,6)
    y = np.array(BOTH_TARGETS) / USER_RUNS
    ax.set_xlim(.48,5.57)
    ax.set_xticks(n)
    ax.set_xlabel(r"Simultaneous beams per satellite, $b$",labelpad=14)
    ax.set_ylabel("Probability a user meets both targets")
    ax.vlines(n,0,y,colors=GREEN,lw=3.2,zorder=3)
    ax.plot(n,y,ls="none",marker="o",color=GREEN,ms=12.2,
            mec=BG,mew=1.35,clip_on=False,zorder=4)
    for b, val in zip(n,y):
        ax.text(b, val+.037, f"{val:.0%}", va="bottom",ha="center",
                weight="bold",size=16,color=GREEN)
    ax.tick_params(axis="x",pad=10,labelsize=13)
    return fig

with plt.rc_context(STYLE):
    figure = beams()
plt.show()
