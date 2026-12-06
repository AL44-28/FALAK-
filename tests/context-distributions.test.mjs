import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {createHash} from 'node:crypto';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {populationDistribution,connectionDistribution,categoricalPMF,phasePlacement} from '../contextual-distributions.js';

const root=new URL('../',import.meta.url),json=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const meta=json('data/meta.json'),manifest=json('data/probability/manifest.json'),omm=json('data/probability/omm.json');
const raw=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root)));
const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const sim=new ProbabilitySimulation().loadData(meta,manifest,buffer,omm);
const sum=values=>values.reduce((a,b)=>a+b,0);
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value};
const digest=()=>createHash('sha256').update(new Uint8Array(buffer)).digest('hex');

test('Population PMF uses the fixed unequal population, without resampling users or normalizing regions equally',()=>{
 const input=freeze(structuredClone(meta)),before=JSON.stringify(input),pmf=populationDistribution(input);
 assert.deepEqual(pmf.map(x=>x.count),[30,25,15,20,10]);
 assert.deepEqual(pmf.map(x=>x.probability),[.30,.25,.15,.20,.10]);
 assert.ok(Math.abs(sum(pmf.map(x=>x.probability))-1)<1e-12);
 assert.equal(JSON.stringify(input),before);
 const empty=populationDistribution({...input,users:[]});
 assert.ok(empty.every(x=>x.count===0&&x.probability===0));
});

test('Regional connection PMFs track allocated states, remain independent of inspected satellite, and never alter the dataset',()=>{
 const before=digest(),source=JSON.stringify({meta,omm});
 for(const time of [0,3600,43200])for(let region=0;region<meta.regions.length;region++){
  const snapshot=freeze(sim.regionSnapshot(time,region)),saved=JSON.stringify(snapshot),pmf=connectionDistribution(snapshot);
  assert.equal(sum(pmf.map(x=>x.count)),snapshot.users.length);
  assert.ok(Math.abs(sum(pmf.map(x=>x.probability))-1)<1e-12);
  assert.deepEqual(pmf.map(x=>x.count),['Good','Weak','Outage'].map(status=>snapshot.counts[status]));
  for(const inspectedSatellite of [0,4,9]){
   sim.snapshot(time,region,inspectedSatellite);
   assert.deepEqual(connectionDistribution(sim.regionSnapshot(time,region)),pmf);
  }
  assert.equal(JSON.stringify(snapshot),saved);
 }
 assert.equal(digest(),before);
 assert.equal(JSON.stringify({meta,omm}),source);
 assert.ok(connectionDistribution({users:[]}).every(x=>x.count===0&&x.probability===0));
});

test('Contextual figures preserve their supplied values and orbital elements and safely escape labels',()=>{
 const population=freeze(populationDistribution(meta)),elements=freeze(structuredClone(omm));
 const before=JSON.stringify({population,elements}),host={innerHTML:''};
 categoricalPMF(host,population,{title:'Regional population',xLabel:'Region'});
 assert.doesNotMatch(host.innerHTML,/NaN|Infinity/);
 for(const region of meta.regions)assert.ok(host.innerHTML.includes(region.name));
 phasePlacement(host,meta.satellites,elements);
 assert.doesNotMatch(host.innerHTML,/NaN|Infinity/);
 for(const satellite of meta.satellites)assert.ok(host.innerHTML.includes(satellite.name));
 assert.equal(JSON.stringify({population,elements}),before);
 categoricalPMF(host,[{label:'<script>bad</script>',probability:.25}],{title:'<unsafe>'});
 assert.doesNotMatch(host.innerHTML,/<script>|<unsafe>/);
 assert.match(host.innerHTML,/&lt;script&gt;/);
});
