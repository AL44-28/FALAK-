const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=value=>Number(value).toLocaleString('en',{maximumFractionDigits:2});
const values=array=>Array.isArray(array)||ArrayBuffer.isView(array)?Array.from(array):null;

/** Exact sampled candidate-link intervals; adjacent equal states share one rectangle. */
export function renderContinuityTimeline(host,{two,three,dt,start=0,end}={}){
 const rows=[values(two),values(three)];
 if(!host||rows.some(row=>!row)||rows[0].length!==rows[1].length||!Number.isFinite(dt)||dt<=0||!Number.isFinite(start))throw Error('Invalid continuity timeline inputs');
 if(rows.some(row=>row.some(value=>value!==true&&value!==false&&value!==0&&value!==1)))throw Error('Continuity states must be Boolean indicators');
 const samples=rows[0].length,duration=samples*dt,stop=end??start+duration;
 if(!Number.isFinite(stop)||Math.abs(stop-start-duration)>1e-6*Math.max(1,duration))throw Error('Continuity timeline must span the complete sampled window');
 if(!samples){host.innerHTML='<p class="continuity-empty">No samples in this window</p>';return}
 const W=900,H=184,L=140,R=20,T=28,rowHeight=24,axisY=126,width=W-L-R;
 const X=i=>L+i/samples*width,labels=['2 satellites','3 satellites'],colors={available:'#79d9aa',unavailable:'#d87986'};
 let svg=`<svg class="continuity-timeline-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Two versus three satellites: candidate-link eligibility over time"><title>Two versus three satellites: candidate-link eligibility over time</title><desc>Same user and window. Each colored interval represents stored eligibility samples lasting ${escape(number(dt))} seconds, from T+${escape(number(start))} to T+${escape(number(stop))} seconds, excluding the final endpoint. This is candidate availability before allocation and handover.</desc>`;
 for(let tick=0;tick<=6;tick++){
  const x=L+tick/6*width;
  svg+=`<line class="plot-grid" x1="${x}" x2="${x}" y1="${T}" y2="${axisY}"/><line class="plot-axis" x1="${x}" x2="${x}" y1="${axisY}" y2="${axisY+5}"/><text x="${x}" y="${axisY+23}" text-anchor="middle">${escape(number(duration/60*tick/6))}</text>`;
 }
 rows.forEach((row,index)=>{
  const y=35+index*48;
  svg+=`<text class="timeline-row-label" x="${L-16}" y="${y+17}" text-anchor="end">${labels[index]}</text>`;
  for(let first=0;first<samples;){
   const active=!!row[first];let last=first+1;
   while(last<samples&&!!row[last]===active)last++;
   const label=active?'Eligible link':'No eligible link';
   svg+=`<rect class="continuity-interval ${active?'available':'unavailable'}" x="${X(first)}" y="${y}" width="${X(last)-X(first)}" height="${rowHeight}" fill="${active?colors.available:colors.unavailable}" fill-opacity="${active?'.9':'.46'}"><title>${labels[index]} · ${label} · ${escape(number(first*dt/60))}–${escape(number(last*dt/60))} min · ${last-first} samples</title></rect>`;
   first=last;
  }
  svg+=`<rect x="${L}" y="${y}" width="${width}" height="${rowHeight}" fill="none" stroke="#93b0cc44" stroke-width=".7"/>`;
 });
 svg+=`<line class="plot-axis" x1="${L}" x2="${W-R}" y1="${axisY}" y2="${axisY}"/><text class="axis-label" x="${L+width/2}" y="${H-9}" text-anchor="middle">Time since window start (min)</text></svg>`;
 host.innerHTML=`<div class="continuity-timeline-scroll">${svg}</div><div class="continuity-legend" aria-label="Timeline legend"><span><i style="background:${colors.available}"></i>Eligible link</span><span><i style="background:${colors.unavailable}"></i>No eligible link</span></div>`;
}
