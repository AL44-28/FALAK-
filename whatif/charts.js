import {duration,pct} from './model.js?v=build-1';
import {icon} from './art.js?v=build-1';
export const chartShell=`
  <section class="wi-panel wi-success">
    <header><h2>Packet delivery</h2><button class="wi-info" data-do="help" aria-label="How probabilities work">${icon('info',17)}</button><span class="wi-period">100 min</span></header>
    <div class="wi-summary">
      <div class="wi-donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" pathLength="100"/><circle class="wi-fill" cx="50" cy="50" r="41" pathLength="100"/></svg>${icon('signal',33)}</div>
      <dl><div><dt>Delivered</dt><dd data-v="delivery">—</dd></div><div><dt>Missed</dt><dd data-v="missed">—</dd></div></dl>
    </div>
  </section>
  <section class="wi-panel wi-visible">
    <header><h2>Satellites in view</h2><div class="wi-switch" role="group" aria-label="Visible satellite distribution">
      <button data-dist="pmf" aria-pressed="true">PMF</button><button data-dist="cdf" aria-pressed="false">CDF</button>
    </div></header>
    <div class="wi-plot"></div><div class="wi-law"><span>P(X ≥ 1)</span><b data-v="seen">—</b></div>
  </section>
  <section class="wi-panel wi-cities-result">
    <header><h2>Delivery by city</h2>${icon('chart',18)}</header>
    <div class="wi-city-bars"></div>
  </section>`;
export function plot(host,pmf,dist){
  const cdf=dist==='cdf';
  let end=pmf.length-1;
  while(end>2&&!pmf[end])end--;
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
export function updateCharts(host,r,s,m,dist){
  const get=selector=>host.querySelector(selector);
  const value=(key,n)=>get('[data-v="'+key+'"]').textContent=pct(n);
  value('delivery',r.probability);value('missed',1-r.probability);value('seen',1-r.pmf[0]);
  get('.wi-law span').textContent='P(X ≥ 1)';
  get('.wi-fill').style.strokeDasharray=(100*r.probability)+' 100';
  plot(get('.wi-plot'),r.pmf,dist);
  get('.wi-city-bars').innerHTML=m.regions.map(({name},i)=>{
    const p=r.city[i],on=s.users[i]>0;
    return `<div data-city-result="${i}" class="${on?'':'wi-dim'}">
      <span>${name}</span><div><i style="width:${100*p}%"></i></div><b>${on?pct(p):'—'}</b>
     </div>`;
  }).join('');
  // One bucket per ten seconds. The preview is a time series, independent
  // of the visitor's selected playback rate.
  const paths=[];
  for(let i=0;i<duration;i+=10){
    let v=0;
    for(let j=0;j<10;j++)v+=r.history[i+j];
    paths.push('L'+i/10+' '+(38-v*3.3).toFixed(2));
  }
  get('.wi-area').setAttribute('d','M0 38'+paths.join('')+'H600V38Z');
}
