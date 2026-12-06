import {analyzeContinuity} from './continuity-analysis.js?v=continuity-20261206';
import {renderContinuityTimeline} from './continuity-plot.js?v=continuity-20261206';
import {empirical,autocorrelation,shadowing,binomial,exchange,recommendedCopies,estimateRemaining,crossingProbability,weibullPDF,weibullCDF} from './probability-core.js';
import {receiverExperiment} from './probability-spectrum.js';
import {chart,saveText} from './probability-plots.js?v=continuity-20261206';
import {populationDistribution,connectionDistribution,categoricalPMF} from './contextual-distributions.js?v=course-target-20261206';
const fmt=(x,n=1)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('en',{maximumFractionDigits:n});
const pct=x=>x==null?'—':x>0&&x<.001?'<0.1%':x<1&&x>.999?'>99.9%':fmt(100*x)+'%';
const hh=t=>`${String(Math.floor(t/3600)).padStart(2,'0')}:${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const metric=(label,id)=>`<div class="prob-metric"><span>${label}</span><strong id="${id}">—</strong></div>`;
export class ProbabilityDashboard{
 constructor(host,sim,callbacks){this.host=host;this.sim=sim;this.cb=callbacks;this.triple=[1,4,6];this.id=0;this.period=0;this.result=null;this.distType='pdf';this.weibullType='pdf';this.key='';this.estimate=null;this.lastSelection='';}
 $(id){return this.host.querySelector('#'+id)}
 act(fn){return()=>{try{fn()}catch(e){this.cb.error(e)}}}
 init(){
  const satOptions=this.sim.meta.satellites.map(s=>`<option value="${s.index}">${esc(s.name)}</option>`).join('');
  const regionOptions=this.sim.meta.regions.map((r,i)=>`<option value="${i}">${esc(r.name)}</option>`).join('');
  const figure=(title,id)=>`<figure class="analysis-figure"><figcaption>${title}</figcaption><div id="${id}"></div></figure>`;
  this.host.innerHTML=`
   <div class="analysis-heading"><h2>Connection decisions<span class="heading-dot">.</span></h2><div class="prob-actions"><button id="exportAnalysis">JSON</button><button id="exportSamples">CSV</button></div></div>
   <div class="prob-filters"><label>Region<select id="probRegion">${regionOptions}</select></label><label>User<select id="probUser"></select></label><label>Satellite<select id="distributionSat">${satOptions}</select></label><label>Summary<select id="probPeriod">${Array.from({length:8},(_,i)=>`<option value="${i}">T+${String(i*3).padStart(2,'0')}–${String(i*3+3).padStart(2,'0')} h</option>`).join('')}</select></label><span id="summaryStatus" role="status">Calculating…</span></div>

   <div class="analysis-tabs" role="tablist" aria-label="Probability analysis">${[['continuity','Continuity'],['users','Users'],['distribution','SNR distribution'],['backup','Satellite backup'],['remaining','Remaining time'],['signal','Signal & ACF'],['spectrum','Random input · PSD'],['packet','Packet delivery']].map(([id,label])=>`<button id="analysis-tab-${id}" data-analysis="${id}" role="tab" aria-controls="analysis-${id}" aria-selected="false">${label}</button>`).join('')}</div>
   <div id="candidateControls" class="continuity-controls" hidden>${['Satellite A','Satellite B','Satellite C'].map((x,i)=>`<label>${x}<select id="candidate${i}">${satOptions}</select></label>`).join('')}<button id="findThird" class="mint-button" title="Compare the other eight satellites in this recorded window">Find best C</button></div>
   <div class="prob-grid">
    <article id="analysis-continuity" class="prob-card" data-panel="continuity" role="tabpanel" aria-labelledby="analysis-tab-continuity" hidden><div class="prob-card-heading"><h3>Two satellites → three</h3><span>CONDITIONAL PROBABILITY</span></div><div class="continuity-layout"><figure class="analysis-figure continuity-signal"><figcaption>SNR over time <span id="continuityContext"></span></figcaption><div id="continuitySignal"></div></figure><figure class="analysis-figure"><figcaption>Eligible-link timeline</figcaption><div id="continuityTimeline"></div></figure></div><div class="prob-metrics three continuity-metrics">${metric('Eligible time · two → three','continuityAvailable')}${metric('P(C available | A and B unavailable)','continuityRescue')}${metric('Longest outage · two → three','continuityOutage')}</div><p class="continuity-basis"><strong id="continuityGain"></strong><span id="continuityBasis"></span></p><p class="prob-note" id="bestThirdNote" role="status"></p></article>
    <article id="analysis-users" class="prob-card" data-panel="users" role="tabpanel" aria-labelledby="analysis-tab-users" hidden><div class="prob-card-heading"><h3>User population & connection</h3><span>CATEGORICAL PMF</span></div><div class="plot-pair">${figure('Population · all five regions','populationPlot')}${figure('Connection state · selected region now','userStatePlot')}</div><div class="prob-metrics three">${metric('Selected region','populationRegion')}${metric('Users in region','populationCount')}${metric('Currently connected','populationConnected')}</div><p class="prob-note" id="userPopulationBasis"></p><div class="prob-comparison" id="selectedUserOutcome"></div></article>
    <article id="analysis-distribution" class="prob-card" data-panel="distribution" role="tabpanel" aria-labelledby="analysis-tab-distribution" hidden><div id="distributionCard" class="prob-card-heading"><h3>SNR distribution</h3><span>EMPIRICAL PDF / CDF</span></div><div class="plot-pair">${figure('PDF · probability density','distributionPlot')}${figure('CDF · cumulative probability','distributionCDFPlot')}</div><div class="prob-metrics three">${metric('Mean SNR','snrMean')}${metric('Standard deviation','snrSD')}${metric('P(SNR ≥ threshold | in view)','aboveThreshold')}</div><p class="prob-note" id="distributionBasis"></p></article>
    <article id="analysis-backup" class="prob-card" data-panel="backup" role="tabpanel" aria-labelledby="analysis-tab-backup" hidden><div class="prob-card-heading"><h3>Three-satellite backup</h3><span>CONDITIONAL PROBABILITY</span></div><div class="backup-layout"><div><div class="joint-table" id="jointTable"></div></div><div><div class="prob-metrics three">${metric('P(B | A unavailable)','conditionalB')}${metric('P(C | A unavailable)','conditionalC')}${metric('P(B or C | A unavailable)','conditionalEither')}</div><div class="prob-comparison"><div><span>Two satellites</span><strong id="twoAvailability">—</strong></div><div><span>Three satellites</span><strong id="threeAvailability">—</strong></div><div><span>Third-satellite gain</span><strong id="thirdGain">—</strong></div></div></div></div><div class="prob-bottom"><span id="backupDecision">Evaluating candidates…</span><button id="useBackup" title="Change A in this candidate comparison">Set primary A</button></div><p class="prob-note" id="jointBasis"></p></article>
    <article id="analysis-remaining" class="prob-card" data-panel="remaining" role="tabpanel" aria-labelledby="analysis-tab-remaining" hidden><div class="prob-card-heading"><h3>Remaining connection time</h3><span>WEIBULL</span></div><div class="plot-toolbar"><span id="estimateContext">Selected satellite · current time</span><div class="estimate-actions"><button id="nextContact">Next contact</button><button id="runEstimate" class="mint-button">Estimate</button></div></div><div class="plot-pair">${figure('PDF · time to threshold','remainingPlot')}${figure('CDF · crossing probability','remainingCDFPlot')}</div><div class="prob-metrics three">${metric('Expected time · fitted mean','remainingMean')}${metric('Loss within horizon · Monte Carlo','horizonRisk')}<label class="horizon-control">Horizon<select id="estimateHorizon"><option value="30">30 s</option><option value="60" selected>60 s</option><option value="120">120 s</option></select></label></div><p class="prob-note" id="estimateBasis">2,000 trials · conditional estimate</p></article>
    <article id="analysis-signal" class="prob-card" data-panel="signal" role="tabpanel" aria-labelledby="analysis-tab-signal" hidden><div class="prob-card-heading"><h3>Signal stability</h3><span>STOCHASTIC PROCESS</span></div><div class="plot-toolbar"><span id="signalContext">Selected satellite · 3-hour trace</span><button id="runSignal">Analyze</button></div><div class="plot-pair">${figure('SNR · orbital trend + shadowing','signalPlot')}${figure('ACF · shadowing residual','acfPlot')}</div><p class="prob-note" id="signalBasis"></p></article>
    <article id="analysis-spectrum" class="prob-card" data-panel="spectrum" role="tabpanel" aria-labelledby="analysis-tab-spectrum" hidden><div class="prob-card-heading"><h3>Random input → receiver filter</h3><span>WSS · LTI · PSD</span></div><div class="plot-toolbar spectrum-toolbar"><label>Bandwidth B<select id="psdBandwidth"><option value="25">25 Hz</option><option value="50">50 Hz</option><option value="100" selected>100 Hz</option><option value="200">200 Hz</option></select></label><div class="segmented" role="group" aria-label="Random input view"><button data-spectrum-view="psd" class="active">PSD</button><button data-spectrum-view="acf">Correlation</button><button data-spectrum-view="time">Time</button></div><button id="runSpectrum">New sample</button></div><div class="plot-pair">${figure('<span id="spectrumInputTitle">Input X · white noise</span>','spectrumInput')}${figure('<span id="spectrumOutputTitle">Output Y · ideal low-pass</span>','spectrumOutput')}</div><div class="spectrum-equation" id="spectrumEquation">Sᵧ(f) = |H(f)|² Sₓ(f)</div><div class="prob-metrics three">${metric('Input power · theory','inputPower')}${metric('Output power · N₀B','outputPower')}${metric('Output power · PSD area','psdArea')}</div><p class="prob-note" id="spectrumBasis"></p></article>
    <article id="analysis-packet" class="prob-card" data-panel="packet" role="tabpanel" aria-labelledby="analysis-tab-packet" hidden><div class="prob-card-heading"><h3>Packet delivery</h3><span>BERNOULLI · BINOMIAL</span></div><div class="packet-layout"><div><div class="packet-controls"><label>Copies<select id="packetCopies">${Array.from({length:8},(_,i)=>`<option value="${i+1}" ${i===3?'selected':''}>${i+1}</option>`).join('')}</select></label><label>Target<select id="packetTarget"><option value="0.9">90%</option><option value="0.95" selected>95%</option><option value="0.99">99%</option></select></label><label>Direction<select id="packetDirection"><option value="UL">Uplink</option><option value="DL">Downlink</option></select></label></div><div class="prob-metrics three">${metric('UL / DL exchange','packetProbability')}${metric('Minimum copies','packetRecommended')}${metric('Extra copies / direction','packetExtra')}</div><div class="prob-bottom"><button id="compareCopies">Compare copies</button><button id="applyCopies" class="mint-button">Apply network copies</button></div><p class="prob-note" id="packetBasis"></p></div>${figure('PMF · successful copies','packetPlot')}</div><div id="copiesComparison"></div></article>
   </div>
   <section id="networkDesign" class="prob-model"><details><summary>Link settings <span id="designSummary">Elevation ≥5° · SNR ≥3 dB</span></summary><div class="model-controls"><label>Minimum elevation<select id="minElevation"><option value="5">5°</option><option value="10">10°</option><option value="15">15°</option><option value="20">20°</option></select></label><label>Beamwidth<select id="beamwidth"><option value="8.832">8.832°</option><option value="12">12°</option><option value="16">16°</option></select></label><label>SNR threshold (dB)<input id="threshold" type="number" min="-10" max="20" step=".5" value="3"></label><label>Shadowing σ (dB)<input id="sigma" type="number" min="0" max="6" step=".1" value="1.5"></label><label>Correlation time (s)<input id="tau" type="number" min="1" max="120" value="20"></label><button id="applyModel" class="mint-button">Apply</button></div><p class="prob-note">Fixed power · wider beams reduce gain · assumed shadowing parameters</p></details></section>
   <details class="analysis-method"><summary>Model & data</summary><p>100-minute animation; fixed SGP4 tracks from the active phase design. Summaries independently use the 24-hour synthetic SGP4 record: 10 s samples, 1,080 per 3-hour summary. Continuity compares the same selected user and full three-hour window; the third satellite adds candidate eligibility, not a completed handover. Timelines hold each stored state for 10 s and omit switching delay and beam allocation. Backup probabilities pool regional user-time states before beam allocation; adjacent samples are not independent. The map uses one regional beam per satellite and expected two-direction packet delivery. SNR distributions condition on geometric access.</p><p>Shadowing is an assumed stationary Gaussian AR(1) residual. Weibull fits simulated SNR crossings with right-censoring; its mean is a statistical extrapolation, not a guaranteed disconnection time. Geometry loss is handled separately. Packet copies and UL/DL successes are assumed independent.</p><p>The PSD experiment follows Part 2A, slides 35–36: zero-mean WSS Gaussian input through an ideal low-pass filter. It uses normalized amplitude, not measured satellite RF power. A finite periodic FFT implements the ideal filter; Welch estimates use a periodic Hann window, 50% overlap, no detrending. PSD area, R(0), and mean-square power can be compared. This reference experiment does not change the communication link budget.</p><p id="coverageAudit"></p><a href="./docs/CONTINUITY_COMPARISON.md" target="_blank" rel="noopener">Continuity method</a> · <a href="./docs/PROBABILITY_MODEL.md" target="_blank" rel="noopener">Methods & validation</a> · <a href="./docs/COURSE_MODEL_MAP.md" target="_blank" rel="noopener">Course concepts</a></details>`;
  this.host.querySelectorAll('[data-analysis]').forEach(button=>{
   button.onclick=()=>this.selectAnalysis(button.dataset.analysis);
   button.onkeydown=e=>{const tabs=[...this.host.querySelectorAll('[data-analysis]')].filter(b=>!b.hidden&&b.getClientRects().length),i=tabs.indexOf(button);let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!=null){e.preventDefault();this.selectAnalysis(tabs[next].dataset.analysis);tabs[next].focus()}};
  });
  this.selectAnalysis('continuity',false);
  this.spectrumView='psd';this.spectrumSeed=2026;
  this.$('psdBandwidth').onchange=this.act(()=>this.renderSpectrum(true));
  this.$('runSpectrum').onclick=this.act(()=>{this.spectrumSeed++;this.renderSpectrum(true)});
  this.host.querySelectorAll('[data-spectrum-view]').forEach(b=>b.onclick=this.act(()=>{this.spectrumView=b.dataset.spectrumView;this.renderSpectrum()}));
  this.renderSpectrum(true);
  this.triple.forEach((sat,i)=>{this.$('candidate'+i).value=sat;this.$('candidate'+i).onchange=this.act(()=>this.selectCandidate(i,+this.$('candidate'+i).value))});
  this.$('findThird').onclick=this.act(()=>this.findThird());
  this.$('probRegion').onchange=this.act(()=>this.cb.region(+this.$('probRegion').value));this.$('probUser').onchange=this.act(()=>this.cb.user(+this.$('probUser').value));
  this.$('probPeriod').onchange=this.act(()=>{this.period=+this.$('probPeriod').value;this.sync()});this.$('distributionSat').onchange=this.act(()=>this.cb.satellite(+this.$('distributionSat').value));
  this.$('applyModel').onclick=this.act(()=>{const c=Object.fromEntries(['minElevation','beamwidth','threshold','sigma','tau'].map(k=>[k,+this.$(k).value]));this.cb.configure(c);this.sync()});
  this.$('nextContact').onclick=this.act(()=>this.nextContact());this.$('runEstimate').onclick=this.act(()=>this.runEstimate());this.$('estimateHorizon').onchange=this.act(()=>this.renderEstimate());this.$('runSignal').onclick=this.act(()=>this.renderSignal());
  for(const id of ['packetCopies','packetTarget','packetDirection'])this.$(id).onchange=this.act(()=>this.renderPackets());this.$('compareCopies').onclick=this.act(()=>{this.showCopies=true;this.renderPackets()});
  this.$('applyCopies').onclick=this.act(()=>{if(!this.packet().v.eligible)return;this.cb.configure({copies:+this.$('packetCopies').value,target:+this.$('packetTarget').value});this.renderPackets()});
  this.$('useBackup').onclick=this.act(()=>{if(this.recommended==null)return;const old=this.triple[0],i=this.triple.indexOf(this.recommended);this.triple[0]=this.recommended;this.triple[i]=old;this.triple.forEach((s,j)=>this.$('candidate'+j).value=s);this.key='';this.cb.satellite(this.recommended);this.sync()});
  this.$('exportAnalysis').onclick=this.act(()=>this.export());this.$('exportSamples').onclick=this.act(()=>this.exportCSV());
  this.worker=new Worker(new URL('./probability-worker.js',import.meta.url),{type:'module'});this.worker.onmessage=e=>{const m=e.data;if(m.id!==this.id)return;if(m.type==='error'){this.$('summaryStatus').textContent=m.message;this.cb.error(Error(m.message));return}if(m.type==='result'){this.host.querySelector('.prob-grid').setAttribute('aria-busy','false');this.result=m.result;this.$('summaryStatus').textContent=`${m.result.users} users · 1,080 time samples`;this.renderJoint();this.renderContinuity();this.renderDistribution();this.renderSignal();this.renderPackets();this.cb.onResult?.(this)}};
  this.worker.onerror=e=>{this.$('summaryStatus').textContent='Analysis could not start';this.cb.error(Error(e.message||'Analysis worker failed'))};
  const inputs=this.sim.exportInputs();this.worker.postMessage({type:'init',...inputs});this.renderContinuity();this.renderUsers();this.renderEstimate();this.sync();return this;
 }
 selectAnalysis(name,scroll=false){
  this.activeAnalysis=name;this.$('candidateControls').hidden=!['continuity','backup'].includes(name);
  this.host.querySelectorAll('[data-analysis]').forEach(b=>{const selected=b.dataset.analysis===name;b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1});
  this.host.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==name);
  this.refreshVisible();
  if(scroll)this.host.querySelector('.analysis-tabs').scrollIntoView({block:'nearest',behavior:'instant'});
 }
 setPrimary(satellite){
  const value=Number(satellite);if(!Number.isInteger(value)||value<0||value>=this.sim.meta.satellites.length)throw Error('Invalid primary satellite');
  if(this.triple[0]===value)return;
  const other=this.triple.indexOf(value),old=this.triple[0];this.triple[0]=value;if(other>0)this.triple[other]=old;
  this.triple.forEach((sat,i)=>this.$('candidate'+i).value=sat);this.key='';this.sync();
 }
 refreshVisible(){
  const render={continuity:'renderContinuity',users:'renderUsers',distribution:'renderDistribution',backup:'renderJoint',remaining:'renderEstimate',signal:'renderSignal',spectrum:'renderSpectrum',packet:'renderPackets'}[this.activeAnalysis];
  if(render)this[render]();
 }
 clearWindowResults(){
  this.result=null;this.recommended=null;this.continuity=null;this.thirdComparisonMessage='';this.signal=null;this.distribution=null;this.estimate=null;
  this.renderContinuity();
  this.$('jointTable').innerHTML='<p class="prob-note">Calculating…</p>';
  for(const id of ['conditionalB','conditionalC','conditionalEither','twoAvailability','threeAvailability','thirdGain'])this.$(id).textContent='—';
  this.$('useBackup').disabled=true;this.$('backupDecision').textContent='Evaluating candidates…';this.$('jointBasis').textContent='';
  this.$('exportAnalysis').disabled=true;this.$('exportSamples').disabled=true;
  this.renderDistribution();this.renderSignal();this.renderEstimate();
 }
 sync(){
  const s=this.cb.state(),period=this.period,selection={period,region:s.region,user:s.user,triple:[...this.triple]},c=this.sim.config;
  this.$('probRegion').value=s.region;this.$('probPeriod').value=period;this.$('distributionSat').value=s.sat;
  if(this.userRegion!==s.region){this.userRegion=s.region;this.$('probUser').innerHTML=this.sim.meta.users.filter(u=>u.region_index===s.region).map(u=>`<option value="${u.id}">User ${u.id}</option>`).join('')}
  this.$('probUser').value=s.user;this.$('designSummary').textContent=`Elevation ≥${c.minElevation}° · SNR ≥${c.threshold} dB`;
  const current=[s.region,s.user,s.sat,JSON.stringify(c)].join(':'),changed=current!==this.lastSelection,key=JSON.stringify([selection,c]);
  if(changed){this.lastSelection=current;this.estimate=null;this.renderEstimate()}
  if(this.estimate&&this.estimate.selection.time!==this.sim.meta.times[this.sim.idx(s.time)]){this.estimate=null;this.renderEstimate()}
  if(key!==this.key){
   this.key=key;this.id++;this.clearWindowResults();this.host.querySelector('.prob-grid').setAttribute('aria-busy','true');this.$('summaryStatus').textContent='Calculating 3-hour summary…';
   this.worker.postMessage({type:'window',id:this.id,selection,settings:c});this.cb.onPending?.(this);
  }else if(changed){this.renderDistribution();this.renderSignal()}
  if(changed||this.lastPacketTime!==s.time)this.renderPackets();
  if(this.activeAnalysis==='users')this.renderUsers();
  if(this.activeAnalysis==='continuity'&&changed)this.renderContinuity();
 }
 selectCandidate(i,value){
  if(!Number.isInteger(value)||value<0||value>=this.sim.meta.satellites.length)throw Error('Invalid satellite');
  const other=this.triple.indexOf(value);if(other>=0&&other!==i)this.triple[other]=this.triple[i];this.triple[i]=value;
  this.triple.forEach((sat,j)=>this.$('candidate'+j).value=sat);this.key='';
  if(this.triple[0]!==this.cb.state().sat)this.cb.satellite(this.triple[0]);
  this.sync();
 }
 findThird(){
  if(!this.result)return;
  const base=analyzeContinuity(this.result,this.triple),[a,b]=this.triple;
  const candidates=this.sim.meta.satellites.filter(s=>s.index!==a&&s.index!==b).map(s=>({sat:s.index,result:analyzeContinuity(this.result,[a,b,s.index])})).sort((x,y)=>y.result.gain-x.result.gain||x.result.three.longest_outage_s-y.result.three.longest_outage_s||x.sat-y.sat);
  const best=candidates[0];
  const improves=best.result.gain>base.gain+1e-12||(Math.abs(best.result.gain-base.gain)<1e-12&&best.result.three.longest_outage_s<base.three.longest_outage_s);
  if(best.sat!==this.triple[2]&&improves){this.selectCandidate(2,best.sat);this.thirdComparisonMessage=this.sim.meta.satellites[best.sat].name+' · most added eligible time in this recorded window';this.$('bestThirdNote').textContent=this.thirdComparisonMessage;}
  else{this.thirdComparisonMessage=base.gain?'C already provides the most added eligible time in this window':'No candidate adds eligible time in this window';this.$('bestThirdNote').textContent=this.thirdComparisonMessage;}
 }
 renderContinuity(){
  const r=this.result,s=this.cb.state(),valid=r&&r.selection.region===s.region&&r.selection.user===s.user&&r.selection.period===this.period;
  this.$('findThird').disabled=!valid;
  this.$('continuityContext').textContent=`· ${this.sim.meta.regions[s.region].name} · User ${s.user}`;
  this.$('bestThirdNote').textContent=this.thirdComparisonMessage||'';
  if(!valid){
   this.continuity=null;
   chart(this.$('continuitySignal'),{width:1000,height:270,xRange:[0,180],yRange:[-5,15],xLabel:'Time since window start (min)',yLabel:'SNR (dB)',empty:'Calculating the selected window…'});
   renderContinuityTimeline(this.$('continuityTimeline'),{two:[],three:[],dt:this.sim.meta.step_s,start:0,end:0});
   for(const id of ['continuityAvailable','continuityRescue','continuityOutage'])this.$(id).textContent='—';
   this.$('continuityGain').textContent='';this.$('continuityBasis').textContent='Same user · same window · same link settings';return;
  }
  const c=analyzeContinuity(r,this.triple);this.continuity=c;
  const palette=['#79b8ff','#e8ca65','#9aebc4'];
  const curves=this.triple.map((index,i)=>{const v=r.series[index];return{x:v.time.map(t=>(t-r.start)/60),y:v.snr.map((snr,j)=>v.access[j]?snr:null),name:String.fromCharCode(65+i)+' · '+this.sim.meta.satellites[index].name,color:palette[i]}});
  const finite=curves.flatMap(v=>v.y.filter(Number.isFinite)),threshold=r.settings.threshold;
  chart(this.$('continuitySignal'),{series:curves,width:1000,height:270,xRange:[0,c.duration_s/60],xTicks:[0,45,90,135,180],yRange:[Math.min(0,threshold-2,...finite),Math.max(threshold+2,...finite)+1],xLabel:'Time since window start (min)',yLabel:'SNR (dB)',reference:{axis:'y',value:threshold,label:threshold+' dB'},empty:'No geometrically accessible samples',title:'Three satellite SNR traces for the same selected user'});
  renderContinuityTimeline(this.$('continuityTimeline'),{two:c.two.timeline,three:c.three.timeline,dt:c.dt,start:c.start,end:c.end});
  const minutes=value=>fmt(value/60,1)+' min';
  this.$('continuityAvailable').textContent=pct(c.two.availability)+' → '+pct(c.three.availability);
  this.$('continuityRescue').textContent=c.rescue==null?'Not needed':pct(c.rescue);
  this.$('continuityRescue').title=c.rescue==null?'A and B never fail together in this window':`${c.rescued_samples} rescued of ${c.shared_outage_samples} shared-outage samples`;
  this.$('continuityOutage').textContent=minutes(c.two.longest_outage_s)+' → '+minutes(c.three.longest_outage_s);
  this.$('continuityGain').textContent='Third-satellite gain +'+fmt(c.gain*100,2)+' pp';
  this.$('continuityBasis').textContent=`T+${hh(c.start)}–${hh(c.end)} · ${c.dt} s samples · recorded candidate links before allocation and handover`;
 }
 renderUsers(){
  const s=this.cb.state(),snapshot=this.sim.regionSnapshot(s.time,s.region),population=populationDistribution(this.sim.meta),outcomes=connectionDistribution(snapshot),u=snapshot.users.find(u=>u.id===s.user),connected=snapshot.users.filter(u=>u.serving_satellite).length;
  categoricalPMF(this.$('populationPlot'),population,{title:'Regional population PMF for a uniformly selected user',xLabel:'Region'});
  categoricalPMF(this.$('userStatePlot'),outcomes,{title:'Current allocated connection state in '+snapshot.region.name,xLabel:'Connection state'});
  this.populationResult={region:s.region,user:s.user,time:snapshot.time_s,population,outcomes};
  this.$('populationRegion').textContent=snapshot.region.name;this.$('populationCount').textContent=snapshot.users.length;this.$('populationConnected').textContent=connected+'/'+snapshot.users.length;
  this.$('userPopulationBasis').textContent=`Fixed ${this.sim.meta.users.length}-user population · ${snapshot.region.name} · T+${hh(snapshot.time_s)} · current allocated connections`;
  this.$('selectedUserOutcome').innerHTML=u?`<div><span>User ${esc(u.id)}</span><strong style="color:${{Good:'#4bda8d',Weak:'#f59e0b',Outage:'#ff5b68'}[u.status]}">${esc({Good:'Strong',Weak:'Weak',Outage:'No connection'}[u.status])}</strong></div><div><span>Serving satellite</span><strong>${esc(u.serving_satellite||'—')}</strong></div><div><span>Expected exchange delivery</span><strong>${pct(u.p_success)}</strong></div>`:'';
 }
 renderJoint(){
  if(!this.result)return;
  const r=this.result,j=r.joint,names=this.triple.map(s=>this.sim.meta.satellites[s].name);this.$('exportAnalysis').disabled=false;this.$('exportSamples').disabled=false;
  this.$('jointTable').innerHTML=`<table><caption>Joint PMF · P(A, B, C) · 1 = eligible</caption><thead><tr><th>A / (B, C)</th>${['0, 0','1, 0','0, 1','1, 1'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${[0,1].map(a=>`<tr><th>${a?'Available':'Unavailable'}</th>${[0,2,1,3].map(x=>{const i=4*a+x;return`<td title="${j.counts[i]} / ${j.total} user-time samples">${esc(pct(j.probability[i]))}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
  for(const [id,value]of Object.entries({conditionalB:j.b,conditionalC:j.c,conditionalEither:j.either,twoAvailability:j.two,threeAvailability:j.three}))this.$(id).textContent=pct(value);
  this.$('thirdGain').textContent=j.three==null?'—':fmt((j.three-j.two)*100)+' pp';
  this.$('thirdGain').title='Additional window availability P(C = 1, B = 0, A = 0)';
  this.recommended=j.b==null||Math.max(j.b,j.c)===0?null:this.triple[j.b>=j.c?1:2];this.$('useBackup').disabled=this.recommended==null;
  this.$('backupDecision').textContent=this.recommended==null?(j.absent?'No eligible backup in sampled states':'Primary always eligible in this window'):`Best conditional backup · ${this.sim.meta.satellites[this.recommended].name}`;
  this.$('jointBasis').textContent=`${fmt(j.absent,0)} / ${fmt(j.total,0)} user-time states: ${names[0]} unavailable. Conditional third gain: ${j.gain==null?'—':fmt(j.gain*100)+' pp'}. Before allocation.`;
  const totals=r.allStats.reduce((o,v)=>({g:o.g+v.geometry,b:o.b+v.baselineGeometry,n:o.n+v.total}),{g:0,b:0,n:0});
  this.$('coverageAudit').textContent=`Geometry audit for this region/window: ${pct(totals.g/totals.n)} of candidate user-time states pass the configured limits, versus ${pct(totals.b/totals.n)} at 10° minimum elevation with the same beamwidth. This does not imply continuous service. ${this.sim.manifest.design_crosscheck?'Orbit check: '+this.sim.manifest.design_crosscheck.samples+' independent positions, max error '+fmt(this.sim.manifest.design_crosscheck.maximum_position_error_km*1000,3)+' m. ':''}Active data SHA-256: ${this.sim.manifest.sha256}.`;
 }
 renderDistribution(){
  const s=this.cb.state(),r=this.result,valid=r&&r.selection.user===s.user&&r.selection.region===s.region,series=valid?r.series[s.sat]:null,values=series?series.snr.filter((v,i)=>series.access[i]):[],d=empirical(values);this.distribution=d;
  const bounds=d.count?[Math.min(d.x[0]-d.width/2,this.sim.config.threshold-.5),Math.max(d.x.at(-1)+d.width/2,this.sim.config.threshold+.5)]:[0,15],ref={axis:'x',value:this.sim.config.threshold,label:this.sim.config.threshold+' dB'};
  chart(this.$('distributionPlot'),{series:d.count?[{x:d.x,y:d.density,width:d.width,mode:'bar',color:'#9aefbd'}]:[],xRange:bounds,xLabel:'SNR (dB)',yLabel:'Density (1/dB)',height:300,reference:ref,empty:'No in-view samples'});
  chart(this.$('distributionCDFPlot'),{series:d.count?[{x:[bounds[0],...d.cdfX,bounds[1]],y:[0,...d.cdf,1],mode:'step',color:'#649bd3'}]:[],xRange:bounds,xLabel:'SNR (dB)',yLabel:'F(x)',yRange:[0,1],height:300,reference:ref,empty:'No in-view samples'});
  this.$('snrMean').textContent=d.count?fmt(d.mean)+' dB':'—';this.$('snrSD').textContent=d.count?fmt(d.sd)+' dB':'—';this.$('aboveThreshold').textContent=d.count?pct(values.filter(v=>v>=this.sim.config.threshold).length/d.count):'—';
  this.$('distributionBasis').textContent=`${this.sim.meta.satellites[s.sat].name} · User ${s.user} · ${d.count} in-view samples · orbital SNR`;
 }
 trace(){
  const s=this.cb.state(),k=this.sim.idx(s.time),j=this.sim.groups[s.region].findIndex(i=>this.sim.users[i].id===s.user),n=Math.min(181,this.sim.N-k),cells=Array.from({length:n},(_,i)=>this.sim.cell(k+i,s.region,s.sat,j));
  return{state:{...s,time:this.sim.meta.times[k]},cells,dt:this.sim.meta.step_s};
 }
 nextContact(){const s=this.cb.state(),j=this.sim.groups[s.region].findIndex(i=>this.sim.users[i].id===s.user);for(let k=this.sim.idx(s.time)+1;k<=this.sim.idx(this.sim.replayDuration);k++)if(this.sim.cell(k,s.region,s.sat,j).eligible){this.cb.time(this.sim.meta.times[k]);this.runEstimate();return}this.cb.error(Error('No later eligible sample in the original 100-minute replay'))}
 runEstimate(){const t=this.trace();this.estimate={...estimateRemaining(t.cells.map(v=>v.snr),t.cells.map(v=>v.access),t.dt,this.sim.config),selection:t.state,settings:{...this.sim.config}};this.renderEstimate();this.renderSignal();this.renderPackets()}
 renderEstimate(){
  const e=this.estimate,f=e?.fit,c=this.sim.config,max=e?.end||120,x=Array.from({length:301},(_,i)=>i*max/300),empty=e?(e.reason||'Insufficient crossings for a fit'):'Run estimate';
  chart(this.$('remainingPlot'),{series:f?[{x,y:x.map(t=>weibullPDF(t,f)),color:'#e8ca65',name:'Weibull fit'}]:[],xLabel:'Time to SNR threshold (s)',yLabel:'Density (1/s)',height:300,xRange:[0,max],empty});
  const curves=f?[{x,y:x.map(t=>weibullCDF(t,f)),color:'#e8ca65',name:'Weibull fit'}]:[];
  if(e?.available)curves.push({x:Array.from({length:Math.floor(e.end/e.step)+1},(_,i)=>i*e.step),y:Array.from({length:Math.floor(e.end/e.step)+1},(_,i)=>e.records.filter(r=>r.event&&r.t<=i*e.step).length/e.trials),mode:'step',color:'#649bd3',name:'Monte Carlo'});
  chart(this.$('remainingCDFPlot'),{series:curves,xLabel:'Time to SNR threshold (s)',yLabel:'F(t)',xRange:[0,max],yRange:[0,1],height:300,empty});
  this.$('remainingMean').textContent=f?fmt(f.mean)+' s':'—';this.$('horizonRisk').textContent=e?pct(crossingProbability(e,+this.$('estimateHorizon').value)):'—';
  this.$('estimateContext').textContent=e?`${this.sim.meta.satellites[e.selection.sat].name} · T+${hh(e.selection.time)}`:'Selected satellite · current time';
  this.$('estimateBasis').textContent=e?.available?`${e.trials.toLocaleString('en')} trials · ${e.failures} crossings · ${e.censored} censored · ${e.step} s resolution${e.geometryEnd!=null?' · geometry ends +'+e.geometryEnd+' s':''}${f?' · mean extrapolates':''}`:e?.reason||`2,000 trials · assumed σ=${c.sigma} dB, τ=${c.tau} s`;
 }
 renderSignal(){
  const t=this.trace(),c=this.sim.config,r=this.result;if(!r||r.selection.user!==t.state.user||r.selection.region!==t.state.region){chart(this.$('signalPlot'),{xLabel:'Time in window (s)',yLabel:'SNR (dB)',height:300,empty:'Calculating…'});chart(this.$('acfPlot'),{xLabel:'Lag (s)',yLabel:'Autocorrelation',height:300,empty:'Calculating…'});this.$('signalBasis').textContent='';return}const v=r.series[t.state.sat],n=v.time.length,residual=shadowing(n,r.dt,c),x=v.time.map(t=>t-r.start),trend=v.snr.map((q,i)=>v.access[i]?q:null),signal=trend.map((v,i)=>v==null?null:v+residual[i]),acf=autocorrelation(residual,Math.min(12,n-1));
  this.signal={window_start:r.start,window_end:r.end,selection:t.state,settings:{...c},x,trend,signal,residual,acf};
  chart(this.$('signalPlot'),{series:[{x,y:trend,color:'#8394af',name:'Orbital trend'},{x,y:signal,color:'#9aefbd',name:'SNR + shadowing'}],xLabel:'Time in window (s)',yLabel:'SNR (dB)',height:300,reference:{value:c.threshold,label:c.threshold+' dB'},empty:'Outside geometric access'});
  chart(this.$('acfPlot'),{series:acf.length?[{x:acf.map((_,i)=>i*t.dt),y:acf,mode:'stem',color:'#649bd3',name:'Estimated'},{x:acf.map((_,i)=>i*t.dt),y:acf.map((_,i)=>Math.exp(-i*t.dt/c.tau)),color:'#e8ca65',name:'AR(1) theory',dash:true}]:[],xLabel:'Lag (s)',yLabel:'Autocorrelation',height:300,yRange:[-1,1],empty:'Zero residual variance'});
  this.$('signalContext').textContent=`${this.sim.meta.satellites[t.state.sat].name} · T+${hh(r.start)}–${hh(r.end)}`;this.$('signalBasis').textContent=`Simulated residual · σ=${c.sigma} dB · τ=${c.tau} s · seed ${c.seed}`;
 }
 renderSpectrum(regenerate=false){
  if(regenerate||!this.spectrum)this.spectrum=receiverExperiment({bandwidth:+this.$('psdBandwidth').value,seed:this.spectrumSeed});
  const e=this.spectrum,mode=this.spectrumView,range=[-e.fs/2,e.fs/2],level=e.variance/e.fs;
  this.host.querySelectorAll('[data-spectrum-view]').forEach(b=>{b.classList.toggle('active',b.dataset.spectrumView===mode);b.setAttribute('aria-pressed',String(b.dataset.spectrumView===mode))});
  const common={height:300};
  this.$('spectrumInputTitle').textContent='Input X · white noise';this.$('spectrumOutputTitle').textContent='Output Y · ideal low-pass';
  if(mode==='psd'){
   const yRange=[0,Math.max(...e.inputPSD.psd,...e.outputPSD.psd,level)*1100];
   chart(this.$('spectrumInput'),{...common,series:[{x:e.inputPSD.f,y:e.inputPSD.psd.map(v=>v*1000),color:'#649bd3',name:'Welch estimate'},{x:range,y:[level*1000,level*1000],color:'#e8ca65',name:'Theory',dash:true}],xRange:range,yRange,xLabel:'Frequency (Hz)',yLabel:'PSD (×10⁻³ /Hz)'});
   chart(this.$('spectrumOutput'),{...common,series:[{x:e.outputPSD.f,y:e.outputPSD.psd.map(v=>v*1000),color:'#9aefbd',name:'Welch estimate'},{x:[range[0],-e.bandwidth,-e.bandwidth,e.bandwidth,e.bandwidth,range[1]],y:[0,0,level*1000,level*1000,0,0],color:'#e8ca65',name:'Theory',dash:true}],xRange:range,yRange,xLabel:'Frequency (Hz)',yLabel:'PSD (×10⁻³ /Hz)'});
   this.$('spectrumEquation').textContent='Sᵧ(f) = |H(f)|² Sₓ(f)';
  }else if(mode==='acf'){
   const x=e.lagSeconds.map(t=>t*1000);
   chart(this.$('spectrumInput'),{...common,series:[{x,y:e.inputCorrelation,mode:'stem',color:'#649bd3',name:'Estimated Rₓ'},{x,y:e.theoryInputCorrelation,color:'#e8ca65',name:'Theory',dash:true}],xLabel:'Lag (ms)',yLabel:'Rₓ(τ) (amplitude²)',yRange:[-.1,1.1]});
   chart(this.$('spectrumOutput'),{...common,series:[{x,y:e.outputCorrelation,color:'#9aefbd',name:'Estimated Rᵧ'},{x,y:e.theoryOutputCorrelation,color:'#e8ca65',name:'Theory',dash:true}],xLabel:'Lag (ms)',yLabel:'Rᵧ(τ) (amplitude²)'});
   this.$('spectrumEquation').textContent='Pᵧ = Rᵧ(0) = ∫ Sᵧ(f) df';
  }else{
   const x=Array.from({length:400},(_,i)=>1000*i/e.fs),input=e.input.slice(0,400),output=e.output.slice(0,400),m=Math.max(...input.map(Math.abs),...output.map(Math.abs))*1.05;
   chart(this.$('spectrumInput'),{...common,series:[{x,y:input,color:'#649bd3'}],xLabel:'Time (ms)',yLabel:'X(t) (amplitude)',yRange:[-m,m]});
   chart(this.$('spectrumOutput'),{...common,series:[{x,y:output,color:'#9aefbd'}],xLabel:'Time (ms)',yLabel:'Y(t) (amplitude)',yRange:[-m,m]});
   this.$('spectrumEquation').textContent='Y = X ∗ h · zero-mean WSS input';
  }
  this.$('inputPower').textContent=fmt(e.theoryInputPower,4);this.$('outputPower').textContent=fmt(e.theoryOutputPower,4);this.$('psdArea').textContent=fmt(e.outputPSD.power,4);
  this.$('spectrumBasis').textContent=`Normalized receiver-noise model · fₛ = ${e.fs.toLocaleString('en')} Hz · ${e.n.toLocaleString('en')} samples · seed ${e.seed}`;
 }
 packet(){const s=this.cb.state(),k=this.sim.idx(s.time),j=this.sim.groups[s.region].findIndex(i=>this.sim.users[i].id===s.user);return{v:this.sim.cell(k,s.region,s.sat,j),state:{...s,time:this.sim.meta.times[k]},n:+this.$('packetCopies').value,target:+this.$('packetTarget').value}}
 renderPackets(){
  const {v,state,n,target}=this.packet(),direction=this.$('packetDirection').value,p=direction==='UL'?v.pUL:v.pDL,rec=v.eligible?recommendedCopies(v.pUL,v.pDL,target):null,pmf=binomial(n,p);
  this.lastPacketTime=state.time;this.packetResult={selection:state,n,target,eligible:v.eligible,pUL:v.pUL,pDL:v.pDL,recommended:rec,joint:v.eligible?exchange(v.pUL,v.pDL,n):0,pmf,direction};
  chart(this.$('packetPlot'),{series:v.eligible?[{x:pmf.map((_,i)=>i),y:pmf,mode:'stem',color:'#649bd3'}]:[],xLabel:`Successful ${direction} copies · k`,yLabel:'P(K = k)',height:300,xRange:[-.5,n+.5],xTicks:pmf.map((_,i)=>i),yRange:[0,1],empty:'No eligible link at selected time'});
  this.$('packetProbability').textContent=pct(this.packetResult.joint);this.$('packetRecommended').textContent=rec??(v.eligible?'Target unmet':'No link');this.$('packetExtra').textContent=n-1;this.$('applyCopies').disabled=!v.eligible;
  this.$('packetBasis').textContent=`${this.sim.meta.satellites[state.sat].name} · T+${hh(state.time)} · ${v.eligible?'pUL='+pct(v.pUL)+' · pDL='+pct(v.pDL):'Link unavailable'} · candidate link · independent copies. Apply changes the network copy setting.`;
  if(this.showCopies)this.compareCopies();this.cb.onPacket?.(this);
 }
 compareCopies(){this.showCopies=true;const{v,target}=this.packet();this.$('copiesComparison').innerHTML=`<table class="copies-table"><caption>Two-direction exchange success</caption><thead><tr><th>Copies</th>${Array.from({length:8},(_,i)=>`<th>${i+1}</th>`).join('')}</tr></thead><tbody><tr><th>Probability</th>${Array.from({length:8},(_,i)=>{const p=v.eligible?exchange(v.pUL,v.pDL,i+1):0;return`<td class="${p>=target?'meets-target':''}">${esc(pct(p))}</td>`}).join('')}</tr></tbody></table>`}
 export(){if(!this.result)return;saveText('falak-probability-'+this.result.selection.period+'.json',JSON.stringify({schema:'falak.probability.v1',created_at:new Date().toISOString(),manifest:this.sim.manifest,selection:this.result.selection,settings:this.sim.config,summary:this.result,distribution:this.distribution,population:this.populationResult,remaining:this.estimate,stochastic:this.signal,packet:this.packetResult,spectrum:this.spectrum,continuity:this.continuity},null,2))}
 exportCSV(){if(!this.result)return;const s=this.cb.state(),r=this.result,lines=['time_s,region,user_id,satellite,snr_db,geometric_access,snr_eligible'];for(let sat=0;sat<10;sat++){const v=r.series[sat];v.time.forEach((t,i)=>lines.push([t,this.sim.meta.regions[s.region].name,s.user,this.sim.meta.satellites[sat].name,v.snr[i],+v.access[i],+v.eligible[i]].join(',')))}saveText('falak-satellite-samples-'+r.selection.period+'.csv',lines.join('\n'),'text/csv')}
}
