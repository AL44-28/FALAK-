import {percent} from './experiments.js?v=inputs-1';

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
function bars({stats,active}){
  return '<div class="p1-bars">'+stats.map(r=>`
    <div class="${r.id===active?'is-current':''}">
      <span>${esc(r.label)}</span>
      <div aria-hidden="true"><i style="width:${100*r.p}%"></i></div>
      <strong>${percent(r.p)}</strong>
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
function draw(output,run){
  const chart=run.chart;
  const visual=!chart?'':chart.type==='fleet'?fleetChart(chart):
    chart.type==='bars'?bars(chart):passChart(chart);
  const members=run.lists?`<details class="p1-members"><summary>Satellites by orbit</summary>
    ${run.lists.map((names,i)=>'<div><b>'+(i?'B':'A')+'</b> '+esc(names.join(' · '))+'</div>').join('')}</details>`:'';
  output.innerHTML=`<div class="p1-results" role="status" aria-atomic="true">
    <div><span>${esc(run.title)}</span><strong>${esc(run.value)}</strong></div>
    <dl>${run.lines.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')}</dl>
    </div>${visual}${members}`;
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
export function controls({form,output,reset,model,state,jump,openEvent}){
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
    draw(output,run);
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
  reset.onclick=()=>{set(model.defaults);refresh()};
  set(state);refresh();
}
