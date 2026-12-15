// All controls operate on a local copy of the study. They never edit the replay.
export function records(csv) {
  const [header,...lines]=csv.trimEnd().split(/\r?\n/);
  const keys=header.split(',');
  return lines.map(line=>{
    const fields=line.split(',');
    if(fields.length!==keys.length)throw Error('Unexpected study data format.');
    return Object.fromEntries(keys.map((k,i)=>[k,fields[i]]));
  });
}
export const percent=(value,digits=2)=>(100*value).toFixed(digits)+'%';
// Round decimal percentages from the unscaled ratio (e.g. 0.44575 → 44.58%).
const orbitFormat=new Intl.NumberFormat('en-US',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
export const orbitPercent=p=>p===1?'100%':orbitFormat.format(p);
const fmt=n=>n.toLocaleString('en-US');
const count=(n,unit)=>fmt(n)+' '+unit+(n===1?'':'s');
const num=(name,label,value,min,max,step=1)=>({name,label,value,min,max,step});
const choice=(name,label,value,options)=>({name,label,value,options});

function fleet(files){
  const series=records(files.fleet).map(row=>{
    const n=+row.n, checks=+row.checks, missed=+row.n0;
    const bins=Object.keys(row).filter(k=>/^n\d+$/.test(k)).map(k=>+row[k]);
    if(!checks||bins.reduce((s,c)=>s+c,0)!==checks)throw Error('Incomplete visibility counts.');
    // For a nonnegative count, F(0) equals the zero bin of its empirical PMF.
    const cdfAtZero=missed/checks;
    return {n,checks,missed,visibility:1-cdfAtZero};
  });
  const all=series.find(row=>row.missed===0);
  const max=series.at(-1).n;
  return {
    fields:[num('n','Satellites · n',max,1,max),num('target','Target (%)',90,0,100,'any')],
    calculate({n,target}){
      const {checks,missed,visibility}=series[n-1];
      const first=series.find(row=>row.visibility*100>=target-1e-12);
      return {
        value:percent(visibility),title:'Lowest visibility',
        lines:[['No satellite in view',fmt(missed)+' / '+fmt(checks)+' s'],
               ['First to reach '+target+'%',first?count(first.n,'satellite'):'None'],
               ['No visibility gaps',all?count(all.n,'satellite'):'None']],
        chart:{type:'fleet',series,n,target,visibility},first:first?.n,missed,checks
      };
    }
  };
}

// The same trial prefix is used for every layout or beam count. Each row
// represents all users for one seed. Changing n never creates new trials.
function trials(files,orbit){
  const rows=records(orbit?files.continuity:files.beams);
  const key=orbit?'layout':'beams', metric=orbit?'uninterrupted':'passed';
  const labels=orbit?{'A':'Orbit A','B':'Orbit B','A+B':'Two orbits',
    'A+B+C':'3 orbits','A+B+C+D':'4 orbits','A+B+C+D+E':'5 orbits'}:
    {'1':'1 beam','2':'2 beams','3':'3 beams','4':'4 beams','5':'5 beams'};
  const options=Object.entries(labels);
  const groups=options.map(([id,label])=>({
    id,label,rows:rows.filter(r=>r[key]===id).sort((a,b)=>a.seed-b.seed)
  }));
  const size=groups[0].rows.length;
  if(groups.some(g=>g.rows.length!==size||g.rows.some((r,i)=>r.seed!==groups[0].rows[i].seed)))
    throw Error('Mismatched trials.');
  return {
    fields:[orbit?choice('layout','Layout','A+B',options):num('beams','Beams · b',5,1,5),
            num('trials','First N trials',size,1,size)],
    calculate(params){
      const stats=groups.map(({id,label,rows})=>{
        const selected=rows.slice(0,params.trials);
        const sum=k=>selected.reduce((s,r)=>s+Number(r[k]),0);
        const total=sum('users'),success=sum(metric);
        return {id,label,total,success,p:success/total,
          longest:orbit?null:Math.max(...selected.map(r=>+r.max_gap_s))};
      });
      const active=String(params[key]);
      const {success,total,p,longest}=stats.find(r=>r.id===active);
      const first=stats.find(r=>r.success===r.total);
      return {value:percent(p),title:orbit?'Uninterrupted service':'Met both targets',
        lines:[[orbit?'Uninterrupted':'Passed',fmt(success)+' / '+fmt(total)],
               ...(orbit?[['At least one outage',percent(1-p)]]:
                  [['Longest outage',longest+' s'],['First with 100% passing',first?.label??'None']])],
        chart:{type:'bars',stats,active},first:first?.id,success,total};
    }
  };
}

function orbits(files){
  const members=records(files.members);
  const cities=['Riyadh','Jeddah','Madinah','Dammam','Abha'], users=[30,25,15,20,10];
  const checks=6000, size=members.length;
  const nodes=records(files.nodes).map(r=>({
    city:cities.indexOf(r.city),a:+r.start,b:+r.end,weight:+r.user_seconds
  }));
  const measured=new Map();
  // Use the same assignment for both events. Two equally sized splits can
  // put different satellites in A, so the winning mask matters here.
  function measure(row){
    if(!measured.has(row.mask)){
      const either=cities.map(()=>0),both=cities.map(()=>0);
      for(const node of nodes){
        const a=row.mask & node.a, b=~row.mask & node.b;
        if(a||b)either[node.city]+=node.weight;
        if(a&&b)both[node.city]+=node.weight;
      }
      const coverage=either.map((n,i)=>n/(users[i]*checks));
      if(both.some((n,i)=>n/(users[i]*checks)!==row.scores[i]))throw Error('Orbit visibility samples do not match the selected layout.');
      measured.set(row.mask,{coverage,point:{a:row.a,b:size-row.a,coverage:Math.min(...coverage),
        joint:row.score,city:cities[row.scores.indexOf(row.score)]}});
    }
    return measured.get(row.mask);
  }
  const layouts=files.layouts.trimEnd().split(/\r?\n/).slice(1);
  const candidates=[], totals=Array(size+1).fill(0);
  // Joint counts only exist for assignments that passed the original limits.
  // Parse the 32,768 rows once. Visitors can tighten either constraint.
  layouts.forEach((line,mask)=>{
    const [time,gap,...both]=line.split(',').map(Number);
    const a=members.reduce((s,r)=>s+Number(Boolean(mask & +r.bit)),0);
    totals[a]++;
    if(time<.90*checks||gap>10)return;
    const scores=both.map((v,i)=>v/(checks*users[i]));
    candidates.push({mask,a,time,gap,scores,score:Math.min(...scores)});
  });
  const splits=[['auto','Best split'],...Array.from({length:size-1},(_,i)=>[String(i+1),(i+1)+' + '+(size-i-1)])];
  return {
    fields:[choice('split','Orbit A + B','auto',splits),
            num('uptime','Min. uptime (%)',90,90,100,'any'),num('gap','Max. gap (s)',10,0,10)],
    calculate({split,uptime,gap}){
      const tested=split==='auto'?layouts.length:totals[+split];
      let passing=0,best;
      const winners=new Map();
      for(const r of candidates){
        if(r.time*100/checks<uptime-1e-12||r.gap>gap)continue;
        if(r.a>0&&r.a<size&&(!winners.has(r.a)||r.score>winners.get(r.a).score))winners.set(r.a,r);
        if(split!=='auto'&&r.a!==+split)continue;
        passing++;
        if(!best||r.score>best.score)best=r;
      }
      const countLine=['Qualifying layouts',fmt(passing)+' / '+fmt(tested)];
      if(!best)return {value:'No match',title:'Orbit A + B',lines:[countLine],passing,tested};
      const {mask,a,scores,score}=best;
      const ranked=[...winners.values()].sort((x,y)=>y.score-x.score||x.mask-y.mask);
      const shortlist=ranked.slice(0,5);
      if(!shortlist.includes(best))shortlist.splice(4,1,best);
      const comparison=shortlist.sort((x,y)=>x.a-y.a).map(row=>measure(row).point);
      const {coverage}=measure(best);
      const stats=cities.map((city,i)=>({id:city,label:city,p:scores[i],coverage:coverage[i]}));
      const active=cities[scores.indexOf(score)];
      const lists=[[],[]];
      for(const r of members)lists[mask & +r.bit?0:1].push(r.satellite);
      return {value:a+' + '+(size-a),title:'Best split · A + B',lists,
        lines:[countLine,['Both visible · '+active,orbitPercent(score)]],
        chart:{type:'bars',stats,active,comparison,selected:a},passing,tested,mask,score};
    }
  };
}

const decimal=x=>Number(Number(x).toFixed(3));
export function clock(seconds){
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function handovers(files){
  const events=records(files.handovers), passes=records(files.passes);
  const cities=[...new Set(events.map(e=>e.city))];
  const options=city=>events.flatMap((e,i)=>e.city===city?[[String(i),e.outgoing+' → '+e.incoming]]:[]);
  const start=events.findIndex(e=>e.city==='Riyadh'&&e.outgoing==='Barq');
  function moments(index){
    const e=events[index];
    return {mu:decimal(e.mu_s),sigma:decimal(e.sigma_s)};
  }
  const initial=events[start], params=moments(start);
  return {
    fields:[choice('city','City',initial.city,cities.map(c=>[c,c])),
      choice('event','Handover',String(start),options(initial.city)),
      num('mu','Mean · μ (s)',params.mu,-6000,6000,'any'),
      num('sigma','Spread · σ (s)',params.sigma,.001,6000,'any')],
    options,moments,events,
    calculate({event,mu,sigma}){
      const e=events[event];
      const incoming=passes.find(p=>p.city===e.city&&p.satellite===e.incoming&&
        +p.rise_s<=+e.takeover_s&&+e.takeover_s<+p.set_excl_s);
      const outgoing=passes.find(p=>p.city===e.city&&p.satellite===e.outgoing&&+p.mu_s===+e.mu_s);
      // Preserve exact moments for recorded events. No extrapolation to
      // unobserved successor passes when exploring a different trigger.
      const original=moments(event);
      const mean=mu===original.mu?+e.mu_s:mu,sd=sigma===original.sigma?+e.sigma_s:sigma;
      const trigger=mean+sd;
      const second=Math.max(0,+e.incoming_RF_start_s,+incoming.rise_s,Math.ceil(trigger));
      const eligible=second<Math.min(6000,+incoming.set_excl_s,+outgoing.set_excl_s)&&second>=+outgoing.rise_s;
      return {value:eligible?clock(second):'No overlap',title:'Takeover · mm:ss',
        lines:[['Trigger',decimal(trigger)+' s'],['Takeover',eligible?second+' s':'Outside pass']],
        chart:{type:'handovers',outgoing,incoming,trigger,mean,sd,second:eligible?second:null},
        recorded:mu===original.mu&&sigma===original.sigma?e:null,trigger,second:eligible?second:null};
    }
  };
}

export function experiment(id,files){
  let model;
  switch(id){
    case 'fleet': model=fleet(files);break;
    case 'continuity': model=trials(files,true);break;
    case 'beams': model=trials(files,false);break;
    case 'orbits': model=orbits(files);break;
    case 'handovers': model=handovers(files);break;
    default: throw Error('Unknown study step.');
  }
  model.defaults=Object.fromEntries(model.fields.map(f=>[f.name,f.value]));
  return model;
}

// Fixed catalogue order, original phases, equally spaced ascending nodes.
// Each bit answers whether a given satellite would be visible at that node.
// Pool joint events, without assuming independence between orbits.
export function splitVisibility(files){
  const satellites=records(files.members).map(r=>r.satellite);
  const grouped=new Map();
  for(const {city,user_seconds,...masks} of records(files.nodes)){
    if(!grouped.has(city))grouped.set(city,[]);
    grouped.get(city).push({weight:+user_seconds,masks:Object.values(masks).map(Number)});
  }
  const nodes={2:[0,6],3:[0,3,6],4:[0,2,4,6],5:[0,1,3,5,6]};
  return function score(counts,k){
    const slots=nodes[counts.length];
    if(!slots||!Number.isInteger(k)||k<1||k>counts.length||
      counts.some(n=>!Number.isInteger(n)||n<1)||counts.reduce((a,b)=>a+b,0)!==satellites.length)
      throw Error('Invalid orbit allocation');
    let first=0;
    const lists=[];
    const assigned=counts.map(n=>{
      const mask=((1<<n)-1)<<first;
      lists.push(satellites.slice(first,first+n));first+=n;
      return mask;
    });
    let successes=0,samples=0;
    const stats=Array.from(grouped,([city,rows])=>{
      let met=0,total=0;
      for(const {masks,weight} of rows){
        let visible=0;
        for(let j=0;j<slots.length;j++)if(assigned[j]&masks[slots[j]])visible++;
        if(visible>=k)met+=weight;
        total+=weight;
      }
      successes+=met;samples+=total;
      return {id:city,label:city,p:met/total};
    });
    const weakest=stats.reduce((a,b)=>a.p<=b.p?a:b);
    return {value:percent(weakest.p),title:'Lowest city visibility · P(Y ≥ '+k+')',
      lines:[['Satellites',counts.join(' + ')],['All users',percent(successes/samples)]],
      chart:{type:'bars',stats,active:weakest.id},lists,samples,successes};
  };
}
