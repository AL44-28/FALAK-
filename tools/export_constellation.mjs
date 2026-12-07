#!/usr/bin/env node
// Export the active synthetic design, without changing the original source data.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {deriveOrbitalDesign} from '../orbital-design.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const meta=read('data/meta.json'),manifest=read('data/probability/manifest.json'),source=read('data/probability/omm.json'),design=read('data/orbit-design.json');
const raw=zlib.gunzipSync(fs.readFileSync(path.join(root,'data/probability/states.bin.gz')));
const derived=deriveOrbitalDesign(meta,manifest,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),source,design);
const first=source.length,extras=derived.omm.slice(first),definitions=(design.additional_satellites||[]).map((s,i)=>({...s,color:derived.meta.satellites[first+i].orbit_color}));
const write=(p,text)=>fs.writeFileSync(path.join(root,'data',p),text);
const json=(p,value)=>write(p,JSON.stringify(value,null,2)+'\n');
const csv=(p,rows,keys)=>{
 const cell=value=>{const s=String(value??'');return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s};
 write(p,[keys.map(cell).join(','),...rows.map(row=>keys.map(k=>cell(row[k])).join(','))].join('\n')+'\n');
};
for(const [name,rows]of [['additional-satellites',extras],['falak-15-satellites',derived.omm]]){
 json(name+'.omm.json',rows);csv(name+'.omm.csv',rows,Object.keys(source[0]));
}
json('additional-satellites.json',{
 schema:'falak.synthetic-additions.v1',design_id:design.id,synthetic:true,
 catalog_ids:'Local simulation IDs only, not assigned NORAD IDs.',
 elements_epoch_utc:source[0].EPOCH+'Z',mission_start_utc:meta.epoch,
 source_design:design.baseline_design_file,orbital_plane_policy:design.additional_orbit_policy||'unrestricted',satellites:definitions
});
const desc=derived.manifest.arrays.geodetic,geo=new Float64Array(derived.buffer,desc.offset,desc.length);
const positions=definitions.map((s,i)=>({local_id:s.id,name:s.name,arabic:s.arabic,epoch_utc:meta.epoch,latitude_deg:geo[(first+i)*3].toFixed(6),longitude_deg:geo[(first+i)*3+1].toFixed(6),altitude_km:geo[(first+i)*3+2].toFixed(6)}));
if(positions.length)csv('additional-satellites.initial-positions.csv',positions,Object.keys(positions[0]));
console.log(`Exported ${extras.length} additions and ${derived.omm.length} total synthetic satellites.`);
