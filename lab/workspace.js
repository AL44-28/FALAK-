import {PythonRunner, csvText} from '../python-workspace.js?v=mission-2';
import {choose, labContext, validateWork, STORAGE_KEY, SCHEMA} from './context.js';

const starter = `# Downlink SNR across the full Enhancement replay
t = history["time_s"]
snr = history["dl_snr_db"]

print(user["id"], region["name"])
print(f"Mean SNR = {np.nanmean(snr):.2f} dB")
print(f"Packet delivery = {history['dl_received'].mean():.2%}")

fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(t / 60, snr, color="#83e5b7", lw=1.6)
ax.set(title=f"Downlink SNR · {user['id']}",
       xlabel="Elapsed time (min)", ylabel="SNR (dB)",
       xlim=(0, 100))
ax.grid(True)
fig.tight_layout()
plt.show()

results = {"time_s": t, "dl_snr_db": snr}
`;

function download(name,text,type='text/plain;charset=utf-8'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const paths={
  run:'M6 4 20 12 6 20Z',close:'M6 6h12v12H6Z',file:'M5 3h10l4 4v14H5ZM14 3v5h5M9 13h6M9 17h4',
  down:'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',up:'M12 15V3M7 8l5-5 5 5M4 16v5h16v-5',
  save:'M4 3h13l4 4v14H3V3ZM7 3v6h9V3M7 21v-8h10v8',
  sync:'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5M20 14a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  plot:'M3 3v18h18M6 14l5-6 4 3 6-7',code:'m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
function options(select,items){
  select.replaceChildren(...items.map(([label,key])=>new Option(label,key)));
}
const guide=`
  <details class="lab-guide">
    <summary>Data guide</summary>
    <div>
      <section><h3>Snapshot</h3>
        <p><code>data</code> holds all 100 users, 15 satellites, five regions and the handover schedule. Access them directly as <code>users</code>, <code>satellites</code>, <code>regions</code> and <code>handovers</code>.</p>
        <p><code>user</code>, <code>region</code>, <code>region_users</code> and <code>satellite</code> follow the selectors. Compare <code>user["assignedRadio"]</code> with <code>user["inspectedRadio"]</code>. A missing link is <code>None</code>.</p>
        <p><code>selection</code>, <code>radio</code> and <code>meta</code> hold your settings.</p>
      </section>
      <section><h3>Serving link over time</h3>
        <p><code>history</code> follows the selected user through handovers. Use <code>history_for("U062")</code> for any other user. The satellite selector affects only the snapshot.</p>
        <p><code>time_s</code> runs from 0 to 5,999. Packets update every second and beam decisions every two seconds.</p>
        <p><code>series["dl_snr_db"]</code> has 100 rows in <code>user_ids</code> order and 6,000 columns in seconds. Use <code>np.nanmean(series["dl_snr_db"], axis=1)</code> for per-user means.</p>
      </section>
      <section><h3>History and series fields</h3>
        <p><code>ul_snr_db</code>, <code>dl_snr_db</code>, <code>ul_ber</code>, <code>dl_ber</code>, <code>range_km</code> and <code>elevation_deg</code> use NaN when no link exists.</p>
        <p><code>ul_p_success</code> and <code>dl_p_success</code> are modeled probabilities. <code>ul_received</code> and <code>dl_received</code> are simulated 0/1 packet outcomes.</p>
        <p><code>serving_index</code> is zero-based (−1 if none). <code>connected</code> uses the dashboard’s packet window. <code>status</code> is 0 for outage, 1 for partial, 2 for strong.</p>
      </section>
      <p>NumPy <code>np</code> and Matplotlib <code>plt</code> are ready. Additional packages available in Pyodide load on import. Set <code>results = history</code> to download the selected user’s full record as CSV. Each Run starts with fresh inputs. The first run downloads Python.</p>
    </div>
  </details>`;

export class EnhancementLab {
  constructor(host,replay,duration,simulationState){
    this.host=host;this.replay=replay;this.duration=duration;this.simulationState=simulationState;
    this.runner=new PythonRunner(m=>this.event(m),{
      makeWorker:()=>new Worker(new URL('../python-worker.js?enhancement=1',import.meta.url),
        {type:'module',name:'falak-enhancement-lab'})
    });
    this.host.innerHTML=`
      <div class="lab-source">
        <div><strong>Enhancement data</strong><span>100 min · 1 s samples</span></div>
        <label>Region<select data-lab="region"></select></label>
        <label>User<select data-lab="user"></select></label>
        <label>Inspect satellite<select data-lab="sat"></select></label>
        <label>Snapshot (s)<input type="number" min="0" max="${duration-1}" step="1" data-lab="time"></label>
        <button data-lab="sync" title="Copy the current simulation selection">${icon('sync')}Use simulation</button>
      </div>
      ${guide}
      <div class="lab-toolbar">
        <input data-lab="title" aria-label="Analysis name" placeholder="Untitled analysis" maxlength="70">
        <span data-lab="saved" aria-live="polite"></span>
        <button data-lab="save">${icon('save')}Save</button>
        <button data-lab="import">${icon('up')}Import</button>
        <input data-lab="file" type="file" accept=".py,.txt,.json" hidden>
        <button data-lab="export" title="Download code, selection and matching results as one file">${icon('down')}Export work</button>
        <button data-lab="run">${icon('run')}Run Python</button>
      </div>
      <p class="lab-alert" data-lab="notice" role="status" hidden></p>
      <div class="lab-panels">
        <section>
          <header><strong>${icon('code')}Python</strong>
            <small>Ctrl + Enter</small>
            <button data-lab="example">Example</button>
            <button data-lab="download" title="Download Python source">${icon('down')}.py</button>
          </header>
          <textarea data-lab="code" aria-label="Enhancement Python code" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
        </section>
        <section>
          <header><strong>${icon('plot')}Plots</strong><span data-lab="last"></span></header>
          <div data-lab="plots"></div>
        </section>
      </div>
      <section class="lab-output">
        <header><strong>Output</strong><span role="status" data-lab="status">Ready to run</span>
          <button data-lab="csv" hidden>${icon('down')}Results CSV</button>
          <button data-lab="clear">Clear</button></header>
        <pre data-lab="stdout" tabindex="0"></pre>
        <pre data-lab="error" role="alert" hidden></pre>
      </section>
      <p class="lab-help">Drafts stay in this browser. Use <b>Export work</b> to share the code, selection and latest matching results. Import a work file or a .py file to continue editing.</p>`;
    const el=k=>this.$(k);
    options(el('region'),[...replay.groups.keys()].map(n=>[n,n]));
    options(el('sat'),replay.satellites.map((s,i)=>[s.name,i]));
    let initial={title:'Downlink analysis',source:starter,selection:choose(replay,duration,simulationState())};
    try {
      const raw=localStorage.getItem(STORAGE_KEY);
      if(raw){initial=validateWork(JSON.parse(raw),replay,duration);el('saved').textContent='Saved in this browser'}
    } catch {this.note('The saved draft could not be loaded. Export work to keep a copy.')}
    this.load(initial);
    el('sync').onclick=()=>{this.setSelection(choose(replay,duration,simulationState()));this.changed()};
    el('region').onchange=()=>{this.setSelection(this.read().selection);this.changed()};
    for(const k of ['user','sat','time'])el(k).onchange=()=>{el('time').value=this.read().selection.time;this.changed()};
    for(const k of ['code','title'])el(k).oninput=()=>this.changed();
    el('code').onkeydown=e=>{
      if(e.key==='Tab'&&!e.shiftKey){
        const field=e.target;e.preventDefault();
        field.setRangeText('    ',field.selectionStart,field.selectionEnd,'end');this.changed();
      }
    };
    host.onkeydown=e=>{
      if(!e.ctrlKey&&!e.metaKey)return;
      if(e.key==='Enter'){e.preventDefault();if(!this.busy)this.run()}
      if(e.key.toLowerCase()==='s'){e.preventDefault();this.save()}
    };
    el('run').onclick=()=>this.busy?this.runner.cancel():this.run();
    el('save').onclick=()=>this.save();
    el('download').onclick=()=>download('FALAK_Enhancement.py',el('code').value);
    el('export').onclick=()=>this.exportWork();
    el('import').onclick=()=>el('file').click();
    el('file').onchange=()=>this.importWork();
    el('example').onclick=()=>this.replace({title:'Downlink analysis',source:starter,selection:this.read().selection});
    el('csv').onclick=()=>{
      try{
        const csv=csvText(this.output.results);
        if(!csv)throw Error('No result rows to download.');
        download('FALAK_Enhancement_results.csv',csv,'text/csv;charset=utf-8');
      }catch(e){this.note(e.message)}
    };
    el('clear').onclick=()=>this.clearOutput();
    this.unload=()=>this.flush();
    window.addEventListener('pagehide',this.unload);
  }
  $(key){return this.host.querySelector('[data-lab="'+key+'"]')}
  note(message){this.$('notice').textContent=message;this.$('notice').hidden=!message}
  setSelection(s){
    this.$('region').value=s.region;
    options(this.$('user'),this.replay.groups.get(s.region).map(u=>[u.id,u.id]));
    this.$('user').value=s.user;this.$('sat').value=s.sat;this.$('time').value=s.time;
  }
  load(work){
    this.$('title').value=work.title;this.$('code').value=work.source;
    this.setSelection(work.selection);this.clearOutput();
  }
  read(){
    const get=k=>this.$(k).value;
    return {schema:SCHEMA,title:get('title'),source:get('code'),selection:choose(this.replay,this.duration,
      {region:get('region'),user:get('user'),sat:Number(get('sat')),time:get('time')})};
  }
  changed(){
    this.note('');
    if(this.output&&!this.matches())this.$('status').textContent='Previous run · run again to update';
    this.$('saved').textContent='Unsaved changes';clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.save(),700);
  }
  flush(){if(this.timer)this.save()}
  save(){
    clearTimeout(this.timer);this.timer=null;
    try{
      const work=validateWork(this.read(),this.replay,this.duration);
      localStorage.setItem(STORAGE_KEY,JSON.stringify(work));
      this.$('saved').textContent='Saved in this browser';
    }catch{this.$('saved').textContent='Not saved · export work to keep a copy'}
  }
  matches(){
    const {source,selection}=this.read();
    return this.ran?.source===source&&JSON.stringify(this.ran.selection)===JSON.stringify(selection);
  }
  exportWork(){
    const work=this.read();
    if(this.output&&this.matches())work.output=this.output;
    work.inputs={mode:'Enhancement',epoch:this.replay.manifest.epoch,seconds:this.duration,seed:this.replay.radio.seed};
    download('FALAK_Enhancement_work.json',JSON.stringify(work),'application/json');
    this.note(work.output?'Exported the code, selection and run output.':'Exported the code and selection. Run before exporting to include current results.');
  }
  replace(work){
    if(this.busy)return;
    if(this.$('code').value!==starter&&this.$('code').value!==work.source&&
      !window.confirm('Replace the current draft? Cancel to export it first.'))return;
    this.load(work);this.changed();this.note('Review the code and press Run Python when ready.');
  }
  async importWork(){
    const input=this.$('file'),file=input.files[0];if(!file)return;
    try{
      if(file.size>48*1024*1024)throw Error('Choose an Enhancement work file smaller than 48 MB.');
      const text=await file.text();
      const work=/\.json$/i.test(file.name)?JSON.parse(text):
        {...this.read(),title:file.name.replace(/\.[^.]+$/,'').slice(0,70),source:text};
      this.replace(validateWork(work,this.replay,this.duration));
    }catch(e){this.note(e instanceof SyntaxError?'Choose a valid Enhancement Lab JSON file.':e.message)}
    finally{input.value=''}
  }
  clearOutput(){
    this.output=null;this.ran=null;
    this.$('plots').innerHTML='<div class="lab-empty">'+icon('plot')+'<p>Run Python to display your plots.</p></div>';
    for(const key of ['stdout','error','last'])this.$(key).textContent='';
    this.$('error').hidden=true;this.$('csv').hidden=true;
    this.$('status').textContent='Ready to run';
  }
  event(m){
    if(m.type==='stream'){
      const el=this.$(m.channel==='stderr'?'error':'stdout');
      el.hidden=false;el.textContent+=m.text;el.scrollTop=el.scrollHeight;
    }else if(m.type==='progress'||m.type==='running'){
      this.$('status').textContent=m.text.length>68?'Loading Python packages…':m.text;
    }
  }
  running(busy){
    this.busy=busy;
    this.$('run').innerHTML=busy?icon('close')+'Stop':icon('run')+'Run Python';
    for(const k of ['import','example','clear','export'])this.$(k).disabled=busy;
  }
  async run(){
    if(this.busy)return;
    this.clearOutput();this.note('');this.flush();this.running(true);
    const work=this.read();this.ran=work;
    this.$('status').textContent='Starting Python…';
    this.$('plots').innerHTML='<div class="lab-empty"><span></span>Running analysis…</div>';
    try{
      const context=labContext(this.replay,this.duration,work.selection);
      const r=await this.runner.run(work.source,context);
      const error=[this.$('error').textContent,r.error,r.results_error].filter(Boolean).join('\n');
      this.output={stdout:this.$('stdout').textContent,error,plots:r.plots,results:r.results};
      this.$('error').textContent=error;this.$('error').hidden=!error;
      this.$('csv').hidden=r.results==null;
      this.$('status').textContent=!this.matches()?'Previous run · run again to update':
        r.error?'Check Python output':'Completed in '+(r.duration_ms/1000).toFixed(2)+' s';
      this.$('last').textContent=context.user.id+' · '+context.region.name+' · T+'+context.data.time_s+' s';
      const plots=this.$('plots');
      plots.replaceChildren();
      if(!r.plots.length)plots.innerHTML='<div class="lab-empty">No figures. See Output below.</div>';
      r.plots.forEach((png,i)=>{
        const fig=document.createElement('figure'),img=new Image(),a=document.createElement('a');
        img.alt='Python plot '+(i+1);img.src='data:image/png;base64,'+png;
        a.download='FALAK_Enhancement_'+(i+1)+'.png';a.href=img.src;a.textContent='Save PNG';
        fig.append(img,a);plots.append(fig);
      });
    }catch(e){
      this.$('status').textContent='Run stopped';this.$('error').hidden=false;
      this.$('error').textContent=e.message;this.$('plots').replaceChildren();
    }finally{this.running(false)}
  }
  leave(){this.flush();if(this.busy)this.runner.cancel()}
  dispose(){this.leave();this.runner.dispose();window.removeEventListener('pagehide',this.unload)}
}
