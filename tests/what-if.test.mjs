import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {orbitPMF,moments,threshold,joint,bayes,autocorrelation} from '../whatif/probability.js';
import {Sky} from '../whatif/propagation.js';
import {Engine} from '../whatif/engine.js';
import {WhatIf} from '../whatif/view.js';
import {deliveryHistory} from '../whatif/charts.js';
import {initial,validDesign,limits,duration,total,addPlane,removePlane,satCount,
  setPlanes,activePlanes,setSatellites,userCount,setUsers,setCity,fleet} from '../whatif/model.js';
import {starter,evaluate} from '../whatif/challenges.js';
import {BeamReplay} from '../enhancement-replay.js';
import {geometry,ecef} from '../simulation.js';
import {directionalRadio} from '../directional-radio.js';

const data=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const m=data('enhancement/beam-schedule'),catalog=data('falak-15-satellites.omm');
const engine=new Engine({manifest:m,template:catalog[0],radio:data('meta').radio});
const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('Inventory totals agree with allocations at the limits and after removal',()=>{
  const s=initial(m);
  setSatellites(s,32);
  addPlane(s,m);addPlane(s,m);addPlane(s,m);
  assert.equal(satCount(s),limits.satellites);
  assert.equal(s.planes.length,5);
  removePlane(s,1);
  assert.equal(satCount(s),32);
  setSatellites(s,1);
  assert.equal(satCount(s),4);
  removePlane(s,2);removePlane(s,3);removePlane(s,0);
  assert.equal(s.planes.length,1);
  setCity(s,2,0);setUsers(s,500);
  assert.equal(userCount(s),500);
  assert.equal(s.users[2],0);
  setUsers(s,0);
  assert.deepEqual(s.users,[1,1,0,1,1]);
  s.users.forEach((_,i)=>setCity(s,i,0));
  assert.equal(userCount(s),1);
  assert.ok(validDesign(s));
  assert.throws(()=>engine.run({...s,users:[0,0,0,0,0]}));
  assert.throws(()=>engine.run({...s,beams:0}));
});

test('The 8 + 7 design matches FALAK propagation, visibility and link budget at city centers',()=>{
  const s=initial(m);
  setSatellites(s,15);
  const satellites=fleet(m,s);
  const replay=new BeamReplay(m,catalog);
  for(const t of [0,1,639,1500,2791,4198,5999]){
    const positions=replay.statesAt(t);
    for(const sat of satellites){
      const index=m.satellites.findIndex(p=>p.plane===sat.id&&Math.abs(p.initial_phase_deg-sat.phase)<1e-9);
      assert.ok(index>=0);
      const track=engine.track(sat);
      m.regions.forEach(({lat,lon},i)=>{
        const point=ecef(lat,lon),link=geometry(positions[index].position,point,point);
        const sample=t*m.regions.length+i;
        close(track.elevation[sample],link.access?link.elevation:0,1e-5);
        close(track.chance[sample],directionalRadio(link,engine.radio)?.exchangeProbability??0,1e-6);
      });
    }
  }
});

test('User-weighted PMF, delivery and timeline agree for every second',()=>{
  const s=initial(m);
  s.beams=2;
  s.users=[82,0,20,27,9];
  const r=engine.run(s),tracks=fleet(m,s).map(a=>engine.track(a));
  const hist=new Array(tracks.length+1).fill(0);
  for(let t=0;t<duration;t++){
    const slots=Array(tracks.length).fill(0);
    let count=0,delivered=0;
    for(let i=0;i<s.users.length;i++){
      const k=t*s.users.length+i,index=r.assigned[k];
      hist[tracks.filter(a=>a.elevation[k]>0).length]+=s.users[i];
      if(!s.users[i])assert.equal(index,-1);
      if(index<0)continue;
      assert.ok(++slots[index]<=s.beams);
      const size=Math.min(s.users[i],r.capacity);
      count+=size;delivered+=size*tracks[index].chance[k];
    }
    assert.equal(count,r.linked[t]);
    close(r.history[t],delivered/userCount(s),1e-6);
  }
  close(total(r.pmf),1);
  hist.forEach((v,k)=>close(r.pmf[k],v/(userCount(s)*duration)));
  close(total(r.history)/duration,r.probability,1e-6);
  close(total(s.users.map((u,i)=>u*r.city[i]))/userCount(s),r.probability);
  assert.ok(r.probability<=1-r.pmf[0]);
  assert.equal(r.city[1],0);
});

test('Overload lowers per-user delivery, leaving the same visibility PMF',()=>{
  const s=starter(m,1),normal=engine.run(s);
  setUsers(s,2*normal.capacity);
  const crowded=engine.run(s);
  assert.deepEqual(normal.pmf,crowded.pmf);
  close(crowded.probability,normal.probability/2);
  s.planes.forEach(p=>{p.inc=0;p.alt=400});
  const dark=engine.run(s);
  assert.equal(dark.pmf[0],1);
  assert.equal(dark.probability,0);
  assert.ok(dark.assigned.every(a=>a===-1));
});

test('Each mission is solvable and checks demand, city selection and satellite budget',()=>{
  for(let i=1;i<=3;i++){
    const s=starter(m,i);
    assert.equal(evaluate(s,engine.run(s)).passed,false);
    setSatellites(s,[0,12,14,15][i]);s.beams=[0,1,2,5][i];
    const success=engine.run(s);
    assert.equal(evaluate(s,success).passed,true);
    setSatellites(s,16);
    assert.equal(evaluate(s,success).passed,false);
    setSatellites(s,12);setUsers(s,5);
    assert.equal(evaluate(s,success).passed,false);
  }
});

test('One to five planes and any active subset use only their assigned satellites',()=>{
  const s=initial(m);
  setSatellites(s,15);
  for(const count of [1,2,3,4,5]){
    setPlanes(s,m,count);
    assert.ok(validDesign(s));
    assert.equal(s.planes.length,count);
    assert.equal(satCount(s),15);
    const sky=new Sky(m,catalog[0],s);
    assert.equal(sky.at(812).planePaths.length,count);
    for(const p of sky.at(812).planePaths){
      assert.deepEqual(p.points[0],p.points.at(-1));
      assert.ok(p.members.every(i=>p.points.includes(sky.at(812).positions[i])));
    }
  }
  for(let mask=0;mask<32;mask++){
    s.planes.forEach(p=>p.enabled=!!(mask&(1<<p.id)));
    assert.equal(validDesign(s),mask!==0);
    if(!mask)continue;
    const enabled=activePlanes(s).map(p=>p.id);
    assert.deepEqual([...new Set(fleet(m,s).map(p=>p.id))],enabled);
    assert.equal(fleet(m,s).length,3*enabled.length);
  }
  s.planes[0].enabled=s.planes[1].enabled=s.planes[3].enabled=false;
  const r=engine.run(s);
  assert.equal(r.pmf.length,7);
  const pmf=orbitPMF(r.masks,s);
  close(total(pmf),1);
  close(pmf[2],joint(r.masks,s,2,4).both);
  close(pmf[0],r.pmf[0]);
  assert.ok(r.masks.every(mask=>(mask&11)===0));
  const sky=new Sky(m,catalog[0],s);
  for(const t of [0,591,1826,5999]){
    const positions=sky.at(t).positions;
    m.regions.forEach(({lat,lon},i)=>{
      const g=ecef(lat,lon),v=positions.map(p=>geometry(p,g,g).access);
      assert.equal(r.samples[t*5+i],v.filter(Boolean).length);
      assert.equal(r.masks[t*5+i],v.reduce((a,b,j)=>b?a|(1<<sky.meta.satellites[j].plane):a,0));
    });
  }
  s.planes[2].enabled=false;removePlane(s,4);
  assert.ok(validDesign(s));
  assert.equal(activePlanes(s).length,1);
  setSatellites(s,4);setPlanes(s,m,5);
  assert.equal(satCount(s),5);
});

test('PMF, joint visibility, Bayes, covariance and lagged pairs agree with sample identities',()=>{
  const s=initial(m);
  setPlanes(s,m,5);s.users=[5,0,120,2,3];
  const r=engine.run(s),{pmf}=r;
  const {mean,variance,sigma}=moments(pmf);
  close(sigma**2,variance);
  for(let k=1;k<pmf.length;k++)close(threshold(pmf,k)+threshold(pmf,k-1,true),1);
  close(autocorrelation(r.samples,s,0),mean**2+variance);
  close(autocorrelation([1,3,2,4,5,2],{users:[1,2]},1),(2+24+10+16)/6);
  const res=joint(r.masks,s,2,4);
  close(res.either,res.pa+res.pb-res.both);
  close(total(res.pmf),1);
  close(res.given*res.pa,res.both);
  close(res.cov,res.both-res.pa*res.pb);
  close(res.rho,joint(r.masks,s,4,2).rho);
  assert.ok(Math.abs(res.rho)<=1);
  close(total(s.users.map((_,i)=>bayes(r,s,i).posterior)),1);
  assert.equal(bayes({city:[0],probability:0},s,0).posterior,null);
  const dark=joint(new Uint8Array(5),s,0,1);
  assert.equal(dark.given,null);
  assert.equal(dark.rho,null);
});

test('Playback keeps the clock and seek bar in sync between link samples and at the finish',()=>{
  const view=Object.create(WhatIf.prototype),nodes=new Map();
  view.$=key=>{
    if(!nodes.has(key))nodes.set(key,{classList:{toggle(){}},style:{setProperty(){}},setAttribute(){}});
    return nodes.get(key);
  };
  view.s=initial(m);view.s.beams=1;
  view.rate={value:'100'};
  view.board={frame(){}};
  view.time=2400.8;view.sample=2390;view.playing=true;view.updated=performance.now();
  view.draw();
  assert.equal(view.speed,100);
  assert.equal(view.sample,2390);
  assert.equal(view.$('.wi-track input').value,2400);
  assert.equal(view.$('.wi-clock b').textContent,'40:00');
  view.playing=false;view.time=duration;view.draw();
  assert.equal(view.sample,duration-1);
  assert.equal(view.$('.wi-track input').value,duration);
  assert.equal(view.$('.wi-clock b').textContent,'100:00');
});

test('The delivery graph averages ten seconds per point outside the seek bar',()=>{
  const history=new Float32Array(duration).fill(1);
  history.fill(0,0,5);
  const graph=deliveryHistory(history);
  assert.match(graph,/polyline points="0,25\.00 1,0\.00 /);
  assert.match(graph,/599,0\.00"/);
  const source=readFileSync(new URL('../whatif/view.js',import.meta.url),'utf8');
  assert.match(source,/class="wi-speed".*value="100" selected/);
  assert.match(source,/class="wi-track">\s*<input type="range"[^>]*><\/div>/);
});
