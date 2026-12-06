const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=v=>Math.abs(v)>=1000?Number(v.toPrecision(3)).toLocaleString('en'):Number(v.toPrecision(3)).toString();
let serial=0;
/** Native, editable SVG charts. Data remains available in the adjacent export. */
export function chart(host,{series=[],xLabel='',yLabel='',xRange,yRange,xTicks,height=260,width=660,reference,empty='No samples in this window',title=''}){
 const W=width,H=height,L=110,R=18,T=20,B=52,w=W-L-R,h=H-T-B;
 const xs=series.flatMap(s=>s.x.filter(Number.isFinite)),ys=series.flatMap(s=>s.y.filter(Number.isFinite));
 let [xmin,xmax]=xRange||[Math.min(...xs),Math.max(...xs)];let[ymin,ymax]=yRange||[Math.min(0,...ys),Math.max(...ys)];
 if(!Number.isFinite(xmin)){xmin=0;xmax=1}if(!Number.isFinite(ymax)){ymin=0;ymax=1}if(xmax===xmin){xmin-=.5;xmax+=.5}if(ymax===ymin)ymax=ymin+1;
 if(!yRange)ymax+=(ymax-ymin)*.08;
 const X=v=>L+(v-xmin)/(xmax-xmin)*w,Y=v=>T+(ymax-v)/(ymax-ymin)*h,id='plotclip'+(++serial);
 const line=(x1,y1,x2,y2,attr='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attr}/>`;
 let out=`<svg class="lecture-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title||yLabel+' versus '+xLabel)}"><title>${esc(title||yLabel+' versus '+xLabel)}</title><defs><clipPath id="${id}"><rect x="${L}" y="${T}" width="${w}" height="${h}"/></clipPath></defs>`;
 for(let i=0;i<=4;i++){const y=ymin+(ymax-ymin)*i/4,py=Y(y);out+=line(L,py,W-R,py,'class="plot-grid"')+`<text x="${L-10}" y="${py+5}" text-anchor="end">${label(y)}</text>`}
 for(const x of (xTicks||Array.from({length:5},(_,i)=>xmin+(xmax-xmin)*i/4))){const px=X(x);out+=line(px,H-B,px,H-B+5,'class="plot-axis"')+`<text x="${px}" y="${H-B+23}" text-anchor="middle">${label(x)}</text>`}
 out+=line(L,T,L,H-B,'class="plot-axis"')+line(L,H-B,W-R,H-B,'class="plot-axis"');
 out+=`<text class="axis-label" x="${L+w/2}" y="${H-7}" text-anchor="middle">${esc(xLabel)}</text><text class="axis-label" transform="translate(17 ${T+h/2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text><g clip-path="url(#${id})">`;
 if(reference){const attr='stroke="#e8ca65" stroke-width="1.3" stroke-dasharray="5 5"';if(reference.axis==='x'){const x=X(reference.value);out+=line(x,T,x,H-B,attr)+`<text x="${x+6}" y="${T+15}" fill="#e8ca65">${esc(reference.label)}</text>`}else{const y=Y(reference.value);out+=line(L,y,W-R,y,attr)+`<text x="${W-R-3}" y="${y-6}" text-anchor="end" fill="#e8ca65">${esc(reference.label)}</text>`}}
 for(const s of series){const color=s.color||'#9aefbd',mode=s.mode||'line';let path='',connected=false,lastY;
  s.x.forEach((v,i)=>{const y=s.y[i];if(!Number.isFinite(v)||!Number.isFinite(y)){connected=false;return}const px=X(v),py=Y(y);
   if(mode==='bar'){const width=s.width?Math.abs(X(v+s.width)-px):w/Math.max(s.x.length*1.8,8);out+=`<rect x="${px-width/2}" y="${Math.min(py,Y(0))}" width="${width*.94}" height="${Math.abs(Y(0)-py)}" fill="${color}" fill-opacity=".65"><title>${esc(s.name||'')} ${label(v)}: ${label(y)}</title></rect>`}
   else if(mode==='stem'){out+=line(px,Y(0),px,py,`stroke="${color}" stroke-width="2.4"`)+`<circle cx="${px}" cy="${py}" r="4" fill="${color}"><title>${label(v)}: ${label(y)}</title></circle>`}
   else {path+=!connected?`M${px},${py}`:mode==='step'?`L${px},${lastY}L${px},${py}`:`L${px},${py}`;connected=true;lastY=py}
  });
  if(path)out+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="2.3" ${s.dash?'stroke-dasharray="5 4"':''} stroke-linejoin="round"/>`;
 }
 out+='</g>';if(!ys.length)out+=`<text x="${L+w/2}" y="${T+h/2}" text-anchor="middle" class="plot-empty">${esc(empty)}</text>`;out+='</svg>';
 const legend=series.filter(s=>s.name).map(s=>`<span><i style="background:${s.color||'#9aefbd'}"></i>${esc(s.name)}</span>`).join('');
 host.innerHTML=out+(legend?`<div class="plot-legend">${legend}</div>`:'');
}
export function saveText(name,text,type='application/json'){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
