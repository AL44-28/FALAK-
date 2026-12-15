import {percent,orbitPercent} from './experiments.js?v=joint-3d-1';
import {orbitMetrics,orbitInfo,orbitSVG} from './orbit-plots.js?v=joint-3d-1';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const optionsHtml=rows=>rows.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('');
const line=(x,y,x2,y2,cls='grid')=>`<line class="${cls}" x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`;
const label=(x,y,s,align='middle',cls='')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="${align}">${esc(s)}</text>`;
function graph(title,content){
  return `<svg viewBox="0 0 568 218" role="img" aria-label="${esc(title)}" class="p1-graph">${content}</svg>`;
}
function fleetChart({series,n,target,visibility}){
  const x=k=>54+(k-1)*35,y=p=>188-166*p;
  const coords=series.map(r=>x(r.n)+','+y(r.visibility)).join(' ');
  const description='Lowest user visibility by fleet size. '+series.map(r=>r.n+': '+percent(r.visibility)).join(', ');
  return `<div class="p1-key"><span>Visibility by fleet size</span><span class="p1-target">${target}% target</span></div>`+
    graph(description,`
      <defs><linearGradient id="p1-fill" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#73b3ff" stop-opacity=".24"/><stop offset="1" stop-color="#73b3ff" stop-opacity=".015"/>
      </linearGradient></defs>
      ${[0,.25,.5,.75,1].map(p=>line(54,y(p),544,y(p))+label(45,y(p)+5,percent(p,0),'end')).join('')}
      <polygon points="54,188 ${coords} 544,188" fill="url(#p1-fill)"/>
      ${line(54,y(target/100),544,y(target/100),'target')}
      ${line(x(n),188,x(n),y(visibility),'chosen')}
      <polyline points="${coords}" class="trace"/>
      ${series.map(r=>`<circle cx="${x(r.n)}" cy="${y(r.visibility)}" r="3.6" fill="#85baff"><title>${r.n} · ${percent(r.visibility)}</title></circle>`+
        label(x(r.n),211,r.n,'middle',r.n===n?'active':'')).join('')}
      <circle cx="${x(n)}" cy="${y(visibility)}" r="12" fill="#83e5b73b"/>
      <circle cx="${x(n)}" cy="${y(visibility)}" r="6.5" fill="var(--mint)" stroke="#0b1720" stroke-width="2"/>
    `);
}
function bars({stats,active},format=percent){
  return '<div class="p1-bars">'+stats.map(r=>`
    <div class="${r.id===active?'is-current':''}">
      <span>${esc(r.label)}</span>
      <div aria-hidden="true"><i style="width:${100*r.p}%"></i></div>
      <strong>${format(r.p)}</strong>
    </div>`).join('')+'</div>';
}
function passChart({outgoing,incoming,mean,sd,trigger}){
  // Normalize each trace to its own peak. Trigger and eligibility use seconds.
  const lo=Math.max(0,+outgoing.rise_s), hi=Math.min(6000,+incoming.set_excl_s);
  const x=t=>35+(t-lo)*498/(hi-lo);
  const curve=(mu,sigma,cls)=>{
    const times=Array.from({length:350},(_,i)=>lo+i*(hi-lo)/349);
    if(mu>lo&&mu<hi)times.push(mu);
    const points=times.sort((a,b)=>a-b).map(t=>
      x(t)+','+(181-151*Math.exp(-.5*((t-mu)/sigma)**2))).join(' ');
    return '<polyline class="trace '+cls+'" points="'+points+'"/>';
  };
  const names=[outgoing.satellite,incoming.satellite].map(esc);
  return `<div class="p1-key"><span class="p1-from">${names[0]}</span><span class="p1-to">${names[1]}</span><span class="p1-target">μ + σ</span></div>`+
    graph('Normal pass profiles relative to each peak. '+names.join(' to ')+', time in seconds.',`
      ${[0,1,2,3,4].map(i=>{
        const t=Math.round(lo+i*(hi-lo)/4);
        return line(x(t),20,x(t),181)+label(x(t),207,t+' s');
      }).join('')}
      ${line(35,181,533,181)}
      ${curve(mean,sd,'')}${curve(+incoming.mu_s,+incoming.sigma_s,'incoming')}
      ${trigger>=lo&&trigger<=hi?line(x(trigger),10,x(trigger),181,'target'):''}
    `);
}
// Both modes share the metric selector but keep their own assignments.
export function orbitPair(host,chart,{trial,math,expand},update){
  host.innerHTML=`<div class="p1-orbit-tabs" role="group" aria-label="Orbit split plots">
    ${orbitMetrics.map(m=>`<button type="button" data-metric="${m.id}"><span>${m.tag}</span>${m.title}</button>`).join('')}
    </div><p class="p1-orbit-caption" aria-live="polite"></p>
    <button type="button" class="p1-figure" aria-label="Open full plot"></button>`;
  const figure=host.querySelector('.p1-figure');
  const tabs=host.querySelectorAll('[data-metric]');
  function show(id){
    trial.metric=id;
    const info=orbitInfo(chart,id);
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.metric===id));
    host.querySelector('.p1-orbit-caption').textContent=info.caption;
    math.textContent=info.formula;
    figure.innerHTML=orbitSVG(chart,id);
    figure.onclick=()=>expand(chart,id);
    update(info);
  }
  for(const tab of tabs)tab.onclick=()=>show(tab.dataset.metric);
  show(trial.metric??'coverage');
}
function draw(output,run,pair){
  const chart=run.chart;
  const visual=!chart?'':chart.comparison?'<div class="p1-pair"></div><details class="p1-members p1-cities"><summary>By city</summary><div></div></details>':chart.type==='fleet'?fleetChart(chart):
    chart.type==='bars'?bars(chart):passChart(chart);
  const members=run.lists?`<details class="p1-members"><summary>Satellites by orbit</summary>
    ${run.lists.map((names,i)=>'<div><b>'+'ABCDE'[i]+'</b> '+esc(names.join(' · '))+'</div>').join('')}</details>`:'';
  output.innerHTML=`<div class="p1-results" role="status" aria-atomic="true">
    <div><span>${esc(run.title)}</span><strong>${esc(run.value)}</strong></div>
    <dl>${run.lines.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')}</dl>
    </div>${visual}${members}`;
  if(chart?.comparison){
    orbitPair(output.querySelector('.p1-pair'),chart,pair,info=>{
      const both=info.id==='joint',values=output.querySelector('.p1-results dl>div:last-child');
      values.querySelector('dt').textContent=both?'Both visible · '+info.current.city:'Lowest coverage';
      values.querySelector('dd').textContent=info.percent;
      output.querySelector('.p1-cities>div').innerHTML=bars({
        stats:chart.stats.map(r=>({...r,p:both?r.p:r.coverage})),active:both?chart.active:null
      },orbitPercent);
    });
  }
}

function field(f){
  const slide=['n','trials','beams'].includes(f.name);
  const common='name="'+f.name+'" id="p1-'+f.name+'"';
  const range='min="'+f.min+'" max="'+f.max+'" step="'+f.step+'"';
  const control=f.options?'<select '+common+'>'+optionsHtml(f.options)+'</select>':
    '<input type="number" required inputmode="'+(f.step===1?'numeric':'decimal')+'" '+common+' '+range+'>';
  return `<div class="p1-field ${slide?'p1-adjust':''}">
    <label for="p1-${f.name}">${esc(f.label)}</label>${control}
    ${slide?`<input type="range" aria-label="${esc(f.label)} slider" data-slider="${f.name}" ${range}>`:''}
  </div>`;
}
export function controls({form,output,reset,model,state,jump,openEvent,pair}){
  form.innerHTML=model.fields.map(field).join('')+'<div class="p1-alert" role="alert"></div>';
  const get=key=>form.elements.namedItem(key);
  const sliders=Array.from(form.querySelectorAll('[data-slider]'));
  const message=form.querySelector('.p1-alert');
  const eventOptions=()=>{get('event').innerHTML=optionsHtml(model.options(get('city').value))};
  const set=values=>{
    for(const [key,value] of Object.entries(values)){
      get(key).value=value;
      if(key==='city')eventOptions();
    }
  };
  function refresh(){
    const params={};
    let error='';
    for(const f of model.fields){
      const el=get(f.name);
      const valid=el.validity.valid;
      el.setAttribute('aria-invalid',String(!valid));
      if(!valid&&!error)error=f.label+' · '+f.min+'–'+f.max+(el.validity.stepMismatch?' (whole numbers)':'');
      params[f.name]=f.options?el.value:el.valueAsNumber;
    }
    message.textContent=error;
    if(jump)jump.hidden=true;
    if(error){output.replaceChildren();return}
    for(const slider of sliders)slider.value=params[slider.dataset.slider];
    Object.assign(state,params);
    const run=model.calculate(params);
    draw(output,run,pair);
    if(jump&&run.recorded){
      jump.hidden=false;
      jump.querySelector('span').textContent='See takeover at '+run.value;
      jump.onclick=()=>openEvent(run.recorded);
    }
  }
  form.onsubmit=e=>e.preventDefault();
  form.oninput=({target})=>{
    if(target.dataset.slider)get(target.dataset.slider).value=target.value;
    if(target.name==='city')eventOptions();
    if(target.name==='event'||target.name==='city')set(model.moments(get('event').value));
    refresh();
  };
  reset.onclick=()=>{if(pair)pair.trial.metric='coverage';set(model.defaults);refresh()};
  set(state);refresh();
}

// Two orbits retain the recorded, target-constrained assignment search.
// More planes use the visibility counts for the chosen ordered allocation.
export function splitControls({form,output,reset,model,state,score,trial,math,note,expand}){
  const group=document.createElement('div');
  group.className='p1-plane-count';
  group.innerHTML='<span>Orbits</span>'+[2,3,4,5].map(n=>`<button type="button" data-split-count="${n}" aria-label="Split across ${n} orbits">${n}</button>`).join('');
  form.before(group);
  const initial=math.textContent;
  const size=15;
  function show(n){
    trial.n=n;
    for(const b of group.querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.dataset.splitCount===n));
    if(n===2){
      math.textContent=initial;note.textContent='Two-orbit study · 15 satellites · 100 min';
      controls({form,output,reset,model,state,pair:{trial,math,expand}});
      return;
    }
    const balanced=()=>Array.from({length:n},(_,i)=>Math.floor(size/n)+(i<size%n?1:0));
    if(trial.counts?.length!==n){trial.counts=balanced();trial.k=2}
    math.textContent='Y = number of orbits in view';
    note.textContent='15 satellites in catalog order · 100 min · Elevation ≥ 10°';
    form.oninput=null;
    form.innerHTML=`<div class="p1-field">
      <label for="p1-threshold">In view</label><select id="p1-threshold">
      ${optionsHtml(Array.from({length:n},(_,i)=>[i+1,'At least '+(i+1)]))}</select></div>
      <div class="p1-alloc">${trial.counts.map((_,i)=>{
        const name='Orbit '+'ABCDE'[i];
        return `<div><span>${name}</span>
          <button type="button" data-delta="-1" data-id="${i}" aria-label="Decrease ${name}">−</button>
          <output></output><button type="button" data-delta="1" data-id="${i}" aria-label="Increase ${name}">+</button></div>`;
      }).join('')}</div>`;
    const selector=form.querySelector('select');
    const refresh=()=>{
      selector.value=trial.k;
      form.querySelectorAll('.p1-alloc>div').forEach((row,i)=>{
        row.querySelector('output').value=trial.counts[i];
        const [minus,plus]=row.querySelectorAll('button');
        minus.disabled=trial.counts[i]===1;plus.disabled=trial.counts[i]===size-n+1;
      });
      draw(output,score(trial.counts,trial.k));
    };
    selector.onchange=()=>{trial.k=+selector.value;refresh()};
    form.querySelectorAll('[data-delta]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.id,dir=+b.dataset.delta,list=trial.counts;
      // Minus moves a satellite to the next orbit. Plus takes one back,
      // skipping any donor with its last satellite.
      let other=(i+1)%n;
      if(dir>0)while(other!==i&&list[other]===1)other=(other+1)%n;
      if(other===i)return;
      list[i]+=dir;list[other]-=dir;
      refresh();
    });
    reset.onclick=()=>{trial.counts=balanced();trial.k=2;refresh()};
    refresh();
  }
  group.querySelectorAll('button').forEach(b=>b.onclick=()=>show(+b.dataset.splitCount));
  show(trial.n??2);
}
