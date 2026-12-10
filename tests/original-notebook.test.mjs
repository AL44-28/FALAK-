import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorkspaceBackup,readScenarioWorkspace,SCENARIO_STORAGE_KEY} from '../python-workspace.js';

const saved=Array.from({length:4},(_,i)=>({title:'My notebook '+i,source:'print('+i+')'}));
const previous={title:'Archived study',source:'print(10)'};
for(const includeOriginal of [false,true]){
 test(`Migrates ${includeOriginal?5:4} tabs to one editable notebook without losing earlier code`,()=>{
  const original={title:'Custom control',source:'print(123)'};
  const backup={schema:'falak.workspace.v1',scenarios:includeOriginal?[...saved,original]:saved,archived_scenarios:[previous]};
  const migrated=readScenarioWorkspace({getItem:key=>key==='falak.python.scenarios.v4'?JSON.stringify(backup):null});
  assert.equal(migrated.scenarios.length,1);
  if(includeOriginal)assert.deepEqual(migrated.scenarios[0],original);
  else assert.match(migrated.scenarios[0].source,/velocity_km_s/);
  assert.deepEqual(migrated.archived_scenarios,[previous,...saved]);
  const reloaded=readScenarioWorkspace({getItem:key=>key===SCENARIO_STORAGE_KEY?JSON.stringify(migrated):null});
  assert.deepEqual(reloaded.scenarios,migrated.scenarios);
  assert.deepEqual(parseWorkspaceBackup(JSON.stringify(reloaded)).archived_scenarios,migrated.archived_scenarios);
 });
}
test('New sessions open just Original Control',()=>{
 const fresh=readScenarioWorkspace({getItem:()=>null});
 assert.deepEqual(fresh.scenarios.map(slot=>slot.title),['Original Control']);
 assert.equal(fresh.archived_scenarios.length,0);
});
