import {experiment,percent} from './experiments.js?v=inputs-1';
export {records} from './experiments.js?v=inputs-1';

export const steps = [
  {id:'fleet', name:'Fleet size', concept:'Discrete RV · PMF & CDF', question:'How many satellites do we need?',
    formula:'P̂(Xₙ ≥ 1) = 1 − F̂(0)',
    intro:'Best fixed subset for each n · Lowest visibility across 100 users.',
    note:'100 min · 1 s samples · Elevation ≥ 10°',
    alt:'Lowest visibility in 100 minutes. The first fleet to reach 90% has 12 satellites. At 15, no gaps were observed.'},
  {id:'continuity', name:'Orbit count', concept:'Bernoulli PMF', question:'Which layout avoids interruptions?',
    formula:'P̂(X = 1) = uninterrupted / total',
    intro:'X = 1 when a session has no outages.',
    note:'100 min · 100 users per trial',
    alt:'Bernoulli outcomes for orbit A only, orbit B only and the tested two-orbit layout.'},
  {id:'orbits', name:'Orbit split', concept:'Joint PMF', question:'Which satellites go in each orbit?',
    formula:'Score = min P̂(A = 1, B = 1) across cities',
    intro:'Maximize visibility of both orbits in the weakest city.',
    note:'The study plot shows either orbit in view, 1 − P̂(0,0).',
    alt:'3D chart of the lowest probability of seeing either orbit at each step from 1 + 1 through 8 + 7.'},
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
  continuity:['User sessions','A and B use one orbit each. A+B is the tested two-orbit layout. Counts are per trial.'],
  visibility:['Visibility by user','Each row covers 6,000 one-second checks. 00 = neither orbit, 01 = B only, 10 = A only, 11 = both.'],
  layouts:['All assignments','The row ID selects orbit A. Joint counts are available for qualifying layouts only.'],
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
    return {value:orbit?'Two orbits':run.first+' beams',
      lines:run.chart.stats.map(r=>[r.label,percent(r.p,orbit?2:0)])};
  }
  if(id==='orbits')return {value:run.value+' satellites',lines:[
    ['Assignments tested',run.tested.toLocaleString('en-US')],
    ['Met both targets',run.passing.toLocaleString('en-US')],run.lines[1]]};
  const event=run.recorded;
  return {value:model.events.length+' handovers',event,lines:[
    [event.city,event.outgoing+' → '+event.incoming],
    ['Trigger',run.trigger.toFixed(2)+' s'],['Takeover',run.second+' s']]};
}
