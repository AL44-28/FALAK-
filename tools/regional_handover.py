"""Regional assignments from consecutive visible passes and their weighted time moments."""
import numpy as np


def handovers(counts, times, step, pass_log=None):
    pass_at = np.full(counts.shape, -1, dtype=int)
    passes = []
    for sat, column in enumerate(counts.T):
        edges = np.flatnonzero(np.diff(np.r_[False, column > 0, False]))
        for start, end in edges.reshape(-1, 2):
            ts, weights = times[start:end], column[start:end]
            mu = np.average(ts, weights=weights)
            sigma = np.sqrt(np.average((ts-mu)**2, weights=weights))
            pass_at[start:end, sat] = len(passes)
            passes.append((sat, int(ts[0]), int(ts[-1]+step), mu, sigma, weights.max()))

    if pass_log is not None:
        pass_log.extend(dict(satellite=s,rise=a,set=b,mu=round(mu,3),sigma=round(sd,3),peak=int(peak))
                        for s,a,b,mu,sd,peak in passes if b>0 and a<86400)

    previous = -1
    used = set()
    rows = []
    for i, time in enumerate(times):
        visible = pass_at[i]
        continuing = previous >= 0 and time < passes[previous][2]
        if continuing and time < sum(passes[previous][3:5]):
            continue
        options = [p for p in visible if p >= 0 and p not in used]
        if continuing and not options:
            continue
        if not options:
            options = visible[visible >= 0]

        def rank(p):
            sat, rise, end, mu, sigma, peak = passes[p]
            score = peak*np.exp(-.5*((time-mu)/max(sigma,.001))**2)
            return mu+sigma > time, counts[i,sat], score, end, -sat

        current = max(options, key=rank, default=-1)
        if current == previous and rows:
            continue
        if rows:
            rows[-1]["end"] = int(time)
        rows.append(dict(satellite=passes[current][0] if current >= 0 else None,
                         rise=passes[current][1] if current >= 0 else None,
                         start=int(time), end=int(times[-1]+step),
                         trigger=round(sum(passes[current][3:5]),3) if current>=0 else None,
                         previous_trigger=round(sum(passes[previous][3:5]),3) if previous >= 0 else None))
        previous = current
        if current >= 0:
            used.add(current)
    return [row for row in rows if row["end"] > 0 and row["start"] < 86400]

def effective_schedule(geometric, radio):
    """Follow RF pass moments while a two-way pass exists, retain beam-only service in the gaps."""
    edges = sorted({row[key] for group in (geometric,radio) for row in group for key in ("start","end")})
    i = j = 0
    result = []
    for left,right in zip(edges,edges[1:]):
        while i+1<len(geometric) and geometric[i]["end"]<=left:
            i+=1
        while j+1<len(radio) and radio[j]["end"]<=left:
            j+=1
        use_rf = radio[j]["start"]<=left<radio[j]["end"] and radio[j]["satellite"] is not None
        row = radio[j] if use_rf else geometric[i]
        if not row["start"]<=left<row["end"]:
            continue
        basis = "two_way" if use_rf else "beam"
        if result and (result[-1]["basis"],result[-1]["satellite"],result[-1]["rise"])==(basis,row["satellite"],row["rise"]):
            result[-1]["end"]=right
        else:
            result.append(dict(row,basis=basis,start=left,end=right,
                               previous_trigger=result[-1]["trigger"] if result else row["previous_trigger"]))
    return [row for row in result if row["end"]>0 and row["start"]<86400]
