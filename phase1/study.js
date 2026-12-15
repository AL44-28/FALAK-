import {experiment,percent} from './experiments.js?v=fleet-variable-1';
export {records} from './experiments.js?v=fleet-variable-1';

export const steps = [
  {id:'fleet', name:'Fleet size', concept:'Discrete PMF & Complement Rule', question:'How many satellites do we need?',
    definition:'Xₙ = number of visible satellites per user',
    domain:'n = number of satellites tested   ·   Xₙ ∈ {0, 1, …, n}',
    formula:'P(Xₙ ≥ 1) = 1 − P(Xₙ = 0) = 1 − N₀/N',
    intro:'Each point shows the lowest visibility across 100 users for the best fixed subset of n satellites.',
    note:'100 min · Elevation ≥ 10° · N = 6,000 seconds per user. N₀ counts seconds with no satellite in view.',
    alt:'Lowest visibility in 100 minutes. The first fleet to reach 90% has 12 satellites. At 15, no gaps were observed.'},
  {id:'continuity', name:'Orbit count', concept:'Bernoulli PMF', question:'Which layout avoids interruptions?',
    formula:'P̂(X = 1) = uninterrupted / total',
    intro:'X = 1 when a session has no outages.',
    note:'15 satellites · 100 users · 100 min',
    alt:'No outages over 100 minutes by layout, from one to five orbits. Two orbits had the highest observed rate.'},
  {id:'orbits', name:'Orbit split', concept:'Joint PMF', question:'How should we split the fleet?',
    formula:'P̂(A = 1 or B = 1) = 1 − P̂(0, 0)',
    intro:'Track visibility as satellites are added, then compare service with 15 satellites.',
    note:'100 users · 100 minutes per session',
    alt:'Visibility from the Joint PMF and uninterrupted service by split.'},
  {id:'handovers', name:'Handovers', concept:'Time-varying Normal model', question:'When should service switch?',
    formula:'Trigger = μ + σ',
    intro:'Switch at the first eligible second after the trigger.',
    note:'100 min · 1 s decisions',
    alt:'Weighted Normal passes, handover markers and a uniform reference in all five cities over 100 minutes.'},
  {id:'beams', name:'Beam count', concept:'Conditional probability', question:'How many beams meet both targets?',
    formula:'P̂(pass | b) = passed at b / total at b',
    intro:'Uptime ≥ 90% · Longest outage ≤ 10 s',
    note:'100 min · 100 users per trial',
    alt:'Probability of meeting both service targets for one through five beams per satellite.'}
];
export const fields = {
  fleet:['Fleet visibility','For the least-covered user, n0, n1 and n2 count seconds with 0, 1 or 2 visible satellites.'],
  continuity:['User sessions','15 satellites · Fixed phases. For 3–5 orbits, nodes are evenly spaced across the original span. Splits are 5+5+5, 4+4+4+3 and 3+3+3+3+3.'],
  visibility:['Visibility by user','Fixed order, 6,000 seconds per user. 00 = neither orbit, 01 = B only, 10 = A only, 11 = both.'],
  split_trials:['Split trials','100 users per trial. City columns count uninterrupted sessions. Each assignment has 100 trials.'],
  nodes:['Orbit visibility','Each bit identifies a visible satellite at one node angle. Angles span the original two orbits. The last column counts user-seconds.'],
  layouts:['All assignments','Layout ID selects orbit A. Exclude empty orbits. Joint counts are stored for eligible assignments.'],
  members:['Satellite assignments','Bit values identify each satellite in the assignment ID. The selected layout uses ID 255.'],
  handovers:['Handover events','Times are seconds from the start. The trigger is μ + σ. Takeover is the next eligible decision time.'],
  passes:['Pass parameters','The weight is the share of all eligible user observations in the city. A pass can start before the 100-minute window.'],
  beams:['Beam trials','Each row covers 100 users. The maximum gap and minimum connected time are measured in seconds.']
};
// Plot and Data always describe the reference run, independent of edits.
export function result(id,files,model=experiment(id,files)){
  const run=model.calculate(model.defaults);
  if(id==='fleet')return {value:run.chart.n+' satellites',lines:run.lines};
  if(id==='continuity'||id==='beams'){
    const orbit=id==='continuity';
    return {value:orbit?run.chart.stats.reduce((a,b)=>a.p>=b.p?a:b).label:run.first+' beams',
      lines:run.chart.stats.map(r=>[r.label,percent(r.p,orbit?2:0)])};
  }
  if(id==='orbits')return {value:run.value+' satellites',lines:[
    ['Two-orbit assignments',run.tested.toLocaleString('en-US')],
    ['Met both targets',run.passing.toLocaleString('en-US')],
    ['Splits compared',String(run.chart.evaluated)],run.lines[1]]};
  const event=run.recorded;
  return {value:model.events.length+' handovers',event,lines:[
    [event.city,event.outgoing+' → '+event.incoming],
    ['Trigger',run.trigger.toFixed(2)+' s'],['Takeover',run.second+' s']]};
}
