import {defs,land,buildings,project,random} from './art.js?v=build-1';
import {fleet,letters,colors,userCount} from './model.js?v=build-1';
const rad=Math.PI/180;
const pos=n=>n.toFixed(2);
const offsets=[[2,24],[0,23],[-54,-32],[51,-37],[60,6]];
const scenery=(regions,geo)=>{
  const rng=random(446);
  let stars='';
  for(let i=0;i<385;i++){
    const x=pos(760*rng()),y=pos(600*rng());
    const flare=i%27===0;
    stars+=`<circle cx="${x}" cy="${y}" r="${flare?6:pos(.36+1.1*rng())}" opacity="${pos(.24+.72*rng())}" fill="${flare?'url(#wi-star)':'#c6deff'}"/>`;
    if(flare)stars+='<path transform="translate('+x+' '+y+')" d="M-4 0h8M0-4v8" stroke="#e1f8ff" stroke-width=".9"/>';
  }
  const cities=regions.map((region,i)=>{
    const [x,y]=project(region),[dx,dy]=offsets[i];
    const width=region.name.length*10+38;
    const dots=Array.from({length:40},()=>{
      const angle=rng()*2*Math.PI,r=19+28*rng();
      return '<circle cx="'+pos(Math.cos(angle)*r)+'" cy="'+pos(Math.sin(angle)*r*.46)+'" r="'+pos(.48+.91*rng())+'" opacity="'+pos(.25+.70*rng())+'"/>';
    }).join('');
    return `<g class="wi-town" data-town="${i}" transform="translate(${pos(x)} ${pos(y)})" role="button" tabindex="0" aria-label="${region.name}">
      <title></title><ellipse class="wi-base" rx="46" ry="24" fill="url(#wi-glow)"/>
      <g class="wi-lit" fill="currentColor">${dots}</g>
      <ellipse rx="29" ry="10" fill="#071d32" fill-opacity=".81" stroke="currentColor" stroke-width="1.8"/>
      <ellipse class="wi-halo" rx="35" ry="14" fill="none" stroke="currentColor" stroke-dasharray="3 5"/>
      <g class="wi-buildings">${buildings[i]}</g>
      <g class="wi-town-label" transform="translate(${dx} ${dy})"><g>
       <rect x="${-width/2}" y="-15" rx="11" width="${width}" height="30" fill="#061325" stroke="#4e758d"/>
       <circle cx="${-width/2+14}" r="4.4" fill="currentColor"/>
       <text x="7" y="6" font-size="17" font-weight="600" fill="#ecf6ff" text-anchor="middle">${region.name}</text>
      </g></g><rect x="-30" y="-38" width="60" height="50" fill="transparent"/>
    </g>`;
  }).join('');
  return `${defs}<g aria-hidden="true">${stars}</g><g class="wi-rings"></g><g class="wi-land" aria-hidden="true">${land(geo)}</g>
    <g class="wi-links" pointer-events="none"></g><g class="wi-towns">${cities}</g><g class="wi-ships"></g>`;
};
// The ellipses separate planes in a schematic view. Phase and rate advance
// on the simulation clock. All service decisions come from the SGP4 run.
function ellipse(p){
  const shift=(p.alt-800)*.027;
  const tilt=[-10,12,-24,25][p.id]+8*Math.sin((p.node-[110.953,120.953,100.953,130.953][p.id])*rad);
  const rx=Math.min(345,[338,306,323,290][p.id]+shift);
  const ry=Math.min(246,[228,204,244,187][p.id]+shift*.75+(p.inc-28)*.36);
  return {rx,ry,tilt,c:Math.cos(tilt*rad),s:Math.sin(tilt*rad)};
}
const ray=(i)=>`<g><linearGradient id="wi-ray-${i}" gradientUnits="userSpaceOnUse">
  <stop stop-color="#e6fff5" stop-opacity=".96"/><stop offset=".28" stop-color="#74ffe0" stop-opacity=".5"/>
  <stop offset="1" stop-color="#75fccc" stop-opacity=".09"/></linearGradient>
  <path fill="url(#wi-ray-${i})"/><line stroke="#8ffdd2" stroke-opacity=".93" stroke-width="1.65"/>
  <line class="wi-stream" stroke="#e6ffff" stroke-width="3" stroke-dasharray="3 44" stroke-linecap="round"/></g>`;
export class Board{
  constructor(svg,manifest,geo,template){
    this.svg=svg;this.manifest=manifest;
    this.offset=(Date.parse(manifest.epoch)-Date.parse(template.EPOCH+'Z'))/1000;
    svg.innerHTML=scenery(manifest.regions,geo);
    this.cities=[...svg.querySelectorAll('.wi-town')];
    this.points=manifest.regions.map(project);
    const links=svg.querySelector('.wi-links');
    links.innerHTML=this.cities.map((_,i)=>ray(i)).join('');
    this.rays=[...links.children];
    this.rings=svg.querySelector('.wi-rings');
    this.ships=svg.querySelector('.wi-ships');
    this.rays.forEach(r=>r.setAttribute('display','none'));
  }
  build(s){
    this.s=s;
    this.layout=new Map(s.planes.map(p=>[p.id,ellipse(p)]));
    this.rings.innerHTML=s.planes.map(({id})=>{
      const {rx,ry,tilt}=this.layout.get(id);
      return `<g class="wi-ring" data-ring="${id}" color="${colors[id]}" transform="translate(380 302) rotate(${tilt})">
       <title>Edit orbit ${letters[id]}</title>
       <ellipse rx="${rx}" ry="${ry}" stroke="transparent" stroke-width="21" fill="none"/>
       <ellipse class="wi-orbit-glow" rx="${rx}" ry="${ry}" stroke="currentColor" opacity=".08" stroke-width="7" fill="none"/>
       <ellipse rx="${rx}" ry="${ry}" stroke="currentColor" opacity=".4" stroke-width="1.35" fill="none"/>
       <ellipse rx="${rx}" ry="${ry}" stroke="currentColor" opacity=".91" stroke-width="1.7" stroke-dasharray="5 10" fill="none"/>
      </g>`;
    }).join('');
    this.fleet=fleet(this.manifest,s);
    const scale=this.fleet.length>23?.36:this.fleet.length>16?.45:.56;
    this.ships.innerHTML=this.fleet.map(({id},i)=>`<g class="wi-ship" data-ring="${id}" style="color:${colors[id]}">
      <title>Satellite ${i+1} · Orbit ${letters[id]}</title><circle r="26" fill="transparent"/>
      <circle class="wi-powered" r="38" fill="url(#wi-glow)"/>
      <g transform="scale(${scale})"><use href="#wi-sat"/><rect x="-7" y="15" width="14" height="4" rx="2" fill="currentColor"/></g>
    </g>`).join('');
    this.craft=[...this.ships.children];
    this.cities.forEach((node,i)=>{
      node.setAttribute('aria-pressed',String(!!s.users[i]));
      node.setAttribute('aria-disabled',String(!s.users[i]&&userCount(s)>=500||s.users[i]===userCount(s)));
      node.querySelector('title').textContent=this.manifest.regions[i].name+' · '+s.users[i]+' users';
    });
    this.lastSecond=-1;
    this.frame(0,null);
  }
  frame(time,r,t=Math.floor(time)){
    const n=this.cities.length,active=new Set(),points=[];
    this.fleet.forEach(({phase,rate,id},i)=>{
      const {rx,ry,s,c}=this.layout.get(id);
      const a=(phase-[132,142,123,178][id])*rad+(this.offset+time)*rate;
      const h=rx*Math.cos(a),v=ry*Math.sin(a);
      const x=380+h*c-v*s,y=302+h*s+v*c;
      points.push([x,y]);
      this.craft[i].setAttribute('transform',`translate(${pos(x)} ${pos(y)}) rotate(${pos(28*Math.sin(a+.47)+9*Math.cos(a))})`);
    });
    const changed=t!==this.lastSecond||r!==this.result;
    this.cities.forEach((node,i)=>{
      const sat=r?.assigned[t*n+i]??-1;
      const ray=this.rays[i];
      if(changed){
        node.dataset.service=!this.s.users[i]?'off':!r?'pending':sat<0?'none':r.capacity<this.s.users[i]?'partial':'full';
        ray.setAttribute('display',sat<0?'none':'inline');
      }
      if(sat<0)return;
      active.add(sat);
      const [x,y]=points[sat],[u,v]=this.points[i],dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1;
      const sx=dy/len*10,sy=-dx/len*10;
      const [gradient,cone,line,dash]=ray.children;
      for(const el of [gradient,line,dash]){
        el.setAttribute('x1',pos(x));el.setAttribute('y1',pos(y));
        el.setAttribute('x2',pos(u));el.setAttribute('y2',pos(v));
      }
      cone.setAttribute('d',`M${pos(x)} ${pos(y)} L${pos(u+sx)} ${pos(v-sy)} ${pos(u-sx)} ${pos(v+sy)}Z`);
    });
    if(changed)this.craft.forEach((node,i)=>node.classList.toggle('powered',active.has(i)));
    this.lastSecond=t;this.result=r;
  }
  // The enlarged hit area also works when a finger covers the drop target.
  nearest(type,x,y){
    const pt=this.svg.createSVGPoint();pt.x=x;pt.y=y;
    const q=pt.matrixTransform(this.svg.getScreenCTM().inverse());
    if(type==='users'){
      const d=this.points.map(([cx,cy])=>Math.hypot(cx-q.x,cy-q.y));
      return Math.min(...d)<63?d.indexOf(Math.min(...d)):-1;
    }
    let best=-1,d=43;
    for(const [id,{c,s,rx,ry}] of this.layout){
      const dx=q.x-380,dy=q.y-302;
      const dist=Math.abs(Math.hypot((dx*c+dy*s)/rx,(dy*c-dx*s)/ry)-1)*ry;
      if(dist<d){d=dist;best=id}
    }
    return best;
  }
}
