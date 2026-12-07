import {forecastMarkovState} from './markov-link.js?v=markov-20261206';
import {analyzeContinuity} from './continuity-analysis.js?v=continuity-20261206';
import {renderContinuityTimeline} from './continuity-plot.js?v=continuity-20261206';
import {empirical,autocorrelation,shadowing,binomial,exchange,recommendedCopies,estimateRemaining,crossingProbability,weibullPDF,weibullCDF} from './probability-core.js?v=fifteen-20261207';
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

   <div class="analysis-tabs" role="tablist" aria-label="Probability analysis">${[['continuity','Continuity'],['users','Users'],['distribution','SNR distribution'],['backup','Satellite backup'],['remaining','Remaining time'],['signal','Signal & ACF'],['spectrum','Receiver · PSD'],['packet','Packet delivery']].map(([id,label])=>`<button id="analysis-tab-${id}" data-analysis="${id}" role="tab" aria-controls="analysis-${id}" aria-selected="false">${label}</button>`).join('')}</div>
   <div id="candidateControls" class="continuity-controls" hidden>${['Satellite A','Satellite B','Satellite C'].map((x,i)=>`<label>${x}<select id="candidate${i}">${satOptions}</select></label>`).join('')}<button id="findThird" class="mint-button" title="Compare all remaining satellites in this recorded window">Find best C</button></div>
   <div class="prob-grid">
    <article id="analysis-continuity" class="prob-card" data-panel="continuity" role="tabpanel" aria-labelledby="analysis-tab-continuity" hidden><div class="prob-card-heading"><h3>Two satellites → three</h3><span>CONDITIONAL PROBABILITY</span></div><div id="adoptedDesignAudit" class="adopted-design-audit" hidden></div><div class="continuity-layout"><figure class="analysis-figure continuity-signal"><figcaption>SNR over time <span id="continuityContext"></span></figcaption><div id="continuitySignal"></div></figure><figure class="analysis-figure"><figcaption>Eligible-link timeline</figcaption><div id="continuityTimeline"></div></figure></div><div class="prob-metrics three continuity-metrics">${metric('Eligible time · two → three','continuityAvailable')}${metric('P(C available | A and B unavailable)','continuityRescue')}${metric('Longest outage · two → three','continuityOutage')}</div><p class="continuity-basis"><strong id="continuityGain"></strong><span id="continuityBasis"></span></p><p class="prob-note" id="bestThirdNote" role="status"></p></article>
    <article id="analysis-users" class="prob-card" data-panel="users" role="tabpanel" aria-labelledby="analysis-tab-users" hidden><div class="prob-card-heading"><h3>User population & connection</h3><span>CATEGORICAL PMF</span></div><div class="plot-pair">${figure('Population · all five regions','populationPlot')}${figure('Connection state · selected region now','userStatePlot')}</div><div class="prob-metrics three">${metric('Selected region','populationRegion')}${metric('Users in region','populationCount')}${metric('Currently connected','populationConnected')}</div><p class="prob-note" id="userPopulationBasis"></p><div class="prob-comparison" id="selectedUserOutcome"></div></article>
    <article id="analysis-distribution" class="prob-card" data-panel="distribution" role="tabpanel" aria-labelledby="analysis-tab-distribution" hidden><div id="distributionCard" class="prob-card-heading"><h3>SNR distribution</h3><span>EMPIRICAL PDF / CDF</span></div><div class="plot-pair">${figure('PDF · probability density','distributionPlot')}${figure('CDF · cumulative probability','distributionCDFPlot')}</div><div class="prob-metrics three">${metric('Mean SNR','snrMean')}${metric('Standard deviation','snrSD')}${metric('P(SNR ≥ threshold | in view)','aboveThreshold')}</div><p class="prob-note" id="distributionBasis"></p></article>
    <article id="analysis-backup" class="prob-card" data-panel="backup" role="tabpanel" aria-labelledby="analysis-tab-backup" hidden><div class="prob-card-heading"><h3>Three-satellite backup</h3><span>CONDITIONAL PROBABILITY</span></div><div class="backup-layout"><div><div class="joint-table" id="jointTable"></div></div><div><div class="prob-metrics three">${metric('P(B | A unavailable)','conditionalB')}${metric('P(C | A unavailable)','conditionalC')}${metric('P(B or C | A unavailable)','conditionalEither')}</div><div class="prob-comparison"><div><span>Two satellites</span><strong id="twoAvailability">—</strong></div><div><span>Three satellites</span><strong id="threeAvailability">—</strong></div><div><span>Third-satellite gain</span><strong id="thirdGain">—</strong></div></div></div></div><div class="prob-bottom"><span id="backupDecision">Evaluating candidates…</span><button id="useBackup" title="Change A in this candidate comparison">Set primary A</button></div><p class="prob-note" id="jointBasis"></p>
     <section class="markov-study" aria-labelledby="markovHeading">
      <div class="markov-heading"><div><h4 id="markovHeading">Link transitions</h4><span>MARKOV · CONDITIONAL PMF</span></div><label>Transition matrix<select id="markovSatellite">${satOptions}</select></label></div>
      <div class="markov-layout"><figure><figcaption id="markovMatrixCaption">Current state → next state</figcaption><div id="markovMatrix"></div></figure><figure><figcaption id="markovForecastCaption">Next 10 seconds</figcaption><div id="markovForecasts"></div></figure></div>
      <div id="markovValidation" class="markov-validation" hidden></div><p id="markovStatus" class="markov-status" role="status">Collecting transition history</p>
      <details class="markov-method"><summary>Method</summary><p>Current estimates use only transitions ending before the selected time. State, elevation band, and rising or setting motion select the conditional transition row; unsupported rows remain blank. The matrix pools those conditions for a descriptive view. Known next-step geometry can rule out a link.</p><p>Outage: link ineligible. Weak: eligible, below the exchange-delivery target. Strong: eligible and at or above that target. These are modeled candidate states before beam allocation. A separate 0–12 h fit is evaluated on 12–24 h; Brier scores measure next-step eligibility error on the same supported holdout transitions (lower is better). This score is not evidence that every current estimate is reliable. Markov does not change an orbit or remove a geometric gap.</p></details>
     </section></article>
    <article id="analysis-remaining" class="prob-card" data-panel="remaining" role="tabpanel" aria-labelledby="analysis-tab-remaining" hidden><div class="prob-card-heading"><h3>Remaining connection time</h3><span>WEIBULL</span></div><div class="plot-toolbar"><span id="estimateContext">Selected satellite · current time</span><div class="estimate-actions"><button id="nextContact">Next contact</button><button id="runEstimate" class="mint-button">Estimate</button></div></div><div class="plot-pair">${figure('PDF · time to threshold','remainingPlot')}${figure('CDF · crossing probability','remainingCDFPlot')}</div><div class="prob-metrics three">${metric('Expected time · fitted mean','remainingMean')}${metric('Loss within horizon · Monte Carlo','horizonRisk')}<label class="horizon-control">Horizon<select id="estimateHorizon"><option value="30">30 s</option><option value="60" selected>60 s</option><option value="120">120 s</option></select></label></div><p class="prob-note" id="estimateBasis">2,000 trials · conditional estimate</p></article>
    <article id="analysis-signal" class="prob-card" data-panel="signal" role="tabpanel" aria-labelledby="analysis-tab-signal" hidden><div class="prob-card-heading"><h3>Signal stability</h3><span>STOCHASTIC PROCESS</span></div><div class="plot-toolbar"><span id="signalContext">Selected satellite · 3-hour trace</span><button id="runSignal">Analyze</button></div><div class="plot-pair">${figure('SNR · orbital trend + shadowing','signalPlot')}${figure('ACF · shadowing residual','acfPlot')}</div><p class="prob-note" id="signalBasis"></p></article>
    <article id="analysis-spectrum" class="prob-card receiver-panel" data-panel="spectrum" role="tabpanel" aria-labelledby="analysis-tab-spectrum" hidden>
     <div class="prob-card-heading"><h3>Receiver filter</h3><span>RANDOM INPUT · LTI · PSD</span></div>
     <div class="receiver-context"><span id="spectrumContext"></span><span id="spectrumLinkState" class="receiver-link-state"></span></div>
     <div class="receiver-toolbar">
      <label>Direction<select id="receiverDirection"><option value="UL">Uplink</option><option value="DL">Downlink</option></select></label>
      <label>LPF cutoff B<select id="psdBandwidth"></select></label>
      <div class="segmented" role="group" aria-label="Receiver plot view"><button data-spectrum-view="psd" class="active" aria-pressed="true">PSD</button><button data-spectrum-view="acf" aria-pressed="false">ACF</button></div>
      <button id="receiverNextContact" hidden>Next contact</button><button id="runSpectrum" class="mint-button">Run comparison</button>
     </div>
     <div class="receiver-plots">
      ${figure('<span id="spectrumInputTitle">Input · signal + noise</span>','spectrumInput')}
      ${figure('Filter · |H(f)|²','spectrumFilter')}
      ${figure('<span id="spectrumOutputTitle">Output · signal + noise</span>','spectrumOutput')}
     </div>
     <div class="receiver-equation" id="spectrumEquation">Sᵧ(f) = |H(f)|² Sₓ(f)</div>
     <div class="receiver-metrics">
      ${metric('Noise power · vs baseline','receiverNoise')}${metric('Signal energy ratio','receiverSignal')}${metric('Observed BER','receiverBER')}${metric('Packets delivered','receiverPackets')}
     </div>
     <div class="receiver-decision"><p id="receiverRecommendation" role="status">Run a comparison at the selected link.</p><button id="useReceiverFilter" disabled>Use recommended filter</button></div>
     <div id="receiverComparison" class="receiver-comparison"></div>
     <div class="receiver-footer"><span id="spectrumBasis"></span><button id="exportReceiver" disabled>Export study</button></div>
     <details class="receiver-method"><summary>Method</summary><p>Random QPSK symbols → RRC pulse shaping → AWGN → candidate FIR low-pass → matched RRC receiver. The selected link supplies Eᵦ/N₀; each filter receives the same bits and noise. BER and packet counts are measured after symbol decisions.</p><p>The short waveform holds the link budget fixed. PSDs use normalized complex baseband power per Hz; ACFs show the real part of complex signal and noise autocorrelation separately. The reference receiver already uses a matched filter. A narrower front-end can remove noise and also distort the signal; lower noise alone does not establish better delivery.</p><p>The recommendation uses signal-retention and ISI limits, not the luckiest bit-error count. A study selection changes this experiment only. It does not change antenna coverage, satellite allocation, or deployed hardware. Zero observed errors are a finite-sample result.</p></details>
    </article>
    <article id="analysis-packet" class="prob-card" data-panel="packet" role="tabpanel" aria-labelledby="analysis-tab-packet" hidden><div class="prob-card-heading"><h3>Packet delivery</h3><span>BERNOULLI · BINOMIAL</span></div><div class="packet-layout"><div><div class="packet-controls"><label>Copies<select id="packetCopies">${Array.from({length:8},(_,i)=>`<option value="${i+1}" ${i===3?'selected':''}>${i+1}</option>`).join('')}</select></label><label>Target<select id="packetTarget"><option value="0.9">90%</option><option value="0.95" selected>95%</option><option value="0.99">99%</option></select></label><label>Direction<select id="packetDirection"><option value="UL">Uplink</option><option value="DL">Downlink</option></select></label></div><div class="prob-metrics three">${metric('UL / DL exchange','packetProbability')}${metric('Minimum copies','packetRecommended')}${metric('Extra copies / direction','packetExtra')}</div><div class="prob-bottom"><button id="compareCopies">Compare copies</button><button id="applyCopies" class="mint-button">Apply network copies</button></div><p class="prob-note" id="packetBasis"></p></div>${figure('PMF · successful copies','packetPlot')}</div><div id="copiesComparison"></div></article>
   </div>
   <section id="networkDesign" class="prob-model"><details><summary>Link settings <span id="designSummary">Elevation ≥5° · SNR ≥3 dB</span></summary><div class="model-controls"><label>Minimum elevation<select id="minElevation"><option value="5">5°</option><option value="10">10°</option><option value="15">15°</option><option value="20">20°</option></select></label><label>Beamwidth<select id="beamwidth"><option value="8.832">8.832°</option><option value="12">12°</option><option value="16">16°</option></select></label><label>SNR threshold (dB)<input id="threshold" type="number" min="-10" max="20" step=".5" value="3"></label><label>Shadowing σ (dB)<input id="sigma" type="number" min="0" max="6" step=".1" value="1.5"></label><label>Correlation time (s)<input id="tau" type="number" min="1" max="120" value="20"></label><button id="applyModel" class="mint-button">Apply</button></div><p class="prob-note">Fixed power · wider beams reduce gain · assumed shadowing parameters</p></details></section>
   <details class="analysis-method"><summary>Model & data</summary><p>100-minute animation; fixed SGP4 tracks from the active phase design. Summaries independently use the 24-hour synthetic SGP4 record: 10 s samples, 1,080 per 3-hour summary. Continuity compares the same selected user and full three-hour window; the third satellite adds candidate eligibility, not a completed handover. Timelines hold each stored state for 10 s and omit switching delay and beam allocation. Backup probabilities pool regional user-time states before beam allocation; adjacent samples are not independent. The map uses one regional beam per satellite and expected two-direction packet delivery. SNR distributions condition on geometric access.</p><p>Shadowing is an assumed stationary Gaussian AR(1) residual. Weibull fits simulated SNR crossings with right-censoring; its mean is a statistical extrapolation, not a guaranteed disconnection time. Geometry loss is handled separately. Packet copies and UL/DL successes are assumed independent.</p><p>The receiver study applies the LTI PSD relation to modeled random QPSK and AWGN at the selected link Eᵦ/N₀. A causal FIR front-end is compared with a matched-receiver baseline using the same bits and noise. PSDs and autocorrelation refer to the front-end input/output; BER and packet outcomes are measured after matched filtering and symbol decisions. This short waveform holds the link budget fixed and does not change geometric coverage. See the receiver Method for assumptions.</p><p id="coverageAudit"></p><a href="./docs/CONTINUITY_COMPARISON.md" target="_blank" rel="noopener">Continuity method</a> · <a href="./docs/PROBABILITY_MODEL.md" target="_blank" rel="noopener">Methods & validation</a> · <a href="./docs/COURSE_MODEL_MAP.md" target="_blank" rel="noopener">Course concepts</a></details>`;
  this.host.querySelectorAll('[data-analysis]').forEach(button=>{
   button.onclick=()=>this.selectAnalysis(button.dataset.analysis);
   button.onkeydown=e=>{const tabs=[...this.host.querySelectorAll('[data-analysis]')].filter(b=>!b.hidden&&b.getClientRects().length),i=tabs.indexOf(button);let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;if(e.key==='Home')next=0;if(e.key==='End')next=tabs.length-1;if(next!=null){e.preventDefault();this.selectAnalysis(tabs[next].dataset.analysis);tabs[next].focus()}};
  });
  this.selectAnalysis('continuity',false);
  this.spectrumView='psd';this.spectrumSeed=2026;this.receiverJob=0;this.receiverBusy=false;
  const rate=this.sim.radio?.phy_rate_bps??this.sim.meta.radio.phy_rate_bps;
  this.$('psdBandwidth').innerHTML=[.25,.5,.675,1,2].map(q=>`<option value="${q*rate/2}" ${q===.675?'selected':''}>${fmt(q*rate/2000,3)} kHz</option>`).join('');
  this.receiverWorker=new Worker(new URL('./qpsk-receiver-worker.js?v=receiver-20261206',import.meta.url),{type:'module'});
  this.receiverWorker.onmessage=e=>this.acceptReceiverResult(e.data);
  this.receiverWorker.onerror=e=>{this.receiverBusy=false;this.receiverError=e.message||'Receiver worker could not start';this.renderSpectrum()};
  for(const id of ['psdBandwidth','receiverDirection'])this.$(id).onchange=this.act(()=>this.renderSpectrum());
  this.$('runSpectrum').onclick=this.act(()=>this.runSpectrum());
  this.$('useReceiverFilter').onclick=this.act(()=>{if(!this.spectrum||!Number.isFinite(this.spectrum.recommendedBandwidth))return;this.$('psdBandwidth').value=this.spectrum.recommendedBandwidth;this.runSpectrum()});
  this.$('receiverNextContact').onclick=this.act(()=>this.nextReceiverContact());
  this.$('exportReceiver').onclick=this.act(()=>this.exportReceiver());
  this.host.querySelectorAll('[data-spectrum-view]').forEach(b=>b.onclick=this.act(()=>{this.spectrumView=b.dataset.spectrumView;this.renderSpectrum()}));
  this.renderSpectrum();
  this.triple.forEach((sat,i)=>{this.$('candidate'+i).value=sat;this.$('candidate'+i).onchange=this.act(()=>this.selectCandidate(i,+this.$('candidate'+i).value))});
  this.$('findThird').onclick=this.act(()=>this.findThird());
  this.markovJob=0;this.$('markovSatellite').onchange=this.act(()=>{this.markovSatellite=+this.$('markovSatellite').value;this.renderMarkov()});
  this.$('probRegion').onchange=this.act(()=>this.cb.region(+this.$('probRegion').value));this.$('probUser').onchange=this.act(()=>this.cb.user(+this.$('probUser').value));
  this.$('probPeriod').onchange=this.act(()=>{this.period=+this.$('probPeriod').value;this.sync()});this.$('distributionSat').onchange=this.act(()=>this.cb.satellite(+this.$('distributionSat').value));
  this.$('applyModel').onclick=this.act(()=>{const c=Object.fromEntries(['minElevation','beamwidth','threshold','sigma','tau'].map(k=>[k,+this.$(k).value]));this.cb.configure(c);this.sync()});
  this.$('nextContact').onclick=this.act(()=>this.nextContact());this.$('runEstimate').onclick=this.act(()=>this.runEstimate());this.$('estimateHorizon').onchange=this.act(()=>this.renderEstimate());this.$('runSignal').onclick=this.act(()=>this.renderSignal());
  for(const id of ['packetCopies','packetTarget','packetDirection'])this.$(id).onchange=this.act(()=>this.renderPackets());this.$('compareCopies').onclick=this.act(()=>{this.showCopies=true;this.renderPackets()});
  this.$('applyCopies').onclick=this.act(()=>{if(!this.packet().v.eligible)return;this.cb.configure({copies:+this.$('packetCopies').value,target:+this.$('packetTarget').value});this.renderPackets()});
  this.$('useBackup').onclick=this.act(()=>{if(this.recommended==null)return;const old=this.triple[0],i=this.triple.indexOf(this.recommended);this.triple[0]=this.recommended;this.triple[i]=old;this.triple.forEach((s,j)=>this.$('candidate'+j).value=s);this.key='';this.cb.satellite(this.recommended);this.sync()});
  this.$('exportAnalysis').onclick=this.act(()=>this.export());this.$('exportSamples').onclick=this.act(()=>this.exportCSV());
  this.worker=new Worker(new URL('./probability-worker.js?v=fifteen-20261207',import.meta.url),{type:'module'});this.worker.onmessage=e=>{const m=e.data;if(m.type==='markov'||m.type==='markov-error'){this.acceptMarkovResult(m);return}if(m.id!==this.id)return;if(m.type==='error'){this.$('summaryStatus').textContent=m.message;this.cb.error(Error(m.message));return}if(m.type==='result'){this.host.querySelector('.prob-grid').setAttribute('aria-busy','false');this.result=m.result;this.$('summaryStatus').textContent=`${m.result.users} users · 1,080 time samples`;this.renderJoint();this.renderContinuity();this.renderDistribution();this.renderSignal();this.renderPackets();this.cb.onResult?.(this)}};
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
  if(this.invalidateReceiver(this.receiverContext())&&this.activeAnalysis==='spectrum')this.renderSpectrum();
  if(this.activeAnalysis==='users')this.renderUsers();
  if(this.activeAnalysis==='continuity'&&changed)this.renderContinuity();
  if(this.markovContext().key!==this.markovKey){this.markovResult=null;this.markovSnapshot=null;if(this.activeAnalysis==='backup')this.renderMarkov()}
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
 renderDesignAudit(){
  const host=this.$('adoptedDesignAudit');if(!host)return;
  const audit=this.sim.designAudit,region=this.sim.meta.regions[this.cb.state().region].name;
  const before=audit?.baseline?.regions?.find(r=>r.name===region),after=audit?.adopted?.regions?.find(r=>r.name===region);
  const valid=before&&after&&[before.mean_availability,after.mean_availability,before.maximum_user_outage_s,after.maximum_user_outage_s].every(Number.isFinite);
  host.hidden=!valid;if(!valid){host.innerHTML='';return}
  host.title='Saved 24-hour design audit at reference link settings; separate from the selected 3-hour candidate comparison.';
  host.innerHTML=`<div class="adopted-audit-label">Adopted design<span>${audit.method?.baseline_satellites&&audit.method?.satellites?`${esc(audit.method.baseline_satellites)} → ${esc(audit.method.satellites)} satellites · `:''}24 h · ${esc(region)} · reference RF</span></div><div><span>Mean allocated availability</span><strong>${fmt(before.mean_availability*100,2)}% <i>→</i> ${fmt(after.mean_availability*100,2)}%</strong></div><div><span>Longest user outage</span><strong>${fmt(before.maximum_user_outage_s/60)} <i>→</i> ${fmt(after.maximum_user_outage_s/60)} min</strong></div>`;
  const focusBefore=audit.baseline.screenshot_riyadh,focusAfter=audit.adopted.screenshot_riyadh;
  if(region==='Riyadh'&&focusBefore?.region&&focusAfter?.region){
   const duration=t=>`${Math.floor(t/60)}m ${t%60}s`;
   host.innerHTML+=`<div class="adopted-focus"><span>Reported interval · 00:39:30–01:06:30</span><strong>Longest outage: ${duration(focusBefore.region.maximum_user_outage_s)} <i>→</i> ${duration(focusAfter.region.maximum_user_outage_s)}</strong></div>`;
  }
 }
 renderContinuity(){
  this.renderDesignAudit();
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
  this.renderMarkov();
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
 markovContext(){
  const s=this.cb.state(),selection={region:s.region,user:s.user,time:this.sim.meta.times[this.sim.idx(s.time)]};
  return{selection,key:JSON.stringify({selection,settings:this.sim.config})};
 }
 requestMarkov(){
  const scope=this.markovContext();
  if(!this.worker||scope.key===this.markovKey||this.activeAnalysis!=='backup')return;
  this.markovKey=scope.key;this.markovResult=null;this.markovSnapshot=null;this.markovError=null;this.markovBusy=true;
  this.worker.postMessage({type:'markov',id:++this.markovJob,selection:scope.selection,settings:{...this.sim.config}});
 }
 acceptMarkovResult(message){
  if(message.id!==this.markovJob||this.markovContext().key!==this.markovKey)return;
  this.markovBusy=false;this.markovError=message.type==='markov-error'?message.message:null;
  this.markovResult=message.type==='markov'?message.result:null;
  if(this.activeAnalysis==='backup')this.renderMarkov();
 }
 renderMarkov(){
  if(!this.$('markovMatrix'))return;
  this.requestMarkov();
  const state=this.cb.state(),scope=this.markovContext(),r=this.markovResult,valid=r&&scope.key===this.markovKey;
  if(!this.triple.includes(this.markovSatellite))this.markovSatellite=this.triple[0];
  this.$('markovSatellite').innerHTML=this.triple.map(index=>`<option value="${index}">${esc(this.sim.meta.satellites[index].name)}</option>`).join('');
  this.$('markovSatellite').value=this.markovSatellite;
  const sat=this.markovSatellite,model=valid?r.models?.[sat]:null,labels=model?.states||['Outage','Weak','Strong'];
  const colors=['244,115,136','232,202,101','85,214,160'];
  const rows=model?.probabilities,counts=model?.counts;
  this.$('markovMatrixCaption').textContent=`${this.sim.meta.satellites[sat].name} · current → next ${r?.dt||this.sim.meta.step_s} s`;
  this.$('markovMatrix').innerHTML=`<table class="markov-matrix"><thead><tr><th scope="col">Now ↓ / Next →</th>${labels.map(label=>`<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${labels.map((label,i)=>`<tr><th scope="row">${esc(label)}</th>${labels.map((_,j)=>{const p=rows?.[i]?.[j],count=counts?.[i]?.[j]??0,total=counts?.[i]?.reduce((n,v)=>n+v,0)??0;return`<td style="background:rgba(${colors[j]},${Number.isFinite(p)?.04+.34*p:0})" title="${count} of ${total} observed transitions">${Number.isFinite(p)?pct(p):'—'}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
  let forecasts=[];
  if(valid){
   const k=this.sim.idx(state.time),j=this.sim.groups[state.region].findIndex(i=>this.sim.users[i].id===state.user),previousK=Math.max(0,k-1);
   forecasts=this.triple.map(index=>{
    const cell=this.sim.cell(k,state.region,index,j),previous=this.sim.cell(previousK,state.region,index,j),next=k+1<this.sim.N?this.sim.cell(k+1,state.region,index,j):null,m=r.models?.[index];
    const forecast=m?forecastMarkovState(m,{state:cell.status,elevation:cell.elevation,previousElevation:previous.elevation,previousTime:this.sim.meta.times[previousK],time:this.sim.meta.times[k],access:cell.access},{nextGeometry:next?next.access:undefined,recordEndTime:this.sim.meta.times.at(-1)}):null;
    return{satellite:index,name:this.sim.meta.satellites[index].name,forecast};
   });
   this.markovSnapshot={selection:scope.selection,settings:{...this.sim.config},matrix_satellite:sat,model,forecasts,validation:r.validationModels?.[sat]??null};
  }
  this.$('markovForecastCaption').textContent=`Next ${r?.dt||this.sim.meta.step_s} s · selected user`;
  this.$('markovForecasts').innerHTML=`<table class="markov-candidates"><thead><tr><th scope="col">Satellite</th><th scope="col">Now</th><th scope="col">P(eligible next)</th></tr></thead><tbody>${this.triple.map(index=>{const item=forecasts.find(f=>f.satellite===index),f=item?.forecast;return`<tr><th scope="row">${esc(this.sim.meta.satellites[index].name)}</th><td>${esc(f?.state||'—')}</td><td title="${esc(f?.reason||(f?.supported?'Supported transition estimate':'No fitted transition row'))}" class="${Number.isFinite(f?.constrainedEligibleProbability)?'has-forecast':''}">${Number.isFinite(f?.constrainedEligibleProbability)?pct(f.constrainedEligibleProbability):'—'}${f?.geometryMasked?'<small>Geometry limit</small>':''}</td></tr>`}).join('')}</tbody></table>`;
  const validation=valid?r.validationModels?.[sat]?.validation:null;
  this.$('markovValidation').hidden=!(validation?.available&&Number.isFinite(validation.brier));
  this.$('markovValidation').innerHTML=validation?.available?`<span>Held out · 12–24 h</span><span>Brier <strong>${fmt(validation.brier,4)}</strong></span>${Number.isFinite(validation.persistenceBrier)?`<span>Persistence <strong>${fmt(validation.persistenceBrier,4)}</strong></span>`:''}${Number.isFinite(validation.baseRateBrier)?`<span>Base rate <strong>${fmt(validation.baseRateBrier,4)}</strong></span>`:''}<span>${fmt(validation.evaluated,0)} / ${fmt(validation.candidateTransitions,0)} evaluated</span>`:'';
  const transitions=counts?.flat().reduce((n,v)=>n+v,0)??0;
  this.$('markovStatus').textContent=this.markovError||(!valid?(this.markovBusy?'Fitting prior transitions…':'Collecting transition history'):`${fmt(transitions,0)} prior transitions · T+${hh(scope.selection.time)} · ${forecasts.filter(item=>item.forecast?.supported).length}/${this.triple.length} supported estimates`);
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
 receiverContext(){
  const {v,state}=this.packet(),radio=this.sim.radio||this.sim.meta.radio,direction=this.$('receiverDirection').value;
  const parameters={bitRate:radio.phy_rate_bps,packetBits:radio.packet_bits,ebN0Db:direction==='UL'?v.ul_ebno_db:v.dl_ebno_db,bandwidth:+this.$('psdBandwidth').value,seed:this.spectrumSeed,symbols:8192};
  const selection={region:state.region,user:state.user,sat:state.sat,time:state.time,direction};
  const key=JSON.stringify({selection,parameters,radio,settings:this.sim.config});
  return{v,state,selection,parameters,key};
 }
 nextReceiverContact(){
  this.invalidateReceiver(this.receiverContext());
  const state=this.cb.state(),j=this.sim.groups[state.region].findIndex(i=>this.sim.users[i].id===state.user),field=this.$('receiverDirection').value==='UL'?'ul_ebno_db':'dl_ebno_db';
  const last=Math.min(this.sim.meta.times.length-1,this.sim.idx(this.sim.replayDuration));
  for(let k=this.sim.idx(state.time)+1;k<=last;k++){
   const cell=this.sim.cell(k,state.region,state.sat,j);
   if(cell.access&&Number.isFinite(cell[field])){this.cb.time(this.sim.meta.times[k]);this.renderSpectrum();return}
  }
  this.receiverError='No later geometric contact in the replay.';this.renderSpectrum();
 }
 runSpectrum(){
  // Freeze the selected snapshot through the existing time callback; never run on playback ticks.
  this.cb.time(this.cb.state().time);
  this.renderSpectrum();const scope=this.receiverContext();
  if(!scope.v.access||!Number.isFinite(scope.parameters.ebN0Db)||this.receiverBusy)return;
  this.receiverBusy=true;this.receiverError=null;this.spectrum=null;this.receiverScope={selection:scope.selection,settings:{...this.sim.config},radio:{...this.sim.radio},provenance:{manifest:structuredClone(this.sim.manifest??null),selectedOMM:structuredClone(this.sim.omm?.[scope.selection.sat]??null),activeOrbitDesign:this.sim.design?{id:this.sim.design.id,enabled:this.sim.design.enabled,source_omm_sha256:this.sim.design.source_omm_sha256,baseline_probability_sha256:this.sim.design.baseline_probability_sha256,mean_anomaly_deg:[...(this.sim.design.mean_anomaly_deg||[])]}:null}};
  const id=++this.receiverJob;this.renderSpectrum();
  this.receiverWorker.postMessage({type:'run',id,key:scope.key,parameters:scope.parameters});
 }
 acceptReceiverResult(message){
  if(message.id!==this.receiverJob||message.key!==this.receiverContext().key)return;
  this.receiverBusy=false;
  if(message.type==='error'){this.receiverError=message.message;this.spectrum=null;this.renderSpectrum();return}
  if(message.type!=='result')return;
  this.spectrum={...message.result,scope:this.receiverScope};this.receiverError=null;if(this.activeAnalysis==='spectrum')this.renderSpectrum();
 }
 invalidateReceiver(scope){
  if(scope.key===this.receiverKey)return false;
  this.receiverKey=scope.key;this.receiverJob=(this.receiverJob||0)+1;this.receiverBusy=false;this.receiverError=null;this.spectrum=null;this.receiverScope=null;
  this.$('exportReceiver').disabled=true;return true;
 }
 renderSpectrum(){
  const scope=this.receiverContext(),{v,state,parameters}=scope;this.invalidateReceiver(scope);
  const e=this.spectrum,mode=this.spectrumView||'psd',ready=!!e,canRun=v.access&&Number.isFinite(parameters.ebN0Db),busy=this.receiverBusy;
  const selected=e?.selected,formatBER=m=>m.bitErrors===0?`0 / ${fmt(m.totalBits,0)}`:`${m.ber.toExponential(2)} · ${fmt(m.bitErrors,0)} / ${fmt(m.totalBits,0)}`;
  this.host.querySelectorAll('[data-spectrum-view]').forEach(b=>{b.classList.toggle('active',b.dataset.spectrumView===mode);b.setAttribute('aria-pressed',String(b.dataset.spectrumView===mode))});
  this.$('spectrumContext').textContent=`${this.sim.meta.regions[state.region].name} · User ${state.user} · ${this.sim.meta.satellites[state.sat].name} · T+${hh(state.time)}`;
  this.$('spectrumLinkState').textContent=!v.access?'No geometric link':!Number.isFinite(parameters.ebN0Db)?'Link budget unavailable':`${scope.selection.direction} Eᵦ/N₀ ${fmt(parameters.ebN0Db)} dB${v.eligible?'':' · Below service threshold'}`;
  this.$('spectrumLinkState').dataset.available=String(canRun);
  this.$('runSpectrum').disabled=!canRun||busy;this.$('runSpectrum').textContent=busy?'Comparing…':'Run comparison';
  this.$('receiverNextContact').hidden=v.access;
  this.$('exportReceiver').disabled=!ready;this.$('useReceiverFilter').disabled=!ready||busy||!Number.isFinite(e?.recommendedBandwidth)||parameters.bandwidth===e?.recommendedBandwidth;
  const empty=this.receiverError?'Study unavailable':(!v.access?'No geometric link':busy?'Comparing filters…':'Run comparison'),common={height:290,width:470,empty};
  const xRange=[-parameters.bitRate,parameters.bitRate].map(x=>x/1000);
  const signalColor='#55d6a0',noiseColor='#e8ca65';
  const curves=(data,acf=false)=>!data?[]:acf?[{x:data.correlation.lag_s.map(x=>x*1e6),y:data.correlation.signal,color:signalColor,name:'Signal'},{x:data.correlation.lag_s.map(x=>x*1e6),y:data.correlation.noise,color:noiseColor,name:'Noise'}]:[{x:data.signalPSD.f.map(f=>f/1000),y:data.signalPSD.psd.map(p=>10*Math.log10(Math.max(p,1e-20))),color:signalColor,name:'Signal'},{x:data.noisePSD.f.map(f=>f/1000),y:data.noisePSD.psd.map(p=>10*Math.log10(Math.max(p,1e-20))),color:noiseColor,name:'Noise'}];
  this.$('spectrumInputTitle').textContent=mode==='acf'?'Input · autocorrelation':'Input · signal + noise';
  this.$('spectrumOutputTitle').textContent=mode==='acf'?'Output · autocorrelation':'Output · signal + noise';
  let bounds={xRange,yRange:[-100,-30]};
  if(ready&&mode==='psd'){
   const levels=[e.input,e.output].flatMap(d=>[d.signalPSD,d.noisePSD].flatMap(p=>p.psd.filter((_,i)=>Math.abs(p.f[i])<=parameters.bitRate).map(y=>10*Math.log10(Math.max(y,1e-20)))));
   const top=Math.ceil(Math.max(...levels)/10)*10;bounds={xRange,yRange:[top-75,top]};
  }
  if(mode==='acf'){
   const values=ready?[e.input,e.output].flatMap(d=>[...d.correlation.signal,...d.correlation.noise]).filter(Number.isFinite):[];
   const low=values.length?Math.min(0,...values):0,high=values.length?Math.max(...values):1,pad=Math.max((high-low)*.06,1e-12);
   bounds={yRange:[low-pad,high+pad]};
  }
  chart(this.$('spectrumInput'),{...common,...bounds,series:curves(e?.input,mode==='acf'),xLabel:mode==='acf'?'Lag (µs)':'Frequency (kHz)',yLabel:mode==='acf'?'Re Rₓ(τ)':'PSD (dB / Hz)'});
  chart(this.$('spectrumFilter'),{...common,series:ready?[{x:e.filter.f.map(f=>f/1000),y:e.filter.gainPower,color:'#649bd3',name:'Power response'}]:[],xRange,yRange:[0,1.15],xLabel:'Frequency (kHz)',yLabel:'|H(f)|²'});
  chart(this.$('spectrumOutput'),{...common,...bounds,series:curves(e?.output,mode==='acf'),xLabel:mode==='acf'?'Lag (µs)':'Frequency (kHz)',yLabel:mode==='acf'?'Re Rᵧ(τ)':'PSD (dB / Hz)'});
  this.$('spectrumEquation').textContent=mode==='acf'?'Rᵧ(τ) ↔ Sᵧ(f) · Rᵧ(0) = ∫ Sᵧ(f) df':'Sᵧ(f) = |H(f)|² Sₓ(f) · signal and noise';
  this.$('receiverNoise').textContent=ready?`${fmt(10*Math.log10(selected.noisePower/e.baseline.noisePower))} dB`:'—';
  this.$('receiverSignal').textContent=ready?`${fmt(selected.signalRetention*100,1)}%`:'—';
  this.$('receiverBER').textContent=ready?formatBER(selected):'—';
  this.$('receiverPackets').textContent=ready?`${fmt(selected.totalPackets-selected.packetErrors,0)} / ${fmt(selected.totalPackets,0)}`:'—';
  this.$('receiverBER').title=ready?`${selected.bitErrors} observed errors in ${selected.totalBits} bits. Zero errors does not establish zero error probability.`:'';
  this.$('receiverPackets').title=ready?'Observed error-free packets in this finite experiment.':'';
  this.$('receiverRecommendation').textContent=this.receiverError||(!canRun?'Select a contact to compare receiver filters.':busy?'Same bits and noise · comparing five cutoffs':ready?`Front-end choice: ${fmt(parameters.bandwidth/1000,3)} kHz · ${Number.isFinite(e.recommendedBandwidth)?'recommended '+fmt(e.recommendedBandwidth/1000,3)+' kHz':'no candidate meets the signal guard'}`:'Compare filter bandwidths at this link.');
  this.$('receiverComparison').innerHTML=ready?`<table><caption>Matched receiver baseline + candidate front-end filters</caption><thead><tr><th scope="col">Front-end</th><th scope="col">Signal energy ratio</th><th scope="col">Observed BER · errors / bits</th><th scope="col">Packets delivered</th><th scope="col">Signal guard</th></tr></thead><tbody>${[e.baseline,...e.comparisons].map((m,i)=>`<tr class="${i&&m.bandwidth===parameters.bandwidth?'receiver-selected':''}"><th scope="row">${i?fmt(m.bandwidth/1000,3)+' kHz':'Baseline · no extra LPF'}${i&&m.bandwidth===e.recommendedBandwidth?'<span class="receiver-recommended">Recommended</span>':''}</th><td>${fmt(m.signalRetention*100,1)}%</td><td>${formatBER(m)}</td><td>${fmt(m.totalPackets-m.packetErrors,0)} / ${fmt(m.totalPackets,0)}</td><td>${i?(m.validGuard?'Within limits':'Distortion risk'):'Reference'}</td></tr>`).join('')}</tbody></table>`:'';
  this.$('spectrumBasis').textContent=ready?`QPSK · ${fmt(parameters.bitRate/1000)} kbit/s · ${parameters.packetBits}-bit packets · seed ${parameters.seed} · finite observed counts`:`QPSK · ${fmt(parameters.bitRate/1000)} kbit/s · matched RRC receiver`;
 }
 exportReceiver(){
  if(!this.spectrum||this.receiverContext().key!==this.receiverKey)return;
  saveText('falak-receiver-study.json',JSON.stringify({schema:'falak.receiver.v1',created_at:new Date().toISOString(),study:this.spectrum},null,2));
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
 export(){if(!this.result)return;saveText('falak-probability-'+this.result.selection.period+'.json',JSON.stringify({schema:'falak.probability.v1',created_at:new Date().toISOString(),manifest:this.sim.manifest,selection:this.result.selection,settings:this.sim.config,summary:this.result,distribution:this.distribution,population:this.populationResult,remaining:this.estimate,stochastic:this.signal,packet:this.packetResult,spectrum:this.spectrum,continuity:this.continuity,markov:this.markovSnapshot,orbit_design_audit:this.sim.designAudit??null},null,2))}
 exportCSV(){if(!this.result)return;const r=this.result,s=r.selection,lines=['time_s,region,user_id,satellite,snr_db,geometric_access,snr_eligible'];for(let sat=0;sat<this.sim.meta.satellites.length;sat++){const v=r.series[sat];v.time.forEach((t,i)=>lines.push([t,this.sim.meta.regions[s.region].name,s.user,this.sim.meta.satellites[sat].name,v.snr[i],+v.access[i],+v.eligible[i]].join(',')))}saveText('falak-satellite-samples-'+r.selection.period+'.csv',lines.join('\n'),'text/csv')}
}
