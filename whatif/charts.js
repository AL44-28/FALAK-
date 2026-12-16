import {orbitPMF,autocorrelation,bayes,moments,joint,threshold} from './probability.js?v=globe-2';
import {duration,pct,activePlanes,letters,clamp} from './model.js?v=globe-2';
import {icon} from './art.js?v=globe-2';
export const chartShell=`
  <section class="wi-panel wi-success">
    <header><h2>Expected delivery</h2><button class="wi-info" data-do="help" aria-label="How probabilities work">${icon('info',17)}</button><span class="wi-period">100 min</span></header>
    <div class="wi-summary">
      <div class="wi-donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" pathLength="100"/><circle class="wi-fill" cx="50" cy="50" r="41" pathLength="100"/></svg>${icon('signal',33)}</div>
      <dl><div><dt>Delivered</dt><dd data-v="delivery">—</dd></div><div><dt>Missed</dt><dd data-v="missed">—</dd></div></dl>
    </div>
  </section>
  <section class="wi-panel wi-visible">
    <header>
      <select class="wi-concept" aria-label="Probability concept">
        <option value="pmf">PMF · Satellites in view</option>
        <option value="cdf">P(X ≤ x) · Satellites in view</option>
        <option value="orbits">PMF · Orbits in view</option>
        <option value="moments">Mean &amp; variance</option>
        <option value="joint">Joint PMF</option>
        <option value="union">Union &amp; intersection</option>
        <option value="conditional">Conditional probability</option>
        <option value="bayes">Bayes’ rule</option>
        <option value="correlation">Correlation</option>
        <option value="autocorrelation">Autocorrelation</option>
      </select>
      <div class="wi-cycle">
        <button data-cycle="-1" aria-label="Previous concept">${icon('right',15)}</button>
        <button data-cycle="1" aria-label="Next concept">${icon('right',15)}</button>
      </div>
    </header>
    <div class="wi-probability"></div>
  </section>
  <section class="wi-panel wi-cities-result">
    <header><h2>Delivery by city</h2>${icon('chart',18)}</header>
    <div class="wi-city-bars"></div>
  </section>`;
export function plot(host,pmf,dist,all=false){
  const cdf=dist==='cdf';
  let end=pmf.length-1;
  while(!all&&end>2&&!pmf[end])end--;
  const values=Array.from(pmf.slice(0,end+1));
  if(cdf)for(let i=1;i<values.length;i++)values[i]+=values[i-1];
  const step=232/values.length;
  const x=i=>40+step*(i+.5),y=p=>121-102*p;
  const path=values.map((p,i)=>(i===0?'M40 121':'')+'H'+x(i)+'V'+y(p)+'H'+(x(i)+step*.5)).join('');
  const text=(x,y,txt,cls='',a='middle')=>`<text class="${cls}" x="${x}" y="${y}" text-anchor="${a}">${txt}</text>`;
  const label=i=>(cdf?'P(X ≤ ':'P(X = ')+i+')';
  host.innerHTML=`<svg viewBox="0 0 276 148" role="group" aria-label="Empirical ${dist.toUpperCase()} over 100 minutes">
   ${[0,.5,1].map(p=>'<path d="M40 '+y(p)+'h232" class="wi-gridline"/>'+text(34,y(p)+4,p*100+'%','','end')).join('')}
   ${cdf?'<path d="'+path+'V121H40Z" fill="#b99afa" opacity=".13"/><path d="'+path+'" fill="none" stroke="#c19dff" stroke-width="2.75" stroke-linejoin="round"/>':''}
   ${values.map((p,i)=>{
     const width=Math.min(49,step*.62),height=102*p;
     const point=cdf?`<circle cx="${x(i)}" cy="${y(p)}" r="4.5" stroke="#1e2345" stroke-width="2" fill="#d9c4ff"/>`:
       `<rect x="${x(i)-width/2}" y="${y(p)}" width="${width}" height="${height}" rx="${Math.min(height/2,5)}" fill="${i?'#81b7ff':'#fc947d'}"/>`;
     return `<g tabindex="0" data-bin="${i}" data-caption="${label(i)}" data-value="${pct(p)}" aria-label="${label(i)} ${pct(p)}">
     <title>${label(i)} · ${pct(p)}</title>
     <rect class="wi-hit" x="${x(i)-step/2}" y="0" width="${step}" height="146" rx="4"/>
     ${point}${values.length<=5?text(x(i),y(p)-8,pct(p),'wi-value'):''}
     ${values.length<=12||i%Math.ceil(values.length/10)===0?text(x(i),141,i):''}</g>`;
   }).join('')}</svg>`;
}
export function updateCharts(host,r,s,m){
  const get=selector=>host.querySelector(selector);
  const value=(key,n)=>get('[data-v="'+key+'"]').textContent=pct(n);
  value('delivery',r.probability);value('missed',1-r.probability);
  get('.wi-fill').style.strokeDasharray=(100*r.probability)+' 100';
  get('.wi-city-bars').innerHTML=m.regions.map(({name},i)=>{
    const p=r.city[i],on=s.users[i]>0;
    return `<div data-city-result="${i}" class="${on?'':'wi-dim'}">
      <span>${name}</span><div><i style="width:${100*p}%"></i></div><b>${on?pct(p):'—'}</b>
     </div>`;
  }).join('');
}

// Keep the delivery history in Packet delivery details, separate from seeking.
export function deliveryHistory(history){
  const points=[];
  for(let i=0;i<duration;i+=10){
    let sum=0;
    for(let j=0;j<10;j++)sum+=history[i+j];
    points.push(i/10+','+(50-5*sum).toFixed(2));
  }
  return `<figure class="wi-history">
    <figcaption>Delivery rate · 10 s averages</figcaption>
    <svg viewBox="0 -1 599 52" preserveAspectRatio="none" role="img" aria-label="Two-way packet delivery rate from zero to 100 percent over 100 minutes">
      <path d="M0 0H599M0 25H599M0 50H599" stroke="#2e465b" vector-effect="non-scaling-stroke"/>
      <polygon points="0,50 ${points.join(' ')} 599,50" fill="#84bdff30"/>
      <polyline points="${points.join(' ')}" fill="none" stroke="#91bfff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    </svg>
    <div><span>0 min</span><span>50 min</span><span>100 min</span></div>
  </figure>`;
}

const digit=x=>x===null?'—':(+x.toFixed(3)).toString();
const prob=x=>x===null?'—':pct(x);
const stat=(k,v)=>`<div class="wi-stat"><span>${k}</span><b>${v}</b></div>`;
const meter=(k,p)=>`<div class="wi-measure"><span>${k}</span><i><em style="width:${100*(p||0)}%"></em></i><b>${prob(p)}</b></div>`;
const options=(values,current,label)=>values.map(v=>`<option value="${v}" ${v===current?'selected':''}>${label(v)}</option>`).join('');

export class ProbabilityPanel{
  constructor(el,m){
    this.host=el;this.m=m;
    this.menu=el.querySelector('.wi-concept');
    this.content=el.querySelector('.wi-probability');
    this.k=1;this.lag=60;this.city=0;this.a=0;this.b=1;
    el.addEventListener('click',e=>{
      const btn=e.target.closest('button');
      if(!btn)return;
      const {cycle,step}=btn.dataset;
      if(cycle){
        const n=this.menu.options.length;
        this.menu.selectedIndex=(this.menu.selectedIndex+Number(cycle)+n)%n;
        this.render();
      }else if(step&&this.r){this.k+=Number(step);this.tail()}
    });
    el.addEventListener('change',e=>{
      const field=e.target.dataset.param;
      if(!field&&e.target!==this.menu)return;
      if(field){
        const v=+e.target.value;
        if(field==='a'&&v===this.b)this.b=this.a;
        if(field==='b'&&v===this.a)this.a=this.b;
        this[field]=v;
      }
      this.render();
      if(field)this.content.querySelector('[data-param="'+field+'"]')?.focus({preventScroll:true});
    });
  }
  update(r,s){
    this.s=s;this.r=r;this.acf=null;this.render();
  }
  tail(bar){
    const cumulative=this.menu.value==='cdf',max=this.r.pmf.length-1;
    this.k=clamp(this.k,0,max);
    const law=this.content.querySelector('.wi-law');
    law.querySelector('span').textContent=bar?.dataset.caption??`P(X ${cumulative?'≤':'≥'} ${this.k})`;
    law.querySelector('b').textContent=bar?.dataset.value??pct(threshold(this.r.pmf,this.k,cumulative));
    law.querySelector('[data-step="-1"]').disabled=this.k===0;
    law.querySelector('[data-step="1"]').disabled=this.k===max;
  }
  render(){
    if(!this.r)return;
    const {r,s,content:box}=this,mode=this.menu.value;
    if(mode==='orbits'){
      const pmf=orbitPMF(r.masks,s);
      const selected=activePlanes(s).map(p=>letters[p.id]).join(' ∩ ');
      box.innerHTML=`<div class="wi-plot"></div>${stat('P('+selected+')',pct(pmf.at(-1)))}`;
      plot(box.firstElementChild,pmf,'pmf',true);
      const inspect=e=>{
        const bar=e.target.closest('[data-bin]');
        if(!bar)return;
        box.querySelector('span').textContent=bar.dataset.caption.replace('X','orbits');
        box.querySelector('b').textContent=bar.dataset.value;
      };
      const graph=box.firstElementChild;
      graph.onpointerover=graph.onfocusin=inspect;
      graph.onpointerleave=graph.onfocusout=()=>{
        box.querySelector('span').textContent='P('+selected+')';
        box.querySelector('b').textContent=pct(pmf.at(-1));
      };
      return;
    }
    if(mode==='pmf'||mode==='cdf'){
      box.innerHTML=`<div class="wi-plot"></div><div class="wi-law"><span></span><b></b>
      <button data-step="-1" aria-label="Decrease k">${icon('minus',14)}</button>
      <button data-step="1" aria-label="Increase k">${icon('plus',14)}</button></div>`;
      const graph=box.firstElementChild;
      plot(graph,r.pmf,mode);this.tail();
      const inspect=e=>this.tail(e.target.closest('[data-bin]'));
      graph.onpointerover=graph.onfocusin=inspect;
      graph.onpointerleave=graph.onfocusout=()=>this.tail();
      return;
    }
    if(mode==='moments'){
      const {mean,variance,sigma}=moments(r.pmf);
      box.innerHTML=`<div class="wi-caption">X = satellites in view</div>
        ${stat('Mean · E[X]',digit(mean))}${stat('Variance · Var(X)',digit(variance))}
        ${stat('Std. deviation · σ',digit(sigma))}${stat('Second moment · E[X²]',digit(mean*mean+variance))}`;
      return;
    }
    if(mode==='autocorrelation'){
      if(!this.acf)this.acf=Array.from({length:41},(_,i)=>autocorrelation(r.samples,s,i*15));
      const peak=Math.max(1e-6,...this.acf);
      const y=v=>91-79*v/peak;
      const line=this.acf.map((v,i)=>`${i?'L':'M'}${6+6.5*i} ${y(v)}`).join('');
      const draw=lag=>{
        const value=autocorrelation(r.samples,s,lag);
        const dot=box.querySelector('circle');
        dot.setAttribute('cx',6+6.5*lag/15);dot.setAttribute('cy',y(value));
        box.querySelector('output').textContent=lag+' s';
        box.querySelector('b').textContent=digit(value);
      };
      box.innerHTML=`<label class="wi-param">Lag τ <input aria-label="Lag in seconds" type="range" min="0" max="600" value="${this.lag}"><output></output></label>
        <svg viewBox="0 0 274 111" role="img" aria-label="Visibility count autocorrelation, zero to 600 seconds"><path d="M6 91H266" stroke="#354c60"/>
        <path d="${line} V91H6Z" fill="#74acff22"/><path d="${line}" stroke="#74acff" stroke-width="2" fill="none"/>
        <circle r="4.5" fill="#75e4ae"/><g fill="#a5b9ce" font-size="11"><text x="5" y="106">0 s</text><text x="266" y="106" text-anchor="end">600 s</text></g></svg>
        ${stat('Rₓ(τ) = E[X(t) X(t + τ)]','')}`;
      box.querySelector('input').oninput=e=>{this.lag=e.target.valueAsNumber;draw(this.lag)};
      draw(this.lag);
      return;
    }
    if(mode==='bayes'){
      const ids=s.users.flatMap((n,i)=>n?[i]:[]);
      if(!ids.includes(this.city))this.city=ids[0];
      const {prior,likelihood,evidence,posterior}=bayes(r,s,this.city);
      box.innerHTML=`<div class="wi-param"><select data-param="city" aria-label="Bayes city">${options(ids,this.city,i=>this.m.regions[i].name)}</select><span>D = delivered</span></div>
        ${meter('P(city)',prior)}${meter('P(D | city)',likelihood)}${meter('P(D)',evidence)}
        ${stat('P(city | D)',prob(posterior))}`;
      return;
    }
    const planes=activePlanes(s).map(p=>p.id);
    if(planes.length<2){
      box.innerHTML='<div class="wi-caption">Activate two orbits to compare visibility.</div>';return;
    }
    if(!planes.includes(this.a))this.a=planes[0];
    if(!planes.includes(this.b)||this.a===this.b)this.b=planes.find(id=>id!==this.a);
    const {pa,pb,pmf,both,either,given,cov,rho}=joint(r.masks,s,this.a,this.b);
    const a=letters[this.a],b=letters[this.b];
    const choose=(field,label)=>`<select data-param="${field}" aria-label="${label} orbit">${options(planes,this[field],id=>'Orbit '+letters[id])}</select>`;
    const picker=`<div class="wi-param">${choose('a','First')}<span>in view</span>${choose('b','Second')}</div>`;
    if(mode==='joint'){
      box.innerHTML=picker+`<table class="wi-matrix" aria-label="Joint visibility PMF"><thead><tr><th>${a} / ${b}</th><th>${b} = 0</th><th>${b} = 1</th></tr></thead>
        <tbody>${[0,1].map(i=>`<tr><th>${a} = ${i}</th>${[0,1].map(j=>{
          const p=pmf[i*2+j];return `<td style="background:rgba(94,191,162,${.06+p*.5})">${pct(p)}</td>`;
        }).join('')}</tr>`).join('')}</tbody></table>`+stat(`P(${a} ∩ ${b})`,pct(both));
    }else if(mode==='conditional'){
      box.innerHTML=picker+meter(`P(${a})`,pa)+meter(`P(${b})`,pb)+meter(`P(${a} ∩ ${b})`,both)+stat(`P(${b} | ${a})`,prob(given));
    }else if(mode==='union'){
      box.innerHTML=picker+meter(`P(${a})`,pa)+meter(`P(${b})`,pb)+meter(`P(${a} ∩ ${b})`,both)+stat(`P(${a} ∪ ${b})`,pct(either));
    }else{
      box.innerHTML=picker+stat(`Cov(${a}, ${b})`,digit(cov))+stat('Correlation · ρ',digit(rho))+
        `<div class="wi-rho">${rho===null?'':`<i style="left:${clamp((rho+1)*50,0,100)}%"></i>`}</div>
        <div class="wi-param"><span>−1</span><span>0</span><span>+1</span></div>`;
    }
  }
}
