import {orbitPercent as pct} from './experiments.js?v=joint-3d-1';
// The deck and the experiment share the same orthographic projection and copy.
export const orbitMetrics=[
  {id:'coverage',tag:'03A',title:'Coverage Probability',formula:'P̂(A = 1 or B = 1) = 1 − P̂(0, 0)'},
  {id:'joint',tag:'03B',title:'Joint Visibility Probability',formula:'P̂(A = 1, B = 1)'}
];

const split=row=>row.a+' + '+row.b;
export function orbitInfo(chart,id){
  const metric=orbitMetrics.find(item=>item.id===id);
  const rows=chart.comparison, current=rows.find(r=>r.a===chart.selected);
  const best=rows.reduce((a,b)=>a.joint>=b.joint?a:b);
  let caption;
  if(id==='coverage'){
    caption=rows.every(r=>r.coverage===1)
      ? (rows.length===5?'All five splits kept':'Every split shown kept')+' at least one orbit in view for every user over 100 minutes.'
      : 'With '+split(current)+', at least one orbit was visible in '+pct(current.coverage)+' of checks in the weakest city.';
  }else{
    caption=split(current)+(current===best&&rows.length>1?' led with ':' gave ')+pct(current.joint)+' simultaneous visibility in its weakest city, '+current.city+'.';
  }
  return {...metric,caption,percent:pct(current[id]),current};
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const round=n=>Math.round(n*10)/10;
const coords=points=>points.map(([x,y])=>round(x)+','+round(y)).join(' ');
const polygon=(points,color,stroke=color)=>'<polygon points="'+coords(points)+'" fill="'+color+'" stroke="'+stroke+'" stroke-width=".9" stroke-linejoin="round"/>';
const grid=(points,edge=false)=>'<polyline points="'+coords(points)+'" fill="none" stroke="'+(edge?'#628395':'#355267')+'" stroke-width="'+(edge?'1.5':'1')+'" opacity="'+(edge?'.94':'.78')+'"/>';
function text(x,y,s,size=20,color='#cedfe9',weight=500,extra=''){
  return '<text x="'+round(x)+'" y="'+round(y)+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" '+extra+'>'+escape(s)+'</text>';
}

// The two horizontal axes are the satellite counts in A and B. Their sum is
// fixed, so all columns sit on one diagonal. Z starts at zero in both views.
export function orbitSVG(chart,id,exportFile=false){
  const rows=chart.comparison,meta=orbitInfo(chart,id),count=rows.length;
  const ticks=[0,25,50,75,100];
  const scale=ticks.at(-1)/100, cx=407,cy=265,dx=316/count,dy=75/count;
  const project=(a,b,z=0)=>[cx+(a-b)*dx,cy+(a+b-count)*dy-172*z/scale];
  let s='';
  for(const wall of [[0,count],[count,0]]){
    s+=polygon([project(0,0),project(...wall),project(...wall,scale),project(0,0,scale)],'#0c1d2c','#304558');
  }
  s+=polygon([project(0,0),project(count,0),project(count,count),project(0,count)],'#102535','#466677');
  for(let i=0;i<=count;i++){
    s+=grid([project(0,i,scale),project(0,i),project(count,i)],i===0||i===count);
    s+=grid([project(i,0,scale),project(i,0),project(i,count)],i===0||i===count);
  }
  for(const t of ticks){
    const z=t/100,[x,y]=project(0,count,z);
    s+=grid([[x,y],project(0,0,z),project(count,0,z)],t===0);
    s+=text(x-12,y+7,t+'%',21,'#bdcfdf',500,'text-anchor="end"');
  }
  for(const [i,r] of rows.entries()){
    const a=i+.5,b=count-a,p=r[id],w=.305*Math.min(1,count/4);
    const selected=chart.selected===r.a;
    const [left,right,top,rim]=selected?['#269a7e','#166958','#8af2c1','#a2ffd7']:['#3976ad','#23517e','#8ec7ff','#b3dcff'];
    const corner=(u,v,h)=>project(a+u*w,b+v*w,h);
    const cap=h=>[corner(-1,1,h),corner(-1,-1,h),corner(1,-1,h),corner(1,1,h)];
    const [l,,rightBase,f]=cap(0),lid=cap(p);
    const [x,y]=project(a,b,p);
    s+='<g data-split="'+r.a+'+'+r.b+'" data-value="'+p+'"><title>'+split(r)+' · '+pct(p)+(id==='joint'?' · '+escape(r.city):'')+'</title>';
    if(p>0){
      s+=polygon([l,f,lid[3],lid[0]],left);
      s+=polygon([f,rightBase,lid[2],lid[3]],right);
      s+=polygon(lid,top,rim);
    }
    const ink=selected?'#89f3c6':'#f0f7ff';
    s+=text(x,y-22,pct(p),24,ink,700,'style="paint-order:stroke;stroke:#0b1a2a;stroke-width:5px;stroke-linejoin:round"');
    s+=text(x,cy+33,split(r),23,ink,700,'style="paint-order:stroke;stroke:#0d2132;stroke-width:6px;stroke-linejoin:round"')+'</g>';
  }
  s+=text(cx,383,'Satellites in orbit A + orbit B',22,'#c6d8e8',500);
  const alt=meta.title+'. '+meta.caption+' '+rows.map(r=>split(r)+' = '+pct(r[id])).join(', ');
  const header=exportFile?'<rect width="940" height="574" fill="#0b1720"/>'+text(470,48,meta.title,30,'#ffffff',700)+text(470,85,meta.caption,18,'#ffffff')+text(470,542,'Lowest city probability   ·   '+meta.formula,18,'#c9e2f6'):'';
  return '<svg class="orbit-3d" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(exportFile?'940 574':'780 400')+'" role="img" aria-label="'+escape(alt)+'" text-anchor="middle" font-family="Inter, Body, Arial, sans-serif">'+header+'<g transform="translate('+(exportFile?'80 105':'0 0')+')">'+s+'</g></svg>';
}
