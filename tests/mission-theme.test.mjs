import test from 'node:test';
import assert from 'node:assert/strict';
import {missionColors, serviceColors} from '../mission-palette.js';
import {USER_STATES} from '../users-viz.js';
import {PythonWorkspace} from '../python-workspace.js';
import {orbitColor} from '../craft-renderer.js';

test('Original tracks retain distinguishable accents without modifying the source',()=>{
 const planes=Array.from({length:10},(_,i)=>({index:i+1,color:'#eeeeee'}));
 const satellites=planes.map(({index,color},i)=>({index:i,plane:index,color}));
 const source={planes,satellites,regions:[{color:'#ffffff'}]};
 const before=structuredClone(source);
 const theme=missionColors(source);
 assert.deepEqual(source,before);
 assert.equal(new Set(theme.planes.map(p=>p.color)).size,10);
 for(const s of theme.satellites)assert.equal(orbitColor(theme,s),theme.planes[s.plane-1].color);
 for(const [state,swatch] of Object.entries(serviceColors))assert.equal(USER_STATES[state].color,swatch);
});

test('Notebook exports keep velocity and link geometry but omit orbital height',()=>{
 const satellite={altitude_km:612,velocity_km_s:7.5};
 const user={id:1,range_km:840,elevation_deg:37};
 const sim={meta:{satellites:[satellite],regions:[{}]},
   snapshot:()=>({satellites:[satellite],users:[user]}),history:()=>[]};
 const workspace=new PythonWorkspace(sim,{storage:{getItem:()=>null}});
 const bundle=workspace.exportBundle();
 assert.doesNotMatch(JSON.stringify(bundle),/altitude_km/);
 assert.equal(bundle.context.data.satellites[0].velocity_km_s,7.5);
 assert.deepEqual(bundle.context.user,user);
 assert.equal(satellite.altitude_km,612);
});
