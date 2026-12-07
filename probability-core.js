import {geometry, budget, ecef} from './simulation.js?v=fifteen-20261207';

export const DEFAULT_SETTINGS=Object.freeze({minElevation:5,beamwidth:8.832,threshold:3,copies:4,target:.95,sigma:1.5,tau:20,seed:2026});
export function settings(value={}){
 const c={...DEFAULT_SETTINGS,...value};
 for(const [key,lo,hi] of [['minElevation',5,30],['beamwidth',8.832,16],['threshold',-10,20],['copies',1,8],['target',.5,.9999],['sigma',0,6],['tau',1,120],['seed',1,2147483647]]){
  c[key]=Number(c[key]);if(!Number.isFinite(c[key])||c[key]<lo||c[key]>hi)throw Error('Invalid '+key);
 }
 c.copies=Math.round(c.copies);c.seed=Math.round(c.seed);return c;
}
export function radioFor(base,c){
 // Constant total power: widening both antenna dimensions reduces boresight gain.
 const penalty=20*Math.log10(c.beamwidth/base.beamwidth_deg);
 return {...base,beamwidth_deg:c.beamwidth,min_elevation_deg:c.minElevation,sat_gt_dbk:base.sat_gt_dbk-penalty,eirp_density_dbw_mhz:base.eirp_density_dbw_mhz-penalty};
}
export const delivery=(p,n)=>-Math.expm1(n*Math.log1p(-Math.max(0,Math.min(1,p))));
export const exchange=(ul,dl,n)=>delivery(ul,n)*delivery(dl,n);
export function link(pos,ground,center,radio,c){
 const g=geometry(pos,ground,center),v=budget(g.range,g.off_axis,radio);
 const access=g.elevation>=c.minElevation&&g.off_axis<=c.beamwidth/2;
 const eligible=access&&v.snr>=c.threshold;
 const pUL=Math.exp(radio.packet_bits*Math.log1p(-v.ul_ber)),pDL=Math.exp(radio.packet_bits*Math.log1p(-v.dl_ber));
 const p=eligible?exchange(pUL,pDL,c.copies):0;
 return {...g,...v,access,eligible,pUL,pDL,p_success:p,status:!eligible?0:p>=c.target?2:1,ul_bps:eligible?radio.packet_bits*delivery(pUL,c.copies):0,dl_bps:eligible?radio.packet_bits*delivery(pDL,c.copies):0};
}
export function userGeometry(meta){
 const ground=meta.users.map(u=>ecef(u.lat,u.lon)),groups=meta.regions.map((_,r)=>meta.users.map((u,i)=>u.region_index===r?i:-1).filter(i=>i>=0));
 const centers=groups.map(ids=>[0,1,2].map(a=>ids.reduce((n,i)=>n+ground[i][a],0)/ids.length));
 return {ground,groups,centers};
}
export function moments(values){
 if(!values.length)return{mean:null,sd:null};const mean=values.reduce((s,x)=>s+x,0)/values.length;
 return {mean,sd:Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/values.length)};
}
export function empirical(values,bins=18){
 const x=values.filter(Number.isFinite).sort((a,b)=>a-b),n=x.length;
 if(!n)return{count:0,x:[],density:[],cdfX:[],cdf:[],width:1,...moments([])};
 const lo=x[0],hi=x.at(-1),width=Math.max((hi-lo)/bins,.05),start=lo===hi?lo-width/2:lo,counts=Array(bins).fill(0);
 x.forEach(v=>counts[Math.min(bins-1,Math.max(0,Math.floor((v-start)/width)))]++);
 return {count:n,x:counts.map((_,i)=>start+(i+.5)*width),density:counts.map(v=>v/n/width),width,cdfX:[x[0],...x],cdf:[0,...x.map((_,i)=>(i+1)/n)],...moments(x)};
}
export function jointAvailability(rows){
 const counts=Array(8).fill(0);for(const [a,b,c] of rows)counts[(a?4:0)+(b?2:0)+(c?1:0)]++;
 const total=rows.length,absent=counts.slice(0,4).reduce((a,b)=>a+b,0),ratio=n=>absent?n/absent:null;
 return {counts,total,absent,probability:counts.map(v=>total?v/total:null),b:ratio(counts[2]+counts[3]),c:ratio(counts[1]+counts[3]),either:ratio(counts[1]+counts[2]+counts[3]),gain:ratio(counts[1]),two:total?1-(counts[0]+counts[1])/total:null,three:total?1-counts[0]/total:null};
}
export function autocorrelation(values,maxLag=12){
 const {mean}=moments(values),den=values.reduce((s,v)=>s+(v-mean)**2,0);
 if(den<1e-12)return[];
 return Array.from({length:Math.min(maxLag+1,values.length)},(_,lag)=>values.slice(lag).reduce((s,v,i)=>s+(v-mean)*(values[i]-mean),0)/den);
}
export function random(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return (s+.5)/4294967296}}
export function normal(rng){return Math.sqrt(-2*Math.log(rng()))*Math.cos(2*Math.PI*rng())}
export function shadowing(n,dt,c){const rng=random(c.seed),rho=Math.exp(-dt/c.tau),out=[];let z=normal(rng)*c.sigma;for(let i=0;i<n;i++){if(i)z=rho*z+c.sigma*Math.sqrt(1-rho*rho)*normal(rng);out.push(z)}return out}
export function binomial(n,p){
 if(!Number.isInteger(n)||n<0||!Number.isFinite(p)||p<0||p>1)throw Error('Invalid binomial parameters');
 const out=[];let choose=1;for(let k=0;k<=n;k++){if(k)choose*= (n-k+1)/k;out.push(choose*p**k*(1-p)**(n-k))}return out;
}
export function recommendedCopies(ul,dl,target,max=8){for(let n=1;n<=max;n++)if(exchange(ul,dl,n)>=target)return n;return null}
function gamma(z){const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];z--;let x=.9999999999998099;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);const t=z+p.length-.5;return Math.sqrt(2*Math.PI)*t**(z+.5)*Math.exp(-t)*x}
export function fitWeibull(records){
 const events=records.filter(r=>r.event),d=events.length;
 if(d<20||new Set(events.map(r=>r.t)).size<3)return null;
 const logs=records.map(r=>Math.log(r.t)),sumEvent=events.reduce((n,r)=>n+Math.log(r.t),0);
 function sums(k){const max=Math.max(...logs)*k,w=logs.map(x=>Math.exp(k*x-max)),sum=w.reduce((a,b)=>a+b,0);return{logSum:max+Math.log(sum),weighted:w.reduce((s,v,i)=>s+v*logs[i],0)/sum}}
 const score=k=>d/k+sumEvent-d*sums(k).weighted;let lo=.15,hi=30;
 if(score(lo)*score(hi)>0)return null;
 for(let i=0;i<70;i++){const mid=(lo+hi)/2;if(score(mid)>0)lo=mid;else hi=mid}
 const shape=(lo+hi)/2,scale=Math.exp((sums(shape).logSum-Math.log(d))/shape),mean=scale*gamma(1+1/shape);
 return Number.isFinite(mean)?{shape,scale,mean}:null;
}
export const weibullCDF=(t,f)=>t<=0?0:-Math.expm1(-((t/f.scale)**f.shape));
export const weibullPDF=(t,f)=>t<0?0:t===0?(f.shape<1?Infinity:f.shape===1?1/f.scale:0):f.shape/f.scale*(t/f.scale)**(f.shape-1)*Math.exp(-((t/f.scale)**f.shape));
export function estimateRemaining(trend,geometric,dt,c,trials=2000){
 if(!geometric[0]||trend[0]<c.threshold)return{available:false,trials:0,fit:null,reason:'Link below threshold'};
 let limit=geometric.findIndex(x=>!x);const geometryEnd=limit<0?null:limit*dt;
 const steps=Math.min(limit<0?trend.length:limit,trend.length);if(steps<2)return{available:false,trials:0,fit:null,reason:'Contact ends within one sample'};
 const end=(steps-1)*dt,rng=random(c.seed),rho=Math.exp(-dt/c.tau),records=[];
 for(let trial=0;trial<trials;trial++){
  let z=0;
  // Condition on the channel being above threshold at the current instant.
  for(let j=0;j<10000;j++){z=normal(rng)*c.sigma;if(trend[0]+z>=c.threshold)break}
  let t=end,event=false;
  for(let i=1;i<steps;i++){z=rho*z+c.sigma*Math.sqrt(1-rho*rho)*normal(rng);if(trend[i]+z<c.threshold){t=i*dt;event=true;break}}
  records.push({t,event});
 }
 const failures=records.filter(r=>r.event).length,fit=fitWeibull(records);
 return{available:true,trials,failures,censored:trials-failures,records,fit,end,geometryEnd,step:dt,seed:c.seed};
}
export function crossingProbability(result,horizon){
 if(!result.available)return null;
 if(result.geometryEnd!==null&&horizon>=result.geometryEnd)return 1;
 if(horizon>result.end)return null;
 return result.records.filter(r=>r.event&&r.t<=horizon).length/result.trials;
}

export function analyzeWindow(meta,arr,selection,config){
 const S=meta.satellites.length;
 const c=settings(config),radio=radioFor(meta.radio,c),geo=userGeometry(meta),dt=meta.step_s,start=Math.floor(selection.period*10800/dt),stop=Math.min(start+10800/dt,meta.times.length-1),r=selection.region,ids=geo.groups[r],uid=meta.users.findIndex(u=>u.id===selection.user),triple=selection.triple;
 if(!Number.isInteger(selection.period)||selection.period<0||selection.period>7||!ids||!ids.includes(uid)||!triple.every(s=>Number.isInteger(s)&&s>=0&&s<S))throw Error('Invalid analysis selection');
 if(new Set(triple).size!==3)throw Error('Choose three different satellites');
 const rows=[],series=Array.from({length:S},()=>({time:[],snr:[],access:[],eligible:[],elevation:[]})),allStats=Array.from({length:S},()=>({geometry:0,baselineGeometry:0,eligible:0,total:0}));
 for(let k=start;k<stop;k++){
  const cells=Array.from({length:S},(_,s)=>{
   const pos=Array.from(arr.pos_ecef.subarray((k*S+s)*3,(k*S+s+1)*3));
   return ids.map(i=>{const v=link(pos,geo.ground[i],geo.centers[r],radio,c),stats=allStats[s];stats.total++;stats.geometry+=+v.access;stats.baselineGeometry+=+(v.elevation>=10&&v.off_axis<=c.beamwidth/2);stats.eligible+=+v.eligible;
    if(i===uid){series[s].time.push(meta.times[k]);series[s].snr.push(v.snr);series[s].access.push(v.access);series[s].eligible.push(v.eligible);series[s].elevation.push(v.elevation)}return v;});
  });
  for(let j=0;j<ids.length;j++)rows.push(triple.map(s=>cells[s][j].eligible));
 }
 return{selection:{...selection},settings:c,joint:jointAvailability(rows),series,allStats,dt,start:meta.times[start],end:meta.times[stop],samples:stop-start,users:ids.length,source:'SGP4 geometry + free-space/AWGN candidate links; before allocation'};
}
