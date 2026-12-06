const names={
 orbits:{title:'Orbital design',concept:'BERNOULLI · EXPECTED VALUE',tabs:['phases'],first:'phases'},
 satellite:{title:'Satellite link',concept:'SNR · SIGNAL STATISTICS',tabs:['distribution','remaining','signal'],first:'distribution'},
 users:{title:'Regional users',concept:'CATEGORICAL PMF',tabs:['users'],first:'users'},
 packets:{title:'Packet delivery',concept:'BERNOULLI · BINOMIAL',tabs:['packet','spectrum'],first:'packet'},
 handover:{title:'Handover candidates',concept:'CONDITIONAL PROBABILITY',tabs:['backup','remaining'],first:'backup'},
 network:{title:'Network design',concept:'MODEL PARAMETERS',tabs:['phases'],first:'phases'},
 engine:{title:'Probability engine',concept:'MODEL RESULTS',tabs:['phases','users','distribution','backup','remaining','signal','spectrum','packet'],first:'phases'}
};
const percent=v=>!Number.isFinite(v)?'—':v>0&&v<.001?'<0.1%':v<1&&v>.999?'>99.9%':`${(v*100).toFixed(1)}%`;
const time=t=>`${String(Math.floor(t/3600)).padStart(2,'0')}:${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;

/** One analysis surface, opened from the physical object or its decision card. */
export class ContextPanels{
 constructor(dialog,analysis,sim,callbacks){
  this.dialog=dialog;this.analysis=analysis;this.sim=sim;this.cb=callbacks;
  dialog.querySelector('#closeAnalysis').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
  dialog.addEventListener('close',()=>{document.body.classList.remove('analysis-open');const target=this.origin?.isConnected?this.origin:document.getElementById('openOrbitalDesign');target?.focus({preventScroll:true})});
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
  const model=this.analysis.$('networkDesign');model.hidden=kind!=='network';
  model.querySelector('details').open=kind==='network';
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
  const design=this.sim.design,metric=design?.metrics;
  element('insightOrbitValue').textContent=metric?`+${((metric.baseline.outage_fraction-metric.optimized.outage_fraction)*100).toFixed(2)} pp`:'10 satellites';
  element('insightOrbitDetail').textContent=metric?'24 h availability gain · default RF':'Active orbital design';
  element('insightOrbitStatus').textContent=design?.enabled?'Adopted':'Recorded';
  const study=this.sim.availabilityStudy;
  if(study){
   element('insightOrbitValue').textContent=percent(study.baseline.minimum_user_availability);
   element('insightOrbitDetail').textContent='Lowest user availability · 24 h · default RF';
   element('insightOrbitStatus').textContent='Target 95%';
  }

  const r=this.analysis.result,j=r?.joint,valid=r?.selection.region===s.region&&r?.selection.period===this.analysis.period&&r?.selection.triple[0]===s.sat;
  const recommendation=valid?this.analysis.recommended:null;
  element('insightHandoverValue').textContent=recommendation==null?(valid?(j?.absent?'No backup':'Not required'):'Evaluating…'):m.satellites[recommendation].name;
  element('insightHandoverDetail').textContent=valid&&j?.absent?`${percent(Math.max(j.b||0,j.c||0))} eligible when ${m.satellites[s.sat].name} is absent`:`${m.satellites[s.sat].name} · 3-hour comparison`;
  element('insightPeriod').value=String(this.analysis.period);
  if(this.dialog.open)element('analysisContext').textContent=`${m.regions[s.region].name}${this.kind==='users'?'':' / '+m.satellites[s.sat].name} / User ${s.user} · T+${time(s.time)}`;
 }
}
