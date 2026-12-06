/** Bernoulli sample means over a declared, endpoint-exclusive observation window. */
export function evaluateAvailability(meta, observations, target=.95){
 const {samples,eligible_counts,exchange_success_sums,geometric_counts}=observations;
 if(!Number.isInteger(samples)||samples<1)throw Error('A positive integer sample count is required');
 if(!Number.isFinite(target)||target<0||target>1)throw Error('Invalid availability target');
 const valid=(values,integer)=>Array.isArray(values)&&values.length===meta.users.length&&values.every(v=>Number.isFinite(v)&&v>=0&&v<=samples+1e-8&&(!integer||Number.isInteger(v)));
 if(!valid(eligible_counts,true)||!valid(exchange_success_sums,false)||geometric_counts!==undefined&&!valid(geometric_counts,true))throw Error('Invalid per-user observation totals');
 const required=Math.ceil(target*samples-1e-10);
 const users=meta.users.map((u,i)=>{
  const connected=eligible_counts[i],success=exchange_success_sums[i];
  if(success>connected+1e-8||geometric_counts&&connected>geometric_counts[i])throw Error('Allocated outcomes cannot exceed their eligible or geometric samples');
  return{id:u.id,region_index:u.region_index,available_samples:connected,outage_samples:samples-connected,availability:connected/samples,outage:1-connected/samples,expected_exchange_success:success/samples,geometric_coverage:geometric_counts?geometric_counts[i]/samples:null,target_met:connected>=required};
 });
 function summarize(group){
  if(!group.length)return{users:0,min_availability:null,mean_availability:null,max_outage:null,min_expected_exchange_success:null,mean_expected_exchange_success:null,passing_users:0,worst_user_id:null,target_met:false};
  const worst=group.reduce((a,b)=>b.availability<a.availability?b:a),mean=key=>group.reduce((s,u)=>s+u[key],0)/group.length;
  return{users:group.length,min_availability:worst.availability,mean_availability:mean('availability'),max_outage:worst.outage,min_expected_exchange_success:Math.min(...group.map(u=>u.expected_exchange_success)),mean_expected_exchange_success:mean('expected_exchange_success'),passing_users:group.filter(u=>u.target_met).length,worst_user_id:worst.id,target_met:group.every(u=>u.target_met)};
 }
 return{concept:'Bernoulli indicator and expected value',target,samples,required_available_samples:required,allowed_outage_samples:samples-required,users,regions:meta.regions.map((r,index)=>({index,name:r.name,...summarize(users.filter(u=>u.region_index===index))})),overall:summarize(users)};
}
