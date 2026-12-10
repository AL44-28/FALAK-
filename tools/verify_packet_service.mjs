import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {ProbabilitySimulation} from '../probability-simulation.js';
import {BeamReplay} from '../enhancement-replay.js';
import {measurePacketService} from './measure_packet_service.mjs';

const artifact=new URL('../data/enhancement/timing-comparison.json',import.meta.url);
const previousFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  const file=new URL(url);
  file.search='';
  return new Response(await fs.readFile(file));
};
try {
  const original=new ProbabilitySimulation();
  const [,enhanced]=await Promise.all([original.init('./data/orbit-design-10-satellites.json'),BeamReplay.load()]);
  const result=measurePacketService(original,enhanced);
  assert.equal(result.enhancement.users_passing,result.users,'A user missed a connectivity or outage target');
  if (process.argv.includes('--write')) {
    await fs.writeFile(artifact,JSON.stringify(result,null,2)+'\n');
  } else {
    assert.deepEqual(result,JSON.parse(await fs.readFile(artifact,'utf8')));
  }
  for (const [name,region] of Object.entries(result.regions)) {
    console.log(name,region.enhancement.least_connected_s+'/'+result.duration_s+' s connected,',region.enhancement.longest_outage_s+' s longest outage');
  }
  console.log(result.enhancement.users_passing+'/'+result.users+' users passed both targets');
} finally {
  globalThis.fetch=previousFetch;
}
