const $=id=>document.getElementById(id);
const colours=['#8ec5ff','#ffb68a','#bfb0ff','#ec92a7','#56d2f0','#ffcf67','#a8d882','#eba7ed','#a6adaf','#61d59e','#f19564','#55a7fa','#dada7b','#c792e0','#53d1c5'];
const ns='http://www.w3.org/2000/svg';
function svg(type,props,text){
  const el=document.createElementNS(ns,type);
  for(const [key,value] of Object.entries(props))el.setAttribute(key,value);
  if(text!==undefined)el.textContent=text;return el;
}
const pct=v=>v.toFixed(2)+'%';
function clock(epoch,t,precise=false){
  if(t==null)return '';
  return new Date(Date.parse(epoch)+Math.round((t+10800)*1000)).toISOString().slice(11,precise?23:19);
}
function table(target,head,rows){
  target.replaceChildren();
  const header=target.createTHead().insertRow();
  for(const title of head){const th=document.createElement('th');th.textContent=title;header.append(th)}
  const body=target.createTBody();
  for(const data of rows){const row=body.insertRow();for(const v of data)row.insertCell().textContent=v}
}
async function main(){
  const read=async path=>{const res=await fetch('data/enhancement/'+path+'?v=tv1');if(!res.ok)throw Error('Unable to load '+path);return res.json()};
  const [m,c,results,previous]=await Promise.all(['beam-schedule.json','timing-passes.json','timing-comparison.json','timing-before.json'].map(read));
  if(m.id!==c.design||m.id!==results.design)throw Error('Pass data versions differ. Reload the page.');
  const names=m.satellites.map(s=>s.name);
  for(let i=0;i<8;i++){
    const a=i*10800;$('window').add(new Option(clock(m.epoch,a).slice(0,5)+' – '+clock(m.epoch,a+10800).slice(0,5)+' KSA',i));
  }
  const requestedWindow=new URLSearchParams(location.search).get('window');
  $('window').value=requestedWindow==='day'?'-1':requestedWindow==='handover'?'-2':'0';
  m.satellites.forEach((s,i)=>{
    $('sat').add(new Option(s.name,i));const item=document.createElement('span'),line=document.createElement('i');
    line.style.background=colours[i];item.append(line,s.name);$('key').append(item);
  });
  const outageRows=m.regions.map(({name})=>{
    const row=results.regions[name];
    const [oldDay1,newDay1,oldDay2,newDay2]=row.outage_pct;
    return [name,oldDay1,row.day1_rf_rule_previous_phases_outage_pct,newDay1,oldDay2,newDay2].map((v,index)=>index===0?v:pct(v));
  });
  table($('results'),['Region','Day 1 before','Day 1 new rule only','Day 1 new rule + timing','Day 2 before','Day 2 new rule + timing'],outageRows);
  const firstTransfer=new Map();
  const examples=m.regions.map(r=>{
    const rows=m.service[r.name];
    const i=rows.findIndex((e,k)=>k>0 && e.start>=0 && e.basis==='two_way' && rows[k-1].basis==='two_way' &&
      e.satellite!==rows[k-1].satellite && e.start>=rows[k-1].trigger && e.start-rows[k-1].trigger<2);
    if(i<0)return [r.name,'—','—','—','—'];
    const old=rows[i-1],next=rows[i];
    firstTransfer.set(r.name,next.start);
    return [r.name,names[old.satellite]+' → '+names[next.satellite],clock(m.epoch,next.rise),clock(m.epoch,old.trigger,true),clock(m.epoch,next.start)];
  });
  table($('examples'),['Region','Transfer','Incoming RF rise (KSA)','Outgoing μ + σ (KSA)','Actual entry (KSA)'],examples);
  table($('pairs'),['Satellite','Orbit','Phase delay (s)',...m.regions.map(r=>r.name)],m.satellites.map(s=>[s.name,s.plane+1,s.phase_delay_s,...m.regions.map(r=>c.regions[r.name].passes.filter(p=>p.satellite===s.index).length)]));
  const entries=new Map();
  for(const r of m.regions)for(const e of m.service[r.name]){
    if(e.basis!=='two_way')continue;
    const key=[r.name,e.satellite,e.rise].join('|');
    if(!entries.has(key))entries.set(key,[]);
    entries.get(key).push(e.start);
  }
  const selectedPlan=()=>$('plan').value==='previous'?previous:c;
  const entryTimes=(region,pass)=>pass.entries??entries.get([region,pass.satellite,pass.rise].join('|'))??[];
  const figures=m.regions.map(r=>{
    const f=document.createElement('figure'),title=document.createElement('figcaption');title.textContent=r.name;f.append(title);
    const chart=svg('svg',{class:'plot',role:'img','aria-label':r.name+' coverage probability against Saudi simulation time'});f.append(chart);return {f,chart,r};
  });
  $('charts').replaceChildren(...figures.map(f=>f.f));
  function draw(exportWidth){
    const win=+$('window').value,focus=+$('sat').value;
    const shown=[];
    for(const {chart,r} of figures){
      const first=firstTransfer.get(r.name)??360;
      const start=win===-2?Math.max(0,first-360):win===-1?0:win*10800;
      const end=win===-2?Math.min(86400,first+360):win===-1?86400:start+10800;
      chart.replaceChildren();const W=typeof exportWidth==='number'?exportWidth:Math.max(260,chart.clientWidth),H=176,L=41,R=W-14,top=15,bottom=132;
      chart.setAttribute('viewBox',`0 0 ${W} ${H}`);
      const x=t=>L+(t-start)/(end-start)*(R-L),y=p=>bottom-p*(bottom-top),line=(x1,y1,x2,y2,stroke)=>svg('line',{x1,y1,x2,y2,stroke});
      for(const p of [0,.5,1])chart.append(line(L,y(p),R,y(p),'#34505c'),svg('text',{x:L-5,y:y(p)+3,'text-anchor':'end'},100*p+'%'));
      chart.append(svg('text',{x:L,y:10,class:'axis'},'Coverage probability'));
      const ticks=W<500?3:6;
      for(let i=0;i<=ticks;i++){const t=start+i*(end-start)/ticks;chart.append(svg('text',{x:x(t),y:149,'text-anchor':i===0?'start':i===ticks?'end':'middle'},clock(m.epoch,t).slice(0,5)))}
      chart.append(svg('text',{x:(L+R)/2,y:169,'text-anchor':'middle',class:'axis'},'Simulation time (KSA)'));
      const region=selectedPlan().regions[r.name];
      for(const p of region.passes){
        if(p.set<=start||p.rise>=end)continue;
        const a=Math.max(start,p.rise),b=Math.min(end,p.set),amplitude=p.peak/r.user_count,sd=Math.max(1,p.sigma);
        const coords=Array.from({length:33},(_,j)=>{const t=a+(b-a)*j/32;return (j?'L':'M')+x(t).toFixed(2)+' '+y(amplitude*Math.exp(-.5*((t-p.mu)/sd)**2)).toFixed(2)}).join(' ');
        if(focus<0||p.satellite===focus){
          const times=entryTimes(r.name,p);
          shown.push([r.name,names[p.satellite],clock(m.epoch,p.rise),clock(m.epoch,p.mu+p.sigma,true),times.map(t=>clock(m.epoch,t)).join(' · ')||'—']);
        }
        const active=focus<0||focus===p.satellite,col=colours[p.satellite],path=svg('path',{d:coords,fill:'none',stroke:col,opacity:active?.95:.12,'stroke-width':focus===p.satellite?2.8:1.7});
        path.setAttribute('data-satellite',names[p.satellite]);path.append(svg('title',{},names[p.satellite]+' · μ '+clock(m.epoch,p.mu)+' · σ '+p.sigma.toFixed(1)+' s · μ + σ '+clock(m.epoch,p.mu+p.sigma,true)));chart.append(path);
        if(active)for(const t of entryTimes(r.name,p)){
          if(t<a||t>=b)continue;
          const marker=svg('circle',{'aria-label':names[p.satellite]+' RF service '+clock(m.epoch,t),cx:x(t),cy:y(amplitude*Math.exp(-.5*((t-p.mu)/sd)**2)),r:focus===p.satellite?3.7:2.2,fill:col});
          marker.append(svg('title',{},names[p.satellite]+' · RF entry '+clock(m.epoch,t)));chart.append(marker);
        }
        if(active && (win===-2 || focus===p.satellite && win>=0) && p.mu>=a && p.mu<b){
          chart.append(svg('text',{x:Math.max(L+24,Math.min(R-24,x(p.mu))),y:Math.max(13,y(amplitude)-4),'text-anchor':'middle',class:'sat-label',style:'fill:'+col},names[p.satellite]));
        }
        const trigger=p.mu+p.sigma;
        if(active&&trigger>=a&&trigger<b){const ypos=y(amplitude*Math.exp(-.5));chart.append(line(x(trigger),ypos-3,x(trigger),ypos+3,col))}
      }
      const points=region.served;let prev=0,curve='';
      for(const [t,n] of points){
        if(t<=start){prev=n;continue}if(t>=end)break;
        if(!curve)curve='M'+x(start)+' '+y(prev/r.user_count);
        curve+='H'+x(t).toFixed(2)+'V'+y(n/r.user_count).toFixed(2);prev=n;
      }
      if(!curve)curve='M'+x(start)+' '+y(prev/r.user_count);
      chart.append(svg('path',{d:curve+'H'+R,fill:'none',stroke:'#eff3ef',opacity:focus<0?.8:.35,'stroke-width':1.1}));
    }
    shown.sort((a,b)=>a[0].localeCompare(b[0])||a[2].localeCompare(b[2]));
    table($('passes'),['Region','Satellite','RF rise (KSA)','μ + σ (KSA)','RF service entries (KSA)'],shown);
  }
  $('plan').onchange=$('window').onchange=$('sat').onchange=draw;new ResizeObserver(draw).observe($('charts'));draw();
  $('image').disabled=false;
  $('image').onclick=async()=>{
    const width=1056, height=1224;
    const page=svg('svg',{width,height,viewBox:`0 0 ${width} ${height}`});
    page.append(svg('style',{},'text{fill:#e2ebef;font:13px sans-serif}.plot text{font-size:12px}.sat-label{paint-order:stroke;stroke:#0c1921;stroke-width:3px}'));
    page.append(svg('rect',{width,height,fill:'#0c1921'}));
    page.append(svg('text',{x:22,y:36,style:'font:bold 25px sans-serif'},'FALAK · Time-varying Gaussian pass model'));
    const plan=$('plan').selectedOptions[0].text;
    page.append(svg('text',{x:22,y:61},plan+' orbital timing · '+$('window').selectedOptions[0].text+' · 800 km · 15 satellites · 5 beams each'));
    page.append(svg('text',{x:22,y:84},'White line: fraction of regional users connected · Coloured curve: model of one RF pass · Tick: μ + σ · Dot: actual service entry'));
    names.forEach((name,i)=>{
      const x=23+(i%8)*126, y=110+Math.floor(i/8)*22;
      page.append(svg('line',{x1:x,x2:x+14,y1:y-4,y2:y-4,stroke:colours[i],'stroke-width':3}),svg('text',{x:x+19,y},name));
    });
    draw(width-44);
    figures.forEach(({chart,r},i)=>{
      const y=158+i*210;
      page.append(svg('text',{x:22,y:y+12,style:'font:bold 19px sans-serif'},r.name));
      const copy=chart.cloneNode(true);
      for(const [key,value] of Object.entries({x:22,y:y+18,width:width-44,height:176}))copy.setAttribute(key,value);
      page.append(copy);
    });
    draw();
    const source=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(page)],{type:'image/svg+xml;charset=utf-8'}));
    try {
      const img=new Image();
      img.src=source;
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=width*2;
      canvas.height=height*2;
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw Error('PNG export failed');
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;
      a.download='FALAK_'+$('plan').value+'_five_regions.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {
      $('image').textContent='Try saving the plots again';
    } finally {
      URL.revokeObjectURL(source);
    }
  };
  $('download').disabled=false;
  $('download').onclick=()=>{
    const rows=[['Region','Satellite','Orbit','RF rise KSA','RF set KSA (exclusive)','mu KSA','sigma s','mu+sigma KSA','Elapsed rise s','Elapsed set s','mu elapsed s','mu+sigma elapsed s','Peak user fraction','Scheduled RF entries KSA','Scheduled RF entries elapsed s']];
    for(const r of m.regions)for(const p of selectedPlan().regions[r.name].passes){
      const times=entryTimes(r.name,p);
      rows.push([r.name,names[p.satellite],m.satellites[p.satellite].plane+1,clock(m.epoch,p.rise),clock(m.epoch,p.set),clock(m.epoch,p.mu),p.sigma,clock(m.epoch,p.mu+p.sigma,true),p.rise,p.set,p.mu,(p.mu+p.sigma).toFixed(3),p.peak/r.user_count,times.map(t=>clock(m.epoch,t)).join(' | '),times.join(' | ')]);
    }
    const url=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\n')+'\n'],{type:'text/csv'}));
    const a=document.createElement('a');a.href=url;a.download='FALAK_'+$('plan').value+'_time_varying_passes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
}
main().catch(error=>{$('charts').textContent=error.message});
