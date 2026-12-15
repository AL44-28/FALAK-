import {orbitPercent as pct} from './experiments.js?v=split-study-2';

// The slide, experiment, expanded view and export all use the same two plots.
export const orbitMetrics=[
  {id:'visibility',tag:'03A',label:'Joint PMF',title:'Visibility from the Joint PMF',
   formula:'P̂(A = 1 or B = 1) = 1 − P̂(0, 0)',axis:'Lowest user visibility'},
  {id:'service',tag:'03B',label:'Service by split',title:'Uninterrupted Service by Split',
   formula:'P̂(no outage) = uninterrupted / total',axis:'15 satellites · 100 trials'}
];
const split=r=>r.a+' + '+r.b;
export function orbitInfo(chart,id){
  const metric=orbitMetrics.find(m=>m.id===id);
  if(id==='visibility'){
    const current=chart.series.find(r=>r.a+r.b===chart.n);
    const caption=chart.n===15
      ?'At 8 + 7, every user saw at least one satellite for all 100 minutes.'
      :split(current)+' kept at least one satellite in view for '+pct(current.visibility)+' of the least-covered user’s time.';
    return {...metric,current,caption,percent:pct(current.visibility)};
  }
  const current=chart.comparison.find(r=>r.a===chart.selected);
  const lead=current.a===chart.leader&&chart.evaluated>1;
  const caption=lead
    ?split(current)+' led the '+chart.evaluated+' tested splits with '+pct(current.service)+' outage-free sessions.'
    :split(current)+' kept '+pct(current.service)+' of 100-minute sessions free of outages.';
  return {...metric,current,caption,percent:pct(current.service)};
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const round=n=>Math.round(n*10)/10;
const coords=points=>points.map(([x,y])=>round(x)+','+round(y)).join(' ');
const polygon=(points,color,stroke=color)=>'<polygon points="'+coords(points)+'" fill="'+color+'" stroke="'+stroke+'" stroke-width=".85" stroke-linejoin="round"/>';
const grid=(points,edge=false)=>'<polyline points="'+coords(points)+'" fill="none" stroke="'+(edge?'#718da6':'#2d4559')+'" stroke-width="'+(edge?1.35:1)+'"/>';
function text(x,y,s,size=20,color='#cedfe9',weight=500,extra=''){
  return '<text x="'+round(x)+'" y="'+round(y)+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" '+extra+'>'+escape(s)+'</text>';
}
function bar(row,id,base,lid,colors,attrs=''){
  const [l,,r,f]=base,[topL,,topR,front]=lid;
  return '<g data-split="'+split(row).replaceAll(' ','')+'" data-value="'+row[id]+'" '+attrs+'><title>'+
    split(row)+' · '+pct(row[id])+'</title>'+
    polygon([l,f,front,topL],colors[0])+polygon([f,r,topR,front],colors[1])+polygon(lid,colors[2],colors[3])+'</g>';
}

// The original two-axis staircase: 1+1, 2+1, 2+2, …, 8+7. A/B are
// satellite counts on the floor, while the height is the weakest user's P(A or B).
function growthPlot({series,n}){
  const P=(a,b,h=0)=>[45+41*(a-.5)+42*(b-.5),261+11*(a-.5)-12*(b-.5)-155*h];
  const left=P(.5,.5),back=P(.5,7.5),right=P(8.5,7.5),front=P(8.5,.5);
  let svg=polygon([left,back,right,front],'#0b1a28');
  const ticks=[0,.25,.5,.75,.9,1];
  for(const z of ticks){
    const edge=[P(.5,.5,z),P(.5,7.5,z),P(8.5,7.5,z)];
    svg+=z===.9?'<polyline points="'+coords(edge)+'" fill="none" stroke="#e9b96b" stroke-dasharray="6 6" stroke-width="1.25"/>':grid(edge,z===0);
    const [x,y]=edge[2];
    svg+=text(x+11,y+6,(100*z)+'%',17,z===.9?'#ffcf81':'#c5d8e9',500,'text-anchor="start"');
  }
  for(let i=1;i<=8;i++){
    const [x,y]=P(i,.5);
    svg+=grid([P(i,.5),P(i,7.5),P(i,7.5,1)])+text(x,y+21,i,18);
  }
  for(let i=1;i<=7;i++){
    const [x,y]=P(8.5,i);
    svg+=grid([P(8.5,i),P(.5,i),P(.5,i,1)])+text(x+3,y+21,i,18);
  }
  svg+=grid([left,front,right,P(8.5,7.5,1)],true);
  svg+=grid([left,P(.5,.5,1),P(.5,7.5,1),P(8.5,7.5,1)])+grid([back,P(.5,7.5,1)]);
  svg+=text(202,353,'Satellites in orbit A',19,'#dcecf9',500,'transform="rotate(15 202 353)"');
  svg+=text(546,353,'Satellites in orbit B',19,'#dcecf9',500,'transform="rotate(-16 546 353)"');
  svg+=text(758,184,'Lowest user visibility',19,'#dcecf9',500,'transform="rotate(-90 758 184)"');
  for(const row of series){
    const {a,b,visibility}=row,w=.206;
    const face=h=>[P(a-w,b-w,h),P(a-w,b+w,h),P(a+w,b+w,h),P(a+w,b-w,h)];
    const active=a+b===n;
    const ink=['#3ad19c','#208565','#96f5ca',active?'#e0fff5':'#72d7aa'];
    svg+=bar(row,'visibility',face(0),face(visibility),ink,a+b>n?'opacity=".19"':'');
    if(active&&n<15){
      const [x,y]=P(a,b,visibility);
      svg+=text(x,y-17,pct(visibility),21,'#b7ffdd',700,'style="paint-order:stroke;stroke:#081725;stroke-width:5px"');
    }
  }
  return svg;
}

// With 15 satellites fixed, the feasible splits form one diagonal.
function servicePlot({comparison:rows,selected,evaluated}){
  const count=rows.length,cx=407,cy=265,dx=316/count,dy=75/count;
  const P=(a,b,z=0)=>[cx+(a-b)*dx,cy+(a+b-count)*dy-172*z];
  let s='';
  for(const wall of [[0,count],[count,0]]){
    s+=polygon([P(0,0),P(...wall),P(...wall,1),P(0,0,1)],'#0c1d2c','#304558');
  }
  s+=polygon([P(0,0),P(count,0),P(count,count),P(0,count)],'#102535','#466677');
  for(let i=0;i<=count;i++){
    s+=grid([P(0,i,1),P(0,i),P(count,i)],i===0||i===count);
    s+=grid([P(i,0,1),P(i,0),P(i,count)],i===0||i===count);
  }
  for(const t of [0,25,50,75,100]){
    const z=t/100,[x,y]=P(0,count,z);
    s+=grid([[x,y],P(0,0,z),P(count,0,z)],t===0);
    s+=text(x-12,y+7,t+'%',21,'#bdcfdf',500,'text-anchor="end"');
  }
  for(const [i,r] of rows.entries()){
    const a=i+.5,b=count-a,w=.305*Math.min(1,count/4),p=r.service;
    const active=selected===r.a;
    const colors=active?['#269a7e','#166958','#8af2c1','#a2ffd7']:['#3976ad','#23517e','#8ec7ff','#b3dcff'];
    const cap=h=>[P(a-w,b+w,h),P(a-w,b-w,h),P(a+w,b-w,h),P(a+w,b+w,h)];
    const [x,y]=P(a,b,p),ink=active?'#89f3c6':'#f0f7ff';
    const stroke='style="paint-order:stroke;stroke:#0b1a2a;stroke-width:5px;stroke-linejoin:round"';
    s+=bar(r,'service',cap(0),cap(p),colors);
    s+=text(x,y-22,pct(p),24,ink,700,stroke)+text(x,cy+33,split(r),23,ink,700,stroke);
  }
  const shown=count<evaluated?'   ·   '+count+' of '+evaluated+' splits':'';
  s+=text(cx,383,'Satellites in orbit A + orbit B'+shown,22,'#c6d8e8',500);
  return s;
}

export function orbitSVG(chart,id,exportFile=false){
  const meta=orbitInfo(chart,id),growth=id==='visibility';
  const rows=growth?chart.series:chart.comparison;
  const content=growth?growthPlot(chart):servicePlot(chart);
  const alt=meta.title+'. '+meta.caption+' '+rows.map(r=>split(r)+' = '+pct(r[id])).join(', ');
  const header=exportFile?'<rect width="940" height="574" fill="#0b1720"/>'+text(470,48,meta.title,30,'#ffffff',700)+text(470,85,meta.caption,18,'#ffffff')+text(470,542,meta.axis+'   ·   '+meta.formula,18,'#c9e2f6'):'';
  return '<svg class="orbit-3d" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(exportFile?'940 574':'780 400')+'" role="img" aria-label="'+escape(alt)+'" text-anchor="middle" font-family="Inter, Body, Arial, sans-serif">'+header+'<g transform="translate('+(exportFile?'80 105':'0 0')+')">'+content+'</g></svg>';
}
