const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(v,n=1)=>Number(v).toLocaleString('en',{maximumFractionDigits:n});

export function populationDistribution(meta){
 const total=meta.users.length;
 return meta.regions.map((region,index)=>{const count=meta.users.filter(u=>u.region_index===index).length;return{label:region.name,count,probability:total?count/total:0,color:'#649bd3'}});
}

export function connectionDistribution(snapshot){
 const total=snapshot.users.length;
 return [['Good','Strong','#4bda8d'],['Weak','Weak','#f59e0b'],['Outage','No connection','#ff5b68']].map(([key,label,color])=>{const count=snapshot.users.filter(u=>u.status===key).length;return{label,count,probability:total?count/total:0,color}});
}

/** Categorical probabilities. Values are supplied by the model, never normalized visually. */
export function categoricalPMF(host,entries,{title='Probability mass function',xLabel='Outcome',groups=null}={}){
 const W=660,H=300,L=76,R=22,T=25,B=70,w=W-L-R,h=H-T-B;
 const Y=p=>T+(1-p)*h,slot=w/Math.max(1,entries.length),series=groups||[{name:'',values:entries.map(e=>e.probability)}],bar=Math.min(70,slot*.62/series.length);
 let svg=`<svg class="lecture-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>`;
 for(let i=0;i<=4;i++){const p=i/4,y=Y(p);svg+=`<line class="plot-grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-12}" y="${y+5}" text-anchor="end">${p}</text>`}
 svg+=`<path class="plot-axis" d="M${L} ${T}V${H-B}H${W-R}" fill="none"/>`;
 entries.forEach((entry,i)=>{
  const x=L+(i+.5)*slot;
  svg+=`<text x="${x}" y="${H-B+25}" text-anchor="middle">${esc(entry.label)}</text>`;
  series.forEach((group,j)=>{const p=group.values[i];if(!Number.isFinite(p)||p<0||p>1)return;const cx=x+(j-(series.length-1)/2)*(bar+3),color=group.color||entry.color||'#9aefbd';svg+=`<rect x="${cx-bar/2}" y="${Y(p)}" width="${bar}" height="${p*h}" fill="${color}" fill-opacity=".75"><title>${esc(group.name||entry.label)}: ${number(p*100,4)}%${entry.count!=null&&!groups?' · '+entry.count+' users':''}</title></rect><text x="${cx}" y="${Math.max(T+4,Y(p)-9)}" text-anchor="middle" fill="${color}">${number(p*100,1)}%</text>`});
 });
 svg+=`<text class="axis-label" x="${L+w/2}" y="${H-10}" text-anchor="middle">${esc(xLabel)}</text><text class="axis-label" transform="translate(18 ${T+h/2}) rotate(-90)" text-anchor="middle">P(X = x)</text></svg>`;
 const legend=series.filter(s=>s.name).map(s=>`<span><i style="background:${esc(s.color||'#9aefbd')}"></i>${esc(s.name)}</span>`).join('');
 host.innerHTML=svg+(legend?`<div class="plot-legend">${legend}</div>`:'');
}

/** Selected design coordinates, not a probability distribution of physical motion. */
export function phasePlacement(host,satellites,omm){
 const W=760,H=330,L=86,R=35,T=38,B=64,planes=[...new Set(omm.map(o=>Number(o.RA_OF_ASC_NODE)))].sort((a,b)=>a-b),w=W-L-R,h=H-T-B;
 const X=m=>L+m/360*w,Y=plane=>T+(planes.indexOf(plane)+.5)*h/planes.length;
 let svg=`<svg class="lecture-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Adopted satellite mean anomalies by orbital plane"><title>Adopted satellite mean anomalies by orbital plane</title>`;
 for(const plane of planes){const y=Y(plane);svg+=`<line class="plot-grid" x1="${L}" x2="${W-R}" y1="${y}" y2="${y}"/><text x="${L-12}" y="${y+5}" text-anchor="end">${number(plane)}°</text>`}
 for(const m of [0,90,180,270,360]){const x=X(m);svg+=`<line class="plot-grid" x1="${x}" x2="${x}" y1="${T}" y2="${H-B}"/><text x="${x}" y="${H-B+25}" text-anchor="middle">${m}°</text>`}
 const count={};
 omm.forEach((o,i)=>{const plane=Number(o.RA_OF_ASC_NODE),m=Number(o.MEAN_ANOMALY),x=X(m),y=Y(plane),above=(count[plane]||0)%2===0;count[plane]=(count[plane]||0)+1;const sat=satellites[i],anchor=m<25?'start':m>330?'end':'middle';svg+=`<circle cx="${x}" cy="${y}" r="5" fill="${esc(sat.color)}"><title>${esc(sat.name)} · ${number(m)}° mean anomaly · RAAN ${number(plane)}°</title></circle><text x="${x+(m<25?6:0)}" y="${y+(above?-13:23)}" text-anchor="${anchor}" fill="${esc(sat.color)}">${esc(sat.name)}</text>`});
 svg+=`<path class="plot-axis" d="M${L} ${T}V${H-B}H${W-R}" fill="none"/><text class="axis-label" x="${L+w/2}" y="${H-8}" text-anchor="middle">Mean anomaly at OMM epoch (°)</text><text class="axis-label" transform="translate(18 ${T+h/2}) rotate(-90)" text-anchor="middle">Orbital plane · RAAN</text></svg>`;
 host.innerHTML=svg;
}
