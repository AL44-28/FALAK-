// One regional beam per satellite. Eligibility and packet probabilities are inputs.
// Maximize the weighted sum of Bernoulli eligibility indicators, then the number
// of eligible users, then expected two-way packet exchanges. Chronological weights
// b_region/(1 + previous eligible samples) favor users with less accumulated
// service. Optional fixed regional weights default to 1 and must be reported.
const EPS=1e-12;
const compare=(a,b)=>a.weighted_eligible>b.weighted_eligible+EPS?1:a.weighted_eligible<b.weighted_eligible-EPS?-1:a.eligible!==b.eligible?Math.sign(a.eligible-b.eligible):a.expected_exchange>b.expected_exchange+EPS?1:a.expected_exchange<b.expected_exchange-EPS?-1:0;
const zero=()=>({weighted_eligible:0,eligible:0,expected_exchange:0});
const add=(a,b)=>({weighted_eligible:a.weighted_eligible+b.weighted_eligible,eligible:a.eligible+b.eligible,expected_exchange:a.expected_exchange+b.expected_exchange});

export function allocateRegions(cells,{availableCounts,regionWeights,minimumExpectedExchange=0,feasibleAllocation,maxNodes=50000,protectedSatelliteCount=0}={}){
 if(protectedSatelliteCount)return protectedPacketAllocation(cells,{protectedSatelliteCount,regionWeights,maxNodes});
 if(!Array.isArray(cells)||!cells.length)throw Error('Regional link cells are required');
 const R=cells.length,S=cells[0].length;
 if(regionWeights&&(!Array.isArray(regionWeights)||regionWeights.length!==R||regionWeights.some(v=>!Number.isFinite(v)||v<=0)))throw Error('Invalid regional service weights');
 if(S>20||cells.some(row=>row.length!==S))throw Error('Expected at most 20 satellites in each region');
 if(!Number.isFinite(minimumExpectedExchange)||minimumExpectedExchange<0)throw Error('Invalid expected-exchange floor');
 if(!Number.isInteger(maxNodes)||maxNodes<1)throw Error('Invalid allocation search limit');
 const sizes=cells.map(row=>row[0]?.length||0);
 const weights=cells.map((row,r)=>{
  if(row.some(a=>a.length!==sizes[r]))throw Error('Inconsistent regional user count');
  if(availableCounts&&availableCounts[r]?.length!==sizes[r])throw Error('Availability history does not match users');
  return Array.from({length:sizes[r]},(_,j)=>{const count=availableCounts?.[r][j]??0;if(!Number.isFinite(count)||count<0)throw Error('Invalid previous available-sample count');return (regionWeights?.[r]??1)/(1+count)});
 });
 const active=Array.from({length:S},(_,s)=>({s,regions:cells.map((row,r)=>row[s].some(v=>v.eligible)?r:-1).filter(r=>r>=0)})).filter(x=>x.regions.length).sort((a,b)=>a.regions.length-b.regions.length||a.s-b.s);
 const A=active.length,caches=Array.from({length:R},()=>new Map([[0,zero()]]));
 function regional(r,mask){
  if(caches[r].has(mask))return caches[r].get(mask);
  const score=zero();
  for(let j=0;j<sizes[r];j++){
   let eligible=false,p=0;
   for(let a=0;a<A;a++)if(mask&(1<<a)){const v=cells[r][active[a].s][j];if(v.eligible){eligible=true;p=Math.max(p,v.p_success||0)}}
   if(eligible){score.weighted_eligible+=weights[r][j];score.eligible++;score.expected_exchange+=p}
  }
  caches[r].set(mask,score);return score;
 }
 const total=masks=>masks.reduce((sum,mask,r)=>add(sum,regional(r,mask)),zero());
 let bestMasks=Array(R).fill(0),best=zero();
 // A deterministic feasible seed gives useful output even if the exact search
 // reaches its explicit budget in a much denser constellation.
 const remaining=new Set(active.map((_,a)=>a));
 while(remaining.size){
  let win=null,score=best;
  for(const a of remaining)for(const r of active[a].regions){const candidate=[...bestMasks];candidate[r]|=1<<a;const value=total(candidate);if(compare(value,score)>0){win={a,r};score=value}}
  if(!win)break;bestMasks[win.r]|=1<<win.a;best=score;remaining.delete(win.a);
 }
 // Improve the seed by moving a beam or swapping two beam destinations.
 for(let pass=0;pass<20;pass++){
  const owners=active.map((_,a)=>bestMasks.findIndex(mask=>mask&(1<<a)));let changed=false;
  outer:for(let a=0;a<A;a++)for(const r of active[a].regions){
   if(owners[a]===r)continue;const trial=[...bestMasks];if(owners[a]>=0)trial[owners[a]]&=~(1<<a);trial[r]|=1<<a;
   let score=total(trial);if(compare(score,best)>0){bestMasks=trial;best=score;changed=true;break outer}
   for(let b=0;b<A;b++)if(owners[b]===r&&owners[a]>=0&&active[b].regions.includes(owners[a])){const swap=[...trial];swap[r]&=~(1<<b);swap[owners[a]]|=1<<b;score=total(swap);if(compare(score,best)>0){bestMasks=swap;best=score;changed=true;break outer}}
  }
  if(!changed)break;
 }
 const qualifies=score=>score.expected_exchange+EPS>=minimumExpectedExchange;
 let hasFeasible=qualifies(best);
 if(minimumExpectedExchange>0||feasibleAllocation){
  const seed=feasibleAllocation||greedyPacketAllocation(cells).allocated;
  const flat=seed.flat();
  if(seed.length!==R||!seed.every(Array.isArray)||flat.some(s=>!Number.isInteger(s)||s<0||s>=S)||new Set(flat).size!==flat.length)throw Error('Invalid feasible allocation seed');
  const seedMasks=seed.map(sats=>active.reduce((mask,x,a)=>mask|(sats.includes(x.s)?1<<a:0),0)),seedScore=total(seedMasks);
  if(qualifies(seedScore)&&(!hasFeasible||compare(seedScore,best)>0)){bestMasks=seedMasks;best=seedScore;hasFeasible=true}
 }
 let visited=0,exhausted=false;const masks=Array(R).fill(0);
 const suffix=Array.from({length:A+1},()=>Array(R).fill(0));
 for(let a=A-1;a>=0;a--){suffix[a]=[...suffix[a+1]];for(const r of active[a].regions)suffix[a][r]|=1<<a}
 function visit(a){
  if(visited>=maxNodes){exhausted=true;return}visited++;
  const upper=masks.reduce((sum,mask,r)=>add(sum,regional(r,mask|suffix[a][r])),zero());
  if(!qualifies(upper)||hasFeasible&&compare(upper,best)<=0)return;
  if(a===A){const value=total(masks);if(qualifies(value)&&(!hasFeasible||compare(value,best)>0)){best=value;bestMasks=[...masks];hasFeasible=true}return}
  const ordered=active[a].regions.map(r=>{masks[r]|=1<<a;const score=total(masks);masks[r]&=~(1<<a);return{r,score}}).sort((x,y)=>compare(y.score,x.score)||x.r-y.r);
  for(const {r}of ordered){masks[r]|=1<<a;visit(a+1);masks[r]&=~(1<<a);if(exhausted)return}
 }
 visit(0);
 const allocated=(hasFeasible?bestMasks:Array(R).fill(0)).map(mask=>active.filter((_,a)=>mask&(1<<a)).map(x=>x.s).sort((a,b)=>a-b));
 return{allocated,score:hasFeasible?best:zero(),exact:!exhausted,visited_nodes:visited,active_satellites:A,quality_floor_met:hasFeasible,minimum_expected_exchange:minimumExpectedExchange};
}

// Historical policy retained as a feasible quality-floor reference.
export function greedyPacketAllocation(cells){
 const allocated=cells.map(()=>[]),used=new Set(),best=cells.map(row=>(row[0]||[]).map(()=>0)),S=cells[0]?.length||0;
 for(let pass=0;pass<S;pass++){
  let winner=null,gain=EPS;
  for(let s=0;s<S;s++)if(!used.has(s))for(let r=0;r<cells.length;r++){
   const delta=cells[r][s].reduce((n,v,j)=>n+Math.max(0,(v.eligible?v.p_success:0)-best[r][j]),0);
   if(delta>gain){gain=delta;winner={r,s}}
  }
  if(!winner)break;const{r,s}=winner;used.add(s);allocated[r].push(s);best[r]=best[r].map((p,j)=>Math.max(p,cells[r][s][j].eligible?cells[r][s][j].p_success:0));
 }
 const expected_exchange=best.reduce((sum,row)=>sum+row.reduce((a,b)=>a+b,0),0),eligible=allocated.reduce((sum,sats,r)=>sum+(cells[r][0]||[]).filter((_,j)=>sats.some(s=>cells[r][s][j].eligible)).length,0);
 return{allocated,expected_exchange,score:{weighted_eligible:eligible,eligible,expected_exchange}};
}

export const allocateExpectedDelivery=greedyPacketAllocation;

/**
 * Addition-only allocation: keep every original satellite's greedy beam
 * destination and assign only the additional satellites. Existing users retain
 * their original eligible links and expected packet probabilities at every
 * sample. Fixed weights apply to Bernoulli eligibility, then packet expectation
 * breaks ties. No chronological fairness weights or extra capacity assumptions.
 */
export function protectedPacketAllocation(cells,{protectedSatelliteCount,regionWeights,maxNodes=50000}={}){
 if(!Array.isArray(cells)||!cells.length||!Array.isArray(cells[0]))throw Error('Regional link cells are required');
 const R=cells.length,S=cells[0].length;
 if(!Number.isInteger(protectedSatelliteCount)||protectedSatelliteCount<1||protectedSatelliteCount>S)throw Error('Invalid protected satellite count');
 if(S>20||cells.some(row=>!Array.isArray(row)||row.length!==S))throw Error('Expected at most 20 satellites in each region');
 if(regionWeights&&(!Array.isArray(regionWeights)||regionWeights.length!==R||regionWeights.some(v=>!Number.isFinite(v)||v<=0)))throw Error('Invalid regional service weights');
 if(!Number.isInteger(maxNodes)||maxNodes<1)throw Error('Invalid allocation search limit');
 const sizes=cells.map(row=>row[0]?.length||0);
 if(cells.some((row,r)=>row.some(a=>!Array.isArray(a)||a.length!==sizes[r])))throw Error('Inconsistent regional user count');
 const baseline=greedyPacketAllocation(cells.map(row=>row.slice(0,protectedSatelliteCount)));
 const fixed=cells.map((row,r)=>Array.from({length:sizes[r]},(_,j)=>{
  const links=baseline.allocated[r].map(s=>row[s][j]).filter(v=>v.eligible);
  return{eligible:links.length>0,p_success:Math.max(0,...links.map(v=>v.p_success||0))};
 }));
 const active=Array.from({length:S-protectedSatelliteCount},(_,i)=>i+protectedSatelliteCount).map(s=>({s,regions:cells.map((row,r)=>row[s].some(v=>v.eligible)?r:-1).filter(r=>r>=0)})).filter(x=>x.regions.length);
 const A=active.length,caches=Array.from({length:R},()=>new Map());
 function regional(r,mask){
  if(caches[r].has(mask))return caches[r].get(mask);
  const value=zero();
  for(let j=0;j<sizes[r];j++){
   let eligible=fixed[r][j].eligible,p=fixed[r][j].p_success;
   for(let a=0;a<A;a++)if(mask&(1<<a)){const v=cells[r][active[a].s][j];if(v.eligible){eligible=true;p=Math.max(p,v.p_success||0)}}
   if(eligible){value.weighted_eligible+=regionWeights?.[r]??1;value.eligible++;value.expected_exchange+=p}
  }
  caches[r].set(mask,value);return value;
 }
 const total=masks=>masks.reduce((sum,mask,r)=>add(sum,regional(r,mask)),zero());
 const masks=Array(R).fill(0);let bestMasks=[...masks],best=total(masks),visited=0,exhausted=false;
 const suffix=Array.from({length:A+1},()=>Array(R).fill(0));
 for(let a=A-1;a>=0;a--){suffix[a]=[...suffix[a+1]];for(const r of active[a].regions)suffix[a][r]|=1<<a}
 function visit(a){
  if(visited>=maxNodes){exhausted=true;return}visited++;
  const upper=masks.reduce((sum,mask,r)=>add(sum,regional(r,mask|suffix[a][r])),zero());
  if(compare(upper,best)<=0)return;
  if(a===A){const value=total(masks);if(compare(value,best)>0){best=value;bestMasks=[...masks]}return}
  // Index order and ascending region order define deterministic ties, matching
  // the independently compiled search evaluator.
  for(const r of active[a].regions){masks[r]|=1<<a;visit(a+1);masks[r]&=~(1<<a);if(exhausted)return}
 }
 visit(0);
 const allocated=baseline.allocated.map((sats,r)=>[...sats,...active.filter((_,a)=>bestMasks[r]&(1<<a)).map(x=>x.s)]);
 return{allocated,score:best,exact:!exhausted,visited_nodes:visited,active_satellites:baseline.allocated.flat().length+A,active_extra_satellites:A,quality_floor_met:true,minimum_expected_exchange:baseline.expected_exchange,protected_satellite_count:protectedSatelliteCount,baseline_allocated:baseline.allocated.map(row=>[...row]),baseline_expected_exchange:baseline.expected_exchange};
}

export function advanceAvailability(cells,allocated,counts){
 for(let r=0;r<counts.length;r++)for(let j=0;j<counts[r].length;j++)if(allocated[r].some(s=>cells[r][s][j].eligible))counts[r][j]++;
 return counts;
}

// Random access is reproducible: compute missing frames chronologically once,
// cache only decisions, and retain cumulative counts. Reset on data/config edits.
// A first distant seek can be expensive; bulk callers should run in a worker.
// Default quality guard preserves the historical expected delivery at each frame.
export function createAllocationTimeline({getCells,sampleCount,regionUserCounts,regionWeights,qualityFloorRatio=1,maxNodes=50000,protectedSatelliteCount=0}){
 if(typeof getCells!=='function'||!Number.isInteger(sampleCount)||sampleCount<1||!Array.isArray(regionUserCounts)||regionUserCounts.some(n=>!Number.isInteger(n)||n<0))throw Error('Invalid allocation timeline');
 if(!Number.isFinite(qualityFloorRatio)||qualityFloorRatio<0||qualityFloorRatio>1)throw Error('Invalid allocation quality-floor ratio');
 if(!Number.isInteger(protectedSatelliteCount)||protectedSatelliteCount<0)throw Error('Invalid protected satellite count');
 let counts,decisions,exactFrames,nodes;
 function reset(){counts=regionUserCounts.map(n=>new Float64Array(n));decisions=[];exactFrames=0;nodes=0}
 reset();
 return{
  frameAt(index){
   if(!Number.isInteger(index)||index<0||index>=sampleCount)throw Error('Allocation sample outside record');
   while(decisions.length<=index){const cells=getCells(decisions.length),baseline=!protectedSatelliteCount&&qualityFloorRatio>0?greedyPacketAllocation(cells):null,result=allocateRegions(cells,{availableCounts:counts,regionWeights,minimumExpectedExchange:baseline?baseline.expected_exchange*qualityFloorRatio:0,feasibleAllocation:baseline?.allocated,maxNodes,protectedSatelliteCount});advanceAvailability(cells,result.allocated,counts);exactFrames+=result.exact;nodes+=result.visited_nodes;decisions.push(result)}
   const d=decisions[index];return{...d,allocated:d.allocated.map(a=>[...a]),score:{...d.score}};
  },
  reset,
  statistics(){return{computed_samples:decisions.length,exact_samples:exactFrames,visited_nodes:nodes,available_counts:counts.map(a=>Array.from(a))}}
 };
}
