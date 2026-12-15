import {createScene,surface,toWorld} from '../scene.js?v=city-anchor-1';
import {ecef} from '../simulation.js?v=saudi-shell-2';
import {Sky} from './propagation.js?v=globe-2';
import {colors} from './model.js?v=globe-2';

// Use Mission Control's globe, hardware/compatibility renderers and native controls.
export class Board{
  constructor(host,m,template,handlers){
    this.host=host;this.m=m;this.template=template;this.handlers=handlers;
    this.targets=m.regions.map(r=>ecef(r.lat,r.lon));
  }
  async init(){
    const initial=this.sky;
    this.globe=await createScene(this.host.id,initial.meta,{
      sat:i=>this.handlers.orbit(this.sky.meta.satellites[i].plane),
      region:i=>this.handlers.city(i)
    },initial);
    this.attach(initial!==this.sky);
    const g=this.globe;
    if(g.kind==='webgl'){
      // City labels are clickable in Mission Control. Make the points tappable too.
      let start;
      const canvas=g.renderer.domElement;
      canvas.addEventListener('pointerdown',e=>start=[e.clientX,e.clientY]);
      canvas.addEventListener('pointerup',e=>{
        if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
        start=null;
        const i=this.nearest('users',e.clientX,e.clientY,8);
        if(i>=0){this.handlers.city(i);e.stopImmediatePropagation()}
      },true);
    }
    this.home();
  }
  attach(rebuild){
    const g=this.globe;
    g.sim=g.recordedReplay=this.sky;
    g.meta=this.sky.meta;
    if(rebuild)g.configureFleet?.(g.meta);
    this.prev=null;
    const canvas=this.host.querySelector('canvas');
    canvas.dataset.activeOrbits=this.sky.sharedPlanes.map(p=>p.index).join(',');
    canvas.dataset.satellites=this.sky.records.length;
  }
  build(s){
    this.design=s;this.prev=null;
    const key=JSON.stringify(s.planes);
    if(key===this.key)return;
    this.key=key;
    this.sky=new Sky(this.m,this.template,s);
    if(this.globe)this.attach(true);
  }
  home(ksa=false){
    const g=this.globe;
    if(!g)return;
    g.home();
    if(!ksa)return;
    if(g.kind==='cpu'){
      g.zoom=3.35;g.dirty=true;g.draw();
    }else{
      g.camera.position.copy(surface(44,24).normalize().multiplyScalar(1.87));
      g.controls.update();g.render();
    }
  }
  frame(time,r,t){
    const g=this.globe;
    if(!g)return;
    if(this.prev&&this.prev.t===t&&this.prev.result===r){
      if(time!==this.prev.time){this.prev.time=time;g.animate({time_s:time})}
      return;
    }
    this.prev={time,t,result:r};
    const {regions,satellites}=this.sky.meta;
    const links=[];
    for(const [i,city] of regions.entries()){
      const index=r?.assigned[t*regions.length+i]??-1;
      const users=this.design.users[i];
      const color=!users||!r?'#8695a3':index<0?'#ff907c':users>r.capacity?'#ffc56e':'#75e4ae';
      city.color=color;
      const marker=g.regionLabels?.[i]?.marker;
      if(marker){marker.material.color.set(color);marker.scale.setScalar(users?3:1.5)}
      if(index>=0)links.push({satellite_index:index,target_xyz_km:this.targets[i],color:colors[satellites[index].plane]});
    }
    const active=[...new Set(links.map(l=>l.satellite_index))];
    g.update({time_s:time,satellites,national_links:links,footprint:[],users:[]},null,
      {sat:active[0]??0,region:this.design.users.findIndex(n=>n>0),showOrbits:true,highlightSatellites:active});
  }
  nearest(type,x,y,limit=type==='sat'?42:32){
    const g=this.globe;
    if(!g||!this.sky.last)return -1;
    const rect=this.host.getBoundingClientRect();
    let best=-1;
    const visit=(point,id)=>{
      let q;
      if(g.kind==='cpu')q=g.project(point);
      else{
        const p=toWorld(point);
        if(!g.visible(p))return;
        const v=p.project(g.camera);
        q={x:(1+v.x)*rect.width/2,y:(1-v.y)*rect.height/2,visible:v.z<1};
      }
      if(!q.visible)return;
      const d=Math.hypot(x-rect.left-q.x,y-rect.top-q.y);
      if(d<limit){best=id;limit=d}
    };
    if(type==='users')this.targets.forEach(visit);
    else for(const p of this.sky.last.planePaths)for(const point of p.points)visit(point,p.index);
    return best;
  }
}
