const names={
 continuity:{title:'Connection continuity',concept:'CONDITIONAL PROBABILITY',tabs:['continuity','backup'],first:'continuity'},
 satellite:{title:'Satellite link',concept:'SNR · SIGNAL STATISTICS',tabs:['distribution','remaining','signal','spectrum'],first:'distribution'},
 users:{title:'Regional users',concept:'CATEGORICAL PMF',tabs:['users'],first:'users'},
 packets:{title:'Packet delivery',concept:'BERNOULLI · BINOMIAL',tabs:['packet','spectrum'],first:'packet'},
 handover:{title:'Handover candidates',concept:'CONDITIONAL PROBABILITY · MARKOV',tabs:['backup','remaining'],first:'backup'},
 engine:{title:'Probability engine',concept:'MODEL RESULTS',tabs:['continuity','users','distribution','backup','remaining','signal','spectrum','packet'],first:'continuity'}
};
const percent=v=>!Number.isFinite(v)?'—':v>0&&v<.001?'<0.1%':v<1&&v>.999?'>99.9%':`${(v*100).toFixed(1)}%`;
const time=t=>`${String(Math.floor(t/3600)).padStart(2,'0')}:${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;

/** One analysis surface, opened from the physical object or its decision card. */
export class ContextPanels{
 constructor(dialog,analysis,sim,callbacks){
  this.dialog=dialog;this.analysis=analysis;this.sim=sim;this.cb=callbacks;
  dialog.querySelector('#closeAnalysis').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
  dialog.addEventListener('close',()=>{document.body.classList.remove('analysis-open');const target=this.origin?.isConnected?this.origin:document.getElementById('openContinuity');target?.focus({preventScroll:true})});
  document.querySelectorAll('[data-insight]').forEach(button=>{
   button.addEventListener('click',()=>this.open(button.dataset.insight,button));
   if(button.getAttribute('role')==='button')button.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();this.open(button.dataset.insight,button)}});
  });
 }
 open(kind,origin=document.activeElement){
  const context=names[kind]||names.engine;
  this.cb.pause();this.origin=origin;this.kind=kind;
  const userMap=document.getElementById('userMapDialog');if(userMap?.open)userMap.close();
  if(kind==='packets'){
   const s=this.cb.state(),u=this.sim.regionSnapshot(s.time,s.region).users.find(u=>u.id===s.user);
   if(u?.serving_index!=null)this.cb.satellite(u.serving_index);
  }
  if(kind==='handover')this.analysis.setPrimary(this.cb.state().sat);
  this.dialog.dataset.context=kind;
  document.getElementById('analysisTitle').textContent=context.title;
  document.getElementById('analysisConcept').textContent=context.concept;
  this.analysis.host.querySelectorAll('[data-analysis]').forEach(b=>b.hidden=!context.tabs.includes(b.dataset.analysis));
  this.analysis.host.querySelector('.analysis-tabs').hidden=context.tabs.length===1;
  const model=this.analysis.$('networkDesign');model.hidden=kind!=='engine';
  model.querySelector('details').open=false;
  this.analysis.selectAnalysis(context.first,false);
  document.body.classList.add('analysis-open');
  if(!this.dialog.open)this.dialog.showModal();
  this.dialog.scrollTop=0;
  this.update();this.analysis.refreshVisible();
 }
 update(snapshot){
  const s=this.cb.state(),regional=snapshot||this.sim.regionSnapshot(s.time,s.region),user=regional.users.find(u=>u.id===s.user),m=this.sim.meta;
  const element=id=>document.getElementById(id),count=regional.users.filter(u=>u.serving_index!=null).length;
  element('insightUserValue').textContent=`${count} / ${regional.users.length}`;
  element('insightUserDetail').textContent=`${m.regions[s.region].name} · connected now`;
  element('insightPacketValue').textContent=percent(user?.p_success||0);
  element('insightPacketDetail').textContent=`User ${s.user} · ${user?.serving_satellite||'no allocated link'}`;
  element('insightCopies').textContent=`${this.sim.config.copies} copies`;
  const continuity=this.analysis.continuity,scope=continuity?.selection;
  const current=scope?.region===s.region&&scope?.user===s.user&&scope?.period===this.analysis.period&&continuity.satellite_indices.every((sat,i)=>sat===this.analysis.triple[i]);
  element('insightOrbitValue').textContent=current?'+'+(continuity.gain*100).toFixed(1)+' pp':'—';
  element('insightOrbitDetail').textContent=current?`User ${s.user} · ${percent(continuity.two.availability)} → ${percent(continuity.three.availability)} eligible time`:'Comparing the same user and window…';
  element('insightOrbitStatus').textContent='2 → 3';
  const r=this.analysis.result,j=r?.joint,valid=r?.selection.region===s.region&&r?.selection.period===this.analysis.period&&r?.selection.triple[0]===s.sat;
  const recommendation=valid?this.analysis.recommended:null;
  element('insightHandoverValue').textContent=recommendation==null?(valid?(j?.absent?'No backup':'Not required'):'Evaluating…'):m.satellites[recommendation].name;
  element('insightHandoverDetail').textContent=valid&&j?.absent?`${percent(Math.max(j.b||0,j.c||0))} eligible when ${m.satellites[s.sat].name} is absent`:`${m.satellites[s.sat].name} · 3-hour comparison`;
  element('insightPeriod').value=String(this.analysis.period);
  if(this.dialog.open)element('analysisContext').textContent=`${m.regions[s.region].name}${this.kind==='users'?'':' / '+m.satellites[s.sat].name} / User ${s.user} · T+${time(s.time)}`;
 }
}
