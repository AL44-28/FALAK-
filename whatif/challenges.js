import {initial,plane,satCount,userCount} from './model.js?v=build-1';
export const missions=[
 {name:'Free play',goal:'Build your own constellation.'},
 {name:'Riyadh relay',goal:'85% in Riyadh · 25+ users · ≤ 12 satellites',
  users:[25,0,0,0,0],orbits:[6,3],beams:1,cap:12,target:.85},
 {name:'Coast to coast',goal:'90% in Jeddah & Dammam · 25+ each · ≤ 14 satellites',
  users:[0,25,0,25,0],orbits:[6,5],beams:1,cap:14,target:.90},
 {name:'National network',goal:'90% in all 5 cities · 100+ users · ≤ 15 satellites',
  users:[30,25,15,20,10],orbits:[6,5],beams:3,cap:15,target:.90}
];
export function starter(manifest,id){
  if(!id)return initial(manifest);
  const m=missions[id];
  return {mission:id,users:[...m.users],beams:m.beams,planes:m.orbits.map((n,i)=>plane(manifest,i,n))};
}
export function evaluate(s,result){
  if(!s.mission)return null;
  const m=missions[s.mission];
  const ids=m.users.flatMap((n,i)=>n?[i]:[]);
  const eligible=ids.every(i=>s.users[i]>=(s.mission===3?1:m.users[i]))&&(s.mission!==3||userCount(s)>=100);
  const lowest=Math.min(...ids.map(i=>result.city[i]));
  const excess=satCount(s)-m.cap;
  const passed=eligible&&excess<=0&&lowest>=m.target;
  return {passed,lowest,target:m.target,
    hint:passed?'Mission complete':!eligible?'Check city counts':excess>0?'Remove '+excess+' satellite'+(excess===1?'':'s'):''};
}
