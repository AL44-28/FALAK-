import {icon,piece,star} from './art.js?v=build-1';
import {Board} from './board.js?v=build-1';
import {limits,colors,duration,letters,clamp,satCount,userCount,citiesOn,clock,pct,initial,plane,
  setSatellites,setUsers,setCity,addPlane,removePlane,validDesign} from './model.js?v=build-1';
import {missions,starter,evaluate} from './challenges.js?v=build-1';
import {chartShell,updateCharts,plot} from './charts.js?v=build-1';

const clone=s=>JSON.parse(JSON.stringify(s));
const get=async path=>{
  const response=await fetch(new URL('../'+path,import.meta.url));
  if(!response.ok)throw Error('Could not load the FALAK model.');
  return response.json();
};
const progressKey='falak.whatif.missions.1';
const action=(key,name,glyph,show=false)=>`<button type="button" data-do="${key}" title="${name}" aria-label="${name}">${icon(glyph)}${show?'<span>'+name+'</span>':''}</button>`;
function stepper(key,title){
  return `<div class="wi-stepper">
  <button type="button" data-change="${key}" data-dir="-1" aria-label="Decrease ${title}">${icon('minus',15)}</button>
  <input type="number" step="1" inputmode="numeric" data-count="${key}" aria-label="${title}">
  <button type="button" data-change="${key}" data-dir="1" aria-label="Increase ${title}">${icon('plus',15)}</button></div>`;
}
function inventory(type,name){
  const sat=type==='sat';
  const note=sat?'Drag a satellite onto an orbit':'Drag a user onto a city';
  return `<div class="wi-panel wi-box wi-${type}-box">
    <button class="wi-piece" type="button" data-token="${type}" aria-label="${note}" title="${note}">${piece(type)}<i aria-hidden="true">⠿</i></button>
    <h2>${name}</h2>${stepper(type,name.toLowerCase())}
  </div>`;
}
function shell(m){
  return `<header class="wi-heading">
   <div class="wi-intro"><h1>What If<span>?</span></h1><span>Drag satellites to orbits and users to cities.</span></div>
   <div class="wi-tools">
    ${action('undo','Undo','undo')}${action('random','Shuffle','dice',true)}${action('reset','Reset','reset',true)}
    <button data-do="missions" class="wi-missions">${star(19)} Missions <b>0/3</b></button>
   </div>
  </header>
  <div class="wi-goal" hidden><div>${star()}<b></b><span></span></div><strong></strong>
    ${action('free','Return to free play','close')}</div>
  <div class="wi-grid">
    <aside class="wi-build" aria-label="Build a constellation">
      <div class="wi-inventory">${inventory('sat','Satellites')}${inventory('users','Users')}</div>
      <section class="wi-panel wi-orbits">
       <header><h2>Orbits</h2><button class="wi-add" data-do="add" aria-label="Add orbit" title="Add orbit">${icon('plus',18)}</button></header>
       <div class="wi-planes"></div>
       <div class="wi-row wi-beams"><span>${icon('beam',16)} Beams / sat</span>${stepper('beams','beams per satellite')}</div>
      </section>
      <section class="wi-panel wi-city-panel">
       <header><h2>Cities</h2><button data-do="all" class="wi-all">Select all</button></header>
       <div class="wi-city-list">${m.regions.map(({name},i)=>`
        <div class="wi-row" data-place="${i}">
         <button class="wi-tick" data-town="${i}"><i>${icon('check',13)}</i>${name}</button>
         ${stepper('city-'+i,name+' users')}
        </div>`).join('')}</div>
      </section>
    </aside>
    <section class="wi-game" aria-label="Interactive Saudi constellation">
      <div class="wi-stage">
        <div class="wi-board-header"><div class="wi-linked"><i></i><span>Calculating…</span></div>
         ${action('expand','Expand map','expand')}</div>
        <button class="wi-mobile-stat" data-do="stats"><b>—</b> delivered ${icon('down',14)}</button>
        <svg class="wi-board" viewBox="0 0 760 600" aria-label="Saudi Arabia · schematic orbit view" role="group"></svg>
        <div class="wi-board-footer"><div class="wi-legend"></div><span>Orbit schematic</span></div>
        <div class="wi-pop" role="status" hidden></div>
      </div>
      <div class="wi-playback">
        ${action('play','Play','play')}
        <div class="wi-clock"><b>00:00</b><span> / 100 min</span></div>
        <div class="wi-track"><svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true"><path class="wi-area"/></svg>
         <input type="range" aria-label="Simulation time in seconds" min="0" max="${duration-1}" value="0" step="1"></div>
        <select aria-label="Playback speed" class="wi-speed"><option value="1">1×</option><option value="10" selected>10×</option><option value="30">30×</option><option value="60">60×</option><option value="120">120×</option></select>
      </div>
    </section>
    <aside class="wi-charts" aria-label="100 minute probabilities">${chartShell}</aside>
  </div>
  <dialog class="wi-dialog" aria-labelledby="wi-dialog-title"></dialog>
  <div class="wi-msg" role="status" hidden></div>`;
}
export class WhatIf{
  static async load(host,radio){
    const [manifest,catalog,geo]=await Promise.all([get('data/enhancement/beam-schedule.json'),
      get('data/falak-15-satellites.omm.json'),get('assets/saudi.geojson')]);
    return new WhatIf(host,{manifest,template:catalog[0],radio},geo);
  }
  constructor(host,source,geo){
    this.host=host;
    this.source=source;
    this.m=source.manifest;
    this.s=initial(this.m);
    this.dist='pmf';
    this.time=0;this.speed=10;
    this.playing=false;this.visible=false;
    this.history=[];this.version=0;
    this.wins=new Set();
    try{
      const won=JSON.parse(localStorage.getItem(progressKey)||'[]');
      this.wins=new Set(won.filter(i=>[1,2,3].includes(i)));
    }catch{}
    host.innerHTML=shell(this.m);
    this.board=new Board(this.$('.wi-board'),this.m,geo,source.template);
    this.dialog=this.$('dialog');
    this.bind();
    this.refresh();
  }
  $(selector){return this.host.querySelector(selector)}
  all(selector){return this.host.querySelectorAll(selector)}
  show(){this.visible=true;this.draw()}
  hide(){
    this.visible=false;this.pause();this.expand(false);
    this.dialog.close();
    this.cancelDrag();
  }
  change(fn,resetTime=false){
    const next=clone(this.s);
    fn(next);
    if(!validDesign(next)||JSON.stringify(next)===JSON.stringify(this.s)){this.sync();if(this.result)this.score();return}
    this.history.push(this.s);
    if(this.history.length>70)this.history.shift();
    this.s=next;
    if(resetTime){this.time=0;this.pause()}
    this.refresh();
  }
  edit(key,value){
    if(!Number.isInteger(value)){this.sync();if(this.result)this.score();return}
    const control=this.$('[data-count="'+key+'"]');
    const accepted=clamp(value,+control.min,+control.max);
    if(accepted!==value)this.message(control.getAttribute('aria-label')+' · '+control.min+'–'+control.max);
    value=accepted;
    const [kind,num]=key.split('-');
    this.change(s=>{
      if(kind==='sat')setSatellites(s,value);
      if(kind==='users')setUsers(s,value);
      if(kind==='city')setCity(s,+num,value);
      if(kind==='orbit')s.planes.find(p=>p.id===+num).count=value;
      if(kind==='beams')s.beams=value;
    });
  }
  toggleCity(id){
    const n=this.s.users[id];
    if(n&&citiesOn(this.s)===1)return this.message('Keep one city active.');
    if(!n&&userCount(this.s)===limits.users)return this.message('Reduce the user count first.');
    this.change(s=>setCity(s,id,n?0:this.m.regions[id].user_count));
  }
  setControl(key,n,min,max){
    const input=this.$('[data-count="'+key+'"]');
    input.value=n;input.min=min;input.max=max;
    input.previousElementSibling.disabled=n<=min;
    input.nextElementSibling.disabled=n>=max;
  }
  sync(){
    const s=this.s,sats=satCount(s),users=userCount(s),active=citiesOn(s);
    this.setControl('sat',sats,s.planes.length,limits.satellites);
    this.setControl('users',users,active,limits.users);
    this.setControl('beams',s.beams,1,limits.beams);
    this.$('[data-do="undo"]').disabled=!this.history.length;
    this.$('[data-do="add"]').disabled=s.planes.length>=limits.planes;
    const header=this.$('.wi-all');
    header.disabled=active===s.users.length;
    header.textContent=header.disabled?'All selected':'Select all';
    const planes=this.$('.wi-planes'),set=s.planes.map(({id})=>id).join('-');
    if(planes.dataset.set!==set){
      planes.dataset.set=set;
      planes.innerHTML=s.planes.map(({id})=>`
       <div class="wi-row" data-orbit="${id}" style="--orbit:${colors[id]}">
        <button class="wi-edit" data-ring="${id}" title="Edit orbit ${letters[id]}" aria-label="Edit orbit ${letters[id]}">
         ${icon('orbit',23)}<span>Orbit ${letters[id]}<small></small></span>${icon('settings',14)}
        </button>${stepper('orbit-'+id,'orbit '+letters[id]+' satellites')}
       </div>`).join('');
    }
    for(const p of s.planes){
      this.setControl('orbit-'+p.id,p.count,1,limits.satellites-sats+p.count);
      this.$('[data-orbit="'+p.id+'"] small').textContent=p.alt+' km';
    }
    s.users.forEach((v,i)=>{
      const row=this.$('[data-place="'+i+'"]');
      const button=row.querySelector('button');
      button.setAttribute('aria-pressed',String(!!v));
      row.classList.toggle('wi-off',!v);
      this.setControl('city-'+i,v,v?1:0,limits.users-users+v);
    });
    this.$('.wi-legend').innerHTML=s.planes.map(p=>`<button data-ring="${p.id}" style="--orbit:${colors[p.id]}"><i></i>Orbit ${letters[p.id]}</button>`).join('');
    this.$('.wi-missions b').textContent=this.wins.size+'/3';
    const goal=this.$('.wi-goal');
    goal.hidden=!s.mission;
    goal.querySelector('b').textContent=missions[s.mission].name;
    goal.querySelector('span').textContent=missions[s.mission].goal;
    goal.querySelector('strong').textContent='';
    goal.classList.remove('wi-won');
  }
  refresh(){
    this.sync();
    this.result=null;
    this.board.build(this.s);
    this.draw();
    this.host.classList.add('wi-busy');
    this.$('.wi-mobile-stat b').textContent='…';
    this.$('.wi-charts').setAttribute('aria-busy','true');
    this.$('.wi-pop').hidden=true;
    this.version++;
    clearTimeout(this.delay);
    this.delay=setTimeout(()=>this.run(),55);
  }
  async run(){
    if(this.working)return;
    const version=this.version,design=this.s;
    this.working=true;
    if(!this.fallback){
      try{
        let source;
        if(!this.worker){
          this.worker=new Worker(new URL('./worker.js?v=build-1',import.meta.url),{type:'module'});
          source=this.source;
          this.worker.onmessage=({data})=>this.receive(data);
          this.worker.onerror=event=>{
            event.preventDefault();
            this.fallback=true;this.worker.terminate();this.working=false;this.run();
          };
        }
        this.worker.postMessage({version,design,source});return;
      }catch{this.fallback=true}
    }
    try{
      const {Engine}=await import('./engine.js?v=build-1');
      this.engine??=new Engine(this.source);
      this.receive({version,result:this.engine.run(design)});
    }catch(error){this.receive({version,error:error.message})}
  }
  receive({version,result,error}){
    this.working=false;
    if(version!==this.version){clearTimeout(this.delay);this.run();return}
    if(error){
      this.$('.wi-linked span').textContent='No result';
      this.$('.wi-pop').hidden=false;
      this.$('.wi-pop').innerHTML='Could not calculate. <button data-do="retry">Retry</button>';
      this.$('.wi-charts').setAttribute('aria-busy','false');
      return;
    }
    this.result=result;
    updateCharts(this.host,result,this.s,this.m,this.dist);
    this.host.classList.remove('wi-busy');
    this.$('.wi-mobile-stat b').textContent=pct(result.probability);
    this.$('.wi-charts').setAttribute('aria-busy','false');
    this.score();this.draw();
  }
  score(){
    const status=evaluate(this.s,this.result);
    if(!status)return;
    const goal=this.$('.wi-goal');
    goal.classList.toggle('wi-won',status.passed);
    goal.querySelector('strong').textContent=status.hint||pct(status.lowest)+' / '+pct(status.target);
    if(!status.passed||this.wins.has(this.s.mission))return;
    this.wins.add(this.s.mission);
    try{localStorage.setItem(progressKey,JSON.stringify([...this.wins]))}catch{}
    this.$('.wi-missions b').textContent=this.wins.size+'/3';
    this.message('Mission complete · '+missions[this.s.mission].name,true);
  }
  draw(){
    // Keep accelerated round-robin allocation from flashing on screen.
    // Pausing and seeking always show the exact selected second.
    const slowLinks=this.playing&&this.speed>1&&this.s.beams<citiesOn(this.s);
    const now=performance.now(),r=this.result;
    if(!slowLinks||this.lastReport!==r||!this.updated||now-this.updated>=510){
      this.sample=Math.floor(this.time);this.lastReport=r;this.updated=now;
    }
    const t=this.sample;
    this.board.frame(this.time,r,t);
    this.$('.wi-linked span').textContent=r?r.linked[t]+' / '+userCount(this.s)+' users linked':'Calculating…';
    this.$('.wi-linked').classList.toggle('empty',!!r&&!r.linked[t]);
    this.$('.wi-clock b').textContent=clock(t);
    const bar=this.$('.wi-track input');
    bar.value=t;bar.setAttribute('aria-valuetext',clock(t));
    bar.style.setProperty('--played',(100*t/(duration-1))+'%');
  }
  pause(){
    cancelAnimationFrame(this.raf);
    const wasPlaying=this.playing;this.playing=false;
    if(wasPlaying)this.draw();
    const b=this.$('[data-do="play"]');b.innerHTML=icon('play',19);
    b.title='Play';b.setAttribute('aria-label','Play');
  }
  play(){
    if(this.playing){this.pause();return}
    if(this.time>=duration-1)this.time=0;
    this.updated=0;
    this.playing=true;
    const b=this.$('[data-do="play"]');b.innerHTML=icon('pause',19);
    b.title='Pause';b.setAttribute('aria-label','Pause');
    let then=performance.now();
    const tick=now=>{
      if(!this.playing||!this.visible)return;
      if(!document.hidden&&now-then>=32){
        this.time=Math.min(duration-1,this.time+this.speed*Math.min(now-then,160)/1000);
        then=now;this.draw();
      }
      if(this.time>=duration-1){this.pause();return}
      this.raf=requestAnimationFrame(tick);
    };
    this.raf=requestAnimationFrame(tick);
  }
  expand(on){
    this.host.classList.toggle('wi-wide',on);
    const b=this.$('[data-do="expand"]');
    b.title=on?'Collapse map':'Expand map';b.setAttribute('aria-label',b.title);
    b.innerHTML=icon(on?'shrink':'expand');
    for(const el of this.all('.wi-build,.wi-charts,.wi-heading,.wi-goal'))el.inert=on;
  }
  message(text,won=false){
    const pop=this.$('.wi-msg');
    clearTimeout(this.alertTimer);
    pop.hidden=false;
    pop.classList.toggle('wi-reward',won);
    pop.innerHTML=won?star(28):'';
    pop.append(document.createTextNode(text));
    this.alertTimer=setTimeout(()=>pop.hidden=true,won?4100:2400);
  }
  modal(title,body){
    this.pause();
    this.dialog.innerHTML=`<header><h2 id="wi-dialog-title">${title}</h2>${action('close','Close','close')}</header>${body}`;
    this.dialog.showModal();
  }
  editPlane(id){
    const p=this.s.planes.find(p=>p.id===id);
    const range=(key,label,min,max,unit,step=1)=>`<label class="wi-tune">${label}<output>${p[key]}${unit}</output>
      <input name="${key}" aria-label="${label}" type="range" min="${min}" max="${max}" step="${step}" value="${p[key]}" data-unit="${unit}"></label>`;
    this.modal('Orbit '+letters[id],`<form class="wi-tuning" style="--orbit:${colors[id]}">
      ${range('alt','Altitude',400,1600,' km',25)}${range('inc','Inclination',0,90,'°')}
      ${range('shift','Phase offset',-180,180,'°')}
      <label class="wi-node">Ascending node (°)<input type="number" name="node" required min="0" max="359.999" step="any" value="${p.node}"></label>
      <footer><button type="button" data-do="remove" ${this.s.planes.length===1?'disabled':''} title="Redistribute satellites to the remaining orbits">Remove orbit</button>
      <button class="wi-primary" type="submit">Apply</button></footer></form>`);
    const form=this.$('.wi-tuning');
    form.oninput=({target})=>{if(target.type==='range')target.previousElementSibling.value=target.value+target.dataset.unit};
    form.querySelector('[data-do="remove"]').onclick=()=>{
      this.dialog.close();this.change(s=>removePlane(s,id));this.message('Satellites redistributed.');
    };
    form.onsubmit=e=>{
      e.preventDefault();const fields=new FormData(form);this.dialog.close();
      this.change(s=>{
        const current=s.planes.find(a=>a.id===id);
        for(const [k,v] of fields)current[k]=Number(v);
      });
    };
  }
  missionList(){
    this.modal('Missions',`<div class="wi-choices">${missions.map((m,i)=>`<button data-mission="${i}" class="${this.wins.has(i)?'earned':''}">
      <i>${i?star(23):icon('game',25)}</i>
      <span><b>${m.name}${this.s.mission===i?' · Current':''}</b><small>${m.goal}</small></span>
      ${this.wins.has(i)?icon('check'):icon('right')}</button>`).join('')}</div>`);
  }
  start(id){
    this.dialog.close();
    if(id===this.s.mission)return;
    if(!this.s.mission)this.free=clone(this.s);
    this.change(s=>Object.assign(s,id?starter(this.m,id):clone(this.free||initial(this.m))),true);
  }
  shuffle(){
    this.change(s=>{
      const pick=(a,b)=>Math.floor(a+Math.random()*(b-a+1));
      s.beams=pick(1,5);s.planes=Array.from({length:pick(1,3)},(_,i)=>({
        ...plane(this.m,i,pick(3,8)),alt:pick(11,21)*50,inc:pick(23,36),shift:pick(-90,90)}));
      if(!s.mission){
        s.users=s.users.map(()=>Math.random()<.17?0:pick(1,11)*5);
        if(!userCount(s))s.users[0]=30;
      }
    },true);
  }
  help(){
    this.modal('How it works',`<dl class="wi-help">
      <div><dt>Build</dt><dd>Drag a satellite to an orbit or a user to a city. Tap an orbit to tune it.</dd></div>
      <div><dt>Packet delivery</dt><dd>Expected two-way success for a random user and second. Includes beam limits and the FALAK radio model.</dd></div>
      <div><dt>Satellites in view</dt><dd>X counts satellites at elevation ≥ 10°. PMF gives P(X = x). CDF gives P(X ≤ x).</dd></div>
      <div><dt>Sandbox model</dt><dd>100 min · 1 s samples · SGP4 · city centers. One beam per city, up to ${this.result?.capacity??48} users per beam. Longest wait first.</dd></div>
    </dl>`);
  }
  cancelDrag(){
    this.drag?.ghost?.remove();
    this.drag=null;
    this.host.removeAttribute('data-drag');
    this.all('.wi-drop').forEach(n=>n.classList.remove('wi-drop'));
  }
  dragMove(e){
    const d=this.drag;
    if(!d||d.pointer!==e.pointerId)return;
    if(!d.ghost){
      if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
      this.host.dataset.drag=d.type;
      d.ghost=document.createElement('div');
      d.ghost.className='wi-ghost';d.ghost.innerHTML=piece(d.type);
      this.host.append(d.ghost);
    }
    const {clientX:x,clientY:y}=e;
    d.ghost.style.transform='translate('+(x-31)+'px,'+(y-23)+'px)';
    const el=document.elementFromPoint(x,y);
    const keys=d.type==='sat'?['ring','orbit']:['town','place'];
    const target=el?.closest('[data-'+keys[0]+'],[data-'+keys[1]+']');
    const id=target?Number(target.dataset[keys[0]]??target.dataset[keys[1]]):
      el?.closest('.wi-stage')?this.board.nearest(d.type,x,y):-1;
    if(id===d.id)return;
    d.id=id;
    this.all('.wi-drop').forEach(n=>n.classList.remove('wi-drop'));
    if(id!==-1)for(const key of keys)this.all('[data-'+key+'="'+id+'"]').forEach(n=>n.classList.add('wi-drop'));
  }
  drop(e){
    if(!this.drag||e.pointerId!==this.drag.pointer)return;
    this.dragMove(e);
    const {id,type,ghost}=this.drag;
    this.cancelDrag();
    if(!ghost)return;
    this.suppressClick=true;
    setTimeout(()=>this.suppressClick=false,0);
    if(id==null||id<0)return;
    if(type==='sat'){
      if(satCount(this.s)>=limits.satellites)return this.message('Maximum 32 satellites.');
      this.change(s=>s.planes.find(p=>p.id===id).count++);
    }else{
      if(userCount(this.s)>=limits.users)return this.message('Maximum 500 users.');
      this.change(s=>s.users[id]++);
    }
    const spark=document.createElement('div');
    spark.className='wi-arrival';
    spark.setAttribute('aria-hidden','true');
    spark.textContent='+1';
    spark.style.left=e.clientX+'px';spark.style.top=e.clientY+'px';
    this.host.append(spark);
    setTimeout(()=>spark.remove(),750);
  }
  bind(){
    const h=this.host;
    const commands={
      reset:()=>{this.pause();this.time=0;this.change(s=>Object.assign(s,starter(this.m,s.mission)));this.draw()},
      undo:()=>{if(this.history.length){this.s=this.history.pop();this.refresh()}},
      all:()=>this.change(s=>{
        for(let i=0;i<s.users.length;i++)if(!s.users[i]){
          if(userCount(s)>=limits.users)setUsers(s,limits.users-1);
          setCity(s,i,this.m.regions[i].user_count);
        }
      }),
      stats:()=>this.$('.wi-charts').scrollIntoView({block:'start'}),
      add:()=>this.change(s=>addPlane(s,this.m)),random:()=>this.shuffle(),
      missions:()=>this.missionList(),free:()=>this.start(0),
      close:()=>this.dialog.close(),play:()=>this.play(),help:()=>this.help(),
      expand:()=>this.expand(!h.classList.contains('wi-wide')),retry:()=>this.refresh()
    };
    h.addEventListener('click',e=>{
      if(this.suppressClick)return;
      const el=e.target.closest('button,[data-town],[data-ring]');
      if(!el||el.disabled)return;
      const d=el.dataset;
      if(d.do)return commands[d.do]?.();
      if(d.town!=null)return this.toggleCity(+d.town);
      if(d.ring!=null)return this.editPlane(+d.ring);
      if(d.change){
        const input=this.$('[data-count="'+d.change+'"]');
        return this.edit(d.change,input.valueAsNumber+Number(d.dir));
      }
      if(d.mission!=null)return this.start(+d.mission);
      if(d.token)return this.message(el.title);
      if(d.dist){
        this.dist=d.dist;
        for(const b of this.all('[data-dist]'))b.setAttribute('aria-pressed',String(b===el));
        if(this.result)plot(this.$('.wi-plot'),this.result.pmf,this.dist);
        this.$('.wi-law span').textContent='P(X ≥ 1)';
        this.$('[data-v="seen"]').textContent=this.result?pct(1-this.result.pmf[0]):'—';
      }
    });
    h.addEventListener('input',({target})=>{
      if(target.dataset.count&&target.value!==''&&target.validity.valid)this.edit(target.dataset.count,target.valueAsNumber);
    });
    h.addEventListener('focusout',({target})=>{
      if(target.dataset.count&&(target.value===''||!target.validity.valid))this.edit(target.dataset.count,target.valueAsNumber);
    });
    h.addEventListener('keydown',e=>{
      if(e.target.dataset.count&&e.key==='Enter')e.target.blur();
      if(e.target.matches('.wi-town')&&['Enter',' '].includes(e.key)){
        e.preventDefault();this.toggleCity(+e.target.dataset.town);
      }
    });
    h.addEventListener('pointerdown',e=>{
      const token=e.target.closest('[data-token]');
      if(!token||!e.isPrimary||e.button!==0)return;
      this.cancelDrag();
      this.drag={x:e.clientX,y:e.clientY,pointer:e.pointerId,type:token.dataset.token};
      token.setPointerCapture(e.pointerId);
    });
    h.addEventListener('pointermove',e=>this.dragMove(e));
    h.addEventListener('pointerup',e=>this.drop(e));
    h.addEventListener('pointercancel',()=>this.cancelDrag());
    h.addEventListener('lostpointercapture',()=>this.cancelDrag());
    const chart=this.$('.wi-plot');
    const inspect=e=>{
      const bar=e?.target.closest('[data-bin]');
      if(!this.result)return;
      this.$('.wi-law span').textContent=bar?.dataset.caption??'P(X ≥ 1)';
      this.$('[data-v="seen"]').textContent=bar?.dataset.value??pct(1-this.result.pmf[0]);
    };
    chart.onpointerover=inspect;chart.addEventListener('focusin',inspect);
    chart.onpointerleave=()=>inspect();chart.addEventListener('focusout',()=>inspect());
    this.$('.wi-track input').oninput=e=>{this.pause();this.time=+e.target.value;this.draw()};
    this.$('.wi-speed').onchange=e=>this.speed=+e.target.value;
    this.dialog.onclick=e=>{
      if(e.target!==this.dialog)return;
      const r=this.dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();
    };
    document.addEventListener('keydown',e=>{
      if(!this.visible||this.dialog.open)return;
      if(e.key==='Escape'){this.cancelDrag();this.expand(false)}
      if(e.key===' '&&!e.repeat&&e.target===document.body){e.preventDefault();this.play()}
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause()});
  }
}
