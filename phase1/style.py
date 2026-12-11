BG, GRID, AXIS = "#0B1720", "#304452", "#92AAC1"
TEXT, LABEL, TICK = "#EDF6FF", "#D4E4F4", "#B1C7DA"
BLUE, GREEN, AMBER = "#77B4FF", "#79E6B2", "#F3C36D"
FONT = "Inter" if any(f.name == "Inter" for f in fm.fontManager.ttflist) else "DejaVu Sans"
STYLE = {
    "font.family": FONT, "font.size": 12, "mathtext.fontset": "dejavusans",
    "text.color": TEXT, "axes.labelcolor": LABEL, "axes.edgecolor": AXIS,
    "xtick.color": TICK, "ytick.color": TICK, "figure.facecolor": BG,
    "axes.facecolor": BG, "savefig.facecolor": BG, "legend.frameon": False,
    "axes.labelsize": 14, "axes.labelpad": 10, "grid.color": GRID,
    "axes.axisbelow": True, "grid.linewidth": .7,
    "lines.solid_capstyle": "round", "lines.dash_capstyle": "butt",
    "axes.unicode_minus": False, "figure.autolayout": False,
    "figure.constrained_layout.use": False, "svg.fonttype": "path",
}

def heading(fig, title, size=21.5, y=.957):
    return fig.text(.5, y, title, ha="center", va="top", weight="bold",
                    size=size, color=TEXT)

def basic_axes(fig, top=.838, left=.115, bottom=.163, right=.953, arrows=True):
    ax = fig.add_axes((left, bottom, right-left, top-bottom))
    ax.spines["right"].set_visible(False)
    ax.spines["top"].set_visible(False)
    for s in ["bottom", "left"]:
        ax.spines[s].set_color(AXIS)
        ax.spines[s].set_linewidth(1.05)
    ax.grid(axis="y", alpha=.80)
    ax.tick_params(length=4, width=.95, pad=7, labelsize=12)
    if arrows:
        for mark, x, y in [('>', 1, 0), ('^', 0, 1)]:
            ax.plot(x, y, marker=mark, ms=6.3, color=AXIS, ls="none",
                    transform=ax.transAxes, clip_on=False)
    return ax

def percentages(ax, ymax=1.103):
    ax.set_ylim(0, ymax)
    ax.set_yticks(np.arange(11)/10)
    ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
