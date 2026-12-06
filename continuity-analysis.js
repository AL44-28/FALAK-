/**
 * Compare two and three candidate links for one user on the same stored window.
 * Eligibility is a sampled Bernoulli indicator, not a packet-delivery guarantee
 * or an implemented handover protocol. No independence assumption is made.
 */
export function analyzeContinuity(result,triple=result?.selection?.triple){
 const n=result?.samples,dt=result?.dt,start=result?.start,end=result?.end;
 if(!Number.isInteger(n)||n<1||!Number.isFinite(dt)||dt<=0||!Number.isFinite(start)||!Number.isFinite(end))throw Error('A nonempty sampled continuity window is required');
 if(Math.abs((end-start)-n*dt)>Math.max(1e-8,n*dt*1e-10))throw Error('Continuity window must be endpoint-exclusive with regular sample spacing');
 if(!Array.isArray(triple)||triple.length!==3||new Set(triple).size!==3||!triple.every(s=>Number.isInteger(s)&&s>=0&&s<result.series?.length))throw Error('Choose three different satellite indices');
 const series=triple.map(s=>result.series[s]),binary=x=>x===true||x===false||x===0||x===1;
 for(const v of series){
  if(!Array.isArray(v?.time)||!Array.isArray(v?.eligible)||v.time.length!==n||v.eligible.length!==n||!v.eligible.every(binary))throw Error('Incomplete candidate eligibility series');
  if(v.time.some((t,i)=>!Number.isFinite(t)||Math.abs(t-(start+i*dt))>Math.max(1e-8,Math.abs(t)*1e-10)))throw Error('Candidate series must share the same time samples');
 }
 const time=[...series[0].time],counts=Array(8).fill(0),two=[],three=[];
 for(let i=0;i<n;i++){
  const a=Number(series[0].eligible[i]),b=Number(series[1].eligible[i]),c=Number(series[2].eligible[i]);
  counts[4*a+2*b+c]++;two.push(Number(a||b));three.push(Number(a||b||c));
 }
 function summarize(timeline){
  const available=timeline.reduce((sum,x)=>sum+x,0),runs=[];
  for(let i=0;i<n;){
   if(timeline[i]){i++;continue}
   const first=i;while(i<n&&!timeline[i])i++;
   runs.push({start:time[first],end:start+i*dt,samples:i-first,duration_s:(i-first)*dt,left_censored:first===0,right_censored:i===n});
  }
  const longest=runs.reduce((best,run)=>run.samples>best?run.samples:best,0);
  return{available_samples:available,outage_samples:n-available,availability:available/n,outage:(n-available)/n,longest_outage_samples:longest,longest_outage_s:longest*dt,timeline,outage_runs:runs};
 }
 const shared=counts[0]+counts[1];
 return{
  selection:{...result.selection,triple:[...triple]},settings:{...result.settings},
  satellite_indices:[...triple],source:'Selected-user candidate-link eligibility; before beam allocation and handover costs',
  time,dt,start,end,samples:n,duration_s:n*dt,counts,probability:counts.map(count=>count/n),
  two:summarize(two),three:summarize(three),
  rescued_samples:counts[1],shared_outage_samples:shared,gain:counts[1]/n,rescue:shared?counts[1]/shared:null
 };
}
