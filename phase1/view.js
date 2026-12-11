import {steps, fields, result} from './study.js?v=one-second-1';
import {resource, inputs, readFiles, pythonSource} from './source.js?v=one-second-1';
import {PythonRunner} from '../python-workspace.js?v=mission-2';

const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = n=>String(n+1).padStart(2,'0');
const glyph = {
  next:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7-7-7 7 7 7',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5', close:'M5 5l14 14M5 19 19 5',
  expand:'M4 10V4h6M4 4l6 6m4-6h6v6m0-6-6 6M4 14v6h6m-6 0 6-6m10 0v6h-6m6 0-6-6',
  plot:'M3 3v18h18M6 14l5-6 4 3 6-7',data:'M3 4h18v16H3zM3 9h18m0 5H3M9 4v16',
  python:'m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',play:'M6 4l14 8-14 8z',
  copy:'M8 8h12v13H8zM4 16V3h11'
};
const icon=k=>'<svg class="p1-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyph[k]+'"/></svg>';
const label={plot:'Plot',data:'Data',python:'Python'};
function save(name,content,type){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function showCode(text){
  return text.split('\n').map(line=>line.trimStart().startsWith('#')?
    '<span class="p1-comment">'+esc(line)+'</span>':
    esc(line).replace(/\b(for|from|import|as|if|else|in|return|def|with|print|assert|continue|not|and|or|lambda|True|False|None)\b/g,'<b>$1</b>')).join('\n');
}
export class PhaseOne {
  constructor(host,backToSimulation){
    this.host=host;
    this.backToSimulation=backToSimulation;
    this.cache=new Map();
    this.host.innerHTML=`
      <nav class="p1-steps" aria-label="Phase I steps">${steps.map((s,i)=>`
        <button data-step="${s.id}"><span>${num(i)}</span>${s.name}</button>`).join('')}</nav>
      <div class="p1-study"></div>
      <dialog class="p1-viewer" aria-label="Full plot">
        <header><strong></strong><button aria-label="Close plot">${icon('close')}</button></header>
        <div><img alt=""></div>
      </dialog>`;
    this.study=host.querySelector('.p1-study');
    this.viewer=host.querySelector('.p1-viewer');
    this.viewer.querySelector('button').onclick=()=>this.viewer.close();
    this.viewer.querySelector('img').onclick=()=>this.viewer.classList.toggle('zoomed');
    for(const b of host.querySelectorAll('[data-step]'))b.onclick=()=>this.open(b.dataset.step);
  }
  $(selector){return this.study.querySelector(selector)}
  getData(id){
    if(!this.cache.has(id))this.cache.set(id,readFiles(id).catch(e=>{this.cache.delete(id);throw e}));
    return this.cache.get(id);
  }
  async open(id){
    this.stop();
    const revision=this.revision;
    const i=Math.max(0,steps.findIndex(s=>s.id===id)),step=steps[i];
    this.step=step;
    history.replaceState(null,'','#phase1/'+step.id);
    for(const b of this.host.querySelectorAll('[data-step]')) {
      if(b.dataset.step===step.id)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
    this.study.innerHTML='<p role="status">Loading study data…</p>';
    try{
      const files=await this.getData(step.id);
      if(revision!==this.revision)return;
      this.files=files;
      const stats=result(step.id,files);
      this.study.innerHTML=`
        <article class="p1-decision">
          <div class="p1-concept">${step.concept}</div>
          <h2>${step.question}</h2>
          <strong class="p1-answer">${stats.value}</strong>
          <p>${step.intro}</p>
          <div class="p1-math">${step.formula}</div>
          <dl>${stats.lines.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          <p class="p1-footnote">${step.note}</p>
          ${stats.event?'<button class="p1-jump">'+icon('play')+'See takeover at 09:14</button>':''}
        </article>
        <section class="p1-panel" aria-label="Evidence">
          <div class="p1-toolbar">
            <div class="p1-modes" role="group" aria-label="Choose evidence">${Object.keys(label).map(k=>`<button data-mode="${k}">${icon(k)}${label[k]}</button>`).join('')}</div>
            <div class="p1-actions"></div>
          </div>
          <div class="p1-view"></div>
        </section>
        <nav class="p1-pager" aria-label="Study navigation">
          <button class="p1-prev">${icon('back')}${i?'Previous':'Simulation'}</button>
          <span>Step ${i+1} of ${steps.length}</span>
          <button class="p1-next">${i===steps.length-1?'Return to simulation':steps[i+1].name}${icon('next')}</button>
        </nav>`;
      this.$('.p1-prev').onclick=()=>this.navigate(i-1);
      this.$('.p1-next').onclick=()=>this.navigate(i+1);
      if(stats.event)this.$('.p1-jump').onclick=()=>this.backToSimulation(stats.event);
      for(const b of this.study.querySelectorAll('[data-mode]'))b.onclick=()=>this.mode(b.dataset.mode);
      this.mode('plot');
    }catch(e){
      if(revision!==this.revision)return;
      this.study.innerHTML='<p role="alert">'+esc(e.message)+' <button class="p1-retry">Retry</button></p>';
      this.$('.p1-retry').onclick=()=>this.open(step.id);
    }
  }
  navigate(index){
    if(steps[index]){this.open(steps[index].id);this.host.querySelector('[aria-current=step]').focus({preventScroll:true})}
    else this.backToSimulation();
    window.scrollTo({top:0,behavior:'instant'});
  }
  async mode(mode){
    this.stop();
    const revision=this.revision;
    const {id,alt,name}=this.step, view=this.$('.p1-view'),actions=this.$('.p1-actions');
    for(const b of this.study.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    actions.replaceChildren();
    if(mode==='plot'){
      const src=resource(id+'.svg');
      actions.innerHTML=`<a href="${src}" download="FALAK_${id}.svg" title="Download SVG" aria-label="Download plot">${icon('download')}</a>
        <button title="Expand plot" aria-label="Expand plot">${icon('expand')}</button>`;
      view.innerHTML=`<button class="p1-figure" aria-label="Open full plot"><img src="${src}" alt="${esc(alt)}"></button>`;
      const expand=()=>{
        this.viewer.classList.remove('zoomed');
        this.viewer.querySelector('strong').textContent=name+' · '+this.step.concept;
        Object.assign(this.viewer.querySelector('img'),{src,alt});this.viewer.showModal();
      };
      actions.querySelector('button').onclick=expand;view.querySelector('button').onclick=expand;
      return;
    }
    if(mode==='data'){
      actions.innerHTML='<button title="Download CSV" aria-label="Download CSV">'+icon('download')+' CSV</button>';
      view.innerHTML=`<div class="p1-data"><select aria-label="Data file">${inputs[id].map(k=>`<option value="${k}">${fields[k][0]}</option>`).join('')}</select>
        <p class="p1-caption"></p><div class="p1-spread" tabindex="0"></div>
        <div class="p1-rows"><span></span><button aria-label="Previous rows">${icon('back')}</button><button aria-label="Next rows">${icon('next')}</button></div></div>`;
      const select=view.querySelector('select');
      select.onchange=()=>this.table(select.value);
      this.table(select.value);
      return;
    }
    view.innerHTML='<p class="p1-wait" role="status">Preparing Python…</p>';
    try {
      const src=await pythonSource(id,this.files);
      if(revision!==this.revision)return;
      actions.innerHTML=`<button class="p1-copy" aria-label="Copy complete Python script" title="Copy complete script">${icon('copy')}</button>
        <button class="p1-save" aria-label="Download Python" title="Download Python with study data">${icon('download')} .py</button>`;
      view.innerHTML=`<div class="p1-code">
        <div class="p1-runbar"><button class="p1-run">${icon('play')}Run Python</button><span role="status">Inputs included · NumPy &amp; Matplotlib</span></div>
        <div class="p1-log"></div>
        <pre tabindex="0"><code>${showCode(src.calculation)}</code></pre>
        <details><summary>Plot code</summary><pre tabindex="0"><code>${showCode(src.chart)}</code></pre></details>
        <details><summary>Chart styling</summary><pre tabindex="0"><code>${showCode(src.style)}</code></pre></details>
        <details><summary>Full script with embedded data</summary><pre tabindex="0"></pre></details>
      </div>`;
      this.$('.p1-code details:last-child pre').textContent=src.code;
      this.$('.p1-save').onclick=()=>save('FALAK_'+id+'.py',src.code,'text/plain;charset=utf-8');
      this.$('.p1-copy').onclick=async()=>{
        const info=this.$('.p1-runbar span');
        try{await navigator.clipboard.writeText(src.code);info.textContent='Complete script copied.'}
        catch{info.textContent='Use the .py download or select the full script below.'}
      };
      this.$('.p1-run').onclick=()=>this.run(src.code);
    }catch(err){
      if(revision===this.revision)view.innerHTML='<p class="p1-wait" role="alert">'+esc(err.message)+'</p>';
    }
  }
  table(key){
    const csv=this.files[key],lines=csv.trimEnd().split(/\r?\n/),keys=lines.shift().split(',');
    if(key==='layouts')keys.unshift('layout_id');
    const body=this.$('.p1-spread'),[prev,next]=this.study.querySelectorAll('.p1-rows button');
    this.$('.p1-actions button').onclick=()=>save('FALAK_'+key+'.csv',csv,'text/csv;charset=utf-8');
    this.$('.p1-caption').textContent=fields[key][1];
    let start=0;
    const show=()=>{
      const end=Math.min(start+10,lines.length);
      body.innerHTML='<table><thead><tr>'+keys.map(k=>'<th>'+esc(k.replaceAll('_',' '))+'</th>').join('')+'</tr></thead><tbody>'+
        lines.slice(start,end).map((line,i)=>{
          const values=line.split(',');
          if(key==='layouts')values.unshift(String(start+i));
          return '<tr>'+values.map(v=>'<td>'+esc(v===''?'—':/^-?\d+\.\d{5,}$/.test(v)?Number(v).toFixed(5):v)+'</td>').join('')+'</tr>';
        }).join('')+'</tbody></table>';
      this.$('.p1-rows span').textContent=(start+1)+'–'+end+' of '+lines.length.toLocaleString('en-US')+' rows';
      prev.disabled=!start;next.disabled=end===lines.length;
      body.scrollTop=0;
    };
    prev.onclick=()=>{start-=10;show()};next.onclick=()=>{start+=10;show()};show();
  }
  stop(){
    this.revision=(this.revision||0)+1;
    if(this.runner?.pending)this.runner.cancel();
    if(this.viewer.open)this.viewer.close();
  }
  async run(code){
    const button=this.$('.p1-run'),info=this.$('.p1-runbar span'),log=this.$('.p1-log');
    if(this.runner?.pending){this.runner.cancel();return}
    const revision=this.revision;
    log.replaceChildren();
    this.runner??=new PythonRunner(m=>{
      const status=this.$('.p1-runbar span');
      if(!status)return;
      if(m.type==='stream')this.output.textContent+=m.text;
      else if(m.type==='running')status.textContent='Running Python…';
      else if(m.type==='progress')status.textContent=m.text.startsWith('Downloading Python')?'First run · downloading Python…':'Loading libraries…';
    });
    this.output=document.createElement('pre');log.append(this.output);
    button.textContent='Stop';info.textContent='Starting Python…';
    try {
      const r=await this.runner.run(code,{data:{},history:{},selection:{},user:{},region:{},satellite:{},radio:{}});
      if(revision!==this.revision)return;
      if(r.error)throw Error(r.error);
      if(!r.plots?.length)throw Error('The script produced no plot.');
      info.textContent='Run complete';
      const img=new Image();img.alt='Python output · '+this.step.alt;img.src='data:image/png;base64,'+r.plots[0];log.append(img);
    } catch(e){
      if(revision===this.revision){info.textContent='Run stopped';this.output.textContent+=e.message}
    } finally{
      if(revision===this.revision)button.innerHTML=icon('play')+'Run Python';
    }
  }
  dispose(){this.stop();this.runner?.dispose()}
}
