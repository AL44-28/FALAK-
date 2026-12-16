import {orbitPercent as pct} from './experiments.js?v=orbit-allocation-1';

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
function text(x,y,s,size=23,color='#cee0ef',weight=500,anchor='middle'){
  return '<text x="'+round(x)+'" y="'+round(y)+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+escape(s)+'</text>';
}

// Use one linear scale and one baseline for every selection, including exports.
export function orbitSVG(chart,exportFile=false){
  const {comparison:rows,selected,evaluated}=chart,meta=orbitInfo(chart);
  const left=93,right=830,top=69,bottom=310,height=bottom-top;
  const step=(right-left)/rows.length,width=Math.min(86,step*.58);
  const y=p=>round(bottom-p*height);
  const line=(path,color,thickness=1)=>'<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+thickness+'"/>';
  let s=text(5,25,'Outage-free sessions (%)',23,'#e1effd',600,'start');
  if(rows.length<evaluated)s+=text(right,25,rows.length+' of '+evaluated+' splits shown',21,'#b5cadd',500,'end');
  for(let tick=0;tick<=100;tick+=10){
    const Y=y(tick/100),major=tick%20===0;
    s+=line('M'+left+' '+Y+'H'+right,major?'#40566e':'#23364b',major?1.3:1);
    if(major)s+=text(left-13,Y+9,tick+'%',26,'#d2e2f1',550,'end');
  }
  s+=line('M'+left+' '+top+'V'+bottom+'H'+right,'#91a9c1',1.8);
  for(const [i,r] of rows.entries()){
    const x=left+(i+.5)*step,Y=y(r.service),active=selected===r.a;
    const ink=active?'#8cf5c7':'#f1f7ff',fill=active?'#6ddcb1':'#79b4f4';
    const value=pct(r.service),label=split(r);
    s+='<g data-split="'+r.a+'+'+r.b+'" data-value="'+r.service+'"><title>'+label+' · '+value+'</title>'+
      '<rect x="'+round(x-width/2)+'" y="'+Y+'" width="'+round(width)+'" height="'+round(bottom-Y)+'" rx="5" fill="'+fill+'"/>'+
      text(x,Y-10,value,27,ink,700)+text(x,bottom+33,label,26,ink,active?700:550)+'</g>';
  }
  s+=text((left+right)/2,382,'Satellites in orbit A + orbit B',23,'#c9dbee',550);
  const alt=meta.title+'. '+meta.caption+' '+rows.map(r=>split(r)+' = '+pct(r.service)).join(', ');
  const header=exportFile?'<rect width="920" height="524" fill="#0b1720"/>'+text(460,45,meta.title,31,'#fff',700)+text(460,80,meta.caption,19,'#d4e4f4'):'';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(exportFile?'920 524':'840 394')+'" role="img" aria-label="'+escape(alt)+'" class="orbit-service" font-family="Inter, Body, Arial, sans-serif">'+header+
    '<g transform="translate('+(exportFile?'40 111':'0 0')+')">'+s+'</g></svg>';
}
