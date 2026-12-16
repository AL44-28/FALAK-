// Phase II always reads the scored baseline, not a visitor's Phase I inputs.
const results=[['comparison','Comparison'],['regions','By city'],['trials','Monte Carlo']];
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=n=>Number(n.toFixed(2))+'%';
const seconds=n=>n.toLocaleString('en-US')+' s';
function heading(label,title,caption){
  return `<article class="p1-decision"><div class="p1-concept">${label}</div>
    <h2>${title}</h2><p class="p1-footnote">${caption}</p></article>`;
}
function targets(d){
  return `<div class="p1-math"><span>Availability ≥ ${d.target_connectivity_pct}%</span><span>Longest outage ≤ ${d.target_outage_s} s</span></div>`;
}
function comparison(d){
  const cards=['original','enhancement'].map((key,i)=>{
    const item=d[key],passed=item.users_passing===d.users;
    const availability=100*item.least_connected_s/d.duration_s;
    return `<article class="p2-system ${key}">
      <header><h3>${i?'Enhanced':'Original'}</h3><span class="${passed?'pass':'fail'}">${passed?'Pass':'Fail'}</span></header>
      <p>${i?'5 beams/sat · 25 kb/s':'1 beam/sat · 200 kb/s'}</p>
      <div class="p2-ring" style="--share:${item.users_passing/d.users*100}%">
        <strong>${item.users_passing}<small> / ${d.users}</small></strong></div>
      <p>Users meeting both targets</p>
      <dl><div><dt>Lowest availability</dt><dd>${pct(availability)}</dd></div>
      <div><dt>Longest outage</dt><dd>${seconds(item.longest_outage_s)}</dd></div></dl>
    </article>`;
  }).join('');
  return `<div>${heading('System validation','Did every user meet both targets?',
    'One replay · '+d.users+' users · '+d.duration_s/60+' min · '+d.step_s+' s samples')}${targets(d)}</div>
    <div class="p2-pair">${cards}</div>`;
}
function regions(d){
  return `<div>${heading('Regional results','How did each city perform?',
    'Same replay · '+d.users+' users · '+d.duration_s/60+' minutes')}${targets(d)}</div>
    <section class="p1-panel">
      <div class="p1-toolbar"><div class="p1-modes" role="group" aria-label="City metric">
        <button data-metric="availability">Lowest availability</button>
        <button data-metric="gap">Longest outage</button>
      </div><div class="p2-legend"><span>Original</span><span>Enhancement</span></div></div>
      <div class="p2-cities"></div>
    </section>`;
}
function showMetric(host,d,metric){
  const gap=metric==='gap';
  for(const button of host.querySelectorAll('[data-metric]')){
    button.setAttribute('aria-pressed',String(button.dataset.metric===metric));
  }
  const rows=Object.entries(d.regions).map(([name,r])=>{
    const bars=['original','enhancement'].map(key=>{
      const value=gap?r[key].longest_outage_s:r[key].least_connected_s;
      const width=100*value/d.duration_s;
      const label=gap?seconds(value):pct(width);
      return `<div class="p2-bar ${key}" aria-label="${key} · ${label}">
        <div><i style="width:${width}%"></i></div><b>${label}</b></div>`;
    }).join('');
    return `<div class="p2-city"><div><strong>${esc(name)}</strong><small>${r.users} users</small></div>
      <div>${bars}</div></div>`;
  });
  host.querySelector('.p2-cities').innerHTML=rows.join('');
}

export function trialStats(data,d){
  const rows=data.trials;
  const keys=['design','epoch','users','duration_s','target_outage_s','target_connectivity_pct'];
  if(keys.some(k=>d[k]!==data[k])||rows.length!==100||new Set(rows.map(t=>t.seed)).size!==100)
    throw Error('Trial data does not match the current replay.');
  // Use one uninterrupted-user percentage per seed as the sampling unit.
  const rates=rows.map(r=>100*r.uninterrupted/d.users);
  const mean=rates.reduce((a,b)=>a+b,0)/rates.length;
  const sd=Math.sqrt(rates.reduce((a,b)=>a+(b-mean)**2,0)/(rates.length-1));
  const margin=1.9842169515*sd/Math.sqrt(rates.length); // t(0.975, 99)
  const passed=rows.filter(r=>r.passed===d.users).length;
  const uptime=100*(1-rows.reduce((a,r)=>a+r.lost,0)/(rows.length*d.users*d.duration_s));
  return {mean,sd,lower:mean-margin,upper:mean+margin,passed,uptime};
}

function trials(host,data,d){
  const {mean,sd,lower,upper,passed,uptime}=trialStats(data,d);
  const rows=data.trials;
  const freq=new Map();
  for(const row of rows)freq.set(row.uninterrupted,(freq.get(row.uninterrupted)||0)+1);
  const max=Math.max(...freq.values()),lo=Math.min(...freq.keys());
  const columns=[];
  for(let k=lo;k<=d.users;k++){
    const count=freq.get(k)||0;
    columns.push(`<div data-bin="${k}" aria-label="${k} uninterrupted users in ${count} trials">
      <div><i style="height:${count*100/max}%"><b>${count}</b></i></div><span>${k}</span></div>`);
  }
  host.innerHTML=`<div>${heading('Enhanced system · Packet trials','How often was service uninterrupted?',
    d.users+' users × '+rows.length+' trials · Fixed users and orbits')}
    <div class="p2-mean"><strong>${pct(mean)}</strong><span>Sessions with no outage</span></div>
    <dl class="p2-stats"><div><dt>95% CI for the mean</dt><dd>${pct(lower)} – ${pct(upper)}</dd></div>
    <div><dt>Standard deviation</dt><dd>${sd.toFixed(2)} pp</dd></div>
    <div><dt>Mean availability</dt><dd>${uptime.toFixed(5)}%</dd></div>
    <div><dt>Sessions meeting both targets</dt><dd>${rows.reduce((total,r)=>total+r.passed,0).toLocaleString('en-US')} / ${(rows.length*d.users).toLocaleString('en-US')}</dd></div>
    <div><dt>All users met targets</dt><dd>${passed} / ${rows.length} trials</dd></div></dl></div>
    <section class="p1-panel p2-dist">
      <h3>Number of trials</h3><div class="p2-hist">${columns.join('')}</div>
      <p>Users with no outage in ${d.duration_s/60} min</p>
      <div class="p2-inspect"><label for="p2-trial">Trial</label><input id="p2-trial" type="range" min="1" max="${rows.length}" value="1">
      <output for="p2-trial" aria-live="polite"></output></div>
    </section>`;
  const input=host.querySelector('input'),output=host.querySelector('output');
  input.oninput=()=>{
    const r=rows[input.valueAsNumber-1];
    output.textContent=input.value+' / '+rows.length+' · '+r.uninterrupted+' uninterrupted · Max gap '+seconds(r.gap);
    for(const col of host.querySelectorAll('[data-bin]'))col.classList.toggle('selected',+col.dataset.bin===r.uninterrupted);
  };
  input.oninput();
}

const paths={
  probability:'M3 20V12H7V20ZM10 20V4H14V20ZM17 20V8H21V20Z',
  stability:'M2 12H6L9 4L14 20L17 12H22',
  queueing:'M4 6H20M4 12H16M4 18H11',
  signal:'M4 20V17M9 20V13M14 20V9M19 20V4',
  results:'M9 6H21M9 12H21M9 18H21M3 6H4M3 12H4M3 18H4',
  expand:'M9 4H4V9M15 4H20V9M4 15V20H9M20 15V20H15',
  close:'M5 5L19 19M19 5L5 19',
  reset:'M4 10A8 8 0 1 1 5 17M4 4V10H10',
  download:'M12 3V15M7 10L12 15L17 10M4 16V20H20V16',
  back:'M19 12H5M12 5L5 12L12 19',next:'M5 12H19M12 5L19 12L12 19'
};
const icon=k=>'<svg class="p1-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const sections=[
  ['probability','Probability','Probability & stochastic performance',0,4],
  ['stability','Stability','Stability & availability',4,7],
  ['queueing','Queueing','Queueing validation',7,10],
  ['signal','Signal quality','Downlink signal quality',10,12],
  ['comparison','Results','Results']
];
const key='<div class="p2-legend"><span>Original · 10<em> satellites</em></span><span>Enhanced · 15<em> satellites</em></span></div>';
const numberTitle=p=>'<span class="p2-index">'+p.num+'</span>'+esc(p.title);
const resultView=id=>results.some(([k])=>id===k);
const tabIndex=id=>resultView(id)?4:Math.max(0,sections.findIndex(([k])=>k===id));
function plotCard(p){
  return '<article class="p2-card"><h3>'+numberTitle(p)+'</h3><p>'+esc(p.caption)+'</p>'+
    '<div class="p2-canvas"></div><button class="p2-expand" aria-label="Explore '+esc(p.title)+'" aria-haspopup="dialog">'+icon('expand')+'</button></article>';
}
function saveTable(p,table){
  const csv=table.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  a.download='FALAK-'+p.num+'-'+p.title.replace(/[^a-z0-9]+/gi,'-').replace(/-$/,'')+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function detailView(dialog,p,plots){
  const {drawPlot,inspection,plotTable}=plots;
  dialog.innerHTML=`<header><div><h3 id="p2-title">${numberTitle(p)}</h3><p>${esc(p.caption)}</p></div>
    <button aria-label="Close chart" data-close autofocus>${icon('close')}</button></header>
    <div class="p2-scroll">
      <div class="p2-tools"><div class="p1-modes" role="group" aria-label="Chart view"><button data-view="plot" aria-pressed="true">Plot</button><button data-view="data" aria-pressed="false">Data</button></div>
        <button data-csv>${icon('download')}CSV</button></div>
      <section data-pane="plot">
        <div class="p2-canvas"></div>
        <div class="p2-readings"><label for="p2-slider"></label>
          <div class="original"><span>Original</span><strong></strong></div><div class="enhancement"><span>Enhanced</span><strong></strong></div>
        </div>
        <div class="p2-range"><input type="range" id="p2-slider" min="0" max="${p.max??(p.values.length-1)}" step="1" value="${p.start}" aria-label="${esc(p.limit?'SNR threshold in dB':p.bars?'Link':p.stack?'Portion of time':p.cities?'City':p.x)}">
          <button data-reset>${icon('reset')}Reset</button></div>
      </section>
      <section class="p1-data" data-pane="data" hidden></section>
      <footer><strong>${esc(p.formula)}</strong><p>${esc(p.method)}</p></footer>
    </div>`;
  const find=query=>dialog.querySelector(query);
  const box=find('.p2-canvas'),input=find('input');
  const render=()=>{
    const i=input.valueAsNumber,{label,readings}=inspection(p,i);
    if(p.limit){
      const [a,b]=p.read(i);
      find('header p').textContent='Modeled P('+label+') · Original '+a.toFixed(1)+'% · Enhanced '+b.toFixed(1)+'%';
    }
    find('label').textContent=label;input.setAttribute('aria-valuetext',label);
    dialog.querySelectorAll('.p2-readings strong').forEach((el,j)=>el.textContent=readings[j]);
    drawPlot(box,p,i);
  };
  let table;
  find('[data-csv]').onclick=()=>saveTable(p,table??=plotTable(p));
  find('[data-close]').onclick=()=>dialog.close();
  for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>{
    for(const item of dialog.querySelectorAll('[data-view]'))item.setAttribute('aria-pressed',String(item===b));
    for(const section of dialog.querySelectorAll('[data-pane]'))section.hidden=section.dataset.pane!==b.dataset.view;
    const data=find('[data-pane="data"]');
    if(!data.hidden&&!data.children.length){
      const [head,...rows]=table??=plotTable(p);
      data.innerHTML='<div class="p1-spread" tabindex="0" role="region" aria-label="Chart data"><table><thead><tr>'+
        head.map(s=>'<th scope="col">'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+
        rows.map(row=>'<tr>'+row.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    }
    if(data.hidden)render();
  };
  input.oninput=render;
  find('[data-reset]').onclick=()=>{input.value=p.start;render()};
  if(!p.stack){
    box.classList.add('p2-pick');
    box.onclick=e=>{input.value=box.pick(e.clientX-box.getBoundingClientRect().left);render()};
  }
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  const observer=new ResizeObserver(render);
  dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
  dialog.showModal();
  render();observer.observe(box);
}

export class PhaseTwo {
  constructor(host,report){
    this.host=host;
    this.report=report;
    this.revision=0;
    this.current='probability';
    host.innerHTML=`<nav class="p1-steps p2-steps" aria-label="Validation sections">${sections.map(([id,name],i)=>
      '<button data-page="'+id+'">'+icon(i===4?'results':id)+name+'</button>').join('')}</nav>
      <div class="p2-body"></div><dialog class="p2-detail" aria-labelledby="p2-title"></dialog>`;
    this.main=host.querySelector('.p2-body');
    this.dialog=host.querySelector('.p2-detail');
    for(const b of host.querySelectorAll('[data-page]'))b.onclick=()=>this.open(b.dataset.page);
  }
  stop(){
    this.revision++;
    this.observer?.disconnect();
    if(this.dialog.open)this.dialog.close();
  }
  async study(){
    const [analysis,plots,response]=await Promise.all([
      import('./analysis.js?v=proof-1'),import('./plots.js?v=site-review-1'),
      fetch(new URL('./replay.json?v=proof-1',import.meta.url))
    ]);
    if(!response.ok)throw Error('Missing replay statistics.');
    return {plots,charts:plots.makeCharts(analysis.analyze(await response.json(),this.report))};
  }
  async open(page=this.current){
    this.stop();
    const rev=this.revision,index=tabIndex(page),[id,,title,first,end]=sections[index];
    this.current=resultView(page)?page:id;
    history.replaceState(null,'','#phase2/'+this.current);
    for(const b of this.host.querySelectorAll('.p2-steps button')){
      if(b.dataset.page===id)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
    if(window.scrollY>0)window.scrollTo({top:0,behavior:'instant'});
    const {main,report}=this;
    main.innerHTML='<p class="p1-wait" role="status">Loading validation…</p>';
    try {
      if(id==='comparison'){
        main.innerHTML='<div class="p1-modes p2-results" role="group" aria-label="Results">'+
          results.map(([k,name])=>'<button data-result="'+k+'" aria-pressed="'+(k===this.current)+'">'+name+'</button>').join('')+
          '</div><div class="p2-main"></div>';
        const pane=main.querySelector('.p2-main');
        for(const b of main.querySelectorAll('[data-result]'))b.onclick=()=>this.open(b.dataset.result);
        if(this.current==='comparison'){pane.innerHTML=comparison(report);return}
        if(this.current==='regions'){
          pane.innerHTML=regions(report);
          for(const b of pane.querySelectorAll('[data-metric]'))b.onclick=()=>showMetric(pane,report,b.dataset.metric);
          showMetric(pane,report,'availability');return;
        }
        if(!this.data){
          const response=await fetch(new URL('./trials.json?v=inputs-1',import.meta.url));
          if(!response.ok)throw Error('Trials unavailable.');
          this.data=await response.json();
        }
        if(rev===this.revision)trials(pane,this.data,report);
        return;
      }
      const {plots,charts}=await (this.studyPromise??=this.study());
      if(rev!==this.revision)return;
      const items=charts.slice(first,end),next=sections[index+1];
      main.innerHTML=`<div class="p2-heading"><h2>${title}</h2><div><span>One replay · 100 min</span>${key}</div></div>
        <div class="p2-grid p2-${id}">${items.map(plotCard).join('')}</div>
        <div class="p2-pager">
          ${index?'<button data-go="'+sections[index-1][0]+'">'+icon('back')+sections[index-1][1]+'</button>':''}
          <button data-go="${next[0]}">${next[1]}${icon('next')}</button></div>`;
      this.observer=new ResizeObserver(entries=>{
        for(const {target} of entries)plots.drawPlot(target,items[target.dataset.idx]);
      });
      main.querySelectorAll('.p2-card').forEach((card,i)=>{
        const box=card.querySelector('.p2-canvas');
        box.dataset.idx=i;
        this.observer.observe(box);plots.drawPlot(box,items[i]);
        card.querySelector('button').onclick=()=>detailView(this.dialog,items[i],plots);
      });
      for(const b of main.querySelectorAll('[data-go]'))b.onclick=()=>this.open(b.dataset.go);
    }catch(error){
      if(this.revision!==rev)return;
      this.studyPromise=null;this.data=null;
      main.innerHTML='<p class="p1-wait" role="alert">Could not load this validation view. <button class="p1-retry">Retry</button></p>';
      main.querySelector('button').onclick=()=>this.open();
      console.error(error);
    }
  }
}
