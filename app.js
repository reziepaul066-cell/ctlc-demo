import { supabase } from './config.js';

const sections = ['recordings','events','articles','links','filters','home'];
const labels = {recordings:'Recordings',events:'Calendar',articles:'Articles',links:'Links',filters:'Search filters',home:'Homepage'};
const starter = {
  home:[{id:'home',title:'Welcome to Christian Truth Literature Centre',body:'Bible teaching, literature, and conference recordings from Vizag, India.',showEvents:true,showRecordings:true,eventLimit:3,recordingLimit:3,order:'events',primaryLabel:'Browse recordings',primaryTarget:'recordings',secondaryLabel:'Read articles',secondaryTarget:'articles',published:true}],
  events:[{id:'conference',title:'Vizag Annual Bible Conference',start:'2026-12-27',end:'2026-12-30',venue:'Visakhapatnam, AP',body:'Sample conference entry for the CTLC demo.',published:true},{id:'youth',title:'Youth Truth Convocation',start:'2027-01-14',end:'2027-01-16',venue:'Vizag Assembly',body:'Sample meeting entry for the CTLC demo.',published:true}],
  recordings:[{id:'john',title:'Study 1 · John 17:11',speaker:'CTLC demo',book:'John',series:'Scripture readings',recorded:'2026-12-27',uploaded:'2026-12-16T00:00:00Z',event:'conference',audio:'reading0.wav',published:true},{id:'ephesians',title:'Study in Ephesians · Assembly Order',speaker:'CTLC demo',book:'Ephesians',series:'Scripture readings',recorded:'2026-12-28',uploaded:'2026-12-16T00:00:00Z',event:'conference',audio:'reading1.wav',published:true}],
  articles:[{id:'truth',title:'The Truth Shall Set You Free',author:'CTLC demo',body:'And ye shall know the truth, and the truth shall make you free. — John 8:32',published:true}],
  links:[{id:'grow',title:'Grow in Grace',url:'https://growingrace.com/',group:'Links',order:1,published:true},{id:'darby',title:'Darby Audio Bible',url:'https://growingrace.com/DarbyAudioBible/',group:'Darby Audio',order:1,published:true},{id:'hymns',title:'Hymns Library',url:'https://hymns.growingrace.com/',group:'Hymns',order:1,published:true}],
  filters:[]
};
const remote = Boolean(supabase.url && supabase.anonKey);
const root = supabase.url.replace(/\/$/,'');
const main = document.querySelector('main');
const nav = document.querySelector('#nav');
const player = document.querySelector('#player');
const audio = player.querySelector('audio');
let data = remote ? Object.fromEntries(sections.map(k=>[k,[]])) : structuredClone(starter);
let session = null;
function clearSession(){
  session = null;
  sessionStorage.removeItem('ctlc-session');
  for(const kind of sections)data[kind]=publicItems(kind);
}
async function loadAdminSession(candidate){
  session = candidate;
  try {
    const admins=await request('/rest/v1/admin_users?select=user_id&user_id=eq.'+encodeURIComponent(session.user.id));
    if(!admins.length)throw Error('This account has no CTLC admin access.');
    await refresh();
    sessionStorage.setItem('ctlc-session',JSON.stringify({user:{id:session.user.id},access_token:session.access_token,expires_at:session.expires_at}));
  }catch(error){
    clearSession();
    throw error;
  }
}

if (!remote) { try { data = {...data, ...JSON.parse(localStorage.getItem('ctlc-demo'))}; } catch {} }
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const route = () => location.hash.slice(1).split('/').filter(Boolean);
const publicItems = key => data[key].filter(item=>item.published);
const date = val => val ? new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(val)) : '';
const period = event => [date(event.start),date(event.end)].filter(Boolean).join(' – ');
const safeUrl = value => {try {const u=new URL(value); return /^https?:$/.test(u.protocol)?u.href:'';}catch{return '';}};
const audioUrl = value => safeUrl(value) || (/^reading[01]\.wav$/.test(value)?value:'');
const href = (key,id) => '#'+key+(id?'/'+encodeURIComponent(id):'');
const back = key => '<p><a href="'+href(key)+'">← Back to '+esc(labels[key].toLowerCase())+'</a></p>';
const play = item => audioUrl(item.audio)?'<button type="button" data-play="'+esc(item.id)+'">Play</button>':'<small>Audio unavailable</small>';
const row = (title,meta,action) => '<div class="row"><div><strong>'+esc(title)+'</strong><small>'+esc(meta)+'</small></div>'+action+'</div>';
const empty = message => '<p>'+esc(message)+'</p>';
const eventRows = events => events.map(e=>row(e.title,[period(e),e.venue].filter(Boolean).join(' · '),'<a href="'+href('events',e.id)+'">Details</a>')).join('') || empty('No events to display.');
const trackRows = tracks => tracks.map(r=>row(r.title,[r.speaker,r.series,r.recorded?'Recorded '+date(r.recorded):''].filter(Boolean).join(' · '),play(r))).join('') || empty('No recordings to display.');
const trackList = () => [...publicItems('recordings')].sort((a,b)=>(b.uploaded||'').localeCompare(a.uploaded||''));
const eventList = () => [...publicItems('events')].sort((a,b)=>a.start.localeCompare(b.start));
const upcomingEvents = () => eventList().filter(e=>(e.end||e.start)>=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}));

async function request(path, options={}) {
  const response=await fetch(root+path,{...options,headers:{apikey:supabase.anonKey,...(session ? {Authorization:'Bearer '+session.access_token} : {}),...options.headers}});
  if(!response.ok){const error=await response.json().catch(()=>({}));const failure = new Error(error.message || error.error_description || error.msg || 'Supabase request failed (' + response.status + ').');
    failure.status = response.status;
    throw failure;
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}
async function refresh(){
  if(!remote)return;
  const rows=await request('/rest/v1/content?select=id,kind,published,payload');
  data=Object.fromEntries(sections.map(k=>[k,rows.filter(r=>r.kind===k).map(r=>({...r.payload,id:r.id,published:r.published}))]));
}
const storageBase = root + '/storage/v1/object/public/recordings/';
async function cleanupUpload(url, id) {
  if (!remote || !url?.startsWith(storageBase + id + '/')) return;
  if (data.recordings.some(item => item.audio === url)) return;
  const path = url.slice(storageBase.length);
  if (!/^[a-z0-9-]+\/[a-f0-9-]{36}-[a-z0-9._-]+$/i.test(path)) return;
  try {
    const deleted = await request('/storage/v1/object/recordings', {
      method:'DELETE', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({prefixes:[path]})
    });
    if (!deleted?.length) throw Error('File still in storage');
  } catch {
    alert('The unused audio file could not be removed. Check Supabase Storage.');
  }
}
async function persist(kind,item,remove=false){
  if(remote){
    const oldAudio = kind==='recordings' && data.recordings.find(r=>r.id===item.id)?.audio;
    const id=encodeURIComponent(item.id);
    if(remove)await request('/rest/v1/content?id=eq.'+id,{method:'DELETE'});
    else{
      const {id,published,...payload}=item;
      await request('/rest/v1/content',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id,kind,published,payload})});
    }
    await refresh();
    if (oldAudio && (remove || oldAudio!==item.audio)) await cleanupUpload(oldAudio,item.id);
  }else{
    data[kind]=data[kind].filter(r=>r.id!==item.id);
    if(!remove)data[kind].push(item);
    localStorage.setItem('ctlc-demo',JSON.stringify(data));
  }
}
function options(values,chosen=''){
  return values.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===chosen?' selected':'')+'>'+esc(label)+'</option>').join('');
}
function home(){
  const h=publicItems('home')[0]||{title:'Christian Truth Literature Centre'};
  const button=(label,target)=>label&&['recordings','events','articles','links'].includes(target)?'<a class="button" href="'+href(target)+'">'+esc(label)+'</a>':'';
  const panels={
    events:h.showEvents?'<section><h2>Upcoming Meetings</h2>'+eventRows(upcomingEvents().slice(0,h.eventLimit))+'<p><a href="#events">All meetings</a></p></section>':'',
    recordings:h.showRecordings?'<section><h2>Recent Recordings</h2>'+trackRows(trackList().slice(0,h.recordingLimit))+'<p><a href="#recordings">All recordings</a></p></section>':''
  };
  return '<section class="hero"><div><h1>'+esc(h.title)+'</h1><p>'+esc(h.body)+'</p><div class="actions">'+button(h.primaryLabel,h.primaryTarget)+button(h.secondaryLabel,h.secondaryTarget)+'</div></div><img src="hero.jpg" alt="Eagle flying over a forested mountain valley"></section><hr><div class="columns">'+panels[h.order==='recordings'?'recordings':'events']+panels[h.order==='recordings'?'events':'recordings']+'</div>';
}
function recordingFilters(){
  const tracks=trackList();
  return '<h1>Recordings</h1><p>Sample spoken readings are included for testing playback.</p><form class="filters" id="filters"><label>Search<input name="q" type="search" placeholder="Title or speaker"></label>'+[['book','Bible book'],['speaker','Speaker'],['series','Series']].map(([key,label])=>'<label>'+label+'<select name="'+key+'">'+options([['','All'],...filterValues(key,tracks).map(s=>[s,s])])+'</select></label>').join('')+'<label>Recorded from<input name="from" type="date"></label><label>Recorded through<input name="to" type="date"></label></form><section id="recording-results">'+trackRows(tracks)+'</section>';
}
function filterValues(key,tracks=trackList()){
  return [...new Set([...tracks.map(r=>r[key]),...publicItems('filters').filter(f=>f.type===key).map(f=>f.title)].filter(Boolean))].sort();
}
function filterTracks(form){
  const q=Object.fromEntries(new FormData(form));
  document.querySelector('#recording-results').innerHTML=trackRows(trackList().filter(r=>
    (!q.q||[r.title,r.speaker,r.series,r.book].join(' ').toLowerCase().includes(q.q.trim().toLowerCase())) &&
    ['book','speaker','series'].every(k=>!q[k]||r[k]===q[k]) &&
    (!q.from||r.recorded&&r.recorded>=q.from) && (!q.to||r.recorded&&r.recorded<=q.to)
  ));
}
const scopes={recordings:[['title','Title'],['book','Bible book','book'],['speaker','Speaker','speaker'],['series','Series','series'],['event','Calendar event','event'],['recorded','Date recorded','date'],['audio','Audio URL','url'],['file','Upload audio (up to 50 MB)','file']],
 events:[['title','Event title'],['start','Start date','date'],['end','End date','date'],['venue','Venue'],['body','Event details','long']],
 articles:[['title','Title'],['author','Author'],['body','Article body','long']],
 links:[['title','Link label'],['url','Destination URL','url'],['group','Section','group'],['order','Display order','number']],
 filters:[['title','Filter value'],['type','Filter type','type']],
 home:[['title','Hero heading'],['body','Hero description','long'],['primaryLabel','Primary button label'],['primaryTarget','Primary destination','target'],['secondaryLabel','Secondary button label'],['secondaryTarget','Secondary destination','target'],['eventLimit','Meeting count','number'],['recordingLimit','Recording count','number'],['order','First homepage section','order'],['showEvents','Show upcoming meetings','check'],['showRecordings','Show recent recordings','check']]};
function field([key,label,type='text'],item){
  const val=item[key]??'';
  const choice={event:[['','No linked event'],...data.events.map(e=>[e.id,e.title+' · '+period(e)])],group:['Links','Darby Audio','Hymns'].map(x=>[x,x]),type:[['book','Bible book'],['speaker','Speaker'],['series','Series']],target:['recordings','events','articles','links'].map(x=>[x,labels[x]]),order:[['events','Upcoming meetings'],['recordings','Recent recordings']]};
  const filters=['book','speaker','series'].includes(type);
  const control=type==='long'?'<textarea name="'+key+'">'+esc(val)+'</textarea>':choice[type]?'<select name="'+key+'">'+options(choice[type],val)+'</select>':type==='check'?'<input type="checkbox" name="'+key+'"'+(val?' checked':'')+'>':type==='file'?'<input type="file" name="file" accept="audio/*" '+(remote?'':'disabled')+'>':filters?'<input name="'+key+'" value="'+esc(val)+'" list="values-'+key+'"><datalist id="values-'+key+'">'+options(filterValues(key).map(v=>[v,v]))+'</datalist>':'<input name="'+key+'" type="'+type+'" value="'+esc(type==='url'&&key==='audio'&&!safeUrl(val)?'':val)+'" '+(['title','start','url'].includes(key)?'required':'')+' '+(type==='number'?'min="0" max="1000"':'')+'>';
  return '<label>'+label+control+'</label>';
}
function admin(kind,id){
  if(remote&&!session)return '<h1>Admin sign-in</h1><form id="login" class="panel"><div class="grid"><label>Email<input type="email" name="email" required></label><label>Password<input type="password" name="password" required></label></div><div class="actions"><button>Sign in</button><button type="button" class="secondary" data-recover>Email me a password reset link</button></div></form>';
  kind=sections.includes(kind)?kind:'recordings';
  const menu='<div class="actions adminnav">'+sections.map(k=>'<a class="button secondary" href="#admin/'+k+'">'+labels[k]+'</a>').join('')+(remote?'<button data-signout>Sign out</button>':'')+'</div>';
  const item=id==='new'?{}:data[kind].find(x=>x.id===id);
  const header='<h1>CTLC Admin</h1><p>'+ (remote?'Connected to Supabase.':'Local demo · changes stay in this browser. Audio upload is available in Supabase mode.')+'</p>'+menu;
  if(!item)return header+'<h2>'+labels[kind]+'</h2>'+(kind!=='home'||!data.home.length?'<a class="button" href="#admin/'+kind+'/new">Add item</a>':'')+data[kind].map(x=>row(x.title,x.published?'Published':'Draft','<a href="#admin/'+kind+'/'+encodeURIComponent(x.id)+'">Edit</a>')).join('');
  return header+'<h2>'+(id==='new'?'Add':'Edit')+' '+labels[kind].toLowerCase()+'</h2><form id="edit" data-kind="'+kind+'" data-id="'+esc(id)+'"><div class="grid">'+scopes[kind].map(f=>field(f,item)).join('')+'</div>'+(kind==='recordings'?'<p>Date uploaded · '+(item.uploaded?esc(date(item.uploaded)):'Set automatically after a file upload')+'</p>'+(item.audio&&!safeUrl(item.audio)?'<p>Current audio · bundled sample</p>':''):'')+'<p><label><input style="width:auto;display:inline" type="checkbox" name="published" '+(item.published?'checked':'')+'> Published</label></p><div class="actions"><button>Save changes</button><a class="button secondary" href="#admin/'+kind+'">Cancel</a>'+(id!=='new'?'<button type="button" class="secondary" data-remove>Remove</button>':'')+'</div></form>';
}
let calendarDate = '';
function meetingCalendar(){
  const meetings = eventList();
  const matches = calendarDate
    ? meetings.filter(e => e.start <= calendarDate && calendarDate <= (e.end || e.start))
    : meetings;
  return `<h1>Meeting Calendar</h1>
    <div class="actions calendar-tools">
      <label>Find meetings by date
        <input type="date" id="meeting-date" value="${esc(calendarDate)}">
      </label>
      <button type="button" class="secondary" id="all-dates">All dates</button>
    </div>
    <section aria-live="polite">
      <h2>${calendarDate ? esc(date(calendarDate)) : 'All meetings'}</h2>
      ${matches.length ? eventRows(matches) : empty('No meetings scheduled for this date.')}
    </section>`;
}
main.addEventListener('change', event => {
  if(event.target.id !== 'meeting-date') return;
  calendarDate = event.target.value;
  const panel = main.querySelector('section');
  const updated = document.createElement('div');
  updated.innerHTML = meetingCalendar();
  panel.innerHTML = updated.querySelector('section').innerHTML;
});
main.addEventListener('click', event => {
  if(event.target.id === 'all-dates'){
    calendarDate = '';
    render();
    document.querySelector('#meeting-date').focus();
  }
  if(event.target.id === 'meeting-date' && event.target.showPicker){
    try { event.target.showPicker(); } catch {}
  }
});

function render(){
  const [key='home',raw,edit]=route();
  const id=raw?decodeURIComponent(raw):'';
  const tabs=[['home','Home'],['articles','Articles'],['recordings','Recordings'],['events','Calendar'],['darby','Darby Audio'],['hymns','Hymns'],['links','Links'],['search','Search']];
  nav.innerHTML=tabs.map(([k,label])=>'<a href="#'+k+'"'+(k===key?' aria-current="page"':'')+'>'+label+'</a>').join('');
  if(key==='admin')main.innerHTML=admin(id,edit?decodeURIComponent(edit):'');
  else if(key==='recordings')main.innerHTML=recordingFilters();
  else if(key==='events'){
    const e=publicItems('events').find(x=>x.id===id);
    main.innerHTML=id?(e?back(key)+'<h1>'+esc(e.title)+'</h1><p>'+esc(period(e)+' · '+e.venue)+'</p><p>'+esc(e.body)+'</p><h2>Event recordings</h2>'+trackRows(trackList().filter(r=>r.event===e.id)):empty('Event unavailable.')):meetingCalendar();
  }else if(key==='articles'){
    const a=publicItems('articles').find(x=>x.id===id);
    main.innerHTML=id?(a?back(key)+'<h1>'+esc(a.title)+'</h1><p>'+esc(a.author)+'</p><p style="white-space:pre-wrap">'+esc(a.body)+'</p>':empty('Article unavailable.')):'<h1>Articles</h1>'+publicItems(key).map(x=>row(x.title,x.author,'<a href="'+href(key,x.id)+'">Read</a>')).join('');
  }else if(['links','darby','hymns'].includes(key)){
    const grp={links:'Links',darby:'Darby Audio',hymns:'Hymns'}[key];
    main.innerHTML='<h1>'+grp+'</h1>'+publicItems('links').filter(x=>x.group===grp&&safeUrl(x.url)).sort((a,b)=>a.order-b.order).map(x=>row(x.title,new URL(x.url).hostname,'<a href="'+esc(safeUrl(x.url))+'">Open resource</a>')).join('');
  }else if(key==='search')main.innerHTML='<h1>Search CTLC</h1><label>Search recordings, articles, or events<input type="search" id="site-search"></label><section id="matches"></section>';
  else main.innerHTML=home();
  const recordingForm = main.querySelector('form[data-kind="recordings"]');
  if(recordingForm){
    const preview = document.createElement('audio');
    preview.controls = true;
    preview.preload = 'metadata';
    preview.setAttribute('aria-label','Preview recording');
    const current = data.recordings.find(r=>r.id===recordingForm.dataset.id);
    let blob;
    const update = () => {
      if(blob) URL.revokeObjectURL(blob);
      const file = recordingForm.elements.file.files[0];
      blob = file && URL.createObjectURL(file);
      const src = blob || audioUrl(recordingForm.elements.audio.value || current?.audio);
      preview.hidden = !src;
      if(src) preview.src = src;
      else preview.removeAttribute('src');
    };
    recordingForm.elements.file.addEventListener('change',update);
    recordingForm.elements.audio.addEventListener('change',update);
    window.addEventListener('hashchange',()=>{if(blob) URL.revokeObjectURL(blob);},{once:true});
    recordingForm.querySelector('.grid').after(preview);
    update();
  }
  const notice=document.createElement('p');notice.id='notice';notice.role='status';main.prepend(notice);
}
function notice(message){document.querySelector('#notice').textContent=message;}
main.addEventListener('input',event=>{
  const form=event.target.closest('#filters');
  if(form)filterTracks(form);
  if(event.target.id==='site-search'){
    const q=event.target.value.trim().toLowerCase();
    document.querySelector('#matches').innerHTML=q?['recordings','events','articles'].flatMap(k=>publicItems(k).filter(x=>[x.title,x.speaker,x.body,x.venue].join(' ').toLowerCase().includes(q)).map(x=>row(x.title,labels[k],k==='recordings'?play(x):'<a href="'+href(k,x.id)+'">Open</a>'))).join('')||empty('No matching items.'):'';
  }
});
main.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  if(form.id==='filters')return;
  if(form.dataset.busy)return;
  form.dataset.busy='true';
  const values=Object.fromEntries(new FormData(form));
  try{
    if(form.id==='login'){
      session=await request('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
      await loadAdminSession(session);
      render();return;
    }
    if(form.id!=='edit')return;
    const kind=form.dataset.kind;
    const previous=data[kind].find(x=>x.id===form.dataset.id)||{};
    const item={...previous,...values,id:previous.id||(kind==='home'?'home':crypto.randomUUID()),published:values.published==='on'};
    delete item.file;
    for(const [key,,type] of scopes[kind]){
      if(type==='check')item[key]=values[key]==='on';
      if(type==='number')item[key]=Number(values[key]);
    }
    if(kind==='events'&&item.end&&item.end<item.start)throw Error('End date must be on or after the start date.');
    if(kind==='links'&&!safeUrl(item.url))throw Error('Enter an HTTP or HTTPS link.');
    if(kind==='recordings'){
      const file=values.file;
      if(file?.name){
        if (!file.size || file.size > 52428800) throw Error('Select a non-empty audio file up to 50 MB.');
        form.querySelector('button').textContent='Uploading…';
        if(!file.type.startsWith('audio/'))throw Error('Choose an audio file.');
        const path=item.id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-z0-9.\-_]/gi,'_');
        const encoded=path.split('/').map(encodeURIComponent).join('/');
        await request('/storage/v1/object/recordings/'+encoded,{method:'POST',headers:{'Content-Type':file.type},body:file});
        item.audio=root+'/storage/v1/object/public/recordings/'+encoded;
        item.uploaded=new Date().toISOString();
      }else if(!item.audio&&previous.audio)item.audio=previous.audio;
      if(item.audio&&!audioUrl(item.audio))throw Error('Enter a valid audio URL.');
      if(item.published&&!item.audio)throw Error('Add audio before publishing this recording.');
    }
    try {
      await persist(kind,item);
    } catch(error) {
      if (kind==='recordings' && values.file?.size) await cleanupUpload(item.audio,item.id);
      throw error;
    }
    location.hash='admin/'+kind;
  }catch(error){notice(error.message);}finally{
    delete form.dataset.busy;
    if(form.id==='edit')form.querySelector('button').textContent='Save changes';
  }
});
main.addEventListener('click',async event=>{
  const btn=event.target.closest('button');
  if(!btn)return;
  if(btn.hasAttribute('data-recover')){
    const email = btn.form.elements.email;
    if(!email.reportValidity()) return;
    btn.disabled = true;
    try {
      await request('/auth/v1/recover', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email:email.value.trim()})
      });
      notice('Check your email for a password reset link. Open it on this computer.');
    } catch(error) {
      if (error.status !== 429 && !/rate limit/i.test(error.message)) {
        notice(error.message);
        btn.disabled = false;
        return;
      }
      notice('Email limit reached. Check your inbox and spam folder for the latest password reset email. Open it on this computer. If it has expired, try again later.');
    } finally {
      if (btn.disabled) {
        btn.textContent = 'Check your inbox';
        setTimeout(() => {
          btn.textContent = 'Email me a password reset link';
          btn.disabled = false;
        }, 60000);
      }
    }
    return;
  }
  if(btn.dataset.play){
    const item=publicItems('recordings').find(x=>x.id===btn.dataset.play);
    if(!item)return;
    const url=audioUrl(item.audio);
    if(!url)return;
    if(audio.getAttribute('src')!==url)audio.src=url;
    player.hidden=false;document.querySelector('#playing').textContent=item.title;
    audio.play().catch(()=>notice('Playback could not start. Check the audio file or press Play in the player.'));
  }
  if('signout' in btn.dataset){
    const logout=request('/auth/v1/logout?scope=local',{method:'POST'});
    clearSession();
    render();
    try{await logout;}catch{notice('Signed out on this device. Server sign-out could not be confirmed.');}
  }
  if('remove' in btn.dataset){
    if(btn.form.dataset.busy)return;
    const form=btn.form,kind=form.dataset.kind;
    if(!confirm('Remove this item from the site?'))return;
    try{await persist(kind,{id:form.dataset.id},true);location.hash='admin/'+kind;}catch(error){notice(error.message);}
  }
});
document.querySelector('#close-player').addEventListener('click',()=>{audio.pause();audio.removeAttribute('src');audio.load();player.hidden=true;});
addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
const invitation = new URLSearchParams(location.hash.slice(1));
const setupToken = invitation.get('access_token');
if (remote && setupToken && ['invite','recovery'].includes(invitation.get('type'))) {
  history.replaceState(null, '', '#admin');
  main.innerHTML = `<h1>Set your CTLC password</h1>
    <form class="panel" id="setup">
      <div class="grid">
        <label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" required></label>
        <label>Confirm password<input type="password" name="confirm" autocomplete="new-password" minlength="12" required></label>
      </div>
      <p role="status">Use at least 12 characters.</p>
      <button>Set password</button>
    </form>`;
  const setup = document.querySelector('#setup');
  setup.addEventListener('submit', async event => {
    event.preventDefault();
    event.stopPropagation();
    const status = setup.querySelector('[role=status]');
    const {password, confirm} = Object.fromEntries(new FormData(setup));
    if (password !== confirm) {
      status.textContent = 'Passwords do not match.';
      return;
    }
    const button = setup.querySelector('button');
    button.disabled = true;
    try {
      await request('/auth/v1/user', {
        method: 'PUT',
        headers: {Authorization: 'Bearer '+setupToken, 'Content-Type': 'application/json'},
        body: JSON.stringify({password})
      });
      setup.reset();
      render();
      notice('Password saved. Sign in with your CTLC admin email and new password.');
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
} else {
  if(remote){
    main.textContent='Loading CTLC…';
    const saved=JSON.parse(sessionStorage.getItem('ctlc-session') || 'null');
    if(saved && saved.expires_at*1000>Date.now()){
      loadAdminSession(saved).then(render).catch(()=>refresh().then(render).catch(error=>{render();notice(error.message);}));
    }else refresh().then(render).catch(error=>{render();notice(error.message);});
  }else render();
}