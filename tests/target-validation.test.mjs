import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {evaluateAvailability} from '../availability-target.js';

const meta={regions:[{name:'Region A'},{name:'Region B'}],users:[
 {id:11,region_index:0},{id:12,region_index:0},{id:21,region_index:1}
]};
const observations=(eligible_counts,samples=8640,exchange_success_sums=eligible_counts,geometric_counts)=>({samples,eligible_counts,exchange_success_sums,geometric_counts});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} differs from ${expected}`);

test('The 95% boundary allows 432 outages out of 8640; a 433rd outage fails',()=>{
 const atBoundary=evaluateAvailability(meta,observations([8208,8640,8208]));
 assert.equal(atBoundary.required_available_samples,8208);
 assert.equal(atBoundary.allowed_outage_samples,432);
 assert.equal(atBoundary.overall.target_met,true);
 assert.equal(atBoundary.overall.passing_users,3);
 assert.equal(atBoundary.users[0].outage_samples,432);
 near(atBoundary.users[0].outage,.05);
 const belowBoundary=evaluateAvailability(meta,observations([8207,8640,8208]));
 assert.equal(belowBoundary.users[0].outage_samples,433);
 assert.equal(belowBoundary.users[0].target_met,false);
 assert.equal(belowBoundary.overall.target_met,false);
 assert.equal(belowBoundary.regions[0].target_met,false);
 assert.equal(belowBoundary.regions[1].target_met,true);
});

test('A 95% pooled average cannot hide a user below the per-user target',()=>{
 const result=evaluateAvailability(meta,observations([85,100,100],100));
 near(result.overall.mean_availability,.95);
 assert.equal(result.overall.target_met,false);
 assert.equal(result.overall.min_availability,.85);
 assert.equal(result.overall.worst_user_id,11);
 assert.equal(result.overall.passing_users,2);
 assert.equal(result.regions[0].target_met,false);
 assert.equal(result.regions[0].worst_user_id,11);
 near(result.overall.max_outage,.15);
});

test('Allocated availability, geometry, and expected packet exchange retain distinct meanings',()=>{
 const result=evaluateAvailability(meta,observations([95,100,95],100,[90.25,0,95],[100,100,95]));
 assert.equal(result.overall.target_met,true,'Availability is not a packet-delivery certification');
 assert.equal(result.users[0].availability,.95);
 assert.equal(result.users[0].geometric_coverage,1);
 assert.equal(result.users[0].expected_exchange_success,.9025);
 assert.equal(result.users[1].availability,1);
 assert.equal(result.users[1].expected_exchange_success,0);
 assert.equal(result.overall.min_expected_exchange_success,0);
 near(result.overall.mean_expected_exchange_success,(.9025+0+.95)/3);
 const withoutGeometry=evaluateAvailability(meta,observations([100,100,100],100));
 assert.ok(withoutGeometry.users.every(u=>u.geometric_coverage===null));
});

test('Invalid totals and impossible allocated, geometric, or exchange outcomes are rejected',()=>{
 const valid=observations([95,96,97],100,[90,90,90],[100,100,100]);
 for(const samples of [0,-1,1.5,NaN,Infinity])assert.throws(()=>evaluateAvailability(meta,{...valid,samples}));
 for(const target of [-.1,1.1,NaN,Infinity])assert.throws(()=>evaluateAvailability(meta,valid,target));
 for(const eligible_counts of [[95,96],[95,96,97,98],[95,96,100.5],[95,96,101],[95,96,-1],[95,96,NaN]]){
  assert.throws(()=>evaluateAvailability(meta,{...valid,eligible_counts}));
 }
 for(const exchange_success_sums of [[90,90],[90,90,-1],[90,90,Infinity],[90,90,97.1]]){
  assert.throws(()=>evaluateAvailability(meta,{...valid,exchange_success_sums}));
 }
 for(const geometric_counts of [[100,100],[100,100,96],[100,100,99.5],[100,100,101]]){
  assert.throws(()=>evaluateAvailability(meta,{...valid,geometric_counts}));
 }
 const noService=evaluateAvailability(meta,observations([0,0,0],100,[0,0,0],[0,0,0]));
 assert.equal(noService.overall.target_met,false);
 assert.equal(noService.overall.max_outage,1);
 assert.equal(noService.overall.mean_expected_exchange_success,0);
});

test('The recorded allocation comparison validates all 100 users across the five unchanged populations',()=>{
 const json=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name,import.meta.url)));
 const actualMeta=json('meta.json'),report=json('allocation-design-comparison.json');
 assert.equal(actualMeta.users.length,100);assert.equal(actualMeta.regions.length,5);
 assert.equal(report.method.samples,8640);assert.equal(report.method.step_s,10);
 for(const name of ['baseline','cumulative','rarity','optimistic_upper_bound']){
  const comparison=report[name],byId=new Map(comparison.per_user.map(u=>[u.id,u]));
  assert.equal(comparison.per_user.length,100);assert.equal(byId.size,100);
  const ordered=actualMeta.users.map(u=>{
   const row=byId.get(u.id);assert.ok(row,`Missing user ${u.id} in ${name}`);
   assert.equal(row.region_index,u.region_index);
   assert.ok(Number.isFinite(row.expected_success_sum_over_samples));
   return row;
  });
  const result=evaluateAvailability(actualMeta,observations(ordered.map(u=>u.available_samples),report.method.samples,ordered.map(u=>u.expected_success_sum_over_samples)));
  assert.deepEqual(result.regions.map(r=>r.users),[30,25,15,20,10]);
  near(result.overall.mean_availability,comparison.mean_availability);
  near(result.overall.min_availability,comparison.minimum_user_availability);
  near(result.overall.mean_expected_exchange_success,comparison.expected_exchange_success);
  assert.equal(result.overall.passing_users,comparison.users_meeting_95pct);
  assert.equal(result.overall.target_met,result.users.every(u=>u.target_met));
  for(let r=0;r<5;r++){
   near(result.regions[r].min_availability,comparison.regions[r].minimum_user_availability);
   near(result.regions[r].mean_availability,comparison.regions[r].mean_availability);
  }
 }
});
