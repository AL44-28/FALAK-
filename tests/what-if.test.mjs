import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Engine} from '../whatif/engine.js';
import {initial,validDesign,limits,duration,total,addPlane,removePlane,satCount,
  setSatellites,userCount,setUsers,setCity,fleet} from '../whatif/model.js';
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
  assert.equal(s.planes.length,4);
  removePlane(s,1);
  assert.equal(satCount(s),32);
  setSatellites(s,1);
  assert.equal(satCount(s),3);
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
