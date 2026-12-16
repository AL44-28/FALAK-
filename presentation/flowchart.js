// Each step uses the same TE311 text in the animated view, overview and zoom.
// Line breaks and layout change with the available space.
import {steps as studySteps} from '../phase1/study.js?v=orbit-3d-1';
export const fleetStep=studySteps.find(step=>step.id==='fleet');
export const allocationStep=studySteps.find(step=>step.id==='orbits');
const steps=[
  {
    title:'01   Fleet size · '+fleetStep.concept, link:'Fleet size',
    setup:['Define the Discrete Random Variable',fleetStep.definition,fleetStep.domain],
    test:'Test all fixed subsets of size n.',
    formula:fleetStep.formula,
    check:['Zero gaps for','every user?'], retry:'n += 1',
    plot:'Visibility by fleet size'
  },{
    title:'02   Orbit count · Bernoulli PMF', link:'Orbit count',
    session:'One session tracks one user for 100 minutes',
    outcome:'X = 1 for no outages   ·   X = 0 for any outage',
    layouts:'Fixed fleet size   ·   6 orbit layouts',
    sample:'100 users × 100 trials = 10,000 sessions per layout',
    formula:'P(X = 1) = outage-free sessions / 10,000',
    plot:'Choose the layout with the highest P(X = 1)'
  },{
    title:'03   Orbit allocation · '+allocationStep.concept, link:'Service by orbit allocation',
    split:'Split · How many satellites per orbit?',
    counts:'A gets k of n satellites   ·   B gets n − k   ·   1 ≤ k < n',
    assignment:'Assignment · Which k satellites go in A?',
    choices:'Try all C(n, k) groups. Put the rest in B.',
    order:'Count each group once, regardless of order.',
    check:['Every user ≥ 90% online','and all gaps ≤ 10 s?'], skip:['Try the','next group'],
    overlap:'Measure overlap in each region',
    visible:'A = 1 if a user sees a satellite in A. Likewise for B.',
    joint:'P(A = 1, B = 1) = checks with both visible / all checks',
    best:'Keep one assignment per split',
    score:'Score = lowest regional overlap.',
    keep:'Keep the highest-scoring group.',
    plot:'Compare splits by outage-free session rate'
  },{
    title:'04   Gaussian signal model', link:'Handovers',
    signal:'S(t) = modeled signal level',
    axes:'t = simulation time (s)   ·   A = peak level (1)',
    curve:'S(t) = A exp[−(t − μ)² / (2σ²)]',
    timing:'Timing from link opportunities',
    mean:'μ = mean time (s) · the curve peaks here',
    spread:'σ = standard deviation of these times (s)',
    trigger:'Start looking for a new satellite at μ + σ',
    check:['t ≥ μ + σ','or link lost?'], keep:['Keep the current','satellite'],
    next:['Is a new','satellite ready?'], current:['Can we keep','the current link?'],
    choose:['Choose and switch','Prefer one before its μ + σ.','If tied, pick the one that','can serve more users.'],
    fallback:['Check all satellites.','If none can connect,','record a gap.'],
    done:['Is the 100-minute','session over?'],
    plot:'Handover timing', action:'View replay'
  },{
    title:'05   Conditional probability · Beam count', link:'Beam count',
    test:'Start with one beam per satellite.',
    sessions:['100 users × 100 trials = 10,000 sessions','Reset time and outage counters for each session.'],
    assign:['Assign one beam per region when available','Each second, prioritize regions waiting longest.'],
    valid:['Link valid now and a two-way','exchange in the last 10 s?'],
    online:['online_s += 1','gap_s = 0'], offline:['gap_s += 1','Update the longest gap.'],
    logged:['6,000 s logged','for each session?'],
    count:['Count sessions that meet both targets','online_s >= 5400 and max_gap_s <= 10','pass_rate = passed / 10000'],
    done:['All 10,000','passed?'], again:['Add 1','beam'],
    plot:'Session pass rate by beam count', end:'End of Phase I'
  }
];
const context=[
  '100 users     5 regions     100 minutes per trial',
  'Goal for every user     ≥90% online     No outage longer than 10 s',
  'Fleet visibility test · 100 minutes     |     Service tests · 100 trials of 6,000 seconds with different packet outcomes'
];
const targets=['6-0','6-1','6-2','7-0','7-1'];
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ink={white:'#f2f8ff',pale:'#c6d8e9',line:'#a2bad6',mint:'#83edbf',ice:'#a6d3ff',ochre:'#edbd85'};
const markers=prefix=>'<defs>'+['line','mint','ochre'].map(key=>
  `<marker id="${prefix}-${key}" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto"><path d="M1 1L11 6 1 11Z" fill="${ink[key]}"/></marker>`
).join('')+'</defs>';
const row=(value,size,color='white',bold=false,face='Body')=>({value,size,color,bold,face});
const heading=(title,size=24)=>row(title,size,'white',true,'Space');
const code=(text,size=21)=>row(text,size,'ice');
const answer=(text,size=22)=>row(text,size,'mint',true,'Space');
const question=(labels,size)=>labels.map(text=>row(text,size,'white',true));
const retry=(labels,size=19)=>labels.map(text=>row(text,size,'ochre',true));
function textAt(x,y,{value,size,color,bold,face}){
  return `<text x="${x}" y="${y}" fill="${ink[color]}" font-size="${size}" font-family="${face},Body,Arial,sans-serif" font-weight="${bold?700:400}" text-anchor="middle" dominant-baseline="central">${escape(value)}</text>`;
}
const centered=(x,y,rows,gap)=>rows.map((r,i)=>textAt(x,y+(i-(rows.length-1)/2)*gap,r)).join('');
function figure(i,width,height,compact,draw){
  const step=steps[i],tag='0'+(i+1),prefix=compact?'focus':'ID';
  const parts=[];
  function node(contents,delay,cls=''){
    parts.push(`<g class="fc-draw node ${cls}" style="--delay:${delay}ms">${contents}</g>`);
  }
  function box(x,y,w,h,rows,delay=20,gap=26,style='process-node'){
    const rx=style==='start-node'?h/2:compact?5:9;
    node(`<rect class="${style}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`+
      centered(x+w/2,y+h/2,rows,gap),delay,'box');
  }
  function diamond(x,y,w,h,labels,delay,size=21){
    const d=`M${x} ${y-h/2}L${x+w/2} ${y} ${x} ${y+h/2} ${x-w/2} ${y}Z`;
    node(`<path class="diamond" d="${d}"/>`+centered(x,y,question(labels,size),size+5),delay,'decision');
  }
  function wire(d,delay,color='line',arrow=true){
    const end=arrow?` marker-end="url(#${prefix}-${color})"`:'';
    parts.push(`<path class="wire" style="--delay:${delay}ms" pathLength="1" d="${d}" fill="none" stroke="${ink[color]}"${end}/>`);
  }
  function branch(d,x,y,yes,delay){
    const color=yes?'mint':'ochre';
    wire(d,delay,color);
    node(textAt(x,y,row(yes?'Yes':'No',compact?17:19,color,true)),delay+24,'branch');
  }
  const action=step.action??'View plot';
  function finish(x,y,delay=840,inline=false){
    if(inline){
      node(textAt(x-260,y,answer(action,27))+
        `<path class="go-glyph" transform="translate(${x-175} ${y})" d="M-10 0H10M2 -8L10 0L2 8" fill="none" stroke="${ink.mint}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`+
        textAt(x+107,y,row(step.plot,22,'pale')),delay,'finish');
      return;
    }
    const dx=step.action?109:86;
    node(textAt(x-14,y,answer(action,36))+
      `<path class="go-glyph" transform="translate(${x+dx} ${y})" d="M-12 0H12M3 -9L12 0L3 9" fill="none" stroke="${ink.mint}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`+
      textAt(x,y+40,row(step.plot,23,'pale')),delay,'finish');
  }
  function plotLink(y,width=560){
    box(10,y,width,43,[answer(action+'   ·   '+step.plot,19.5)],820,23,'outcome');
  }
  draw({box,diamond,wire,branch,finish,plotLink},step);
  const plot=`<g class="way" role="link" tabindex="0" data-focus-step="${i}" data-plot="${tag}" data-route="${targets[i]}" aria-label="Open ${tag} · ${step.link}"><title>Open ${tag} · ${step.link}</title><rect class="hit" x="1" y="1" width="${width-2}" height="${height-2}" fill="transparent"/>${parts.join('')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${escape(step.title)}" viewBox="0 0 ${width} ${height}" class="${compact?'focus-plot':'open-diagram'}">${markers(prefix)}${plot}</svg>`;
}

// The illustrative curve and the timing rule are separate steps in every view.
function passModel(s,compact){
  return [heading(s.title,23),row(s.signal,21,'pale'),row(s.axes,compact?21:19,'pale'),code(s.curve,22)];
}
function passTiming(s,compact){
  return [heading(s.timing,22),row(s.mean,compact?21:20,'pale'),row(s.spread,compact?21:20,'pale'),
    answer(s.trigger,compact?21:20.5)];
}
function selectSatellite(s,compact){
  return [code(s.choose[0],compact?20:19),...s.choose.slice(1).map((t,i)=>
    row(t,compact?18.5:17.5,compact&&i===2?'mint':'white',compact&&i===2))];
}

// Wide, animated chapters retain the same decisions and branches as the overview.
export const diagrams=[
  figure(0,760,580,false,({box,diamond,wire,branch,finish},s)=>{
    box(180,4,200,45,[row('Start   ·   n = 1',22,'pale',true)],20,24,'start-node');
    wire('M280 49V68',70);
    box(16,71,528,108,[heading(s.setup[0],23),code(s.setup[1],22),row(s.setup[2],20,'pale')],120,30);
    wire('M280 179V199',165);
    box(16,202,528,110,[heading(s.title,21),row(s.test,21,'pale'),code(s.formula,24)],215,32);
    wire('M280 312V337',260);
    diamond(280,398,372,116,s.check,315,22);
    branch('M466 398H551',507,381,false,405);
    box(554,367,180,62,retry([s.retry],25),470,24,'again');
    wire('M644 367V272Q644 257 629 257H548',535,'ochre');
    branch('M280 456V486',311,470,true,670);
    finish(280,514,765);
  }),
  figure(1,760,580,false,({box,wire,finish},s)=>{
    box(61,57,638,118,[heading(s.title,26),row(s.session,23,'pale'),code(s.outcome,24)],40,33);
    wire('M380 175V235',175);
    box(88,238,584,111,[heading(s.layouts,23),row(s.sample,22,'pale'),code(s.formula,24)],295,31);
    wire('M380 349V423',465,'mint');
    finish(380,467,625);
  }),
  figure(2,1000,650,false,({box,diamond,wire,branch,finish},s)=>{
    box(13,5,765,94,[row(s.title,19,'mint',true,'Space'),heading(s.split,26),code(s.counts,23)],10,28);
    wire('M395 99V119',85);
    box(13,122,765,99,[heading(s.assignment,25),code(s.choices,23),row(s.order,21,'pale')],150,28);
    wire('M395 221V241',232);
    diamond(395,298,508,110,s.check,294,21);
    branch('M649 298H795',721,279,false,354);
    box(798,262,187,72,retry(s.skip,21),395,25,'again');
    wire('M891 262V187Q891 171 875 171H782',445,'ochre');
    branch('M395 353V382',430,367,true,502);
    box(13,385,765,94,[heading(s.overlap,25),row(s.visible,21,'pale'),code(s.joint,23)],560,27);
    wire('M395 479V498',652);
    box(13,501,765,87,[heading(s.best,24),code(s.score,22),row(s.keep,21)],714,25);
    wire('M395 588V603',785,'mint');
    finish(395,624,840,true);
  }),
  figure(3,1000,650,false,({box,diamond,wire,branch,finish},s)=>{
    box(10,6,475,128,passModel(s,false),20,27);
    wire('M247.5 134V155',69);
    box(10,158,475,128,passTiming(s,false),112,27);
    wire('M485 222H496Q504 222 504 214V110Q504 102 512 102H522',158);
    diamond(653,102,256,135,s.check,203,20);
    branch('M781 102H817',799,84,false,251);
    box(820,64,167,76,question(s.keep,18),302,23);
    branch('M653 170V225',679,198,true,256);
    diamond(653,290,256,124,s.next,270,19);
    branch('M781 290H813',797,273,false,333);
    diamond(903,290,174,132,s.current,380,16);
    branch('M903 224V143',930,184,true,434);
    branch('M653 352V418',679,386,true,449);
    branch('M903 356V418',928,389,false,480);
    box(526,421,236,101,selectSatellite(s,false),525,21);
    box(784,421,208,101,s.fallback.map(t=>row(t,18)),543,25);
    wire('M644 522V568H504V430H395',604);
    wire('M887 522V568H644',604,'line',false);
    wire('M987 93H999V568H887',608,'line',false);
    diamond(249,430,286,139,s.done,657,18.5);
    branch('M106 430H35V338Q35 324 50 324H165',65,408,false,732);
    box(169,304,157,40,retry(['Next second'],18),754,22,'again');
    wire('M326 324H502Q514 324 514 312V147Q514 135 526 135H584',783,'ochre');
    branch('M249 500V544',281,523,true,820);
    finish(249,578,914);
  }),
  figure(4,1000,650,false,({box,diamond,wire,branch,finish},s)=>{
    box(12,9,470,82,[heading(s.title,21),row(s.test,19,'pale')],22,30);
    wire('M247 91V117',66);
    box(12,120,470,75,[heading(s.sessions[0],20),row(s.sessions[1],18,'pale')],116,28);
    wire('M247 195V221',157);
    box(12,224,470,77,[heading(s.assign[0],20),row(s.assign[1],19,'pale')],193,29);
    wire('M247 301V328',244);
    diamond(247,405,460,148,s.valid,285,17.5);
    branch('M137 444V512',110,481,true,350);
    branch('M357 444V512',383,481,false,350);
    box(12,515,223,78,s.online.map(t=>code(t,20)),394,25);
    box(258,515,224,78,[code(s.offline[0],20),row(s.offline[1],18)],394,25);
    wire('M122 593V620H505V111H547',462);
    wire('M369 593V620',462,'line',false);
    diamond(699,111,298,135,s.logged,510,19);
    branch('M848 111H880',865,93,false,564);
    box(883,77,103,68,retry(['Next','second'],17),609,22,'again');
    wire('M935 77V15H519V263H486',616,'ochre');
    branch('M699 179V213',729,196,true,575);
    box(538,216,443,112,[heading(s.count[0],20),code(s.count[1],19),code(s.count[2],19)],631,29);
    wire('M699 328V355',659);
    diamond(699,416,298,116,s.done,704,20);
    branch('M848 416H883',865,398,false,751);
    box(886,384,93,64,retry(s.again,17),792,21,'again');
    wire('M979 416H995V1H513V157H486',800,'ochre');
    branch('M699 474V500',731,489,true,841);
    finish(699,526,911);
    wire('M699 585V599',951,'mint');
    box(568,602,262,46,[answer(s.end,20)],1010,22,'start-node');
  })
];
// Tall chapters are used in the three-column overview, the zoom panel and on phones.
export const areaSvgs=[
  figure(0,590,306,true,({box,diamond,wire,branch,plotLink},s)=>{
    box(10,10,96,62,[answer('Start',19),row('n = 1',18,'mint')],0,22,'start-node');
    wire('M106 41H127',0);
    box(130,4,440,74,[heading(s.setup[0],19),code(s.setup[1],18),row(s.setup[2],17,'pale')],0,22);
    wire('M290 78V91',0);
    box(10,94,560,74,[heading(s.title,20),row(s.test,18,'pale'),code(s.formula,20)],0,22);
    wire('M190 168V181',0);
    diamond(190,212,349,56,[s.check.join(' ')],0,16);
    branch('M365 212H421',391,199,false,0);
    box(424,191,146,44,retry([s.retry],19),0,21,'again');
    wire('M497 191V171',0,'ochre');
    branch('M190 240V254',222,247,true,0);
    plotLink(257);
  }),
  figure(1,590,178,true,({box,wire,plotLink},s)=>{
    box(10,5,560,103,[heading(s.title+'   ·   '+s.layouts,17),row(s.session,18,'pale'),
      code(s.outcome,18),row(s.sample,18,'pale'),code(s.formula,18)],0,19.5);
    wire('M290 108V127',0,'mint');
    plotLink(130);
  }),
  figure(2,570,684,true,({box,diamond,wire,branch,plotLink},s)=>{
    box(10,4,550,100,[row(s.title,20,'mint',true,'Space'),heading(s.split,24),code(s.counts,21)],10,29);
    wire('M285 104V125',75);
    box(10,128,550,101,[heading(s.assignment,24),code(s.choices,22),row(s.order,22,'pale')],150,29);
    wire('M198 229V250',226);
    diamond(198,306,380,106,s.check,290,19);
    branch('M388 306H423',406,285,false,355);
    box(426,274,134,64,retry(s.skip,20),408,24,'again');
    wire('M493 274V232',446,'ochre');
    branch('M198 359V386',233,372,true,503);
    box(10,389,550,100,[heading(s.overlap,24),row(s.visible,20,'pale'),code(s.joint,20)],562,29);
    wire('M285 489V511',644);
    box(10,514,550,98,[heading(s.best,24),code(s.score,22),row(s.keep,22)],713,28);
    wire('M285 612V633',776,'mint');
    plotLink(636,550);
  }),
  figure(3,590,882,true,({box,diamond,wire,branch,plotLink},s)=>{
    box(10,5,560,113,passModel(s,true),0,25);
    wire('M290 118V137',0);
    box(10,140,560,113,passTiming(s,true),0,25);
    wire('M150 253V275',0);
    diamond(150,331,278,106,s.check,0,19);
    branch('M289 331H367',328,317,false,0);
    box(370,297,200,68,question(s.keep,18),0,21);
    branch('M150 384V416',181,400,true,0);
    diamond(150,471,278,104,s.next,0,18);
    branch('M289 471H353',321,458,false,0);
    diamond(463,471,214,110,s.current,0,17);
    branch('M463 416V368',492,392,true,0);
    branch('M150 523V556',181,539,true,0);
    branch('M463 526V556',490,541,false,0);
    box(10,559,267,92,selectSatellite(s,true),0,20.5);
    box(305,559,265,92,s.fallback.map(t=>row(t,19)),0,24);
    wire('M570 291H584V683H290V699',0);
    wire('M142 651V683H290',0,'line',false);
    wire('M438 651V683',0,'line',false);
    diamond(290,751,322,98,s.done,0,17.5);
    branch('M129 751H96',113,733,false,0);
    wire('M8 751H2V265H146',0,'ochre');
    box(8,725,85,52,retry(['Next','second'],16),0,19,'again');
    branch('M290 800V828',320,814,true,0);
    plotLink(831);
  }),
  figure(4,590,882,true,({box,diamond,wire,branch,plotLink},s)=>{
    box(10,5,560,63,[heading(s.title,21),row(s.test,19)],0,24);
    wire('M290 68V85',0);
    box(28,88,526,63,[heading(s.sessions[0],20),row(s.sessions[1],18.5)],0,24);
    wire('M290 151V168',0);
    box(28,171,526,63,[heading(s.assign[0],20),row(s.assign[1],18.5)],0,24);
    wire('M290 234V251',0);
    diamond(290,310,512,112,s.valid,0,16.5);
    branch('M156 337V387',127,369,true,0);
    branch('M424 337V387',450,369,false,0);
    box(28,390,246,65,s.online.map(t=>code(t,19)),0,24);
    box(306,390,248,65,[code(s.offline[0],19),row(s.offline[1],18)],0,24);
    wire('M151 455V469H290V485',0);
    wire('M430 455V469H290',0,'line',false);
    diamond(290,528,323,80,s.logged,0,17);
    branch('M129 528H107',118,510,false,0);
    wire('M11 528H4V202H25',0,'ochre');
    box(11,503,93,50,retry(['Next','second'],16),0,20,'again');
    branch('M290 568V589',319,580,true,0);
    box(28,592,526,83,[heading(s.count[0],20),code(s.count[1],19),code(s.count[2],19)],0,23);
    wire('M184 675V692',0);
    diamond(184,730,300,70,s.done,0,16.5);
    branch('M334 730H416',375,718,false,0);
    box(419,705,135,50,retry(s.again,17),0,21,'again');
    wire('M554 730H580V120H557',0,'ochre');
    branch('M184 765V782',213,774,true,0);
    plotLink(785);
    wire('M290 828V843',0,'mint');
    box(144,846,292,34,[answer(s.end,18)],0,20,'start-node');
  })
];

// Keep the wide five-step overview compact. The chapter, zoom and phone
// views use the same sentences with more spacing between decisions.
const allocationOverview=figure(2,590,399,true,({box,diamond,wire,branch,plotLink},s)=>{
  box(10,3,560,59,[heading(s.title,17),row(s.split,17,'white',true),code(s.counts,16.5)],0,17.5);
  wire('M290 62V72',0);
  box(10,75,560,59,[heading(s.assignment,17),code(s.choices,16.5),row(s.order,16.5,'pale')],0,17.5);
  wire('M194 134V146',0);
  diamond(194,181,362,64,s.check,0,15);
  branch('M375 181H424',399,167,false,0);
  box(427,158,143,46,retry(s.skip,16),0,19,'again');
  wire('M498 158V137',0,'ochre');
  branch('M194 213V226',224,220,true,0);
  box(10,229,560,56,[heading(s.overlap,17),row(s.visible,16,'pale'),code(s.joint,16)],0,16.5);
  wire('M290 285V296',0);
  box(10,299,560,40,[heading(s.best,17),code(s.score+' '+s.keep,16)],0,17);
  wire('M290 339V349',0,'mint');
  plotLink(352);
});
const body=i=>(i===2?allocationOverview:areaSvgs[i]).split('</defs>')[1].split('</svg>')[0].replaceAll('url(#focus-','url(#fc-');
const phonePart=i=>areaSvgs[i].replaceAll('id="focus-', 'id="mini'+i+'-').replaceAll('url(#focus-', 'url(#mini'+i+'-');
const action=(x,attr,label,glyph)=>`<g role="button" tabindex="0" ${attr}="" aria-label="${label}" transform="translate(${x} 5)">
<rect width="124" height="40" rx="7" fill="#10283c" stroke="#347961"/>
<path d="${glyph}" fill="none" stroke="#91efc9" stroke-linecap="round" stroke-width="2"/>
${textAt(78,20,answer(label,19))}</g>`;
export const fullFlowchart=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" class="flowchart" role="group" aria-label="FALAK enhancement algorithm">
${markers('fc')}
<g fill="#f2f8ff" font-family="Space,Body,sans-serif" font-weight="700">
 <text x="42" y="33" font-size="20" fill="#82efc1" letter-spacing="3">PHASE I</text>
 <text x="40" y="83" font-size="40">FALAK ENHANCEMENT FLOWCHART</text>
 <text x="1878" y="42" font-size="24" text-anchor="end" xml:space="preserve">${context[0]}</text>
 <text x="1878" y="82" font-size="22" fill="#bdd7ed" text-anchor="end" xml:space="preserve">${context[1]}</text>
</g>
<path d="M42 104H1878" stroke="#355265" stroke-width="2"/>
${textAt(960,135,row(context[2],22,'pale',true))}
<g stroke="#a2bad6" stroke-width="2" fill="none" marker-end="url(#fc-line)">
 <path d="M324 473V495"/>
 <path d="M324 666V682"/>
 <path d="M604 1054H649V219H672"/>
 <path d="M1236 1025H1278V212H1304"/>
</g>
<g transform="translate(34 173)">${body(0)}</g>
<g transform="translate(34 493)">${body(1)}</g>
<g transform="translate(34 681)">${body(2)}</g>
<g transform="translate(666 173)">${body(3)}</g>
<g transform="translate(1298 173)">${body(4)}</g>
${action(684,'data-zoom','Zoom','M24 13V27M17 20H31M36 20A12 12 0 1 1 12 20A12 12 0 1 1 36 20M33 29L40 36')}
${action(826,'data-rejoin','Back','M36 20H14M23 11L14 20L23 29')}
</svg>
<div class="fc-small">
 <div class="fc-first">
  <div class="overline">Phase I</div>
  <h2>FALAK Enhancement Flowchart</h2>
  <p>${context.join('<br>')}</p>
  <div class="fc-suggest">Tap a step to open its plot.<button type="button" data-zoom>Zoom</button><button data-rejoin>Back</button></div>
 </div>
 ${areaSvgs.map((_,i)=>'<div class="fc-mobile-part">'+phonePart(i)+'</div>').join('<div class="fc-separator" aria-hidden="true">↓</div>')}
</div>`;
