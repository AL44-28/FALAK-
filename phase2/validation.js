// Phase II always reads the scored baseline, not a visitor's Phase I inputs.
const pages=[['comparison','Comparison'],['regions','By city'],['trials','Monte Carlo']];
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>Number(n.toFixed(2))+'%';
const seconds=n=>n.toLocaleString('en-US')+' s';
function heading(label,title,caption){
  return `<article class="p1-decision"><div class="p1-concept">${label}</div>
    <h2>${title}</h2><p class="p1-footnote">${caption}</p></article>`;
}
function targets(d){
  return `<div class="p1-math"><span>Availability ≥ ${d.target_connectivity_pct}%</span><span>Longest outage ≤ ${d.target_outage_s} s</span></div>`;
}
function comparison(d){
  const cards=['original','enhancement'].map((key,i)=>{
    const item=d[key],passed=item.users_passing===d.users;
    const availability=100*item.least_connected_s/d.duration_s;
    return `<article class="p2-system ${key}">
      <header><h3>${i?'Enhancement':'Original'}</h3><span class="${passed?'pass':'fail'}">${passed?'Pass':'Fail'}</span></header>
      <div class="p2-ring" style="--share:${item.users_passing/d.users*100}%">
        <strong>${item.users_passing}<small> / ${d.users}</small></strong></div>
      <p>Users meeting both targets</p>
      <dl><div><dt>Lowest availability</dt><dd>${pct(availability)}</dd></div>
      <div><dt>Longest outage</dt><dd>${seconds(item.longest_outage_s)}</dd></div></dl>
    </article>`;
  }).join('');
  return `<div>${heading('System validation','Did every user meet both targets?',
    d.users+' users · '+d.duration_s/60+' min · '+d.step_s+' s samples')}${targets(d)}</div>
    <div class="p2-pair">${cards}</div>`;
}
function regions(d){
  return `<div>${heading('Regional results','How did each city perform?',
    'Same users · Same '+d.duration_s/60+' minutes')}${targets(d)}</div>
    <section class="p1-panel">
      <div class="p1-toolbar"><div class="p1-modes" role="group" aria-label="City metric">
        <button data-metric="availability">Lowest availability</button>
        <button data-metric="gap">Longest outage</button>
      </div><div class="p2-legend"><span>Original</span><span>Enhancement</span></div></div>
      <div class="p2-cities"></div>
    </section>`;
}
function showMetric(host,d,metric){
  const gap=metric==='gap';
  for(const button of host.querySelectorAll('[data-metric]')){
    button.setAttribute('aria-pressed',String(button.dataset.metric===metric));
  }
  const rows=Object.entries(d.regions).map(([name,r])=>{
    const bars=['original','enhancement'].map(key=>{
      const value=gap?r[key].longest_outage_s:r[key].least_connected_s;
      const width=100*value/d.duration_s;
      const label=gap?seconds(value):pct(width);
      return `<div class="p2-bar ${key}" aria-label="${key} · ${label}">
        <div><i style="width:${width}%"></i></div><b>${label}</b></div>`;
    }).join('');
    return `<div class="p2-city"><div><strong>${esc(name)}</strong><small>${r.users} users</small></div>
      <div>${bars}</div></div>`;
  });
  host.querySelector('.p2-cities').innerHTML=rows.join('');
}

export function trialStats(data,d){
  const rows=data.trials;
  const keys=['design','epoch','users','duration_s','target_outage_s','target_connectivity_pct'];
  if(keys.some(k=>d[k]!==data[k])||rows.length!==100||new Set(rows.map(t=>t.seed)).size!==100)
    throw Error('Trial data does not match the current replay.');
  // Use one uninterrupted-user percentage per seed as the sampling unit.
  const rates=rows.map(r=>100*r.uninterrupted/d.users);
  const mean=rates.reduce((a,b)=>a+b,0)/rates.length;
  const sd=Math.sqrt(rates.reduce((a,b)=>a+(b-mean)**2,0)/(rates.length-1));
  const margin=1.9842169515*sd/Math.sqrt(rates.length); // t(0.975, 99)
  const passed=rows.filter(r=>r.passed===d.users).length;
  const uptime=100*(1-rows.reduce((a,r)=>a+r.lost,0)/(rows.length*d.users*d.duration_s));
  return {mean,sd,lower:mean-margin,upper:mean+margin,passed,uptime};
}

function trials(host,data,d){
  const {mean,sd,lower,upper,passed,uptime}=trialStats(data,d);
  const rows=data.trials;
  const freq=new Map();
  for(const row of rows)freq.set(row.uninterrupted,(freq.get(row.uninterrupted)||0)+1);
  const max=Math.max(...freq.values()),lo=Math.min(...freq.keys());
  const columns=[];
  for(let k=lo;k<=d.users;k++){
    const count=freq.get(k)||0;
    columns.push(`<div data-bin="${k}" aria-label="${k} uninterrupted users in ${count} trials">
      <div><i style="height:${count*100/max}%"><b>${count}</b></i></div><span>${k}</span></div>`);
  }
  host.innerHTML=`<div>${heading('Enhanced system · Packet trials','How often was service uninterrupted?',
    rows.length+' trials · Fixed users and orbits')}
    <div class="p2-mean"><strong>${pct(mean)}</strong><span>Sessions with no outage</span></div>
    <dl class="p2-stats"><div><dt>95% CI for the mean</dt><dd>${pct(lower)} – ${pct(upper)}</dd></div>
    <div><dt>Standard deviation</dt><dd>${sd.toFixed(2)} pp</dd></div>
    <div><dt>Mean availability</dt><dd>${uptime.toFixed(5)}%</dd></div>
    <div><dt>All users met targets</dt><dd>${passed} / ${rows.length} trials</dd></div></dl></div>
    <section class="p1-panel p2-dist">
      <h3>Number of trials</h3><div class="p2-hist">${columns.join('')}</div>
      <p>Users with no outage in ${d.duration_s/60} min</p>
      <div class="p2-inspect"><label for="p2-trial">Trial</label><input id="p2-trial" type="range" min="1" max="${rows.length}" value="1">
      <output for="p2-trial" aria-live="polite"></output></div>
    </section>`;
  const input=host.querySelector('input'),output=host.querySelector('output');
  input.oninput=()=>{
    const r=rows[input.valueAsNumber-1];
    output.textContent=input.value+' / '+rows.length+' · '+r.uninterrupted+' uninterrupted · Max gap '+seconds(r.gap);
    for(const col of host.querySelectorAll('[data-bin]'))col.classList.toggle('selected',+col.dataset.bin===r.uninterrupted);
  };
  input.oninput();
}
export class PhaseTwo {
  constructor(host,report){
    this.host=host;
    this.report=report;
    host.innerHTML=`<nav class="p1-steps" aria-label="Validation views">${pages.map(([key,name],i)=>
      '<button data-page="'+key+'"><span>0'+(i+1)+'</span>'+name+'</button>').join('')}</nav>
      <div class="p2-main"></div>`;
    this.main=host.querySelector('.p2-main');
    for(const b of host.querySelectorAll('[data-page]'))b.onclick=()=>this.open(b.dataset.page);
  }
  async open(page=this.current){
    this.current=pages.some(([key])=>page===key)?page:'comparison';
    history.replaceState(null,'','#phase2/'+this.current);
    for(const b of this.host.querySelectorAll('[data-page]')){
      if(b.dataset.page===this.current)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    const {main,report:d}=this;
    if(this.current==='comparison'){main.innerHTML=comparison(d);return}
    if(this.current==='regions'){
      main.innerHTML=regions(d);
      for(const b of main.querySelectorAll('[data-metric]'))b.onclick=()=>showMetric(main,d,b.dataset.metric);
      showMetric(main,d,'availability');
      return;
    }
    main.innerHTML='<p role="status">Loading trials…</p>';
    try{
      if(!this.data){
        const response=await fetch(new URL('./trials.json?v=inputs-1',import.meta.url));
        if(!response.ok)throw Error('Trials unavailable.');
        this.data=await response.json();
      }
      if(this.current==='trials')trials(main,this.data,d);
    }catch{
      if(this.current!=='trials')return;
      this.data=null;
      main.innerHTML='<p role="alert">Could not load trials. <button>Retry</button></p>';
      main.querySelector('button').onclick=()=>this.open('trials');
    }
  }
}
