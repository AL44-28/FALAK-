import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {originalCoverage,serviceRail,linkPair,paintGauges} from '../mission-instruments.js';

test('Both city rails show all five cities with one mark per local user',()=>{
 const meta=JSON.parse(readFileSync(new URL('../data/meta.json',import.meta.url)));
 const cities=meta.regions.map(r=>[r.name,meta.users.filter(u=>u.region===r.name)]);
 for(const prefix of ['mc','eh']){
  const rail=serviceRail(prefix,cities);
  assert.equal(rail.match(/data-service-region=/g).length,5);
  assert.equal(new Set([...rail.matchAll(/data-member="([^"]+)"/g)].map(m=>m[1])).size,100);
  assert.ok(rail.includes('aria-labelledby="'+prefix+'-service-title"'));
  const links=linkPair(prefix);
  assert.match(links,/Uplink[\s\S]+Downlink/);
  for(const direction of ['ul','dl']){
   for(const attr of ['value','unit','freq'])assert.equal(links.split('data-'+prefix+'="'+direction+'-'+attr+'"').length,2);
  }
  assert.equal(links.includes('id="radioUL"'),prefix==='mc');
 }
});

const snap={region:{name:'Madinah'},users:[
 {serving_index:0,status:'Good'}, {serving_index:0,status:'Weak'},
 {serving_index:3,status:'Good'}, {serving_index:null,status:'Outage'}
]};
test('Original RF status separates the selected spacecraft from other links and outages',()=>{
 assert.deepEqual(originalCoverage(snap,0),{
  region:'Madinah',total:4,assigned:2,connected:2,strong:1,otherConnected:1,
  userStates:['strong','partial','other','idle']
 });
 assert.deepEqual(originalCoverage(snap,3).userStates,['other','other','strong','idle']);
});

test('Satellite totals exclude other links while each city counts all connected users',()=>{
 const tags={},get=k=>tags[k]??={};
 const gauge={button:{setAttribute(k,v){this[k]=v}},count:{},via:{dataset:{}},marks:snap.users.map(()=>({dataset:{}}))};
 paintGauges(get,[gauge],[originalCoverage(snap,0)],'Madinah',{name:'Suhail'},true);
 assert.equal(get('service-count').textContent,'2 of 4 users');
 assert.equal(gauge.count.textContent,3);
 assert.equal(gauge.button['aria-pressed'],'true');
 assert.equal(get('key-partial').textContent,'Weak');
 assert.equal(get('key-beam').hidden,true);
 const enhanced={region:'Madinah',total:4,assigned:1,connected:0,strong:0,otherConnected:2,
  userStates:['beam','other','other','idle']};
 paintGauges(get,[gauge],[enhanced],'Abha',{name:'Hilal'});
 assert.equal(gauge.button['aria-pressed'],'false');
 assert.equal(get('service-count').textContent,'0 of 4 users');
 assert.equal(gauge.count.textContent,2);
 assert.equal(gauge.via.textContent,'via others');
 assert.deepEqual(gauge.marks.map(m=>m.dataset.link),enhanced.userStates);
 assert.equal(get('key-beam').hidden,false);
 assert.equal(get('key-strong').hidden,true);
});
