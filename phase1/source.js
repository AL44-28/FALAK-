// Each script includes a snapshot of its inputs. It can run on the site or in a local Python session.
export const inputs = {
  fleet: ['fleet'], continuity: ['continuity'], orbits: ['split_trials','layouts','members','nodes'],
  handovers: ['handovers','passes'], beams: ['beams']
};
export const resource = name => {
  const url = new URL('./'+name, import.meta.url);
  if (url.protocol !== 'file:') url.searchParams.set('v',name==='orbits.py'||name==='orbits.svg'?'orbit-allocation-1':name==='fleet.py'||name==='fleet.svg'?'fleet-variable-1':'split-study-2');
  return url.href;
};

async function get(name) {
  const response = await fetch(resource(name));
  if (!response.ok) throw Error('Could not load '+name+'.');
  return response;
}
export async function readFiles(id) {
  const result = {};
  await Promise.all(inputs[id].map(async name=>{
    const response = await get(name+'.csv'+(name==='layouts'?'.gz':''));
    if(name!=='layouts'){result[name]=await response.text();return}
    const bytes=new Uint8Array(await response.arrayBuffer());
    const plain=bytes[0]===31 && bytes[1]===139
      ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
      : new TextDecoder().decode(bytes);
    result[name]=plain;
  }));
  return result;
}
async function pack(csv){
  const stream = new Blob([csv]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s).match(/.{1,92}/g).map(line=>'        "'+line+'"').join('\n');
}
export async function pythonSource(id,files){
  const [step,style]=await Promise.all([id+'.py','style.py'].map(async f=>(await get(f)).text()));
  const [calculation,chart]=step.split('# --- Chart ---');
  const parts=await Promise.all(inputs[id].map(async name=>'    "'+name+'": (\n'+await pack(files[name])+'\n    ),'));
  const header=`"""FALAK | Phase I. Requires NumPy and Matplotlib. Study inputs are included below."""
import csv, io, math, gzip, base64
import numpy as np
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from matplotlib.ticker import PercentFormatter, FormatStrFormatter
from matplotlib.colors import to_rgba

def rows(name):
    raw = gzip.decompress(base64.b64decode(FILES[name]))
    return list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
`;
  const code=[header,'# Study inputs (gzip, base64)\nFILES = {\n'+parts.join('\n')+'\n}',calculation,style,chart].join('\n');
  return {calculation:calculation.trim(),chart:chart.trim(),style:style.trim(),code};
}
