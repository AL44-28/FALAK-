import {random,normal} from './probability-core.js';

// Discrete, normalized receiver-noise experiment. It does not change the RF link budget.
export function fft(re,im,inverse=false){
 const n=re.length;if(n<2||(n&(n-1))||im.length!==n)throw Error('FFT length must be a power of two');
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
 for(let len=2;len<=n;len<<=1){const angle=(inverse?2:-2)*Math.PI/len,cr=Math.cos(angle),ci=Math.sin(angle);
  for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,tr=wr*re[b]-wi*im[b],ti=wr*im[b]+wi*re[b];re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;const w=wr;wr=w*cr-wi*ci;wi=w*ci+wi*cr}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
}

/** Two-sided Welch PSD, periodic Hann window, 50% overlap, no detrending.
 * Units are normalized amplitude squared per Hz; sum(PSD)*df estimates mean-square power.
 */
export function welch(values,fs=1000,size=512){
 if(!Number.isFinite(fs)||fs<=0||values.length<size||size<2||(size&(size-1)))throw Error('Invalid spectrum parameters');
 const win=Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size)),energy=win.reduce((s,v)=>s+v*v,0),sum=new Float64Array(size);let segments=0;
 for(let start=0;start+size<=values.length;start+=size/2){const re=Float64Array.from(win,(w,i)=>w*values[start+i]),im=new Float64Array(size);fft(re,im);for(let k=0;k<size;k++)sum[k]+=(re[k]**2+im[k]**2)/(fs*energy);segments++}
 const f=[],psd=[];for(let k=-size/2;k<size/2;k++){f.push(k*fs/size);psd.push(sum[(k+size)%size]/segments)}
 return{f,psd,df:fs/size,power:psd.reduce((s,v)=>s+v,0)*fs/size,segments,size,window:'periodic Hann',overlap:.5,detrend:false};
}
const meanSquare=x=>x.reduce((s,v)=>s+v*v,0)/x.length;
const correlation=(x,lags)=>lags.map(k=>{let sum=0;for(let i=0;i<x.length-k;i++)sum+=x[i]*x[i+k];return sum/(x.length-k)});
const sinc=x=>x===0?1:Math.sin(Math.PI*x)/(Math.PI*x);

/** Finite periodic Gaussian realization of the ideal-LPF example from Part 2A, slide 36.
 * Band-limiting is a zero-phase FFT illustration, not a causal receiver implementation.
 */
export function receiverExperiment({bandwidth=100,variance=1,seed=2026,fs=1000,n=16384}={}){
 if(!Number.isFinite(bandwidth)||bandwidth<=0||bandwidth>=fs/2||!Number.isFinite(variance)||variance<0||n<512||(n&(n-1)))throw Error('Invalid receiver parameters');
 const rng=random(seed),input=Array.from({length:n},()=>normal(rng)*Math.sqrt(variance)),re=Float64Array.from(input),im=new Float64Array(n);fft(re,im);let passed=0;
 for(let k=0;k<n;k++){const f=(k<=n/2?k:k-n)*fs/n;if(Math.abs(f)>bandwidth){re[k]=0;im[k]=0}else passed++}fft(re,im,true);
 const output=Array.from(re),inputPSD=welch(input,fs),outputPSD=welch(output,fs),lags=Array.from({length:51},(_,i)=>i),power=variance*2*bandwidth/fs;
 return{model:'WSS Gaussian input / ideal low-pass illustration',fs,n,bandwidth,variance,seed,N0:2*variance/fs,input,output,inputPSD,outputPSD,
  lags,lagSeconds:lags.map(k=>k/fs),inputCorrelation:correlation(input,lags),outputCorrelation:correlation(output,lags),
  theoryInputCorrelation:lags.map(k=>k===0?variance:0),theoryOutputCorrelation:lags.map(k=>power*sinc(2*bandwidth*k/fs)),
  inputPower:meanSquare(input),outputPower:meanSquare(output),theoryInputPower:variance,theoryOutputPower:power,finiteRecordExpectedPower:variance*passed/n,
  units:'normalized amplitude squared; PSD per Hz',filter:'H(f)=1 for |f|<=B, 0 otherwise; finite periodic FFT approximation'};
}
