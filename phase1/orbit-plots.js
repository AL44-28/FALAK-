import {orbitPercent as pct} from './experiments.js?v=orbit-3d-1';

const split=r=>r.a+' + '+r.b;
export function orbitInfo(chart){
  const current=chart.comparison.find(r=>r.a===chart.selected);
  const lead=current.a===chart.leader&&chart.evaluated>1;
  const caption=lead
    ?'With 15 satellites fixed, '+split(current)+' led the '+chart.evaluated+' splits with '+pct(current.service)+' outage-free sessions.'
    :split(current)+' kept '+pct(current.service)+' of 100-minute sessions free of outages.';
  return {title:'Uninterrupted service by split',current,caption,percent:pct(current.service)};
}

const round=n=>Math.round(n*100)/100;
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function text(x,y,s,size=23,color='#cee0ef',weight=500,anchor='middle',width=0){
  return '<text x="'+round(x)+'" y="'+round(y)+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'"'+(width?' textLength="'+width+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+escape(s)+'</text>';
}

// Orthographic view down the A+B diagonal. With a+b=15, the entire
// comparison lies on one vertical plane. Depth never changes the scale.
export function orbitSVG(chart,exportFile=false,compact=false,interactive=false){
  const {comparison:rows,leader,selected}=chart,meta=orbitInfo(chart);
  const mobile=compact&&!exportFile, n=15;
  const W=mobile?460:1090, H=mobile?399:472;
  const left=mobile?45:79, right=W-(mobile?12:19);
  const cx=(left+right)/2, dx=(right-left)/(2*n),dy=mobile?3.45:7.7;
  const base=mobile?288:310, rise=mobile?202:245;
  const P=(a,b,z=0)=>[round(cx+(a-b)*dx),round(base+(a+b-n)*dy-z*rise)];
  const coords=pts=>pts.map(p=>p.join(',')).join(' ');
  const line=(a,b,color,width=1,dash='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
  const face=(pts,fill,edge=fill)=>'<polygon points="'+coords(pts)+'" fill="'+fill+'" stroke="'+edge+'" stroke-width=".75" stroke-linejoin="round"/>';
  const mint='#82f1c1',ice='#bfdaff',pale='#d5e6f5';
  const lifted=(x,y,str,degrees,size,color,weight=500,anchor='middle',width=0)=>
    '<g transform="translate('+round(x)+' '+round(y)+') rotate('+round(degrees)+')">'+text(0,0,str,size,color,weight,anchor,width)+'</g>';
  let s=text(4,mobile?17:26,'Outage-free sessions (%)',mobile?15:23,pale,600,'start');
  s+=text(right,mobile?17:26,'A + B = 15',mobile?15:22,ice,600,'end');
  // A square lattice in the orbital plane. Only points with 1 <= A,B <= 14 are sampled.
  s+=face([P(0,0),P(n,0),P(n,n),P(0,n)],'#0e2036','#526b8b');
  for(let k=0;k<=n;k++){
    const color=k===0||k===n?'#6984a4':'#254361';
    s+=line(P(k,0),P(k,n),color)+line(P(0,k),P(n,k),color);
  }
  // This reference plane intersects the centres of all bars at their exact z values.
  for(let tick=0;tick<=100;tick+=10){
    const major=tick%20===0,Y=P(0,n,tick/100)[1];
    s+=line([left,Y],[right,Y],tick===0?'#93adc8':major?'#445f7b':'#233952',major?1.25:.8);
    if(major)s+=text(left-(mobile?5:12),Y+(mobile?5:7),tick+'%',mobile?14:21,pale,500,'end');
  }
  s+=line([left,base-rise],[left,base],'#94aec8',1.35);
  const winner=rows.find(r=>r.a===leader);
  for(const {a,b} of rows){
    const visible=a===leader||a===selected;
    if(!visible&&!interactive)continue;
    const color=a===leader?mint:a===selected?'#f9d492':ice;
    s+='<g data-guide="'+a+'+'+b+'" opacity="'+Number(visible)+'" pointer-events="none">'+
      line(P(a,b),P(a,n),color,1.7,'5 4')+line(P(a,b),P(n,b),color,1.7,'5 4')+'</g>';
  }
  // Floor ticks increase toward the front corner. A and B stay distinct.
  for(const axis of ['A','B']){
    const isA=axis==='A',dir=isA?1:-1;
    const lead=isA?winner.a:winner.b;
    for(let k=1;k<n;k++){
      const active=k===lead,visible=!mobile||active||([1,4,11,14].includes(k)&&Math.abs(k-lead)>1);
      if(!visible)continue;
      const [x,y]=isA?P(k,n):P(n,k);
      s+=line([x,y],[x-dir*2,y+(mobile?3:6)],active?mint:'#718ca6',active?2:1.25);
      s+=text(x-dir*(mobile?3:5),y+(mobile?16:25),k,mobile?13:18,active?mint:'#c4d6e9',active?750:500);
    }
    const [x,y]=isA?P(n/2,n):P(n,n/2);
    s+=lifted(x-dir*(mobile?10:17),y+(mobile?40:61),'Satellites in orbit '+axis,
      dir*Math.atan(dy/dx)*180/Math.PI,mobile?14:21,ice,600);
  }
  // Three visible faces for each column. Heights are probabilities, never normalised to the maximum.
  for(const r of rows){
    const {a,b,service}=r,best=a===leader,chosen=a===selected&&!best;
    const colors=best?['#48d099','#198363','#a1ffda','#74eeba']:
      chosen?['#e3b167','#815b29','#ffe4ad','#f9d492']:['#629ee9','#325f9e','#abd5ff','#80bafa'];
    const R=.37;
    const corners=z=>[P(a-R,b+R,z),P(a-R,b-R,z),P(a+R,b-R,z),P(a+R,b+R,z)];
    const [l,,rt,front]=corners(0),cap=corners(service),[L,,T,F]=cap;
    const [x,y]=P(a,b,service);
    const v=pct(service),ink=best?mint:chosen?'#ffdc9a':'#f0f6ff';
    const detail='Orbit A '+a+' · Orbit B '+b+' · '+v+' outage-free · '+r.success.toLocaleString('en-US')+' / '+r.total.toLocaleString('en-US')+' sessions · '+pct(r.joint)+' minimum regional overlap · C(15, '+a+') = '+r.assignments.toLocaleString('en-US')+' possible assignments';
    s+='<g data-split="'+a+'+'+b+'"><title>'+escape(detail)+'</title>'+
      face([l,front,F,L],colors[0])+face([front,rt,T,F],colors[1])+face(cap,colors[2],colors[3])+
      line(F,front,colors[3],.9);
    s+='<g style="paint-order:stroke;stroke:#061222;stroke-width:'+(mobile?2.5:4)+'px;stroke-linejoin:round">';
    s+=mobile?lifted(x+4.5,y-7,v,-90,best?15:13.5,ink,700,'start'):
      text(x,y-15,v,best?23:18,ink,700,'middle',best?84:59);
    const pair=a+'+'+b;
    s+=mobile?lifted(x+4,base-3,pair,-90,12,'#fff',700,'start',pair.length===4?26:21):
      text(x,base-10,pair,16,'#f7fcff',700);
    s+='</g></g>';
  }
  const alt=meta.title+'. '+meta.caption+' '+rows.map(r=>split(r)+' = '+pct(r.service)).join(', ');
  const header=exportFile?'<rect width="1170" height="598" fill="#081525"/>'+text(585,44,meta.title,31,'#fff',700)+text(585,81,meta.caption,20,pale):'';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(exportFile?'1170 598':W+' '+H)+'" role="img" aria-label="'+escape(alt)+'" class="orbit-service" font-family="Inter, Body, Arial, sans-serif">'+header+
    '<g transform="translate('+(exportFile?'40 108':'0 0')+')">'+s+'</g></svg>';
}
