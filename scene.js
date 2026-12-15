import {serviceColors} from './mission-palette.js';
import * as THREE from './vendor/three/build/three.module.js';
import {OrbitControls} from './vendor/three/examples/jsm/controls/OrbitControls.js';
import {loadCraft,makeRenderer,orbitColor,orbitRepresentatives,addCraftAccent} from './craft-renderer.js';
import {RoomEnvironment} from './vendor/three/examples/jsm/environments/RoomEnvironment.js';
import {SoftwareScene} from './software-scene.js?v=city-anchor-1';
import {cityLabelBox} from './globe-labels.js?v=city-anchor-1';
import {cameraClipping,OrbitPlayback} from './orbit-playback.js?v=saudi-shell-2';
import {modelAxes} from './scope.js?v=rail-1';

export const EARTH_A=6378.137,EARTH_B=6356.752314245;
const RAD=Math.PI/180,E2=0.00669437999014;
export const toWorld=a=>new THREE.Vector3(a[0]/EARTH_A,a[2]/EARTH_A,-a[1]/EARTH_A);
export function surface(lon,lat,alt=0){const a=lat*RAD,o=lon*RAD,n=EARTH_A/Math.sqrt(1-E2*Math.sin(a)**2);return toWorld([(n+alt)*Math.cos(a)*Math.cos(o),(n+alt)*Math.cos(a)*Math.sin(o),(n*(1-E2)+alt)*Math.sin(a)])}
export function attitude(sim,k,i){const ax=modelAxes(sim,k,i).map(a=>new THREE.Vector3(a[0],a[2],-a[1]));return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(...ax))}
function earthGeometry(height=0){
 const g=new THREE.SphereGeometry(1,160,96),uv=g.attributes.uv,p=g.attributes.position;
 for(let i=0;i<p.count;i++){const q=surface((uv.getX(i)-.5)*360,(uv.getY(i)-.5)*180,height);p.setXYZ(i,q.x,q.y,q.z)}g.computeVertexNormals();return g;
}
function line(points,color,opacity=.5){return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}))}
function orbitRibbonGeometry(points){const n=points.length,p=[],before=[],after=[],side=[],indices=[];for(let i=0;i<n;i++){const prev=points[Math.max(0,i-1)],next=points[Math.min(n-1,i+1)];for(const sign of [-1,1]){p.push(...points[i]);before.push(...prev);after.push(...next);side.push(sign)}if(i<n-1){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2)}}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geometry.setAttribute('previous',new THREE.Float32BufferAttribute(before,3));geometry.setAttribute('next',new THREE.Float32BufferAttribute(after,3));geometry.setAttribute('side',new THREE.Float32BufferAttribute(side,1));geometry.setIndex(indices);return geometry}
function orbitRibbon(color){return new THREE.Mesh(new THREE.BufferGeometry(),new THREE.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,uniforms:{color:{value:new THREE.Color(color)},opacity:{value:.75},width:{value:1.75},resolution:{value:new THREE.Vector2(1,1)}},vertexShader:'attribute vec3 previous;attribute vec3 next;attribute float side;uniform vec2 resolution;uniform float width;varying float vSide;void main(){vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);vec4 a=projectionMatrix*modelViewMatrix*vec4(previous,1.);vec4 b=projectionMatrix*modelViewMatrix*vec4(next,1.);vec2 delta=(b.xy/b.w-a.xy/a.w)*resolution;vec2 direction=delta/max(length(delta),.0001);vec2 normal=vec2(-direction.y,direction.x);p.xy+=normal*side*width/resolution*p.w;gl_Position=p;vSide=side;}',fragmentShader:'uniform vec3 color;uniform float opacity;varying float vSide;void main(){float edge=1.-smoothstep(.55,1.,abs(vSide));gl_FragColor=vec4(color,opacity*edge);\n#include <colorspace_fragment>\n}'}))}
function makeLabel(el,text,color,className){const label=document.createElement('button');label.className='space-label '+className;label.textContent=text;label.style.cssText=`position:absolute;left:0;top:0;pointer-events:auto;color:${color};background:rgba(6,22,48,.56);border:1px solid ${color}45;border-radius:5px;padding:3px 7px;font:500 12px system-ui;white-space:nowrap;text-shadow:0 1px 3px #000;transform:translate(-50%,-100%);cursor:pointer`;el.append(label);return label}
export class GlobeScene{
 constructor(id,meta,handlers,sim,missionView=false){this.missionView=missionView;this.el=document.getElementById(id);this.meta=meta;this.handlers=handlers;this.sim=sim;this.mode='earth';this.renderer=makeRenderer(this.el);this.kind='webgl';this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(36,1,.05,30);this.camera.up.set(0,1,0);this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=false;this.controls.autoRotate=false;this.controls.enablePan=true;this.controls.minDistance=1.05;this.controls.maxDistance=12;this.controls.rotateSpeed=.45;this.controls.zoomSpeed=.7;this.controls.addEventListener('change',()=>this.render());this.overlay=document.createElement('div');this.overlay.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';this.el.append(this.overlay);this.models=[];this.orbits=[];this.labels=[];this.accents=[];this.regionLabels=[];this.layers=new THREE.Group();this.scene.add(this.layers);this.beamGroup=new THREE.Group();this.scene.add(this.beamGroup);this.userGroup=new THREE.Group();this.scene.add(this.userGroup);this.resizer=new ResizeObserver(()=>this.resize());this.resizer.observe(this.el);this.home();
 this.renderer.domElement.addEventListener('pointermove',e=>{if(e.buttons)return;const r=this.renderer.domElement.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;const near=(p,radius)=>{const v=p.clone().project(this.camera);return this.visible(p)&&v.z<1&&Math.hypot((v.x+1)*r.width*.5-x,(1-v.y)*r.height*.5-y)<radius};const si=this.models.findIndex(m=>near(m.position,25)),ri=this.regionLabels.findIndex(m=>near(m.marker.position,12));if(si!==this.hoverSat||ri!==this.hoverRegion){this.hoverSat=si;this.hoverRegion=ri;this.renderer.domElement.style.cursor=si>=0||ri>=0?'pointer':'grab';this.render()}});this.renderer.domElement.addEventListener('pointerleave',()=>{this.hoverSat=-1;this.hoverRegion=-1;this.render()});
 let down;this.renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);this.renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const rect=this.renderer.domElement.getBoundingClientRect(),r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),this.camera);const hits=r.intersectObjects([...this.models,...this.userGroup.children],true);if(hits[0]?.object.userData.userId!==undefined){this.handlers.user?.(hits[0].object.userData.userId);return;}if(hits.length){let o=hits[0].object;while(o&&o.userData.satelliteIndex===undefined)o=o.parent;if(o)this.handlers.sat?.(o.userData.satelliteIndex)}});
 }
 async init(){
  const loader=new THREE.TextureLoader();const [map,clouds,template,geo]=await Promise.all([loader.loadAsync('./assets/earth.jpg'),loader.loadAsync('./assets/earth-clouds.jpg'),loadCraft(),fetch('./assets/saudi.geojson').then(r=>r.json())]);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=Math.min(this.renderer.capabilities.getMaxAnisotropy(),8);clouds.colorSpace=THREE.NoColorSpace;
  this.earth=new THREE.Mesh(earthGeometry(),new THREE.MeshPhongMaterial({map,color:0xffffff,shininess:14,specular:0x16283b}));this.scene.add(this.earth);
  this.clouds=new THREE.Mesh(earthGeometry(11),new THREE.MeshPhongMaterial({color:0xffffff,alphaMap:clouds,transparent:true,opacity:.72,depthWrite:false,shininess:2}));this.scene.add(this.clouds);
  if(!this.missionView){
   const atmosphere=new THREE.Mesh(earthGeometry(85),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,uniforms:{glow:{value:new THREE.Color('#589efc')}},vertexShader:'varying vec3 vN;varying vec3 vV;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform vec3 glow;varying vec3 vN;varying vec3 vV;void main(){float edge=pow(1.-abs(dot(normalize(vN),normalize(vV))),3.0);gl_FragColor=vec4(glow,edge*.32);}'}));this.scene.add(atmosphere);
  }
  this.scene.add(new THREE.AmbientLight(0xd7e8ff,1.75));const sun=new THREE.DirectionalLight(0xfff5df,2.0);sun.position.copy(surface(5,45).multiplyScalar(5));this.scene.add(sun);const fill=new THREE.DirectionalLight(0x9fcaff,.7);fill.position.copy(surface(85,10).multiplyScalar(5));this.scene.add(fill);
  const env=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(env,.04);this.scene.environment=this.environment.texture;env.dispose();pmrem.dispose();
  this.craftTemplate=template;
  this.configureFleet(this.meta);
  for(const [i,r]of this.meta.regions.entries()){const marker=new THREE.Mesh(new THREE.SphereGeometry(.003,10,6),new THREE.MeshBasicMaterial({color:r.color||'#b7dcff'}));marker.position.copy(surface(r.lon,r.lat,1));this.scene.add(marker);const label=makeLabel(this.overlay,r.name,'#dcecff','city-label');label.onclick=()=>this.handlers.region?.(i);
   const pin=document.createElement('span');
   pin.style.cssText='position:absolute;width:5px;height:5px;transform:translate(-50%,-50%);border-radius:50%;background:currentColor;box-shadow:0 0 0 1px #0a1727;pointer-events:none';
   label.append(pin);this.regionLabels.push({label,marker,pin,index:i});
  }
  const rings=geo.features.flatMap(f=>f.geometry.type==='Polygon'?f.geometry.coordinates:f.geometry.coordinates.flat());for(const ring of rings)this.scene.add(line(ring.map(p=>surface(p[0],p[1],.7)),0xf9dfb2,.55));
  this.resize();this.running=true;const tick=()=>{if(!this.running)return;this.controls.update();this.raf=requestAnimationFrame(tick)};tick();return this;
 }
 // Reuse the loaded globe, controls and shared GLB geometry across fleet edits.
 configureFleet(meta){
  const template=this.craftTemplate;
  this.meta=meta;this.hoverSat=-1;
  for(const model of this.models){
   this.scene.remove(model);
   const strip=model.userData.strip;
   strip.geometry.dispose();strip.material.dispose();
  }
  for(const r of this.orbits){this.scene.remove(r);r.geometry.dispose();r.material.dispose()}
  for(const el of [...this.labels,...this.accents])el.remove();
  this.models=[];this.orbits=[];this.labels=[];this.accents=[];
  for(const s of this.meta.satellites){const color=orbitColor(this.meta,s),m=new THREE.Group(),craft=template.clone(true);m.userData.strip=addCraftAccent(craft,color);m.add(craft);m.userData.satelliteIndex=s.index;this.scene.add(m);this.models.push(m);const label=makeLabel(this.overlay,s.name,color,'satellite-label');label.onclick=()=>this.handlers.sat?.(s.index);this.labels.push(label);const accent=document.createElement('div');accent.style.cssText=`position:absolute;pointer-events:none;width:10px;height:3px;border-radius:2px;background:${color};transform:translate(-50%,-50%);box-shadow:0 0 0 1px #071125aa`;this.overlay.append(accent);this.accents.push(accent);}
  const orbitColors=this.sim.sharedPlanes?.map(plane=>plane.color)??this.meta.satellites.map(s=>orbitColor(this.meta,s));
  for(const color of orbitColors){const ribbon=orbitRibbon(color);ribbon.visible=false;this.scene.add(ribbon);this.orbits.push(ribbon);}
 }
 recordedFrame(time){this.recordedReplay??=new OrbitPlayback(this.sim);return this.recordedReplay.at(time)}
 updatePlaneOrbits(frame,state){
  for(const [i,plane] of frame.planePaths.entries()){
   const ribbon=this.orbits[i],points=plane.points;
   ribbon.visible=state.showOrbits!==false;
   if(ribbon.geometry.getAttribute('position')?.count!==points.length*2){
    ribbon.geometry.dispose();ribbon.geometry=orbitRibbonGeometry(points.map(toWorld));ribbon.frustumCulled=false;
   }else{
    const attrs=ribbon.geometry.attributes;
    for(let j=0;j<points.length;j++){
     const before=points[j===0?points.length-2:j-1], after=points[j===points.length-1?1:j+1];
     for(let k=2*j;k<=2*j+1;k++){
      const v=points[j];
      attrs.position.setXYZ(k,v[0]/EARTH_A,v[2]/EARTH_A,-v[1]/EARTH_A);
      attrs.previous.setXYZ(k,before[0]/EARTH_A,before[2]/EARTH_A,-before[1]/EARTH_A);
      attrs.next.setXYZ(k,after[0]/EARTH_A,after[2]/EARTH_A,-after[1]/EARTH_A);
     }
    }
    attrs.position.needsUpdate=attrs.previous.needsUpdate=attrs.next.needsUpdate=true;
   }
   ribbon.material.uniforms.opacity.value=.94;
   ribbon.material.uniforms.width.value=plane.members.includes(state.sat)?2.7:2;
  }
 }
 update(snap,network,state){const frame=this.recordedFrame(snap.render_frame?.time_s??snap.time_s);this.snap={...snap,render_frame:frame};this.network=network;this.state={...state};this.renderer.domElement.dataset.time=String(snap.time_s);this.renderer.domElement.dataset.renderer='webgl';this.renderer.domElement.dataset.orbitSource='recorded-ecef';this.renderer.domElement.dataset.orbitFrame='earth-fixed-ecef';this.renderer.domElement.dataset.orbitMode=frame.mode;
  const orbitPoints=frame.orbits;let regenerated=false;
  const representatives=new Set(orbitRepresentatives(this.meta,state.sat)),highlighted=new Set(state.highlightSatellites||[]),accessMode=Array.isArray(state.highlightSatellites),orbitIndices=Array.isArray(state.orbitIndices)?new Set(state.orbitIndices):null;
  if(frame.planePaths)this.updatePlaneOrbits(frame,state);
  for(const [i,s]of snap.satellites.entries()){const m=this.models[i];m.position.copy(toWorld(frame.positions[i]));m.quaternion.copy(attitude(this.sim,this.sim.idx(snap.time_s),i));if(!frame.planePaths){const l=this.orbits[i];l.visible=state.showOrbits!==false&&(!orbitIndices||orbitIndices.has(i));if(l.userData.points!==orbitPoints[i]){l.geometry.dispose();l.geometry=orbitRibbonGeometry(orbitPoints[i].map(toWorld));l.userData.points=orbitPoints[i];regenerated=true;}l.material.uniforms.opacity.value=i===state.sat?.98:highlighted.has(i)?.9:accessMode?.42:representatives.has(i)?.66:.28;l.material.uniforms.width.value=i===state.sat?(accessMode?2.3:2.6):highlighted.has(i)?1.8:accessMode?1:representatives.has(i)?1.5:1;}this.labels[i].style.fontWeight=i===state.sat||highlighted.has(i)?'700':'500';this.accents[i].style.width=i===state.sat||highlighted.has(i)?'15px':'10px';this.accents[i].style.boxShadow=highlighted.has(i)?`0 0 0 3px ${orbitColor(this.meta,i)}40`:'0 0 0 1px #071125aa';const access=snap.geometric_links?.find(l=>l.satellite_index===i);this.labels[i].textContent=access?`${s.name} · ${access.elevation_deg.toFixed(1)}°`:s.name;}
  this.renderer.domElement.dataset.displayedOrbitIndices=this.orbits.flatMap((l,i)=>l.visible?[i]:[]).join(',');
  if(regenerated)this.orbitPathGeneration=(this.orbitPathGeneration||0)+1;this.renderer.domElement.dataset.orbitPathGeneration=String(this.orbitPathGeneration||0);
  this.clearGroup(this.beamGroup);const beams=snap.dual_footprints?.length?snap.dual_footprints:[{satellite_index:state.sat,color:orbitColor(this.meta,state.sat),points:snap.footprint}];
  for(const beam of beams){const b={...beam,color:orbitColor(this.meta,beam.satellite_index)};if(!b.points||b.points.length<3)continue;this.beamGroup.add(line(b.points.map(p=>surface(p[0],p[1],.8)),b.color,.75));if(snap.geometric_links?.some(link=>link.satellite_index===b.satellite_index))continue;const r=this.meta.regions[state.region];const from=toWorld(frame.positions[b.satellite_index]),to=surface(r.lon,r.lat,.7);const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([from,to]),new THREE.LineDashedMaterial({color:b.color,transparent:true,opacity:.32,dashSize:.006,gapSize:.006}));l.userData.satelliteIndex=b.satellite_index;l.computeLineDistances();this.beamGroup.add(l)}
  // A dashed sight line tracks the current region or inspected user.
  // It remains visible during an RF outage when line of sight still exists.
  const accessLinks=snap.geometric_links||[];
  this.renderer.domElement.dataset.geometricLinks=accessLinks.map(l=>l.satellite_index).join(',');
  this.renderer.domElement.dataset.nationalBeams=String(snap.national_links?.length??0);
  for(const access of accessLinks.concat(snap.national_links??[])){
    const i=access.satellite_index,target=access.target_xyz_km;
    if(!frame.positions[i]||!Array.isArray(target)||target.length!==3||!target.every(Number.isFinite))continue;
    const ray=new THREE.Line(new THREE.BufferGeometry().setFromPoints([toWorld(frame.positions[i]),toWorld(target)]),new THREE.LineDashedMaterial({color:access.color||orbitColor(this.meta,i),transparent:true,opacity:.92,dashSize:.012,gapSize:.006,depthWrite:false}));
    ray.userData.satelliteIndex=i;ray.userData.geometricAccess=true;ray.userData.userId=access.user_id;ray.computeLineDistances();this.beamGroup.add(ray);
  }
  for(const trail of snap.ground_tracks||[]){
   const points=trail.points.map(toWorld),tip=points.at(-1);
   if(points.length>1){
    const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:trail.color,dashSize:.012,gapSize:.008,depthWrite:false}));
    path.computeLineDistances();this.beamGroup.add(path);
   }
   const marker=new THREE.Mesh(new THREE.SphereGeometry(.008,10,8),new THREE.MeshBasicMaterial({color:trail.color}));
   marker.position.copy(tip);this.beamGroup.add(marker);
  }
  if(network&&(state.showLinks||state.page==='scenarios'))for(const e of network.edges){if(!e.earth_clear)continue;const inPath=network.path.some((s,i)=>i<network.path.length-1&&((s===e.a&&network.path[i+1]===e.b)||(s===e.b&&network.path[i+1]===e.a)));if(!inPath&&e.a!==state.source&&e.b!==state.source)continue;this.beamGroup.add(line([toWorld(snap.satellites[e.a].xyz_km),toWorld(snap.satellites[e.b].xyz_km)],e.failed?'#ff728c':inPath?'#ffd99c':'#98c7ff',inPath?.8:.25))}
  this.clearGroup(this.userGroup);if(this.mode==='region')for(const u of snap.users){const p=surface(u.lon,u.lat,.06),dot=new THREE.Mesh(new THREE.SphereGeometry(.000025,8,6),new THREE.MeshBasicMaterial({color:serviceColors[u.status]}));dot.position.copy(p);dot.userData.userId=u.id;this.userGroup.add(dot)}
  this.render();
 }
 animate(input){
  if(!this.snap)return;
  const frame=this.recordedFrame(input.time_s);
  this.renderer.domElement.dataset.renderTime=String(frame.time_s);
  if(frame.planePaths)this.updatePlaneOrbits(frame,this.state);
  this.models.forEach((m,i)=>m.position.copy(toWorld(frame.positions[i])));
  for(const beam of this.beamGroup.children){const i=beam.userData.satelliteIndex;if(i===undefined)continue;const p=toWorld(frame.positions[i]),position=beam.geometry.getAttribute('position');position.setXYZ(0,p.x,p.y,p.z);position.needsUpdate=true;beam.computeLineDistances();}
  this.render();
 }
 clearGroup(group){for(const o of [...group.children]){group.remove(o);o.geometry?.dispose();o.material?.dispose()}}
 overviewDistance(){
  // Fit the outer orbit inside the available canvas, including the original replay.
  const aspect=(this.el.clientWidth||1)/(this.el.clientHeight||1);
  const angle=Math.atan(Math.tan(this.camera.fov*RAD/2)*Math.min(1,aspect));
  const radius=this.sim.sharedPlanes
   ?1+this.meta.satellites[0].altitude_km/EARTH_A
   :Math.max(1,...this.meta.satellites.map((_,i)=>toWorld(this.sim.vec('pos_ecef',0,i)).length()));
  // Move the overview camera closer without rescaling any recorded orbit.
  const padding=this.missionView?(aspect<1.25?1.045:1.015):1.08;
  return padding*radius/Math.sin(angle);
 }
 home(){
  this.mode='earth';this.controls.target.set(0,0,0);this.controls.minDistance=1.06;this.controls.maxDistance=12;
  this.homeDistance=this.overviewDistance();
  this.camera.position.copy(surface(44,24).normalize().multiplyScalar(this.homeDistance));
  this.camera.lookAt(0,0,0);this.controls.update();this.render();
 }
 region(index=this.state?.region??0){const r=this.meta.regions[index];this.mode='region';const p=surface(r.lon,r.lat,.1);this.controls.target.copy(p);this.camera.position.copy(p.clone().add(p.clone().normalize().multiplyScalar(.024)));this.controls.minDistance=.001;this.controls.maxDistance=12;this.controls.update();if(this.snap)this.update(this.snap,this.network,this.state)}
 satellite(index=this.state?.sat??0){if(!this.snap)return;this.mode='satellite-focus';const p=this.models[index].position;this.controls.target.copy(p);this.camera.position.copy(p.clone().add(new THREE.Vector3(.11,.055,.11)));this.controls.minDistance=.035;this.controls.maxDistance=12;this.controls.update();this.render()}
 resize(){
  const w=this.el.clientWidth,h=this.el.clientHeight;
  if(!w||!h)return;
  // Refit an overview on rotation or expansion. Preserve manual zoom and pan.
  if(this.missionView&&this.mode==='earth'&&this.controls.target.lengthSq()<1e-10&&Math.abs(this.camera.position.length()-this.homeDistance)<1e-5){
   this.homeDistance=this.overviewDistance();
   this.camera.position.setLength(this.homeDistance);
  }
  this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.render();
 }
 visible(p){const a=this.camera.position.clone();a.y*=EARTH_A/EARTH_B;const b=p.clone();b.y*=EARTH_A/EARTH_B;const d=b.clone().sub(a),t=THREE.MathUtils.clamp(-a.dot(d)/d.lengthSq(),0,1);return a.addScaledVector(d,t).lengthSq()>.9995}
 projectLabel(label,p,dy=0,placed){
  const v=p.clone().project(this.camera),w=this.el.clientWidth,h=this.el.clientHeight;
  label.hidden=!(this.visible(p)&&v.z<1&&v.x>-1.1&&v.x<1.1&&v.y>-1.1&&v.y<1.1);
  if(label.hidden)return;
  let x=(v.x+1)*.5*w,y=(1-v.y)*.5*h;
  if(placed){
   // Buttons are anchored at their bottom center. Keep their markers fixed.
   const half=label.offsetWidth/2,height=label.offsetHeight;
   const side=half+13,below=height+Math.abs(dy);
   const offsets=[[0,dy],[0,below],[side,height/2],[-side,height/2],[-side,below],[side,below],[-side,dy],[side,dy]];
   for(const b of placed)offsets.push([0,b.bottom+height+6-y],[0,b.top-6-y]);
   let slot;
   for(const [dx,offset] of offsets){
    const cx=THREE.MathUtils.clamp(x+dx,half+4,w-half-4),bottom=y+offset;
    if(bottom<height+4||bottom>h-4)continue;
    const box={left:cx-half,right:cx+half,top:bottom-height,bottom};
    if(placed.some(b=>box.left<b.right+4&&box.right>b.left-4&&box.top<b.bottom+4&&box.bottom>b.top-4))continue;
    slot=box;break;
   }
   if(!slot){label.hidden=true;return}
   if(label.classList.contains('satellite-label')){
    placed.push({left:x-18,right:x+18,top:y-15,bottom:y+15});
   }
   placed.push(slot);x=slot.left+half;y=slot.bottom;
  }else y+=dy;
  label.style.left=x+'px';label.style.top=y+'px';
 }
 placeCities(placed){
  const w=this.el.clientWidth,h=this.el.clientHeight,selected=this.state?.region;
  // Reserve the selected city first, then a second city on hover. Only
  // spacecraft labels are free to search for space around the reserved areas.
  for(const r of this.regionLabels)if(r.index!==selected&&r.index!==this.hoverRegion)r.label.hidden=true;
  for(const index of new Set([selected,this.hoverRegion])){
   const region=this.regionLabels[index];
   if(!region)continue;
   const {marker,label,pin}=region,p=marker.position,v=p.clone().project(this.camera);
   label.hidden=!(this.visible(p)&&v.z>=-1&&v.z<=1&&Math.abs(v.x)<=1&&Math.abs(v.y)<=1);
   if(label.hidden)continue;
   const x=(v.x+1)*w/2,y=(1-v.y)*h/2;
   const box=cityLabelBox(x,y,label.offsetWidth,label.offsetHeight,w,h,index!==selected);
   if(!box||placed.some(b=>box.left<b.right+3&&box.right>b.left-3&&box.top<b.bottom+3&&box.bottom>b.top-3)){
    label.hidden=true;continue;
   }
   label.style.left=(box.left+box.right)/2+'px';
   label.style.top=box.bottom+'px';
   pin.style.left=x-box.left-1+'px';
   pin.style.top=y-box.top-1+'px';
   placed.push(box,{left:x-4,right:x+4,top:y-4,bottom:y+4});
  }
 }
 render(){
  if(!this.renderer||!this.el.clientWidth)return;
  this.renderer.domElement.dataset.cameraMode=this.mode;
  const clip=cameraClipping(this.camera.position.distanceTo(this.controls.target));
  if(this.camera.near!==clip.near||this.camera.far!==clip.far){
   this.camera.near=clip.near;this.camera.far=clip.far;this.camera.updateProjectionMatrix();
  }
  this.camera.updateMatrixWorld();
  const placed=[],h=this.el.clientHeight||1,highlighted=new Set(this.state?.highlightSatellites||[]);
  this.placeCities(placed);
  for(let i=0;i<this.models.length;i++){
   const m=this.models[i],d=this.camera.position.distanceTo(m.position);
   m.scale.setScalar(this.mode==='satellite-focus'&&i===this.state?.sat ? .014 : d*Math.tan(this.camera.fov*RAD/2)/h*(i===this.state?.sat?46:highlighted.has(i)?42:Array.isArray(this.state?.highlightSatellites)?26:32));
   if(i===this.state?.sat||highlighted.has(i)||i===this.hoverSat)this.projectLabel(this.labels[i],m.position,-30,placed);
   else this.labels[i].hidden=true;
   this.projectLabel(this.accents[i],m.position,i===this.state?.sat||highlighted.has(i)?28:21);
  }
  for(const l of this.orbits)l.material.uniforms.resolution.value.set(this.el.clientWidth,h);
  this.renderer.render(this.scene,this.camera);
 }
 dispose(){this.running=false;cancelAnimationFrame(this.raf);this.resizer.disconnect();this.controls.dispose();this.environment?.dispose();this.renderer.dispose();this.el.replaceChildren()}
}
export async function createScene(id,meta,handlers,simulation){
 const missionView=id==='earthScene'||id==='enhancementEarth';
 let globe;try{globe=new GlobeScene(id,meta,handlers,simulation,missionView);return await globe.init()}catch(e){globe?.dispose();console.info('Using the compatibility renderer:',e.message);const s=await new SoftwareScene(id,meta,handlers,false,simulation,missionView).init();s.kind='cpu';s.resize=()=>{s.dirty=true;s.draw()};return s}
}
