import {fitSaudiProjection} from './users-viz.js?v=saudi-shell-2';
import {geodetic} from './simulation.js?v=saudi-shell-2';
import {saudiClock} from './enhancement-replay.js?v=saudi-800-1';

const ns='http://www.w3.org/2000/svg';
function shape(type,attributes){
  const node=document.createElementNS(ns,type);
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
  return node;
}

// Use complete land crossings so arrival labels include the observed entry time.
export function comparisonPasses(data){
  const passes=data.audit.satellites.flatMap((sat,index)=>sat.overflights
    .filter(([start,end])=>start>0&&end<86400&&end-start>=90)
    .map(([start,end])=>({index,start,end,plane:data.satellites[index].plane}))).sort((a,b)=>a.start-b.start);
  for(const first of passes){
    const next=passes.find(p=>p.plane!==first.plane && p.start>=first.end && p.start-first.start<900);
    if(next)return [first,next];
  }
  return [];
}

export function renderPassComparison(host,data,passes,selectPass){
  const map=host.querySelector('svg'),buttons=host.querySelector('.pass-examples');
  const fit=fitSaudiProjection(data.boundary,430,270,18);
  const points=coords=>coords.map(c=>fit.project(c).map(v=>v.toFixed(2)).join(',')).join(' ');
  map.replaceChildren();buttons.replaceChildren();
  for(const ring of fit.rings)map.append(shape('polygon',{points:points(ring),fill:'#142e3c',stroke:'#8baeb4','stroke-width':1.3}));
  for(const pass of passes){
    const sat=data.satellites[pass.index],coords=[];
    for(let t=pass.start;t<pass.end;t+=2){
      const [lat,lon]=geodetic(data.statesAt(t)[pass.index].position);coords.push([lon,lat]);
    }
    map.append(shape('polyline',{points:points(coords),fill:'none',stroke:sat.orbit_color,'stroke-width':3,'data-orbit':pass.plane+1}));
    const [cx,cy]=fit.project(coords[0]);
    map.append(shape('circle',{cx,cy,r:3.4,fill:sat.orbit_color}));
    const button=document.createElement('button');
    button.style.borderLeftColor=sat.orbit_color;
    button.textContent='Orbit '+(pass.plane+1)+' · '+sat.name+' · '+saudiClock(data.manifest,pass.start)+' KSA';
    button.onclick=()=>selectPass(pass);buttons.append(button);
  }
  for(const region of data.manifest.regions){
    const [x,y]=fit.project([region.lon,region.lat]);
    map.append(shape('circle',{cx:x,cy:y,r:2.8,fill:'#f1f7f6'}));
    const label=shape('text',{x:x+5,y:y+(region.name==='Jeddah'?9:-4),fill:'#e8f2ef','font-size':11});
    label.textContent=region.name;map.append(label);
  }
  const scan=shape('circle',{r:5,fill:'#ffce72',stroke:'#271b0a',visibility:'hidden'});
  map.append(scan);
  return sweep=>{
    scan.setAttribute('visibility',sweep?'visible':'hidden');
    if(sweep){
      const [x,y]=fit.project([sweep.lon,sweep.lat]);scan.setAttribute('cx',x);scan.setAttribute('cy',y);
    }
  };
}
