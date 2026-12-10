const names={
 satellite:{title:'Satellite link',concept:'SNR · SIGNAL STATISTICS',tabs:['distribution','remaining','signal','spectrum'],first:'distribution'},
 users:{title:'Regional users',concept:'CATEGORICAL PMF',tabs:['users'],first:'users'}
};
const time=t=>`${String(Math.floor(t/3600)).padStart(2,'0')}:${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;

/** One analysis surface, opened from the physical object or its decision card. */
export class ContextPanels{
 constructor(dialog,analysis,sim,callbacks){
  this.dialog=dialog;this.analysis=analysis;this.sim=sim;this.cb=callbacks;
  dialog.querySelector('#closeAnalysis').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
  dialog.addEventListener('close',()=>{document.body.classList.remove('analysis-open');const target=this.origin?.isConnected?this.origin:document.getElementById('satSelect');target?.focus({preventScroll:true})});
 }
 open(kind,origin=document.activeElement){
  const context=names[kind];
  if(!context)return;
  this.cb.pause();this.origin=origin;this.kind=kind;
  const userMap=document.getElementById('userMapDialog');if(userMap?.open)userMap.close();
  this.dialog.dataset.context=kind;
  document.getElementById('analysisTitle').textContent=context.title;
  document.getElementById('analysisConcept').textContent=context.concept;
  this.analysis.host.querySelectorAll('[data-analysis]').forEach(b=>b.hidden=!context.tabs.includes(b.dataset.analysis));
  this.analysis.host.querySelector('.analysis-tabs').hidden=context.tabs.length===1;
  this.analysis.selectAnalysis(context.first,false);
  document.body.classList.add('analysis-open');
  if(!this.dialog.open)this.dialog.showModal();
  this.dialog.scrollTop=0;
  this.update();this.analysis.refreshVisible();
 }
 update(){
  const s=this.cb.state(),m=this.sim.meta;
  if(this.dialog.open)document.getElementById('analysisContext').textContent=`${m.regions[s.region].name}${this.kind==='users'?'':' / '+m.satellites[s.sat].name} / User ${s.user} · T+${time(s.time)}`;
 }
}
