import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateRegions,allocateExpectedDelivery,advanceAvailability,createAllocationTimeline} from '../allocation-policy.js';
const link=(eligible,p=0)=>({eligible,p_success:p});
const score=(cells,allocated,counts)=>{
 let weighted_eligible=0,eligible=0,expected_exchange=0;
 for(let r=0;r<cells.length;r++)for(let j=0;j<cells[r][0].length;j++){
  const links=allocated[r].map(s=>cells[r][s][j]).filter(v=>v.eligible);
  if(links.length){weighted_eligible+=1/(1+(counts?.[r][j]??0));eligible++;expected_exchange+=Math.max(...links.map(v=>v.p_success))}
 }
 return{weighted_eligible,eligible,expected_exchange};
};
const better=(a,b)=>a.weighted_eligible>b.weighted_eligible+1e-12||Math.abs(a.weighted_eligible-b.weighted_eligible)<=1e-12&&(a.eligible>b.eligible||a.eligible===b.eligible&&a.expected_exchange>b.expected_exchange+1e-12);
function oracle(cells,counts,minimumExpectedExchange=0){const assigned=cells.map(()=>[]);let best={weighted_eligible:-1,eligible:0,expected_exchange:0};function walk(s){if(s===cells[0].length){const x=score(cells,assigned,counts);if(x.expected_exchange+1e-12>=minimumExpectedExchange&&better(x,best))best=x;return}walk(s+1);for(let r=0;r<cells.length;r++){assigned[r].push(s);walk(s+1);assigned[r].pop()}}walk(0);return best}

test('eligibility cannot be invented and each satellite has at most one beam',()=>{
 const cells=[[[link(false,.99)],[link(false,.8)]],[[link(true,0)],[link(false,1)]]];
 const result=allocateRegions(cells);
 assert.deepEqual(result.allocated,[[],[0]]);assert.equal(result.score.eligible,1);assert.equal(result.score.expected_exchange,0);assert.equal(result.exact,true);
});
test('coverage precedes packet probability; delivery breaks equal coverage ties',()=>{
 const coverage=allocateRegions([[[link(true,.000001),link(true,.000001)]],[[link(true,.999)]]]);
 assert.deepEqual(coverage.allocated,[[0],[]]);
 const tie=allocateRegions([[[link(true,.1)]],[[link(true,.8)]]]);assert.deepEqual(tie.allocated,[[],[0]]);
});
test('accumulated service gives an underserved user priority',()=>{
 const cells=[[[link(true,.99)]],[[link(true,.01)]]];
 assert.deepEqual(allocateRegions(cells,{availableCounts:[[10],[0]]}).allocated,[[],[0]]);
 const counts=[[10],[0]];advanceAvailability(cells,[[],[0]],counts);assert.deepEqual(counts,[[10],[1]]);
});
test('exact solver matches an independent exhaustive oracle on overlapping beams',()=>{
 for(let fixture=0;fixture<36;fixture++){
  const cells=Array.from({length:3},(_,r)=>Array.from({length:4},(_,s)=>Array.from({length:3},(_,j)=>link((fixture+r*3+s*5+j*7)%5!==0,((fixture+r*11+s*3+j)%19+1)/20))));
  const counts=Array.from({length:3},(_,r)=>Array.from({length:3},(_,j)=>(fixture+r+j)%7));
  const before=JSON.stringify(cells),result=allocateRegions(cells,{availableCounts:counts}),expected=oracle(cells,counts);
  assert.equal(result.exact,true);for(const k of Object.keys(expected))assert.ok(Math.abs(result.score[k]-expected[k])<1e-10,`${fixture} ${k}`);
  const satellites=result.allocated.flat();assert.equal(new Set(satellites).size,satellites.length);assert.equal(JSON.stringify(cells),before);
 }
});
test('bounded search remains feasible and explicitly reports an unfinished exact search',()=>{
 const cells=Array.from({length:4},(_,r)=>Array.from({length:6},(_,s)=>Array.from({length:4},(_,j)=>link((r+s+j)%3!==0,(r*7+s+j+1)/50))));
 const result=allocateRegions(cells,{maxNodes:1});assert.equal(result.visited_nodes,1);assert.equal(result.exact,false);
 const satellites=result.allocated.flat();assert.equal(new Set(satellites).size,satellites.length);for(const [key,value]of Object.entries(score(cells,result.allocated)))assert.ok(Math.abs(result.score[key]-value)<1e-10);
});
test('deep seek, back-seek, playback and reset produce identical decisions',()=>{
 const getCells=k=>[[[link(k%7!==6,.9)]],[[link(k%5!==4,.6)]]];
 const create=()=>createAllocationTimeline({getCells,sampleCount:30,regionUserCounts:[1,1]});
 const sequential=create(),expected=Array.from({length:30},(_,k)=>sequential.frameAt(k));
 const seek=create();assert.deepEqual(seek.frameAt(29),expected[29]);for(const k of [5,0,17,3,29])assert.deepEqual(seek.frameAt(k),expected[k]);
 assert.deepEqual(seek.statistics(),sequential.statistics());
 const returned=seek.frameAt(3);returned.allocated[0].push(99);assert.deepEqual(seek.frameAt(3),expected[3]);
 seek.reset();assert.equal(seek.statistics().computed_samples,0);assert.deepEqual(seek.frameAt(29),expected[29]);
});

test('fixed regional quota weights are explicit and reject invalid values',()=>{
 const cells=[[[link(true,.99)]],[[link(true,.01)]]];
 assert.deepEqual(allocateRegions(cells,{regionWeights:[1,2]}).allocated,[[],[0]]);
 for(const regionWeights of [[1],[-1,2],[1,NaN]])assert.throws(()=>allocateRegions(cells,{regionWeights}),/regional service weights/);
 const timeline=createAllocationTimeline({getCells:()=>cells,sampleCount:2,regionUserCounts:[1,1],regionWeights:[1,2],qualityFloorRatio:0});assert.deepEqual(timeline.frameAt(0).allocated,[[],[0]]);
});

test('quality floor prevents trading reliable packet delivery for more eligible users',()=>{
 const cells=[[[link(true,.000001),link(true,.000001)]],[[link(true,.999)]]];
 const baseline=allocateExpectedDelivery(cells),guarded=allocateRegions(cells,{minimumExpectedExchange:baseline.expected_exchange,feasibleAllocation:baseline.allocated});
 assert.equal(guarded.quality_floor_met,true);assert.deepEqual(guarded.allocated,[[],[0]]);assert.ok(guarded.score.expected_exchange>=baseline.expected_exchange-1e-12);
 const impossible=allocateRegions(cells,{minimumExpectedExchange:2});assert.equal(impossible.quality_floor_met,false);assert.deepEqual(impossible.allocated,[[],[]]);
});
test('quality floor still permits exact fairness gains among equal-quality alternatives',()=>{
 const cells=[[[link(true,.5)]],[[link(true,.5)]]];
 const result=allocateRegions(cells,{availableCounts:[[20],[0]],minimumExpectedExchange:.5});assert.deepEqual(result.allocated,[[],[0]]);assert.equal(result.quality_floor_met,true);
});
test('bounded quality-constrained search retains a feasible baseline seed',()=>{
 const cells=Array.from({length:4},(_,r)=>Array.from({length:6},(_,s)=>Array.from({length:4},(_,j)=>link((r+s+j)%3!==0,(r*7+s+j+1)/50))));
 const baseline=allocateExpectedDelivery(cells),result=allocateRegions(cells,{minimumExpectedExchange:baseline.expected_exchange,feasibleAllocation:baseline.allocated,maxNodes:1});
 assert.equal(result.quality_floor_met,true);assert.ok(result.score.expected_exchange>=baseline.expected_exchange-1e-12);assert.equal(new Set(result.allocated.flat()).size,result.allocated.flat().length);
});

test('quality-constrained solver matches an independent exhaustive oracle',()=>{
 for(let fixture=0;fixture<24;fixture++){
  const cells=Array.from({length:3},(_,r)=>Array.from({length:4},(_,s)=>Array.from({length:3},(_,j)=>link((fixture+r*3+s*5+j*7)%5!==0,((fixture+r*11+s*3+j)%19+1)/20))));
  const counts=Array.from({length:3},(_,r)=>Array.from({length:3},(_,j)=>(fixture+r+j)%7));
  const baseline=allocateExpectedDelivery(cells),floor=baseline.expected_exchange*(fixture%2?.95:1),result=allocateRegions(cells,{availableCounts:counts,minimumExpectedExchange:floor,feasibleAllocation:baseline.allocated}),expected=oracle(cells,counts,floor);
  assert.equal(result.exact,true);assert.equal(result.quality_floor_met,true);for(const k of Object.keys(expected))assert.ok(Math.abs(result.score[k]-expected[k])<1e-10,`${fixture} ${k}`);
 }
});
