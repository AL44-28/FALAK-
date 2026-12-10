import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorkspaceBackup,readScenarioWorkspace,SCENARIO_STORAGE_KEY} from '../python-workspace.js';

test('Adding Original Control preserves four saved notebooks and their archive across a second load',()=>{
 const saved=Array.from({length:4},(_,i)=>({title:'My notebook '+i,source:'print('+i+')'}));
 const archive=[{title:'Archived study',source:'print(10)'}];
 const backup={schema:'falak.workspace.v1',scenarios:saved,archived_scenarios:archive};
 const migrated=readScenarioWorkspace({getItem:key=>key===SCENARIO_STORAGE_KEY?JSON.stringify(backup):null});
 assert.deepEqual(migrated.scenarios.slice(0,4),saved);assert.deepEqual(migrated.archived_scenarios,archive);
 assert.equal(migrated.scenarios.length,5);assert.equal(migrated.scenarios[4].title,'Original Control');
 assert.match(migrated.scenarios[4].source,/velocity_km_s/);
 assert.deepEqual(parseWorkspaceBackup(JSON.stringify(migrated)).scenarios,migrated.scenarios);
});
