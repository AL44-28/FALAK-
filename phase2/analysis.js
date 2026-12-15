// Empirical statistics use the shared replay. The theoretical models below
// never mutate the simulation or treat visitors' experiments as observations.
const sum=xs=>xs.reduce((s,x)=>s+x,0);
const avg=xs=>sum(xs)/xs.length;
const indices=n=>Array.from({length:n},(_,i)=>i);
const pair=(a,b)=>a.map((v,i)=>[v,b[i]]);

export function poisson(k,lambda){
  let p=Math.exp(-lambda);
  for(let j=1;j<=k;j++)p*=lambda/j;
  return p;
}
export function weibull(x,{shape:k,scale:l}){
  const power=(x/l)**k;
  return {pdf:k/l*(x/l)**(k-1)*Math.exp(-power),cdf:-Math.expm1(-power)};
}

function summarize(row,replay,cities){
  const {duration_s:T,users:N}=replay;
  const {delivered,counts,intervals,minuteTotals,squares,products,downlink,weibull:fit}=row;
  const outageCount=sum(counts.map((n,k)=>n*k));
  if(sum(counts)!==N||intervals.length!==outageCount-(N-counts[0])||
    delivered.length!==3||delivered.some(n=>n<=0||n>N*T)||delivered[2]>Math.min(...delivered)||
    minuteTotals.length!==T/60||squares.length!==T/600||products.length!==301||!products[0]||
    minuteTotals.some(v=>v<0||v>N*60)||cities.some(c=>!(downlink[c].n>0))||
    !(fit.shape>1&&fit.scale>0))throw Error('Invalid Phase II observations.');
  const success=delivered.map(n=>n/(T*N));
  const online=sum(minuteTotals);
  const windows=squares.map((q,i)=>{
    const mean=sum(minuteTotals.slice(i*10,i*10+10))/600;
    return {mean,sd:Math.sqrt(Math.max(0,q/600-mean*mean))};
  });
  const snr=cities.map(name=>downlink[name]);
  return {
    ...row,success,attempts:success.map(p=>1/p),
    outageCount,lambda:outageCount/N,pmf:counts.map(n=>n/N),
    // With no repeated event for a user, only an exposure-based model is possible.
    interval:intervals.length?avg(intervals):N*T/outageCount,
    windows,acf:products.map((s,lag)=>(s/(T-lag))/(products[0]/T)),
    availability:online/(N*T),up:online/N,down:(N*T-online)/N,
    backlog:minuteTotals.map(n=>N-n/60),unserved:(N*T-online)/T,
    snrMean:sum(snr.map(v=>v.n*v.mean))/sum(snr.map(v=>v.n))
  };
}

export function analyze(replay,report){
  const ids=['design','epoch','duration_s','step_s','packet_seed','users'];
  if(ids.some(k=>replay[k]!==report[k])||replay.duration_s!==6000||replay.users!==100||replay.step_s!==1||replay.window_s!==10)
    throw Error('Phase II and reference replay differ.');
  const cities=Object.keys(report.regions).sort((a,b)=>report.regions[a].users-report.regions[b].users);
  const loads=cities.map(name=>report.regions[name].users); // 1 request per user per second
  if(cities.length!==5||sum(loads)!==replay.users)throw Error('Phase II city populations differ.');
  const models=[replay.original,replay.enhancement].map(row=>summarize(row,replay,cities));
  const [a,b]=models;
  const samples=replay.users*replay.duration_s;
  const observed=a.intervals;
  const low=Math.min(...observed),high=Math.max(...observed),bin=(high-low)/30;
  const density=indices(30).map(i=>[low+i*bin,0]);
  for(const s of observed)density[Math.min(29,Math.floor((s-low)/bin))][1]+=1/(bin*observed.length);
  // TE311 queue assumptions: one server per satellite, 5 requests/s per beam.
  const capacity=[10*5,15*25];
  const traffic=rate=>capacity.map(service=>rate/service);
  const cityBacklog=loads.map(rate=>models.map(m=>rate*m.unserved/replay.users));
  const points=(n,at)=>indices(n).map(i=>models.map(m=>at(m,i)));
  return {
    a,b,samples,cities,loads,capacity,traffic,cityBacklog,
    rates:pair(a.success,b.success).map(row=>row.map(x=>x*100)),attempts:pair(a.attempts,b.attempts),
    empirical:points(23,(m,k)=>m.pmf[k]||0),poisson:points(23,(m,k)=>poisson(k,m.lambda)),
    bin,density,exponential:points(321,(m,i)=>Math.exp(-i*10/m.interval)/m.interval),
    means:points(10,(m,i)=>m.windows[i].mean),deviations:points(10,(m,i)=>m.windows[i].sd),
    acf:pair(a.acf,b.acf),uptime:models.map(m=>m.availability*100),backlog:pair(a.backlog,b.backlog),
    snr:cities.map(c=>models.map(m=>m.downlink[c].mean)),
    fading:points(601,(m,i)=>weibull(i/10,m.weibull).pdf),
    below:db=>models.map(m=>100*weibull(10**(db/10),m.weibull).cdf)
  };
}
