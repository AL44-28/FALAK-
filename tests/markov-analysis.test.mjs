import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {createMarkovAnalysis} from '../markov-analysis.js';

test('worker analysis uses the selected user, past-only live counts, and a separate held-out model',()=>{
 const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
 const bytes=zlib.gunzipSync(fs.readFileSync(new URL('data/probability/states.bin.gz',root)));
 const sim=new ProbabilitySimulation().loadData(read('data/meta.json'),read('data/probability/manifest.json'),bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),read('data/probability/omm.json'));
 const analyze=createMarkovAnalysis(sim.meta,sim.arr),selection={region:2,user:56,time:0};
 const initial=analyze(selection,sim.config);
 assert.equal(initial.models.length,10);assert.ok(initial.models.every(m=>m.training.pairs===0));
 assert.ok(initial.validationModels.every(m=>m.training.endTime===43200));
 const later=analyze({...selection,time:600},sim.config);
 assert.ok(later.models.every(m=>m.training.endTime===600&&m.training.pairs===59));
 assert.ok(later.models.every(m=>m.validation===null));
 assert.strictEqual(later.validationModels,initial.validationModels,'Reuse only the independent validation model');
 assert.deepEqual(analyze(selection,sim.config).models,initial.models,'Backward seek cannot retain future training');
 assert.throws(()=>analyze({...selection,user:1},sim.config),/Invalid Markov selection/);
 assert.throws(()=>analyze({...selection,time:86401},sim.config),/Invalid Markov selection/);
});
