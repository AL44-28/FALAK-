# One outcome per user and trial. X = 1 for zero interruptions in 100 minutes.
trials = rows("continuity")
UNINTERRUPTED = []
for layout in ("A", "B", "A+B"):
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
    ticks = np.array([0.,1.])
    names = ("Orbit A only", "Orbit B only", "Two orbits (FALAK)")
    colors = (BLUE,AMBER,GREEN)
    ax.set_xlim(-.54, 1.54)
    for i, (pc, color) in enumerate(zip(p,colors)):
        xs = ticks+(i-1)*.235
        vals = [1-pc,pc]
        ax.bar(xs, vals, width=.201, color=color, zorder=3)
        for x,y in zip(xs,vals):
            ax.text(x,y+.018, f"{y:.2%}", ha="center",va="bottom",
                    weight="bold",size=13,color=color,zorder=4)
    ax.set_xticks(ticks, ["0   At least one outage", "1   No outages"])
    ax.set_xlabel("User outcome over 100 minutes", labelpad=15)
    ax.set_ylabel(r"Estimated probability,  $\hat{P}(X=x)$")
    fig.legend(handles=[Patch(facecolor=c,label=k) for c,k in zip(colors,names)],
               ncol=3,loc="upper center",bbox_to_anchor=(.5,.878),
               columnspacing=2.5,handlelength=1.55,handletextpad=.65,fontsize=12.5)
    return fig

with plt.rc_context(STYLE):
    figure = continuity()
plt.show()
