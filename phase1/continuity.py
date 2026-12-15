# One outcome per user and trial. X = 1 for zero interruptions in 100 minutes.
trials = rows("continuity")
UNINTERRUPTED = []
for layout in ("A", "B", "A+B", "A+B+C", "A+B+C+D", "A+B+C+D+E"):
    group = [r for r in trials if r["layout"] == layout]
    assert len(group) == len({r["seed"] for r in group}) == 100
    USER_RUNS = sum(int(r["users"]) for r in group)
    assert USER_RUNS == 10000
    count = sum(int(r["uninterrupted"]) for r in group)
    UNINTERRUPTED.append(count)
    p = count / USER_RUNS
    print(f"{layout}: P(X=0) = {1-p:.2%}, P(X=1) = {p:.2%}")

# --- Chart ---
def continuity():
    fig = plt.figure(figsize=(12, 6.75))
    heading(fig, "Bernoulli PMF of Uninterrupted Service", size=21)
    ax = basic_axes(fig, top=.755, bottom=.163, left=.116)
    percentages(ax, 1.112)
    p = np.array(UNINTERRUPTED) / USER_RUNS
    ticks = np.arange(len(p))
    names = ("At least one outage", "Uninterrupted")
    colors = (BLUE, GREEN)
    ax.set_xlim(-.55, len(p)-.45)
    for i, (vals, color) in enumerate(zip((1-p, p), colors)):
        xs = ticks+(i-.5)*.451
        ax.bar(xs, vals, width=.391, color=color, zorder=3)
        for x,y in zip(xs,vals):
            ax.text(x,y+.018, f"{y:.2%}", ha="center",va="bottom",
                    weight="bold",size=9.5,color=color,zorder=4)
    ax.set_xticks(ticks, ["A only", "B only", "2 orbits", "3 orbits", "4 orbits", "5 orbits"])
    ax.set_xlabel("15 satellites · 100 users · 100 minutes per trial", labelpad=15)
    ax.set_ylabel(r"Estimated probability,  $\hat{P}(X=x)$")
    fig.legend(handles=[Patch(facecolor=c,label=k) for c,k in zip(colors,names)],
               ncol=2,loc="upper center",bbox_to_anchor=(.5,.878),
               columnspacing=2.5,handlelength=1.55,handletextpad=.65,fontsize=12.5)
    return fig

with plt.rc_context(STYLE):
    figure = continuity()
plt.show()
