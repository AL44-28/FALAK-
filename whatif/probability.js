import {userCount} from './model.js?v=globe-2';

// Uniform draw of a user and a second. Every user at a city shares its visibility.
export function moments(pmf){
  const mean=pmf.reduce((sum,p,k)=>sum+k*p,0);
  const variance=pmf.reduce((sum,p,k)=>sum+(k-mean)**2*p,0);
  return {mean,variance,sigma:Math.sqrt(variance)};
}
export function threshold(pmf,k,cumulative=false){
  return pmf.reduce((sum,p,i)=>sum+((cumulative?i<=k:i>=k)?p:0),0);
}
export function joint(masks,s,a,b){
  const n=s.users.length,counts=[0,0,0,0],size=masks.length/n*userCount(s);
  for(let i=0;i<masks.length;i++){
    const m=masks[i],index=((m>>a)&1)*2+((m>>b)&1);
    counts[index]+=s.users[i%n];
  }
  const pmf=counts.map(v=>v/size),pa=(counts[2]+counts[3])/size,pb=(counts[1]+counts[3])/size;
  const both=pmf[3],cov=both-pa*pb,norm=Math.sqrt(pa*(1-pa)*pb*(1-pb));
  return {pmf,pa,pb,both,either:1-pmf[0],given:pa?both/pa:null,cov,rho:norm?cov/norm:null};
}
export function bayes(r,s,i){
  const prior=s.users[i]/userCount(s),likelihood=r.city[i],evidence=r.probability;
  return {prior,likelihood,evidence,posterior:evidence?prior*likelihood/evidence:null};
}
// E[X(t) X(t+lag)] using only pairs from the same city and the observed interval.
export function autocorrelation(samples,s,lag){
  const n=s.users.length,offset=n*lag;
  if(!Number.isInteger(lag)||lag<0||offset>=samples.length)return null;
  let sum=0;
  for(let i=offset;i<samples.length;i++)sum+=s.users[i%n]*samples[i]*samples[i-offset];
  return sum/((samples.length-offset)/n*userCount(s));
}

// Number of distinct visible orbits, including any non-adjacent selection.
export function orbitPMF(masks,s){
  const enabled=s.planes.filter(p=>p.enabled!==false);
  const possible=enabled.reduce((bits,p)=>bits|(1<<p.id),0);
  const popcount=Uint8Array.from({length:32},(_,m)=>enabled.reduce((n,p)=>n+((m>>p.id)&1),0));
  const pmf=new Float64Array(enabled.length+1),n=s.users.length;
  for(let k=0;k<masks.length;k++)pmf[popcount[masks[k]&possible]]+=s.users[k%n];
  const size=userCount(s)*masks.length/n;
  return pmf.map(v=>v/size);
}
