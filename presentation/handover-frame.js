// Equal-height Gaussian profiles are a teaching model, not measured SNR.
export const signalLevel=(t,mu,sigma,A=1)=>A*Math.exp(-.5*((t-mu)/sigma)**2);

// Between two peaks, their equal-height profiles cross when their standardized
// distances agree. The two unchanged passes are available in the recorded view.
export function passPair(chart,recorded=false){
  const {mean,sd,trigger,incoming}=chart;
  const nextMean=recorded?Number(incoming.mu_s):trigger+sd;
  const nextSD=recorded?Number(incoming.sigma_s):sd;
  const crossing=recorded?mean+(nextMean-mean)*sd/(sd+nextSD):trigger;
  return {centers:[mean,nextMean],widths:[sd,nextSD],crossing};
}

// The illustration varies spacing in units of one common sigma. A link is
// usable if ONE pass clears the example threshold. The sum is descriptive.
export const passNames=['Nasr','Badr','Jawza','Saraj','Shira'];
export const exampleThreshold=.5;
export function overlapModel(spacing){
  const count=passNames.length;
  const centers=passNames.map((_,i)=>i*spacing);
  const last=centers.at(-1);
  const halfWindow=Math.sqrt(-2*Math.log(exampleThreshold));
  const halfSegment=Math.min(spacing/2,halfWindow);
  const service=centers.map((t,i)=>({
    index:i, start:Math.max(0,t-halfSegment),end:Math.min(last,t+halfSegment)
  }));
  const at=t=>{
    const levels=centers.map(center=>signalLevel(t,center,1));
    const picked=Math.min(count-1,Math.max(0,Math.round(t/spacing)));
    const serving=levels[picked]>=exampleThreshold?picked:-1;
    return {levels,serving,sum:levels.reduce((a,b)=>a+b,0)};
  };
  // Compare the sum to a flat line with the same area in the central
  // interval. Edge passes outside the five plotted passes are not invented.
  const start=.5*spacing,end=last-start, samples=300;
  let reference=0;
  for(let i=0;i<samples;i++)reference+=at(start+(i+.5)*(end-start)/samples).sum/samples;
  const gaps=spacing>2*halfWindow?count-1:0;
  const crossLevel=signalLevel(spacing/2,0,1);
  // Retain exact peaks, intersections and threshold boundaries when drawing.
  const times=new Set([...Array.from({length:401},(_,i)=>i*last/400),
    ...centers,...centers.slice(1).map(t=>t-spacing/2),
    ...service.flatMap(r=>[r.start,r.end]),start,end]);
  const profiles=[...times].sort((a,b)=>a-b).map(time=>({time,...at(time)}));
  return {spacing,centers,last,service,gaps,at,reference,start,end,crossLevel,profiles};
}

// The presenter controls when the recorded handover is shown. Playback speed
// affects only the illustration, never the two times recorded by the simulator.
export function handoverFrame(chart, mode = 'trigger', elapsed = 0, reduced = false) {
  const {mean, trigger, second} = chart;
  const switching = mode === 'switch';
  const duration = switching ? .68 : mode === 'replay' ? 2.1 : 0;
  const progress = reduced || !duration ? 1 : Math.max(0, Math.min(1, elapsed / duration));
  const from = switching ? trigger : mean;
  const to = switching ? second : trigger;
  const u = progress * progress * (3 - 2 * progress);
  // Snap to the unrounded endpoint, including after a resize or a long pause.
  const time = progress === 1 ? to : from + (to - from) * u;
  return {time, moving: progress < 1, switched: switching && progress === 1};
}
