export const steps = [
  {id:'fleet', name:'Fleet size', concept:'Binomial distribution', question:'How many satellites do we need?',
    formula:'P(Xₙ ≥ 1) = 1 − (1 − p)ⁿ',
    intro:'Assume each satellite is visible independently with probability 0.15. Find the smallest fleet that reaches 90% visibility.',
    note:'This planning estimate measures visibility. Two-way service is tested separately.',
    alt:'Probability of at least one visible satellite, for fleets of zero to 22 satellites.'},
  {id:'continuity', name:'Orbit count', concept:'Bernoulli PMF', question:'Which layout avoids interruptions?',
    formula:'P̂(X = 1) = uninterrupted sessions / all sessions',
    intro:'Use 15 satellites and five beams per satellite. Score each 100-minute user session as 1 if service never drops, or 0 if it does.',
    note:'Each layout has 100 users × 100 trials. The two-orbit result applies to the specific layout tested. Step 03 shows how it was selected.',
    alt:'Bernoulli outcomes for orbit A only, orbit B only and the tested two-orbit layout.'},
  {id:'orbits', name:'Orbit split', concept:'Joint PMF', question:'Which satellites go in each orbit?',
    formula:'Score = min across cities of P̂(A = 1, B = 1)',
    intro:'Test every assignment to A and B. Require ≥90% uptime and a longest outage ≤10 s per user in the reference run. Rank the qualifying layouts by their weakest city.',
    note:'The bars track visibility as satellites are added. Each bar shows the lowest user probability of seeing at least one orbit, 1 − P̂(0,0).',
    alt:'3D chart of the lowest probability of seeing either orbit at each step from 1 + 1 through 8 + 7.'},
  {id:'handovers', name:'Handovers', concept:'Time-varying Normal model', question:'When should service switch?',
    formula:'Trigger = μ + σ',
    intro:'Fit a Normal curve to each pass. One standard deviation after the outgoing peak, check every second for an eligible successor.',
    note:'The dashed line is a uniform reference of 0.01 per minute. The curves show when two-way radio opportunities occur.',
    alt:'Weighted Normal passes, handover markers and a uniform reference in all five cities over 100 minutes.'},
  {id:'beams', name:'Beam count', concept:'Conditional probability', question:'How many beams meet both targets?',
    formula:'P̂(pass | b) = passing sessions at b / sessions at b',
    intro:'Test one to five simultaneous beams per satellite. A user passes with at least 90% connected time and no outage longer than 10 seconds.',
    note:'Each beam count uses 10,000 user sessions. Passing allows short outages. Step 02 counts only uninterrupted sessions.',
    alt:'Probability of meeting both service targets for one through five beams per satellite.'}
];
export const fields = {
  fleet:['Fleet model','Each row uses the same assumed visibility probability p.'],
  continuity:['User sessions','A and B use one orbit each. A+B is the tested two-orbit layout. Counts are per trial.'],
  visibility:['Visibility by user','Each row covers 6,000 one-second checks. 00 = neither orbit, 01 = B only, 10 = A only, 11 = both.'],
  layouts:['All assignments','Each zero-based row ID is an assignment. A set bit places the satellite in A. Both-orbit counts are recorded only for layouts meeting both targets in the reference run.'],
  members:['Satellite assignments','Bit values identify each satellite in the assignment ID. The selected layout uses ID 255.'],
  handovers:['Handover events','Times are seconds from the start. The trigger is μ + σ. Takeover is the next eligible decision time.'],
  passes:['Pass parameters','The weight is the share of all eligible user observations in the city. A pass can start before the 100-minute window.'],
  beams:['Beam trials','Each row covers 100 users. The maximum gap and minimum connected time are measured in seconds.']
};
// These exported files contain only identifiers, city names and numbers, with no quoted fields.
export function records(csv) {
  const [header,...lines] = csv.trimEnd().split(/\r?\n/);
  const keys=header.split(',');
  return lines.map(line=>{
    const fields=line.split(',');
    if(fields.length!==keys.length)throw Error('Unexpected study data format.');
    return Object.fromEntries(keys.map((k,i)=>[k,fields[i]]));
  });
}
const percent=(v,d=2)=>(100*v).toFixed(d)+'%';
const fmt=n=>n.toLocaleString('en-US');
const sum=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]),0);
export function result(id,files) {
  if(id==='fleet') {
    const rows=records(files.fleet),i=rows.findIndex(r=>+r.P_at_least_one_visible>=+r.target);
    return {value:rows[i].n+' satellites',lines:rows.slice(i-1,i+1).map(r=>[r.n+' satellites',percent(r.P_at_least_one_visible)])};
  }
  if(id==='continuity'||id==='beams'){
    const rows=records(files[id]),orbit=id==='continuity';
    const groups=orbit?['A','B','A+B']:['1','2','3','4','5'];
    const fractions=groups.map(k=>{
      const subset=rows.filter(r=>r[orbit?'layout':'beams']===k);
      return sum(subset,orbit?'uninterrupted':'passed')/sum(subset,'users');
    });
    return orbit?{value:'Two orbits',lines:fractions.map((p,i)=>[['Orbit A only','Orbit B only','Two orbits'][i],percent(p)])}
      :{value:groups[fractions.indexOf(1)]+' beams',lines:fractions.map((p,i)=>[groups[i]+(i?' beams':' beam'),percent(p,0)])};
  }
  if(id==='orbits'){
    const cities=['Riyadh','Jeddah','Madinah','Dammam','Abha'],sizes=[30,25,15,20,10];
    const layouts=files.layouts.trimEnd().split('\n').slice(1);
    let passing=0,score=-1,mask,weakest;
    layouts.forEach((line,i)=>{
      const [time,gap,...both]=line.split(',');
      if(+time<5400||+gap>10)return;
      passing++;
      const joint=both.map((n,j)=>+n/(6000*sizes[j]));
      const minimum=Math.min(...joint);
      if(minimum>score){score=minimum;mask=i;weakest=cities[joint.indexOf(minimum)]}
    });
    const members=records(files.members);
    const a=members.filter(r=>mask & Number(r.bit)).length;
    return {value:a+' + '+(members.length-a)+' satellites',lines:[
      ['Assignments tested',fmt(layouts.length)],['Met both targets',fmt(passing)],['Both visible · '+weakest,percent(score)]]};
  }
  if(id!=='handovers')throw Error('Unknown step.');
  const events=records(files.handovers);
  const event=events.find(e=>e.city==='Riyadh'&&e.outgoing==='Barq');
  return {value:events.length+' handovers',event,lines:[
    [event.city,event.outgoing+' → '+event.incoming],
    ['Trigger',Number(event.trigger_s).toFixed(2)+' s'],['Takeover',event.takeover_s+' s']]};
}
