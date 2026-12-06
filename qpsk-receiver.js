import {fft} from './probability-spectrum.js';
import {random,normal} from './probability-core.js';

// A finite, normalized complex-baseband experiment. Never modifies orbit or RF inputs.
// RRC Tx -> AWGN -> causal FIR front end -> matched RRC -> hard QPSK decisions.
const SPS=8, ROLLOFF=.35, SPAN=10, FIR_TAPS=129, GUARD=64;
const LIMITS={signalRetention:.99,normalizedISI:.001};
const sinc=x=>Math.abs(x)<1e-14?1:Math.sin(Math.PI*x)/(Math.PI*x);
const pow2=n=>2**Math.ceil(Math.log2(n));
const energy=a=>a.reduce((sum,x)=>sum+x*x,0);
function erfc(x){const z=Math.abs(x),t=1/(1+.5*z),r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277)))))))));return x>=0?r:2-r}
export const qpskTheoryBER=ebN0Db=>.5*erfc(Math.sqrt(10**(ebN0Db/10)));

function rrc(){
 const a=ROLLOFF,h=[];
 for(let k=-SPAN*SPS/2;k<=SPAN*SPS/2;k++){
  const t=k/SPS;
  let v;
  if(Math.abs(t)<1e-12)v=1+a*(4/Math.PI-1);
  else if(Math.abs(Math.abs(4*a*t)-1)<1e-10)v=a/Math.sqrt(2)*((1+2/Math.PI)*Math.sin(Math.PI/(4*a))+(1-2/Math.PI)*Math.cos(Math.PI/(4*a)));
  else v=(Math.sin(Math.PI*t*(1-a))+4*a*t*Math.cos(Math.PI*t*(1+a)))/(Math.PI*t*(1-(4*a*t)**2));
  h.push(v);
 }
 const norm=Math.sqrt(energy(h));return h.map(v=>v/norm);
}
function lowpass(cutoff,fs){
 const m=(FIR_TAPS-1)/2,h=Array.from({length:FIR_TAPS},(_,k)=>2*cutoff/fs*sinc(2*cutoff/fs*(k-m))*(.54-.46*Math.cos(2*Math.PI*k/(FIR_TAPS-1))));
 const gain=h.reduce((a,b)=>a+b,0);return h.map(v=>v/gain);
}
function convolve(a,b){const y=new Float64Array(a.length+b.length-1);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)y[i+j]+=a[i]*b[j];return y}
function transform(re,im,n){const r=new Float64Array(n),q=new Float64Array(n);r.set(re);if(im)q.set(im);fft(r,q);return{re:r,im:q}}
function multiply(a,b){const re=new Float64Array(a.re.length),im=new Float64Array(a.re.length);for(let k=0;k<re.length;k++){re[k]=a.re[k]*b.re[k]-a.im[k]*b.im[k];im[k]=a.re[k]*b.im[k]+a.im[k]*b.re[k]}return{re,im}}
function inverse(a){const re=a.re.slice(),im=a.im.slice();fft(re,im,true);return{re,im}}
function add(a,b){return{re:Float64Array.from(a.re,(v,i)=>v+b.re[i]),im:Float64Array.from(a.im,(v,i)=>v+b.im[i])}}
function spectralPower(a,filter,recordLength){let sum=0;for(let k=0;k<a.re.length;k++)sum+=(a.re[k]**2+a.im[k]**2)*(filter.re[k]**2+filter.im[k]**2);return sum/(a.re.length*recordLength)}
function complexPower(re,im){let sum=0;for(let i=0;i<re.length;i++)sum+=re[i]**2+im[i]**2;return sum/re.length}
function complexWelch(re,im,fs,size=512){
 const window=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size)),den=fs*energy(window),sum=new Float64Array(size);let segments=0;
 for(let start=0;start+size<=re.length;start+=size/2){const r=Float64Array.from(window,(w,i)=>w*re[start+i]),q=Float64Array.from(window,(w,i)=>w*im[start+i]);fft(r,q);for(let k=0;k<size;k++)sum[k]+=(r[k]**2+q[k]**2)/den;segments++}
 const f=[],psd=[];for(let k=-size/2;k<size/2;k++){f.push(k*fs/size);psd.push(sum[(k+size)%size]/segments)}
 return{f,psd,power:psd.reduce((s,v)=>s+v,0)*fs/size,df:fs/size,segments,window:'periodic Hann',overlap:.5,units:'normalized IQ amplitude²/Hz'};
}
function autocorrelation(re,im,fs,lags=65){return Array.from({length:lags},(_,lag)=>{let sum=0;for(let i=0;i<re.length-lag;i++)sum+=re[i]*re[i+lag]+im[i]*im[i+lag];return sum/(re.length-lag)})}
function displayData(signal,noise,start,count,fs){
 const sr=signal.re.slice(start,start+count),si=signal.im.slice(start,start+count),nr=noise.re.slice(start,start+count),ni=noise.im.slice(start,start+count),tr=Float64Array.from(sr,(v,i)=>v+nr[i]),ti=Float64Array.from(si,(v,i)=>v+ni[i]);
 return{time_s:Array.from({length:512},(_,i)=>i/fs),i:Array.from(tr.slice(0,512)),q:Array.from(ti.slice(0,512)),signalPSD:complexWelch(sr,si,fs),noisePSD:complexWelch(nr,ni,fs),totalPSD:complexWelch(tr,ti,fs),power:{signal:complexPower(sr,si),noise:complexPower(nr,ni),total:complexPower(tr,ti)},correlation:{convention:'Real part of complex autocorrelation E[x(t+tau) conjugate(x(t))]; uncentered',lag_s:Array.from({length:65},(_,i)=>i/fs),signal:autocorrelation(sr,si,fs),noise:autocorrelation(nr,ni,fs),total:autocorrelation(tr,ti,fs)}};
}
function isiMetrics(pulse){
 const center=(pulse.length-1)/2,main=pulse[center],gain=main*main;let other=0;
 for(let i=center%SPS;i<pulse.length;i+=SPS)if(i!==center)other+=pulse[i]**2;
 return{mainTap:main,normalizedISI:other/gain};
}

/**
 * IID QPSK with a uniformly randomized sample-clock phase gives a discrete WSS
 * ensemble away from finite record edges. Every candidate uses the same bits,
 * clock phase and noise. Coherent carrier/timing are assumed known; no fading,
 * Doppler error, coding or synchronization losses are invented.
 *
 * ebN0Db is the selected direction's RF budget Eb/N0. Es=1 at the Tx pulse and
 * each complex noise sample has E|n|²=1/(2 Eb/N0); each quadrature gets half.
 * Front-end bandwidth is a one-sided baseband FIR cutoff, not orbital cadence.
 * The baseline already uses a matched RRC receiver. Additional filtering has
 * no claimed free gain over this ideal AWGN reference.
 */
export function runReceiverStudy({bitRate=200000,ebN0Db,packetBits=128,seed=2026,bandwidth, symbols=8192,noise=true}={}){
 const symbolRate=bitRate/2,fs=symbolRate*SPS;
 if(bandwidth===undefined)bandwidth=(1+ROLLOFF)*symbolRate/2;
 if(!Number.isFinite(bitRate)||bitRate<=0||!Number.isFinite(ebN0Db)||ebN0Db<-30||ebN0Db>50||!Number.isInteger(packetBits)||packetBits<2||packetBits>4096||packetBits>2*symbols||!Number.isInteger(symbols)||symbols<1024||symbols>65536||!Number.isInteger(seed)||seed<1||seed>2147483647||!Number.isFinite(bandwidth)||bandwidth<=0||bandwidth>=fs/2||typeof noise!=='boolean')throw Error('Invalid QPSK receiver parameters');
 const rng=random(seed),timingPhase=Math.floor(rng()*SPS),totalSymbols=symbols+2*GUARD,bits=new Uint8Array(totalSymbols*2),pulse=rrc(),waveLength=totalSymbols*SPS+timingPhase+pulse.length-1,signal={re:new Float64Array(waveLength),im:new Float64Array(waveLength)};
 for(let i=0;i<totalSymbols;i++){const bi=rng()<.5?0:1,bq=rng()<.5?0:1;bits[2*i]=bi;bits[2*i+1]=bq;const a=(bi?1:-1)/Math.sqrt(2),b=(bq?1:-1)/Math.sqrt(2),start=i*SPS+timingPhase;for(let j=0;j<pulse.length;j++){signal.re[start+j]+=a*pulse[j];signal.im[start+j]+=b*pulse[j]}}
 const variance=noise?1/(2*10**(ebN0Db/10)):0,std=Math.sqrt(variance/2),awgn={re:new Float64Array(waveLength),im:new Float64Array(waveLength)};
 for(let i=0;i<waveLength;i++){awgn.re[i]=normal(rng)*std;awgn.im[i]=normal(rng)*std}
 const nfft=pow2(waveLength+pulse.length+FIR_TAPS-2),signalFFT=transform(signal.re,signal.im,nfft),noiseFFT=transform(awgn.re,awgn.im,nfft),receivedFFT=add(signalFFT,noiseFFT),matchedFFT=transform(pulse,null,nfft),unitFFT=transform([1],null,nfft),baseSignalPower=spectralPower(signalFFT,unitFFT,waveLength),startSymbol=GUARD*SPS+timingPhase,cache=new Map();
 function evaluate(cutoff){
  const key=cutoff??'baseline';if(cache.has(key))return cache.get(key);
  const coefficients=cutoff===null?[1]:lowpass(cutoff,fs),filterFFT=cutoff===null?unitFFT:transform(coefficients,null,nfft),delay=(coefficients.length-1)/2,totalDelay=pulse.length-1+delay,detected=inverse(multiply(receivedFFT,multiply(matchedFFT,filterFFT))),errors=new Uint8Array(symbols*2);let bitErrors=0;
  for(let k=0;k<symbols;k++){const sample=startSymbol+k*SPS+totalDelay;const bi=detected.re[sample]>=0?1:0,bq=detected.im[sample]>=0?1:0;errors[2*k]=+(bi!==bits[2*(GUARD+k)]);errors[2*k+1]=+(bq!==bits[2*(GUARD+k)+1]);bitErrors+=errors[2*k]+errors[2*k+1]}
  const totalBits=symbols*2,totalPackets=Math.floor(totalBits/packetBits);let packetErrors=0;
  for(let p=0;p<totalPackets;p++){let failed=false;for(let k=0;k<packetBits;k++)failed ||=!!errors[p*packetBits+k];packetErrors+=+failed}
  const filteredPulse=convolve(pulse,coefficients),signalPower=spectralPower(signalFFT,filterFFT,waveLength),noisePower=spectralPower(noiseFFT,filterFFT,waveLength),signalRetention=energy(filteredPulse)/energy(pulse),observedSignalRetention=signalPower/baseSignalPower,isi=isiMetrics(convolve(filteredPulse,pulse)),normalizedISI=isi.normalizedISI;
  const metric={bandwidth:cutoff,label:cutoff===null?'Matched receiver':`${cutoff/1000} kHz`,bitErrors,totalBits,ber:bitErrors/totalBits,packetErrors,totalPackets,packetSuccess:(totalPackets-packetErrors)/totalPackets,signalPower,noisePower,snrDb:noisePower>0?10*Math.log10(signalPower/noisePower):null,signalRetention,observedSignalRetention,normalizedISI,validGuard:signalRetention>=LIMITS.signalRetention&&normalizedISI<=LIMITS.normalizedISI,mainTap:isi.mainTap};
  const item={metric,coefficients,filterFFT,delay};cache.set(key,item);return item;
 }
 const baseline=evaluate(null).metric,cutoffs=[.25,.5,.675,1,2].map(q=>q*symbolRate);if(!cutoffs.some(b=>Math.abs(b-bandwidth)<1e-8))cutoffs.push(bandwidth);cutoffs.sort((a,b)=>a-b);
 const comparisons=cutoffs.map(b=>evaluate(b).metric),chosen=evaluate(bandwidth),selected=chosen.metric;
 // Recommend a reproducible design candidate from deterministic pulse response.
 // Finite bit/packet errors validate the experiment; they never choose a lucky seed.
 const candidates=comparisons.filter(c=>c.validGuard).sort((a,b)=>a.bandwidth-b.bandwidth);
 const recommendedBandwidth=candidates[0]?.bandwidth??null;
 const frontSignal=inverse(multiply(signalFFT,chosen.filterFFT)),frontNoise=inverse(multiply(noiseFFT,chosen.filterFFT)),displayStart=startSymbol+(pulse.length-1)/2,displayCount=symbols*SPS;
 const input=displayData(signal,awgn,displayStart,displayCount,fs),output=displayData(frontSignal,frontNoise,displayStart+chosen.delay,displayCount,fs),f=[],gainPower=[];
 for(let k=-256;k<=256;k++){const frequency=k*fs/512;let re=0,im=0;for(let j=0;j<chosen.coefficients.length;j++){const phase=-2*Math.PI*frequency*j/fs;re+=chosen.coefficients[j]*Math.cos(phase);im+=chosen.coefficients[j]*Math.sin(phase)}f.push(frequency);gainPower.push(re*re+im*im)}
 return{model:'QPSK + AWGN / causal FIR / matched RRC receiver',units:'Normalized complex IQ amplitude²; PSD per Hz; empirical finite-record errors',parameters:{bitRate,symbolRate,fs,sps:SPS,rolloff:ROLLOFF,spanSymbols:SPAN,packetBits,symbols,seed,ebN0Db,bandwidth,noise,timingPhase,guardSymbols:GUARD},baseline,selected,comparisons,recommendedBandwidth,recommendationBasis:'Narrowest tested cutoff with deterministic RRC-pulse energy retention ≥99% and normalized symbol ISI ≤0.001. Finite bit/packet errors are validation only, never design ranking. This is a guarded front-end candidate, not an improvement over the AWGN-optimal matched receiver or guaranteed reliability.',guards:{...LIMITS},input,output,filter:{f,gainPower,coefficients:chosen.coefficients,cutoffHz:bandwidth,noiseBandwidthHz:fs*energy(chosen.coefficients),delaySamples:chosen.delay,noiseBandwidthConvention:'two-sided equivalent noise bandwidth; DC gain 1',type:'129-tap Hamming-windowed sinc; causal linear-phase FIR'},theory:{ber:noise?qpskTheoryBER(ebN0Db):0,noiseVarianceComplex:variance,noisePSD:variance/fs,expectedFilteredNoisePower:variance*energy(chosen.coefficients),symbolEnergy:1,signalPowerApprox:1/SPS},limitations:['Synthetic waveform uses the selected link RF Eb/N0; not measured I/Q.','Same bits and noise across filters; short quasi-static AWGN link with known timing/carrier.','Finite packet success is observed, not a guaranteed probability or network coverage.','Front-end SNR and BER after matched filtering are different metrics; narrow filtering can create symbol interference.','Filtering cannot create geometric access, allocate beams, or improve the ideal matched-filter AWGN bound.']};
}
