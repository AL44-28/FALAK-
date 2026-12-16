// Each panel and its detail view share a single series, axis scale and set of units.
const n=(v,digits=2)=>v.toFixed(digits);
const pct=(v,digits=2)=>n(v,digits)+'%';
const int=v=>v.toLocaleString('en-US');
const list=(length,f)=>Array.from({length},(_,i)=>f(i));
const percent=v=>pct(v);
const link=['Uplink','Downlink','Two-way'];
const models=['Original','Enhanced'];
const clock=i=>i*10+'–'+(i+1)*10+' min';
const loads= [0,25,50,75,100];
const from=([a,b],f)=>'from '+f(a)+' to '+f(b);
const short=v=>v>0&&v<0.01?'<0.01':n(v);
const color=['var(--p2-red)','var(--p2-green)'];
const ink=['var(--p2-rose)','var(--p2-green)'];
const gold='#f0c777',muted='#a7becd',white='#ecf4fa';
const precision=(v,d=6)=>v===0?'0':v>=0.000001?String(+v.toFixed(d)):v.toExponential(2);

export function makeCharts(d){
  const {a,b}=d;
  const cityAxis=d.cities.map((_,i)=>i);
  const selectCity=i=>d.cities[i]+' · '+d.loads[i]+' req/s';
  const fade=coeff=>'k = '+n(coeff.shape)+', λ = '+n(coeff.scale);
  const below=d.below(6);
  return [
    {title:'Binomial',caption:'Two-way packet success rose '+from(d.rates[2],percent)+'.',
      x:link,y:'Success rate (%)',ticks:loads,top:100,values:d.rates,bars:true,
      labels:percent,format:(v,i,j)=>pct(v,4)+' · '+int([a,b][j].delivered[i]),
      start:2,formula:'p = successes / attempts',
      method:int(d.samples)+' attempts per direction. A two-way exchange needs both packets in the same second. These are measured rates for the binomial model.'},
    {title:'Geometric',caption:'Expected attempts per exchange fell '+from(d.attempts[2],v=>n(v))+'.',
      x:link,y:'Expected attempts',ticks:[0,2,4,6,8],top:8,values:d.attempts,bars:true,
      labels:v=>n(v),format:v=>n(v,5),start:2,formula:'E[X] = 1 / p',
      method:'The geometric model assumes independent attempts with a constant success probability. It uses the measured rate for each link.'},
    {title:'Poisson',caption:'Mean outages per user fell '+from([a.lambda,b.lambda],v=>n(v))+'.',
      x:'Outages per user',y:'Probability',ticks:[0,.25,.5,.75,1],top:1,xt:[0,5,10,15,20],domain:[-.5,22.5],
      values:d.poisson,points:d.empirical,tag:'Dots = data  /  Dashes = model',
      select:i=>i+(i===1?' outage':' outages'),format:(v,i,j)=>pct(d.empirical[i][j]*100,0)+' / '+(v>0&&v*100<.005?'<0.01%':pct(v*100)),start:0,
      formula:'P(X = k) = e⁻λ λᵏ / k!',
      method:'Observed / modeled probability per user in 100 minutes. Each offline period counts once, including an outage at the start. Fitted means are '+n(a.lambda)+' and '+n(b.lambda)+'.'},
    {title:'Exponential',caption:'Original averaged '+n(a.interval,1)+' s between outage starts.',
      x:'Time between outages (s)',y:'Density (1/s)',ticks:[0,.001,.002,.003],top:.003,xt:[0,800,1600,2400,3200],
      xAt:i=>10*i,values:d.exponential,hist:d.density,bin:d.bin,tag:'Bars = observed intervals',
      select:i=>int(10*i)+' s',format:v=>precision(v,8)+' /s',start:38,formula:'f(t) = exp(−t / μ) / μ',
      method:'Original had '+int(a.intervals.length)+' within-user intervals. Enhanced had '+b.outageCount+' outages on separate users. Its modeled mean of '+int(b.interval)+' s uses total exposure divided by outages.'},
    {title:'Wide-sense stationarity (WSS)',caption:'Enhanced averaged nearly 100 users online in each 10-minute window.',
      x:'Window end (min)',y:'Mean users online',ticks:loads,top:100,xAt:i=>10*(i+1),xt:list(10,i=>10*(i+1)),
      values:d.means,band:d.deviations,markers:true,tag:'Shading · ±1 SD',
      select:clock,format:(v,i,j)=>n(v,3)+' ± '+n(d.deviations[i][j],3),start:5,formula:'Mean ± standard deviation',
      method:'Each point summarizes 600 one-second counts. Stable window means and spreads support a stationarity check. They cannot establish WSS on their own.'},
    {title:'Autocorrelation',caption:'At 300 s, Original fell to '+n(a.acf.at(-1))+' while Enhanced stayed near '+n(b.acf.at(-1))+'.',
      x:'Lag (s)',y:'R(τ) / R(0)',ticks:[.6,.7,.8,.9,1],base:.55,top:1,xt:[0,50,100,150,200,250,300],
      values:d.acf,select:i=>i+' s lag',format:v=>n(v,6),start:300,formula:'R(τ) = mean of X(t) × X(t + τ)',
      method:'X is the number of successful two-way exchanges each second. The uncentered product uses all available pairs at each lag and is divided by the zero-lag value.'},
    {title:'Regenerative availability',caption:'Mean uptime rose from '+pct(d.uptime[0])+' to '+pct(d.uptime[1],4)+'.',
      x:models,y:'User time (%)',ticks:loads,top:100,stack:true,values:[d.uptime,d.uptime.map(v=>100-v)],
      select:i=>i?'Downtime':'Uptime',format:(v,i,j)=>pct(v,4)+' · '+int([a,b][j][i?'down':'up'])+' s',
      start:0,formula:'A = E[U] / (E[U] + E[D])',
      method:'Uptime and downtime are averaged per user over this replay. A user needs an eligible link and a successful exchange in the last 10 seconds on the current assignment.'},
    {title:'System stability',caption:'At 100 requests/s, only Enhanced has ρ < 1 in the M/M/c model.',
      x:'Arrival rate λ (requests/s)',tag:'M/M/10   vs   M/M/15',y:'Traffic intensity ρ',ticks:[0,.5,1,1.5,2],top:2,xt:loads,
      values:list(101,d.traffic),ref:1,refLabel:'ρ = 1',select:i=>i+' requests/s',start:100,
      format:v=>n(v,3)+(v<1?' · Stable':v===1?' · At limit':' · Unstable'),formula:'ρ = λ / (cμ)  ·  Stable when ρ < 1',
      method:'The M/M/c model assumes '+d.capacity[0]+' requests/s for 10 satellites at 5 each and '+d.capacity[1]+' requests/s for 15 at 25 each. Each user generates one request per second.'},
    {title:'Little’s law by city',caption:'Using one wait estimate per design, Enhanced stays below 0.01 users per city.',
      x:'Arrival rate (requests/s)',cities:d.cities,loads:d.loads,xt:cityAxis,y:'Estimated backlog',ticks:[0,5,10,15,20,25],top:26,
      values:d.cityBacklog,labels:short,markers:true,select:selectCity,format:v=>precision(v,7),
      start:4,formula:'L = λW',
      method:'Each user contributes 1 request/s. We estimate W for all cities from the mean number of unserved users divided by 100 requests/s. This estimate describes only the 100-minute replay.'},
    {title:'Users without service over time',caption:'Average unserved users fell from '+n(a.unserved)+' to below 0.01.',
      x:'Elapsed time (min)',y:'Unserved users',ticks:loads,top:100,xt:list(11,i=>10*i),xAt:i=>i+.5,domain:[0,100],
      values:d.backlog,area:true,ref:a.unserved,refLabel:'Original mean '+n(a.unserved),
      select:i=>i+'–'+(i+1)+' min',format:v=>n(v,4),start:0,formula:'Unserved = 100 − online users',
      method:'Each point averages 60 one-second samples. The count covers users without service, averaged over each minute.'},
    {title:'Signal-to-noise ratio by city',caption:'The enhanced mean exceeded 13 dB in every city.',
      x:'City',tag:'Means   '+n(a.snrMean)+'  /  '+n(b.snrMean)+' dB',cities:d.cities,xt:cityAxis,y:'Mean downlink SNR (dB)',ticks:[0,3,6,9,12,15],top:16,
      values:d.snr,markers:true,labels:v=>n(v),ref:3,refLabel:'3 dB RF threshold',
      select:i=>d.cities[i],format:(v,i,j)=>n(v)+' dB · '+int([a,b][j].downlink[d.cities[i]].n)+' samples',start:0,
      formula:'Mean SNR = sum of SNR in dB / samples',
      method:'Assigned links only. Original samples every 10 s and Enhanced every 1 s. Pooled means are '+n(a.snrMean)+' and '+n(b.snrMean)+' dB. The RF eligibility threshold is 3 dB.'},
    {title:'Weibull fading model',caption:'Modeled P(SNR < 6 dB) fell '+from(below,v=>pct(v,1))+'.',
      x:'Linear SNR',y:'Probability density',ticks:[0,.05,.1,.15,.2],top:.2,xt:[0,10,20,30,40,50,60],xAt:i=>i/10,
      values:d.fading,area:true,limit:true,select:i=>'SNR < '+n(i/10,1)+' dB',start:60,max:175,
      format:v=>pct(v,3),read:i=>d.below(i/10),formula:'P(X ≤ x) = 1 − exp(−(x / λ)ᵏ)',
      method:'Weibull fits on linear SNR. Original '+fade(a.weibull)+'. Enhanced '+fade(b.weibull)+'. The shaded area gives the modeled probability below the selected level. The RF check stays at 3 dB.'}
  ].map((p,i)=>({...p,id:i+1,num:String(i+1).padStart(2,'0')}));
}

const fmt=x=>+x.toFixed(2);
const clean=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const line=(x,y,x1,y1,c,extra='')=>'<path d="M'+fmt(x)+' '+fmt(y)+'L'+fmt(x1)+' '+fmt(y1)+'" stroke="'+c+'" '+extra+'/>';
const rect=(x,y,w,h,c,extra='')=>'<rect x="'+fmt(x)+'" y="'+fmt(y)+'" width="'+fmt(w)+'" height="'+fmt(h)+'" fill="'+c+'" '+extra+'/>';
const text=(x,y,v,c=muted,anchor='middle',size=12,bold=false)=>
  '<text x="'+fmt(x)+'" y="'+fmt(y)+'" text-anchor="'+anchor+'" fill="'+c+'" font-size="'+size+'"'+(bold?' font-weight="600"':'')+'>'+clean(v)+'</text>';
const path=points=>points.map(([x,y],i)=>(i?'L':'M')+fmt(x)+' '+fmt(y)).join('');
const dot=(x,y,j,r=3.5)=>j?rect(x-r,y-r,r*2,r*2,ink[j],'rx="0.8"'):
  '<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+r+'" fill="'+ink[j]+'"/>';
const dash='stroke-dasharray="5 4" stroke-width="1.4"';
const xOf=(p,i)=>p.xAt?p.xAt(i):i;
const xLabel=(p,i)=>p.select?p.select(i):p.x[i];

export function drawPlot(box,p,focus=null){
  const w=box.clientWidth,h=box.clientHeight;
  if(!w||!h)return;
  const detail=focus!==null,small=w<435,tiny=w<330;
  const size=tiny?10:small?11:detail?13:12;
  const rows=p.values,len=rows.length;
  const discrete=p.bars||p.stack;
  const [min,max]=p.domain||(discrete?[-.5,len-.5]:[xOf(p,0),xOf(p,len-1)]);
  const left=p.hist?size*3.5+5:p.cities?(tiny?29:38):size*2.45+5;
  const right=w-(p.cities?(tiny?19:31):p.id===8?(small?33:40):discrete?4:small?15:21);
  const top=size+(p.labels?28:18);
  const bottom=h-(discrete?size+12:p.loads?(small?2*size+16:3*size+21):p.cities?size+13:2*size+19);
  const base=p.base||0,span=right-left;
  const x=v=>left+(v-min)/(max-min)*span;
  const y=v=>bottom-(v-base)/(p.top-base)*(bottom-top);
  const center=(left+right)/2;
  const s=[text(2,size,p.y,muted,'start',size)];
  if(p.tag)s.push(text(w-2,size,p.tag,muted,'end',size-1));
  const ticks=bottom-top<116&&p.ticks.length===6?[p.ticks[0],p.ticks[2],p.ticks[4]]:p.ticks;
  for(const v of ticks){
    s.push(line(left,y(v),right,y(v),v===0?'#395060':'#243744'));
    s.push(text(left-(p.cities?10:7),y(v)+size*.3,v,muted,'end',size));
  }
  let xt=discrete?list(len,i=>i):p.xt;
  if(small&&xt.length>7)xt=xt.filter((v,i)=>(xt.length-1-i)%2===0);
  for(const v of xt){
    let label=discrete?p.x[v]:v;
    if(p.cities)label=p.cities[v];
    if(!discrete&&!p.cities)s.push(line(x(v),top,x(v),bottom,'#20343f','opacity=".55"'));
    s.push(text(x(v),bottom+size+8,label,muted,'middle',size));
    if(p.loads)s.push(text(x(v),bottom+2*size+11,p.loads[v]+(small?' /s':''),muted,'middle',size-1));
  }
  if(!discrete&&(!p.cities||(p.loads&&!small)))s.push(text(center,h-2,p.x,muted,'middle',size));
  if(p.bars){
    const bw=Math.min(74,span/len*.385),gap=Math.max(3,bw*.09);
    rows.forEach((row,i)=>row.forEach((v,j)=>{
      const cx=x(i)+(j-.5)*(bw+gap),yy=y(v);
      s.push(rect(cx-bw/2,yy,bw,bottom-yy,color[j],'rx="3"'));
      const label=tiny?p.labels(v).replace('%',''):p.labels(v);
      s.push(text(cx,yy-6,label,ink[j],'middle',tiny?9:size,true));
    }));
  }else if(p.stack){
    const bw=Math.min(span*.31,150);
    s.push('<defs><pattern id="p2-off-'+Number(detail)+'" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 7L7 0" stroke="#bbcedd" opacity=".32"/></pattern></defs>');
    rows[0].forEach((v,j)=>{
      const xx=x(j)-bw/2;
      s.push(rect(xx,y(v),bw,bottom-y(v),color[j],'opacity=".29"'));
      s.push(rect(xx,top,bw,y(v)-top,'url(#p2-off-'+Number(detail)+')'));
      s.push(line(xx,y(v),xx+bw,y(v),ink[j],'stroke-width="3"'));
      const cy=(bottom+y(v))/2;
      s.push(text(x(j),cy+size*.35,pct(v,j?4:2),ink[j],'middle',Math.min(size+3,bw/5.2),true));
      if(y(v)-top>48){
        s.push(text(x(j),(top+y(v))/2-2,pct(rows[1][j]),white,'middle',size+1,true));
        s.push(text(x(j),(top+y(v))/2+size+3,'Downtime',white,'middle',size));
      }
    });
    s.push(text(w-2,size,'Solid · uptime',muted,'end',size-1));
  }else{
    if(p.band){
      const bound=sign=>rows.map(([v],i)=>[x(xOf(p,i)),y(Math.max(0,v+sign*p.band[i][0]))]);
      s.push('<path d="'+path([...bound(1),...bound(-1).reverse()])+'Z" fill="'+color[0]+'" opacity=".2"/>');
    }
    if(p.hist)for(const [v,a] of p.hist){
      s.push(rect(x(v),y(a),Math.max(.2,x(v+p.bin)-x(v)-.7),bottom-y(a),color[0],'opacity=".31"'));
    }
    if(p.id===8)s.push(rect(left,top,span,y(1)-top,color[0],'opacity=".07"'));
    const threshold=p.limit?10**((focus??p.start)/100):null;
    for(let j=0;j<2;j++){
      const pts=rows.map((r,i)=>[x(xOf(p,i)),y(r[j])]);
      if(p.id===10){pts.unshift([left,pts[0][1]]);pts.push([right,pts.at(-1)[1]])}
      if(p.area){
        const fill=p.limit?pts.filter(([xx])=>xx<=x(threshold)):pts;
        s.push('<path d="'+path([[left,bottom],...fill,[fill.at(-1)[0],bottom]])+'Z" fill="'+color[j]+'" opacity="'+(p.limit?'.32':'.14')+'"/>');
      }
      s.push('<path d="'+path(pts)+'" stroke="'+color[j]+'" fill="none" stroke-width="'+(detail?2.7:2.3)+'" stroke-linecap="round" stroke-linejoin="round" '+(p.points?'stroke-dasharray="5 4"':'')+'/>');
      if(p.points)p.points.forEach((r,i)=>{
        if(!r[j])return;
        s.push(line(x(i),bottom,x(i),y(r[j]),ink[j],'opacity=".62" stroke-width="1.6"'),dot(x(i),y(r[j]),j,3));
      });
      if(p.markers||[6,8].includes(p.id))pts.forEach(([xx,yy],i)=>{
        if(!p.markers&&i!==len-1)return;
        s.push(dot(xx,yy,j,small?2.6:3.3));
        if(p.id===8)s.push(text(xx+6,yy+size/3,n(rows[i][j]),ink[j],'start',size,true));
        if(p.labels&&(!j||p.id!==9||i===len-1)){
          const shift=i===0?size*1.1:0;
          s.push(text(xx+shift,yy-9,p.labels(rows[i][j]),ink[j],'middle',size,true));
        }
      });
    }
    if(p.ref!=null){
      const yy=y(p.ref);
      s.push(line(left,yy,right,yy,gold,dash));
      const labelY=p.id===11?yy+size+4:yy-6;
      s.push(text(p.id===10?w-2:right-3,p.id===10?size:labelY,p.refLabel,gold,'end',size-1,true));
    }
    if(p.limit){
      const xx=x(threshold);
      s.push(line(xx,top,xx,bottom,gold,dash),text(w-2,size,n((focus??p.start)/10,1)+' dB = '+n(threshold)+' linear',gold,'end',size-1,true));
    }
    if(detail&&!p.limit){
      const xx=x(xOf(p,focus));
      s.push(line(xx,top,xx,bottom,white,'opacity=".62" stroke-dasharray="3 3"'));
      for(let j=0;j<2;j++)s.push(dot(xx,y(rows[focus][j]),j,4.5));
    }
  }
  if(detail&&p.bars)s.push(line(x(focus)-span/len*.37,h-1,x(focus)+span/len*.37,h-1,'var(--mint)','stroke-width="2"'));
  box.innerHTML='<svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 '+w+' '+h+'">'+s.join('')+'</svg>';
  if(detail&&!p.stack)box.pick=px=>{
    const value=(px-left)/span*(max-min)+min;
    return Math.max(0,Math.min(p.max??len-1,Math.round(p.limit?100*Math.log10(Math.max(1,value)):(value-xOf(p,0))/(xOf(p,1)-xOf(p,0)))));
  };
}

export function inspection(p,i){
  const values=p.read?p.read(i):p.values[i];
  return {label:xLabel(p,i),readings:values.map((v,j)=>p.format(v,i,j))};
}
export function plotTable(p){
  let headings=[p.cities?'City':p.stack?'Share (%)':p.bars?'Link':p.x,...models];
  let rows=p.values.map((r,i)=>[p.cities?p.cities[i]:p.stack||p.bars?xLabel(p,i):xOf(p,i),...r]);
  if(p.bars)headings=[headings[0],...models.map(m=>m+(p.id===1?' (%)':' attempts'))];
  if(p.id===11)headings=['City',...models.map(m=>m+' (dB)')];
  if(p.loads){headings.splice(1,0,'Requests/s');rows.forEach((r,i)=>r.splice(1,0,p.loads[i]))}
  if(p.points||p.band){
    const extra=p.points||p.band;
    headings=[headings[0],...models.map(m=>m+(p.points?' model':' mean')),...models.map(m=>m+(p.points?' observed':' SD'))];
    rows=rows.map((r,i)=>r.concat(extra[i]));
  }
  if(p.hist){
    headings.push('Original observed density');
    rows.forEach(r=>r.push(p.hist.find(([v])=>r[0]>=v&&r[0]<v+p.bin)?.[1]??''));
  }
  if(p.limit){
    headings=[p.x,...models.map(m=>m+' PDF'),...models.map(m=>m+' P(X ≤ x) (%)')];
    rows=rows.map(r=>r.concat(r[0]===0?[0,0]:p.read(100*Math.log10(r[0]))));
  }
  return [headings,...rows.map(r=>r.map(v=>typeof v==='number'?precision(v,8):v))];
}
