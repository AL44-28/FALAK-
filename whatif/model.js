// Counts are stored once, at their destinations. Totals always follow edits.
export const limits={satellites:32, users:500, beams:5, planes:5};
export const colors=['#74acff','#75e4ae','#f1c66e','#be9aed','#57cde6'];
export const duration=6000;
export const letters='ABCDE';
export const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
export const total=a=>a.reduce((n,c)=>n+c,0);
export const satCount=s=>total(s.planes.map(p=>p.count));
export const userCount=s=>total(s.users);
export const citiesOn=s=>s.users.filter(Boolean).length;
export function pct(p){
  if(p>1e-12&&p<.0005)return '<0.1%';
  if(p<1-1e-12&&p>=.9995)return '>99.9%';
  return (Math.round(clamp(p,0,1)*1000)/10).toFixed(1)+'%';
}
export const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t)%60).padStart(2,'0');
export function plane(manifest,id,count=1){
  const original=manifest.satellites.find(s=>s.plane===id)??manifest.satellites[0];
  return {id,count,alt:original.altitude_km,inc:original.inclination_deg+[0,0,9,17,3][id],
    node:original.raan_deg+[0,0,-14,24,39][id],shift:0};
}
export function initial(manifest){
  return {planes:[plane(manifest,0,6),plane(manifest,1,5)],beams:5,
    users:manifest.regions.map(c=>c.user_count),mission:0};
}
export function setSatellites(s,value){
  const next=clamp(value,s.planes.length,limits.satellites);
  while(next!==satCount(s)){
    const dir=next>satCount(s)?1:-1;
    s.planes.reduce((a,b)=>dir*(b.count-a.count)<0?b:a).count+=dir;
  }
}
export function setUsers(s,value){
  const next=clamp(value,citiesOn(s),limits.users);
  let count=userCount(s);
  while(count!==next){
    const dir=count<next?1:-1;
    // Spread new users over the smallest active groups. Remove from the busiest first.
    const candidates=s.users.filter(n=>n>0);
    const size=dir>0?Math.min(...candidates):Math.max(...candidates);
    s.users[s.users.indexOf(size)]+=dir;
    count+=dir;
  }
}
export function setCity(s,i,n){
  if(n<=0&&citiesOn(s)>1){s.users[i]=0;return}
  s.users[i]=Math.min(limits.users-userCount(s)+s.users[i], Math.max(n,1));
}
export function addPlane(s,m){
  if(s.planes.length===limits.planes)return;
  const id=[0,1,2,3,4].find(id=>!s.planes.some(p=>p.id===id));
  if(satCount(s)===limits.satellites)setSatellites(s,limits.satellites-1);
  s.planes.push(plane(m,id));
  s.planes.sort((a,b)=>a.id-b.id);
}
export function removePlane(s,id){
  if(s.planes.length<=1)return;
  const old=satCount(s);
  s.planes=s.planes.filter(p=>p.id!==id);
  if(!activePlanes(s).length)s.planes[0].enabled=true;
  setSatellites(s,old);
}
export const activePlanes=s=>s.planes.filter(p=>p.enabled!==false);
export function setPlanes(s,m,n){
  const count=clamp(n,1,limits.planes),old=Math.max(count,satCount(s));
  while(s.planes.length<count)addPlane(s,m);
  while(s.planes.length>count)removePlane(s,s.planes.at(-1).id);
  s.planes.forEach((p,i)=>{
    p.count=Math.floor(old/count)+(i<old%count?1:0);
    p.enabled=true;
  });
}
// The two original planes use the published epoch and phases. Thin the
// closest pair first, or place an added craft in the largest angular gap.
function phases(m,p){
  const base=m.satellites.filter(a=>a.plane===p.id).map(a=>a.initial_phase_deg);
  if(!base.length)return Array.from({length:p.count},(_,i)=>([0,0,22,69,47][p.id]+i*360/p.count)%360);
  base.sort((a,b)=>a-b);
  const gaps=()=>base.map((a,i)=>(base[(i+1)%base.length]-a+360)%360||360);
  while(base.length>p.count){
    const d=gaps(),i=d.indexOf(Math.min(...d));
    const prev=d[(i+d.length-1)%d.length],next=d[(i+1)%d.length];
    base.splice(prev<next?i:(i+1)%base.length,1);
  }
  while(base.length<p.count){
    const d=gaps(),i=d.indexOf(Math.max(...d));
    base.push((base[i]+d[i]/2)%360);
    base.sort((a,b)=>a-b);
  }
  return base;
}
export function fleet(m,s){
  return activePlanes(s).flatMap(p=>{
    const radius=m.earth_radius_km+p.alt;
    const rate=Math.sqrt(m.physical.mu_km3_s2/radius**3);
    return phases(m,p).map(angle=>({id:p.id,alt:p.alt,inc:p.inc,node:p.node,
      phase:(angle+p.shift+360)%360,rate}));
  });
}
export function validDesign(s,count=5){
  const int=(a,l,h)=>Number.isInteger(a)&&a>=l&&a<=h;
  return Boolean(s&&int(s.beams,1,limits.beams)&&int(s.mission,0,3)&&
    Array.isArray(s.users)&&s.users.length===count&&s.users.every(n=>int(n,0,limits.users))&&
    int(userCount(s),1,limits.users)&&Array.isArray(s.planes)&&int(s.planes.length,1,limits.planes)&&
    s.planes.every(p=>p&&int(p.id,0,limits.planes-1)&&(p.enabled===undefined||typeof p.enabled==='boolean')&&int(p.count,1,limits.satellites)&&int(p.alt,400,1600)&&
      int(p.inc,0,90)&&Number.isFinite(p.node)&&p.node>=0&&p.node<360&&int(p.shift,-180,180))&&
    activePlanes(s).length&&new Set(s.planes.map(p=>p.id)).size===s.planes.length&&satCount(s)<=limits.satellites);
}
