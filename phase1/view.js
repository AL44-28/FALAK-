import {steps, fields, result} from './study.js?v=fleet-variable-1';
import {resource, inputs, readFiles, pythonSource} from './source.js?v=fleet-variable-1';
import {experiment, clock, splitVisibility} from './experiments.js?v=fleet-variable-1';
import {controls,splitControls,orbitPair,orbitFigure} from './controls.js?v=madinah-1';
import {orbitInfo,orbitSVG} from './orbit-plots.js?v=split-study-2';

const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = n=>String(n+1).padStart(2,'0');
const glyph = {
  next:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7-7-7 7 7 7',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5', close:'M5 5l14 14M5 19 19 5',
  expand:'M4 10V4h6M4 4l6 6m4-6h6v6m0-6-6 6M4 14v6h6m-6 0 6-6m10 0v6h-6m6 0-6-6',
  plot:'M3 3v18h18M6 14l5-6 4 3 6-7',data:'M3 4h18v16H3zM3 9h18m0 5H3M9 4v16',
  play:'M6 4l14 8-14 8z',reset:'M3 4v6h6M4 10a8 8 0 1 1 1 7',
  live:'M4 7h5m4 0h7M4 17h9m4 0h3M9 4h4v6H9zM13 14h4v6h-4z'
};
const icon=k=>'<svg class="p1-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyph[k]+'"/></svg>';
const label={live:'Try it',plot:'Study plot',data:'Data'};
function save(name,content,type){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
export class PhaseOne {
  constructor(host,backToSimulation,openValidation){
    this.openValidation=openValidation;
    this.host=host;
    this.backToSimulation=backToSimulation;
    this.cache=new Map();
    this.trials=new Map();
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
    const service=id==='orbits/03B';
    if(service)id='orbits';
    this.stop();
    const revision=this.revision;
    const i=Math.max(0,steps.findIndex(s=>s.id===id)),step=steps[i];
    this.step=step;
    history.replaceState(null,'','#phase1/'+step.id+(service?'/03B':''));
    for(const b of this.host.querySelectorAll('[data-step]')) {
      if(b.dataset.step===step.id)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
    this.study.innerHTML='<p role="status">Loading study data…</p>';
    try{
      const files=await this.getData(step.id);
      if(revision!==this.revision)return;
      this.files=files;
      if(!this.trials.has(step.id)){
        const model=experiment(step.id,files);
        this.trials.set(step.id,{model,state:{...model.defaults},reference:result(step.id,files,model)});
      }
      if(step.id==='orbits'){
        const trial=this.trials.get(step.id);
        trial.metric=service?'service':'visibility';
        if(service)trial.n=2;
      }
      this.study.innerHTML=`
        <article class="p1-decision">
          <div class="p1-concept">${step.concept}</div>
          <h2>${step.question}</h2>
          ${step.id==='fleet'?'<p class="p1-definition">'+step.definition+'<br>'+step.domain+'</p>':''}
          <div class="p1-settings"></div>
          <div class="p1-math">${step.formula}</div>
          <div class="p1-details"></div>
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
          <button class="p1-next">${i===steps.length-1?'Phase II · Validation':steps[i+1].name}${icon('next')}</button>
        </nav>`;
      this.$('.p1-prev').onclick=()=>this.navigate(i-1);
      this.$('.p1-next').onclick=()=>this.navigate(i+1);
      for(const b of this.study.querySelectorAll('[data-mode]'))b.onclick=()=>this.mode(b.dataset.mode);
      this.mode('live');
    }catch(e){
      if(revision!==this.revision)return;
      this.study.innerHTML='<p role="alert">'+esc(e.message)+' <button class="p1-retry">Retry</button></p>';
      this.$('.p1-retry').onclick=()=>this.open(service?'orbits/03B':step.id);
    }
  }
  navigate(index){
    if(steps[index]){this.open(steps[index].id);this.host.querySelector('[aria-current=step]').focus({preventScroll:true})}
    else if(index===steps.length)this.openValidation();
    else this.backToSimulation();
    window.scrollTo({top:0,behavior:'instant'});
  }
  mode(mode){
    this.stop();
    const revision=this.revision;
    const {id,alt,name}=this.step, view=this.$('.p1-view'),actions=this.$('.p1-actions');
    for(const b of this.study.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    actions.replaceChildren();
    const trial=this.trials.get(id);
    const {model,state,reference}=trial;
    const pair={trial,math:this.$('.p1-math'),expand:(chart,metric)=>{
      const plot=orbitInfo(chart,metric);
      this.viewer.classList.remove('zoomed');
      this.viewer.querySelector('strong').textContent=plot.tag+' · '+plot.title;
      Object.assign(this.viewer.querySelector('img'),{
        src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(orbitSVG(chart,metric,true)),alt:plot.caption
      });
      this.viewer.showModal();
    }};
    this.$('.p1-math').textContent=this.step.formula;
    this.$('.p1-concept').textContent=this.step.concept;
    const settings=this.$('.p1-settings'),details=this.$('.p1-details');
    const jump=reference.event?'<button class="p1-jump">'+icon('play')+'<span>See takeover at '+clock(+reference.event.takeover_s)+'</span></button>':'';
    this.study.classList.toggle('p1-live',mode==='live');
    if(mode==='live'){
      settings.innerHTML='<form class="p1-controls" aria-label="'+esc(name)+' inputs" novalidate></form>';
      const context={fleet:this.step.note,continuity:'15 satellites · 100 users · 100 min',
        orbits:'Two-orbit study · 15 satellites · 100 min',handovers:'100 min · 1 s decisions',beams:this.step.intro};
      details.innerHTML='<p class="p1-footnote">'+esc(context[id])+'</p>'+jump;
      if(['orbits','continuity'].includes(id))details.insertAdjacentHTML('beforeend',
        '<a class="p1-custom" href="#what-if">Build 1–5 orbits ↗</a>');
      actions.innerHTML='<button class="p1-reset">'+icon('reset')+'Reset</button>';
      view.innerHTML='<div class="p1-output"></div>';
      const args={form:settings.querySelector('form'),output:view.querySelector('.p1-output'),reset:actions.querySelector('button'),
        model,state,jump:details.querySelector('button'),openEvent:this.backToSimulation};
      if(id==='orbits'){
        trial.score??=splitVisibility(this.files);
        splitControls({...args,...pair,score:trial.score,note:details.querySelector('.p1-footnote')});
      }else controls(args);
      return;
    }
    settings.innerHTML='<strong class="p1-answer">'+esc(reference.value)+'</strong><p>'+esc(this.step.intro)+'</p>';
    details.innerHTML='<dl>'+reference.lines.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+
      '</dl><p class="p1-footnote">'+esc(this.step.note)+'</p>'+jump;
    if(jump)details.querySelector('button').onclick=()=>this.backToSimulation(reference.event);
    if(mode==='plot'&&id==='orbits'){
      const {chart}=model.calculate(model.defaults);
      actions.innerHTML=`<button title="Download SVG" aria-label="Download plot">${icon('download')}</button>
        <button title="Expand plot" aria-label="Expand plot">${icon('expand')}</button>`;
      view.innerHTML='<div class="p1-pair p1-reference"></div>';
      orbitPair(view.firstElementChild,pair,(id,body)=>{
        const info=orbitInfo(chart,id),growth=id==='visibility';
        const {current}=info;
        settings.innerHTML='<strong class="p1-answer">'+(growth?info.percent:esc(reference.value))+'</strong><p>'+
          (growth?'Lowest user visibility at 8 + 7':'Highest outage-free session rate')+'</p>';
        const rows=growth?[['First split','1 + 1'],['Final split','8 + 7'],['Seconds with neither visible','0 / 6,000']]:reference.lines;
        details.innerHTML='<dl>'+rows.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+
          '</dl><p class="p1-footnote">'+(growth?'Fixed order · 100 users · 100 min':current.success.toLocaleString('en-US')+' of 10,000 sessions had no outage.')+'</p>';
        body.innerHTML=orbitFigure(chart,id);
        actions.firstElementChild.onclick=()=>save('FALAK_'+info.id+'_probability.svg',orbitSVG(chart,id,true),'image/svg+xml');
        body.querySelector('.p1-figure').onclick=actions.lastElementChild.onclick=()=>pair.expand(chart,id);
      });
      return;
    }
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
      if(id==='orbits')this.$('.p1-math').textContent='03A · Visibility     /     03B · Uninterrupted service';
      actions.innerHTML='<button title="Download CSV" aria-label="Download CSV">'+icon('download')+' CSV</button>'+
        '<button class="p1-save" aria-label="Download reference Python" title="Download reference Python">'+icon('download')+' .py</button>';
      const download=actions.querySelector('.p1-save');
      download.onclick=async()=>{
        download.disabled=true;
        try{
          const src=await pythonSource(id,this.files);
          if(revision===this.revision)save('FALAK_'+id+'.py',src.code,'text/plain;charset=utf-8');
        }catch(err){
          if(revision===this.revision)this.$('.p1-caption').textContent=err.message;
        }finally{download.disabled=false}
      };
      view.innerHTML=`<div class="p1-data"><select aria-label="Data file">${inputs[id].map(k=>`<option value="${k}">${fields[k][0]}</option>`).join('')}</select>
        <p class="p1-caption"></p><div class="p1-spread" tabindex="0"></div>
        <div class="p1-rows"><span></span><button aria-label="Previous rows">${icon('back')}</button><button aria-label="Next rows">${icon('next')}</button></div></div>`;
      const select=view.querySelector('select');
      select.onchange=()=>this.table(select.value);
      if(id==='orbits'&&trial.metric==='service')select.value='split_trials';
      this.table(select.value);
      return;
    }
  }
  table(key){
    const csv=this.files[key],lines=csv.trimEnd().split(/\r?\n/),keys=lines.shift().split(',');
    if(key==='layouts')keys.unshift('layout_id');
    const body=this.$('.p1-spread'),[prev,next]=this.study.querySelectorAll('.p1-rows button');
    this.$('.p1-actions button').onclick=()=>{
      const data=key==='layouts'?[keys.join(','),...lines.map((line,i)=>i+','+line)].join('\n')+'\n':csv;
      save('FALAK_'+key+'.csv',data,'text/csv;charset=utf-8');
    };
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
    if(this.viewer.open)this.viewer.close();
  }
  dispose(){this.stop();this.trials.clear();this.cache.clear()}
}
