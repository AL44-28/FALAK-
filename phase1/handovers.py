# Recorded pass moments are in seconds. The plotted density is per minute.
DURATION = 100.0
CITIES = ("Riyadh", "Jeddah", "Madinah", "Dammam", "Abha")
PASSES, HANDOVERS = {}, {}
passes, switches = rows("passes"), rows("handovers")
for city in CITIES:
    group = sorted((r for r in passes if r["city"] == city),
                   key=lambda r: float(r["mu_s"]))
    count = sum(int(r["opportunity_count"]) for r in group)
    PASSES[city] = [
        (r["satellite"], float(r["mu_s"]) / 60, float(r["sigma_s"]) / 60,
         int(r["opportunity_count"]) / count) for r in group
    ]
    HANDOVERS[city] = []
    for event in switches:
        if event["city"] != city:
            continue
        # Check the next decision instant and verify that the new pass is eligible.
        mu, sd = float(event["mu_s"]), float(event["sigma_s"])
        trigger = mu + sd
        second = math.ceil(trigger)  # First whole second at or after the trigger.
        assert second == int(event["takeover_s"])
        old = next(i for i, r in enumerate(group)
                   if r["satellite"] == event["outgoing"] and float(r["mu_s"]) == mu)
        new = next(i for i, r in enumerate(group)
                   if r["satellite"] == event["incoming"]
                   and float(r["rise_s"]) <= second < float(r["set_excl_s"]))
        HANDOVERS[city].append((old, new, second))
    print(city, len(HANDOVERS[city]), "handovers")
print("Total:", sum(map(len, HANDOVERS.values())))

# --- Chart ---
SIGMA_MARKS = "all"
def normal(t, row):
    # Normalize the area inside the displayed interval, including boundary passes.
    name, mu, sigma, weight = row
    k = math.sqrt(2)*sigma
    mass = (math.erf((DURATION-mu)/k) - math.erf(-mu/k))/2
    return weight * np.exp(-.5*((t-mu)/sigma)**2)/(sigma*math.sqrt(2*math.pi)*mass)

def handovers(city_name=None):
    focus = city_name is not None
    locations = (city_name,) if focus else CITIES
    fig = plt.figure(figsize=(14, 5.65 if focus else 9.8))
    heading(fig, "Time-Varying Normal Distributions — Satellite Handovers", size=18.7, y=.962 if focus else .98)
    guide = "#DBEAF7"
    legend = [
        Line2D([],[], color=BLUE, lw=1.65, label="Weighted Normal passes"),
        Line2D([],[], color=GREEN, lw=2.40, label="Sum of passes"),
        Line2D([],[], color=AMBER, lw=1.85, ls=(0,(5,3)), label="Uniform(0, 100 min)"),
        Line2D([],[], color=guide, marker="v", ls="none", ms=6,
               label=r"Handover at outgoing $\mu+\sigma$"),
        Line2D([],[], color=BLUE, marker="o", mec=TEXT, mew=.85,
               ls="none", ms=5.8, label="Incoming satellite")]
    fig.legend(handles=legend, ncol=5, loc="upper center", bbox_to_anchor=(.5,.883 if focus else .938),
               borderaxespad=0, handlelength=2, columnspacing=1.65, handletextpad=.56,
               labelcolor=LABEL, fontsize=10.4)
    axs = fig.subplots(len(locations),1,sharex=True,squeeze=False)[:,0]
    fig.subplots_adjust(left=.092,right=.975,bottom=.15 if focus else .077,
                        top=.715 if focus else .865,hspace=.377)
    t = np.linspace(0,DURATION,int(DURATION*60)+1)
    for ax, city in zip(axs,locations):
        rows = PASSES[city]
        events = HANDOVERS[city]
        first = rows[events[0][0]][0]
        curves = np.stack([normal(t,p) for p in rows])
        total = curves.sum(axis=0)
        assert math.isclose(sum(p[3] for p in rows),1,abs_tol=1e-9)
        ax.set(xlim=(0,DURATION),ylim=(0,.0155),yticks=[0,.005,.010],
               xticks=np.arange(0,DURATION+1,10))
        ax.yaxis.set_major_formatter(FormatStrFormatter("%.3f"))
        ax.tick_params(labelsize=9.1, pad=4, length=2.75)
        ax.grid(axis="y",color=GRID, alpha=.70, lw=.6)
        ax.vlines(np.arange(10,DURATION,10),0,.0116,colors=GRID,alpha=.70,lw=.6,zorder=1)
        for side in ("top","right"):
            ax.spines[side].set_visible(False)
        for side in ("bottom","left"):
            ax.spines[side].set_color("#637F96")
            ax.spines[side].set_linewidth(.8)
        ax.text(0,1.048,city,transform=ax.transAxes,va="bottom",ha="left",
                weight="bold",size=12.05,color=TEXT)
        initial = f"{first} serving at 0 min"
        if focus:
            initial += "    ·    Handover time (mm:ss)"
        ax.text(.084,1.054,initial,transform=ax.transAxes,
                va="bottom",ha="left",size=9.75,color=TICK)
        for c in curves:
            ax.plot(t, c, color=BLUE, alpha=.73, lw=1.12, zorder=2)
        # Highlight the portion of each pass while it is assigned.
        starts = [(events[0][0],0)] + [(j,k) for _,j,k in events]
        for (ix,start), end in zip(starts,[it[2] for it in events]+[len(t)-1]):
            section = slice(start,end+1)
            ax.plot(t[section],curves[ix,section],color=BLUE,lw=1.58,zorder=3)
        ax.plot(t,total, color=GREEN, lw=2.18, zorder=4)
        ax.axhline(1/DURATION, color=AMBER, ls=(0,(5,3)), lw=1.62, zorder=5)
        for i,j,second in events:
            outgoing, incoming = rows[i],rows[j]
            trigger = outgoing[1]+outgoing[2]
            taken = second/60.
            assert 0 <= (taken-trigger)*60 < 1  # Delay in seconds.
            assert taken < incoming[1]
            ax.vlines(trigger,0,.01233,colors=guide,lw=.85,alpha=.63,
                      linestyles=(0,(1.75,2.55)), zorder=1.7)
            ax.plot(trigger,.01255,marker="v",ms=4.0,ls="none",color=guide,
                    clip_on=False,zorder=7)
            ax.plot(taken,normal(taken,incoming),marker="o",color=BLUE,
                    mec=TEXT,mew=.80,ms=4.7,clip_on=False,zorder=6)
            if focus:
                mm, ss = divmod(second,60)
                ax.text(max(trigger,1.85),.01315,f"{mm:02d}:{ss:02d}",size=9.3,
                        color=TICK,ha="center",va="bottom")
            ax.text(max(trigger,1.85 if focus else 1.4),.01405 if focus else .01313,
                    incoming[0],size=10.0 if focus else 9.4,
                    color=TEXT,ha="center",va="bottom",zorder=8)
            if outgoing[1] > 0 and (SIGMA_MARKS == "all" or
                                     (SIGMA_MARKS == "one" and outgoing[0]=="Shira")):
                mu = outgoing[1]
                anchor = normal(taken,incoming)
                ax.vlines(mu, anchor, normal(mu,outgoing)-.00018, colors=guide,
                          ls=(0,(1.5,2.0)), lw=.85, alpha=.68, zorder=2.3)
                ax.text(mu-.25,anchor,r"$\mu$",size=9.6,va="center",ha="right",color=LABEL)
                ax.annotate("", xy=(trigger,anchor), xytext=(mu,anchor),
                            arrowprops=dict(arrowstyle="-|>",lw=.83,color=LABEL,
                                            shrinkA=0,shrinkB=3.4,mutation_scale=7.2))
                ax.text(mu+.42*outgoing[2],anchor+.0004,r"$\sigma$",size=9.6,
                        color=LABEL,va="bottom",ha="center")
    axs[-1].set_xlabel("Elapsed simulation time (minutes)",size=12.0,labelpad=7.0)
    fig.text(.023,.435 if focus else .466,
             "Time density (per minute)" if focus else "Probability density of opportunity time (per minute)",
             rotation=90,va="center",ha="center",size=12.2,color=LABEL)
    return fig

with plt.rc_context(STYLE):
    figure = handovers()
plt.show()
