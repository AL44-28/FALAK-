import {experiment,percent} from './experiments.js?v=site-review-1';
export {records} from './experiments.js?v=site-review-1';

export const steps = [
  {id:'fleet', name:'Fleet size', concept:'Discrete PMF & Complement Rule', question:'How many satellites do we need?',
    definition:'Xₙ = number of visible satellites per user',
    domain:'n = number of satellites tested   ·   Xₙ ∈ {0, 1, …, n}',
    formula:'P(Xₙ ≥ 1) = 1 − P(Xₙ = 0) = 1 − N₀/N',
    intro:'Each point shows the lowest user visibility for the best fixed set of n satellites. Choose the smallest set with no gaps.',
    note:'15 candidates · Elevation ≥ 10° · N = 6,000 seconds per user. N₀ counts seconds with no satellite in view.',
    alt:'Lowest visibility in 100 minutes. The first fleet to reach 90% has 12 satellites. At 15, no gaps were observed.'},
  {id:'continuity', name:'Orbit count', concept:'Bernoulli PMF', question:'Which layout avoids interruptions?',
    formula:'P(X = 1) = uninterrupted / total',
    intro:'X = 1 if a user has no outages for 100 minutes. Otherwise X = 0.',
    note:'15 satellites · 100 users × 100 trials',
    alt:'No outages over 100 minutes by layout, from one to five orbits. Two orbits had the highest observed rate.'},
  {id:'orbits', name:'Orbit allocation', concept:'Combinations & Joint PMF', question:'How should we split the fleet?',
    formula:'C(n, k) = n! / [k!(n − k)!]',
    intro:'Orbit A gets k satellites and B gets 15 − k. There are C(15, k) ways to choose the satellites for A.',
    note:'Keep both orbits in use. Test each assignment against both service targets.',
    alt:'Outage-free session rates by split, with 15 satellites fixed.'},
  {id:'handovers', name:'Handovers', concept:'Time-varying Normal model', question:'When should service switch?',
    formula:'Trigger = μ + σ',
    intro:'Start checking at μ + σ. Switch at the first eligible check.',
    note:'100 min · 1 s checks · Triangles mark triggers. Dots mark takeovers.',
    alt:'Weighted Normal passes, handover markers and a uniform reference in all five cities over 100 minutes.'},
  {id:'beams', name:'Beam count', concept:'Conditional probability', question:'How many beams meet both targets?',
    formula:'P(pass | b) = passed at b / total at b',
    intro:'Uptime ≥ 90% · Longest outage ≤ 10 s',
    note:'100 users × 100 trials · 100 min per session',
    alt:'Probability of meeting both service targets for one through five beams per satellite.'}
];
export const fields = {
  fleet:['Fleet visibility','For the least-covered user, n0, n1 and n2 count seconds with 0, 1 or 2 visible satellites.'],
  continuity:['User sessions','15 satellites · Fixed phases. For 3–5 orbits, nodes are evenly spaced across the original span. Splits are 5+5+5, 4+4+4+3 and 3+3+3+3+3.'],
  split_trials:['Split trials','100 users per trial. City columns count uninterrupted sessions. Each assignment has 100 trials.'],
  nodes:['Orbit visibility','Each bit identifies a visible satellite at one node angle. Angles span the original two orbits. The last column counts user-seconds.'],
  layouts:['All assignments','Each ID assigns k satellites to A and 15 − k to B. Excluding the two empty-orbit cases gives 2¹⁵ − 2 assignments.'],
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
    ['Trigger',run.trigger.toFixed(3)+' s'],['Takeover',run.second+' s']]};
}
