'use strict';
const $=id=>document.getElementById(id);
const bridge=window.webkit?.messageHandlers?.leafsort;
const send=(action,data={})=>bridge?.postMessage({action,...data});
const icons={
  left:'M20 12H4m7-7-7 7 7 7',right:'M4 12h16m-7-7 7 7-7 7',up:'M12 20V4m-7 7 7-7 7 7',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  contract:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  down:'m6 9 6 6 6-6',x:'m6 6 12 12M6 18 18 6',check:'M4 12.5 9.5 18 20 6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  reset:'M3 4v6h6M3.5 10A9 9 0 1 1 5 18',
  contrast:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 3v18m2-17v16m2-15v14m2-12v10m2-8v6',
  keyboard:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M3 16l6-6 5 5 3-3 4 4M16 8h.1',
  wave:'M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4',
  folder:'M3 19V5h7l2 3h9v11z M3 11h18',
  trash:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7',
  cube:'M12 2 2 7v10l10 5 10-5V7Z M2 7l10 5 10-5 M12 12v10',
  expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  undo:'M9 5 3 11l6 6 M4 11h10q7 0 7 8',
  plus:'M5 12h14 M12 5v14',minus:'M5 12h14',
  finder:'M14 4a8 8 0 1 0 0 14 8 8 0 0 0 0-14M17 17l5 5',
  doc:'M6 2h8l5 5v15H6Z M14 2v6h5M9 12h7M9 16h5'
};
function icon(node,key) {
  node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
}
document.querySelectorAll('[data-i]').forEach(n=>icon(n,n.dataset.i));
let mode='demo', queue=[], cursor=0, pending=[], historyStack=[], kept=0, total=0;
let epoch=0, viewer, objectURL, activeWorker, loaded=false, page=0, pageCount=0, busy=false;
const current=()=>queue[cursor];
const size=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
const ext=f=>f.name.includes('.')?f.name.split('.').pop().toLowerCase():'';
const model=f=>!f.folder&&['stl','obj','stp','step'].includes(ext(f));
const filesLeft=()=>queue.length-cursor;
const content=$('content');
let other=[],typeFilter=null;
const typeName=f=>f.folder?'(folders)':ext(f)||'(no extension)';
const labelType=t=>t===null?'All types':t==='(folders)'?'Folders':t==='(no extension)'?'No extension':'.'+t;
function filterTo(type){
  const remaining=[...queue.slice(cursor),...other];
  typeFilter=type;queue=[];other=[];cursor=0;
  for(const f of remaining)(type===null||typeName(f)===type?queue:other).push(f);
  $('types').close();show();
}
function listTypes(){
  const query=$('search').value.trim().toLowerCase().replace(/^\./,'');
  const box=$('matches');box.replaceChildren();
  const counts=new Map();
  for(const f of [...queue.slice(cursor),...other]){
    const name=typeName(f);counts.set(name,(counts.get(name)||0)+1);
  }
  const rows=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  if(!query)rows.unshift([null,filesLeft()+other.length]);
  for(const [type,n] of rows){
    if(query&&!type.includes(query))continue;
    const button=document.createElement('button'),name=document.createElement('span'),count=document.createElement('small');
    name.textContent=labelType(type);count.textContent=n.toLocaleString();
    if(type===typeFilter)button.className='active';
    button.append(name,count);button.onclick=()=>filterTo(type);
    box.append(button);
  }
  if(!box.children.length)box.textContent='No matching files';
}
$('filter').onclick=()=>{
  if(busy)return;
  activeMedia?.pause();$('search').value='';listTypes();$('types').showModal();$('search').focus();
};
$('closeFilter').onclick=()=>$('types').close();
$('search').oninput=listTypes;
$('search').onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();$('matches').querySelector('button')?.click()}
};
function menu(open){
  $('options').hidden=!open;
  $('more').setAttribute('aria-expanded',String(open));
}
$('more').onclick=()=>menu($('options').hidden);
window.addEventListener('pointerdown',e=>{if(!e.target.closest('.open'))menu(false)});
$('backdrop').onclick=()=>{backdrop=(backdrop+1)%4;setBackdrop()};
function fileInfo(open){
  $('details').hidden=!open;
  $('identity').setAttribute('aria-expanded',String(open));
}
$('identity').onclick=()=>fileInfo($('details').hidden);
window.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#fileArea'))fileInfo(false);
});
function pulse(action){Motion.press(action)}
function start(label,items,kind){
  resetLevels();
  busy=false;Motion.focus(false);Motion.toast('');
  mode=kind; typeFilter=null;other=[];queue=items; total=items.length; kept=0;cursor=0;pending=[];historyStack=[];
  $('source').textContent=label; $('source').title=label;
  $('mode').textContent=mode==='demo'?'Demo':mode==='web'?'Read only':'Local';
  show();
}
function updateStatus(){
  levelInfo();document.body.classList.toggle('nested',levels.length>0);
  const dir=!!current()?.folder;
  $('trash').title=dir?'Queue entire folder (←)':'Queue for Trash (←)';
  $('keep').title=dir?'Keep folder and advance (→)':'Keep (→)';
  const remaining=filesLeft()+other.length;
  $('filterText').textContent=labelType(typeFilter);
  $('filter').className=typeFilter===null?'':'active';
  const position=Math.min(total,total-remaining+1);
  $('counter').textContent=typeFilter===null?position.toLocaleString()+' of '+total.toLocaleString():filesLeft().toLocaleString()+' left';
  $('counter').title=(total-remaining).toLocaleString()+' reviewed of '+total.toLocaleString();
  $('filter').title='Filter by extension (F) · '+labelType(typeFilter);
  $('review').setAttribute('aria-label','Review '+pending.length+' queued for Trash');
  $('progress').style.width=(position/(total||1)*100)+'%';
  $('kept').textContent=kept.toLocaleString()+' kept';
  $('nTrash').textContent=pending.length;
  $('review').disabled=busy||!pending.length;
  $('undo').disabled=busy||!historyStack.length;
  $('keep').disabled=busy||!current()||!loaded;
  $('trash').disabled=$('keep').disabled||folderUnavailable;
  $('later').disabled=busy||filesLeft()<2;
  $('folder').disabled=busy; $('files').disabled=busy;
  $('reveal').hidden=mode!=='native'||!current();
  $('more').disabled=$('filter').disabled=busy;
  if(busy)Motion.toast('Working…');
}
function decide(action) {
  if(busy || !current() || $('modal').open || $(action).disabled) return;
  const f=current();
  const replaced=action==='trash'&&f.folder?pending.filter(item=>nested(item,f)):[];
  if(replaced.length)pending=pending.filter(item=>!nested(item,f));
  Motion.exit(action);historyStack.push({action,f,replaced});pulse(action);
  if(action==='trash'&&f.folder)Motion.toast('Entire folder queued · ⌘Z to undo');
  if(action==='trash')pending.push(f);
  if(action==='keep')kept++;
  if(action==='later')queue.push(f);
  cursor++;show();
}
function undo(){
  if(busy||!historyStack.length||$('modal').open)return;
  const {action:a,f,replaced}=historyStack.pop();
  Motion.exit(a,true);
  if(a==='trash')pending=[...pending.filter(item=>item.id!==f.id),...replaced];
  if(a==='keep')kept--;
  const remaining=[...queue.slice(cursor),...other].filter(x=>x!==f);
  queue=[f,...remaining];cursor=0;other=[];
  if(typeFilter!==null&&typeName(f)!==typeFilter)typeFilter=null;
  pulse('undo');filterTo(typeFilter);
}
function message(title,description=''){
  const box=document.createElement('div'), heading=document.createElement('strong');
  box.className='empty'; heading.textContent=title;
  box.append(heading,description);content.replaceChildren(box);
}
function ready(){
  clearTimeout(waitFallback);loaded=true;updateStatus();Motion.enter();
  if(activeMedia)$('hint').textContent='P to play or pause';
  if(!$('backdrop').hidden)$('hint').textContent='B to change the background';
}
function fail(){
  clearFormats();
  message('No preview available',mode==='native'?'Press ⌘R to inspect this file in Finder.':'Try the Mac app for a Quick Look thumbnail.');
  ready();
}
function details(extra=''){
  const f=current();
  if(f.folder){$('summary').textContent='Folder · Return to open';$('meta').textContent='Folder';return}
  const label=extra.split('   ·   ')[0]||({svg:'Vector image',obj:'3D model',stl:'3D model',pdf:'PDF document',gif:'Animated image'})[ext(f)]||ext(f).toUpperCase()||'File';
  $('summary').textContent=[f.size!=null?size(f.size):'',label].filter(Boolean).join('  ·  ');
  $('meta').textContent=[f.size!=null?size(f.size):'',extra,f.time?new Date(f.time).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):''].filter(Boolean).join('   ·   ');
}
function showMesh(xyz,wire=false){
  const dims=Mesh.normalize(xyz);
  if(!viewer) viewer=createViewer($('mesh'));
  content.replaceChildren();
  $('stage').className='model';
  $('mesh').hidden=$('tools').hidden=false;
  viewer.show(xyz,mode==='demo',wire);
  $('hint').textContent='Drag to rotate  ·  Scroll to zoom';
  if(wire){details('Approximate wireframe   ·   '+(xyz.length/6).toLocaleString()+' segments');return ready()}
  details((xyz.length/9).toLocaleString()+' triangles   ·   '+dims.map(d=>+d.toFixed(2)).join(' × ')+' units');
  ready();
}
function fallback(ticket){
  if(ticket!==epoch)return;
  clearFormats();
  $('tools').hidden=$('mesh').hidden=true;
  $('stage').className='';
  if(mode==='native')send('thumbnail',{id:current().id,ticket});
  else fail();
}
function renderBuffer(buffer,ticket){
  if(ticket!==epoch)return;
  const type=ext(current());
  if(type==='step'||type==='stp')return renderStep(buffer,ticket);
  try {
    const src='const Mesh=('+MeshFactory.toString()+')();onmessage=e=>{try{const a=Mesh.parse(e.data,"'+type+'");postMessage(a,[a.buffer])}catch{postMessage(null)}}';
    const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    const worker=activeWorker=new Worker(url);URL.revokeObjectURL(url);
    worker.onmessage=e=>{
      worker.terminate();if(ticket!==epoch)return;activeWorker=null;
      try{if(!e.data)throw Error();showMesh(e.data)}catch{fallback(ticket)}
    };
    worker.onerror=()=>{worker.terminate();fallback(ticket)};
    worker.postMessage(buffer,[buffer]);
  } catch {try{showMesh(Mesh.parse(buffer,type))}catch{fallback(ticket)}}
}
function picture(src,ticket,pages=0){
  const img=new Image();img.alt=current().name;
  img.onload=()=>{
    if(epoch!==ticket)return;
    content.replaceChildren(img);
    if(pages){
      pageCount=pages;$('stage').className='pdf';
      $('pages').hidden=false;$('pageNo').textContent=(page+1)+' / '+pages;
      $('previous').disabled=page===0;$('next').disabled=page+1>=pages;
      details(pages+' page'+(pages===1?'':'s'));
    } else if(model(current()))details('Static Quick Look preview');
    else if(has(imageTypes,ext(current()))){
      $('backdrop').hidden=false;setBackdrop();
      if(src.startsWith('blob:')&&ext(current())!=='svg')details(img.naturalWidth+' × '+img.naturalHeight+' px');
    }
    ready();
  };
  img.onerror=()=>{if(epoch===ticket){if(src.startsWith('blob:'))fallback(ticket);else fail()}};img.src=src;
}
async function webPreview(f,ticket){
  const type=ext(f);
  if(model(f) && f.size<=64*1024*1024) return renderBuffer(await f.file.arrayBuffer(),ticket);
  if(type==='zip'){
    const data=await f.file.slice(-4194304).arrayBuffer();
    if(ticket===epoch)archive(data,f);
    return;
  }
  if(textTypes.includes(type)){
    const pre=document.createElement('pre');
    pre.textContent=await f.file.slice(0,160000).text();
    if(ticket===epoch){content.replaceChildren(pre);if(f.size>160000)details('First 160 KB');ready()}
    return;
  }
  if(type==='pdf'){
    const signature=await f.file.slice(0,5).text();
    if(ticket!==epoch)return;
    if(signature!=='%PDF-')return fail();
    const frame=document.createElement('iframe');
    frame.title=f.name;$('stage').className='browserPDF';frame.src=objectURL=URL.createObjectURL(new Blob([f.file],{type:'application/pdf'}));
    content.replaceChildren(frame);ready();return;
  }
  previewBlob(f.file,ticket,f);
}
let waitFallback,folderUnavailable=false;
function show(p=0){
  clearTimeout(waitFallback);fileInfo(false);Motion.spring();
  folderUnavailable=false;pendingPlay=false;const ticket=++epoch;page=p;
  if(mode==='native'&&!current())send('stop',{ticket});
  clearFormats();activeWorker?.terminate();activeWorker=null;
  if(objectURL)URL.revokeObjectURL(objectURL); objectURL=null;
  viewer?.clear();$('mesh').hidden=$('tools').hidden=$('pages').hidden=true;
  $('stage').className='';$('hint').textContent='';loaded=false;
  const f=current();$('source').textContent=$('source').title;updateStatus();$('badge').hidden=$('expand').hidden=!f;
  if(!f){
    Motion.focus(false);
    $('name').textContent=kept+' kept  ·  '+pending.length+' queued';
    $('identity').disabled=true;$('summary').textContent='';$('identity').title='';
    $('fullName').textContent='';Motion.enter();
    $('meta').textContent='';
    if(other.length){
      message('Type complete',other.length.toLocaleString()+' more files to sort');
      const button=document.createElement('button');button.textContent='Continue with all types';
      button.onclick=()=>filterTo(null);content.firstElementChild.append(button);
      return;
    }
    if(levels.length){
      message(total?'Folder reviewed':'No visible items','Press Esc to return to the parent folder.');
      const go=document.createElement('button');go.textContent='Go back';go.onclick=upLevel;
      content.firstElementChild.append(go);return;
    }
    message(total?'All caught up':'No files found',pending.length?'Review your Trash list or undo a decision.':'Open a folder to start a new session.');
    if(mode==='demo'&&!pending.length){
      const again=document.createElement('button');again.textContent='Replay demo';again.onclick=practice;
      content.firstElementChild.append(again);
    }
    return;
  }
  $('identity').disabled=false;$('identity').title='File details (I)';
  $('fullName').textContent=f.path||f.name;
  $('name').textContent=f.name;$('name').title=f.path||f.name;
  const path=f.path||f.name;
  const parent=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
  $('source').textContent=parent?(mode==='native'?$('source').title+' / '+parent:parent):$('source').title;
  details();
  $('kind').textContent=f.folder?'FOLDER':ext(f).toUpperCase().slice(0,12)||'FILE';
  icon($('badge').firstElementChild,f.folder?'folder':model(f)?'cube':has(mediaTypes,ext(f))?'wave':has(imageTypes,ext(f))?'image':'doc');
  content.replaceChildren();
  setTimeout(()=>{if(ticket===epoch&&!loaded&&!content.children.length)message('Loading…')},280);
  waitFallback=setTimeout(()=>{
    if(epoch===ticket && !loaded && f.folder){message('Reading folder…','Wait for the contents before deciding.');return}
    if(epoch===ticket && !loaded){message('Still loading…','You can move on with the arrow keys.');ready()}
  },12000);
  if(f.folder&&mode!=='native'){
    const files=f.children||[];folderCard({count:files.length,visible:files.length,files});return
  }
  if(mode==='demo'){
    try {
      if(model(f))showMesh(Mesh.sample(f.id));
      else previewBlob(new Blob([ext(f)==='svg'?sampleArt():sampleWave()]),ticket,f);
    }catch{fail()}
  } else if(mode==='native')send('preview',{id:f.id,ticket,page});
  else webPreview(f,ticket).catch(()=>{if(ticket===epoch)fail()});
}
function modal(title,body,label,action,danger=false){
  $('title').textContent=title;$('body').textContent=body;
  $('list').replaceChildren();
  $('cancel').hidden=!action;$('ok').textContent=label;
  $('ok').className=danger?'solid danger':'solid';
  $('ok').disabled=false;
  $('ok').onclick=()=>{$('modal').close();action?.()};
  $('modal').showModal();
}
$('cancel').onclick=()=>$('modal').close();
function review(){
  if(!pending.length||busy||$('modal').open)return;
  activeMedia?.pause();
  const real=mode==='native';
  const selection=new Set(pending.map(f=>f.id));
  const folders=pending.filter(f=>f.folder).length;
  modal('Review Trash',real?'Checked files will move to the macOS Trash. Unchecked files stay on this list.':'This is a practice run. No files will move. Unchecked files stay on this list.',
    real?'Move to Trash':'Simulate Trash',()=>{
      if(!selection.size)return;
      if(real){busy=true;updateStatus();send('trash',{ids:[...selection]})}
      else committed([...selection],[]);
    },real);
  if(folders)$('body').textContent=folders+(folders===1?' entire folder':' entire folders')+' queued. This includes hidden items, nested folders and any files you marked Keep inside.'+(real?' Uncheck anything you want to leave queued.':' Simulation only.');
  const buttonText=()=>{ $('ok').textContent=(real?'Move to Trash':'Simulate Trash')+' ('+selection.size.toLocaleString()+')' };
  buttonText();
  for(const f of pending){
    const row=document.createElement('label'),check=document.createElement('input');
    check.type='checkbox';check.checked=true;
    check.onchange=()=>{if(check.checked)selection.add(f.id);else selection.delete(f.id);$('ok').disabled=!selection.size;buttonText()};
    const label=document.createElement('span');
    label.textContent=(f.folder?'ENTIRE FOLDER   ·   ':'')+(f.path||f.name);
    if(f.folder)row.className='whole';
    row.append(check,label);
    if(!f.folder&&f.size!=null){
      const fileSize=document.createElement('small');fileSize.textContent=size(f.size);row.append(fileSize);
    }$('list').append(row);
  }
}
function committed(ids,failed){
  busy=false;const moved=new Set(ids);
  pending=pending.filter(f=>!moved.has(f.id));
  if(ids.length)invalidateHistory();
  updateStatus();
  if(!current())show();
  if(failed.length)modal('Some files stayed in place',failed.slice(0,6).join('\n')+'\nReopen the folder to refresh changed files.','Close');
  else Motion.toast(mode==='native'?ids.length+' moved to Trash':'Practice only · No files moved');
}
// The native host sends inert JSON data and accepts only IDs from the chosen folder.
window.receive=m=>{
  if(m.action==='folder')start(m.name,m.files,'native');
  if(m.action==='busy'){busy=m.value;if(!busy)Motion.toast('');updateStatus()}
  if(m.action==='error'){busy=false;updateStatus();modal('Folder unavailable',m.reason,'Close')}
  if(m.action==='done')committed(m.ids,m.failed);
  if(m.ticket!==epoch)return;
  if(m.action==='audioReady'){createNativeAudio(m);return}
  if(m.action==='audioState'&&activeMedia?.native){activeMedia.sync(m.time,m.playing);return}
  if(m.action==='peaks'&&activeMedia?.native){paintPeaks(m.levels,activeMedia,activeMedia.wave,m.ticket);return}
  if(m.action==='audioError'){
    if(activeMedia?.native)Motion.toast(m.reason);
    else{message('Audio unavailable',m.reason);ready()}
    return
  }
  if(m.action==='children'){openLevel(m.files);return}
  if(m.action==='directory'){folderCard(m);return}
  if(m.action==='folderError'||(m.action==='missing'&&current()?.folder)){
    message('Folder unavailable',m.reason||'This folder changed. Reopen it to refresh.');
    folderUnavailable=true;ready();return
  }
  if(m.action==='text'){
    const pre=document.createElement('pre');pre.textContent=m.data;content.replaceChildren(pre);
    if(current().size>160000)details('First 160 KB');
    ready();
  }
  if(m.action==='image')picture('data:image/png;base64,'+m.data,epoch,m.pages);
  if(['mesh','blob','archive'].includes(m.action)){
    try{
      const raw=atob(m.data),bytes=new Uint8Array(raw.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
      if(m.action==='mesh')renderBuffer(bytes.buffer,epoch);
      if(m.action==='blob')previewBlob(new Blob([bytes]),epoch,current());
      if(m.action==='archive')archive(bytes.buffer,current());
    }catch{fallback(epoch)}
  }
  if(m.action==='missing')fail();
};
function choose(files=false){
  menu(false);
  if(busy||$('modal').open)return;
  const pick=()=>{
    if(bridge)send('choose',{deep:$('deep').checked});
    else {const input=$(files?'filepicker':'picker');input.value='';input.click()}
  };
  activeMedia?.pause();
  if(mode!=='demo'&&(pending.length||historyStack.length||levels.length||sessions.size))modal('Switch folders?','Opening another folder clears this session’s decisions. No files will move.','Continue',pick);
  else pick();
}
function webOpen(input){
  const files=Array.from(input.files);
  if(!files.length)return;
  const folder=files[0].webkitRelativePath?.split('/')[0]||'Selected files';
  const items=files.map((file,id)=>({file,id,name:file.name,size:file.size,time:file.lastModified,
    path:file.webkitRelativePath?file.webkitRelativePath.split('/').slice(1).join('/'):file.name})).filter(item=>{
      const parts=item.path.split('/');
      return !parts.some(p=>p.startsWith('.'))&&!parts.slice(0,-1).some(p=>/\.app$/i.test(p));
    });
  items.sort((a,b)=>a.path.localeCompare(b.path,undefined,{numeric:true}));
  start(folder,$('deep').checked?items:grouped(items),'web');
}
$('auto').onchange=()=>setAuto($('auto').checked);
$('back').onclick=upLevel;
$('files').hidden=!!bridge;
$('files').onclick=()=>choose(true);$('folder').onclick=()=>choose();
for(const id of ['picker','filepicker'])$(id).onchange=()=>webOpen($(id));
for(const a of ['trash','keep','later'])$(a).onclick=()=>decide(a);
$('undo').onclick=undo;$('review').onclick=review;
$('reveal').onclick=()=>{if(current()&&mode==='native')send('reveal',{id:current().id})};
$('expand').onclick=()=>{if(current())Motion.focus(!document.body.classList.contains('big'))};
$('plus').onclick=()=>viewer.magnify(1.2);$('minus').onclick=()=>viewer.magnify(1/1.2);$('reset').onclick=()=>viewer.reset();
$('previous').onclick=()=>{if(page>0)show(page-1)};$('next').onclick=()=>{if(page+1<pageCount)show(page+1)};
$('help').onclick=()=>{
  menu(false);
  modal('Keyboard shortcuts','','Done');
  for(const [key,label] of [['Return','Step into a folder'],['Esc','Exit focus or return to parent'],['A','Toggle audio autoplay'],['↓','Restart sound'],['←','Queue for Trash'],['↑','Decide later'],['→','Keep'],['⌘ Z','Undo'],['Space','Toggle focus mode'],['I','File details'],['F','Filter by type'],['B','Change image background'],['P','Play or pause'],['[  ]','Previous or next PDF page on Mac'],['⌘ O','Open folder'],['⌘ R','Show in Finder on Mac'],['⌘ Return','Review Trash']]){
    const line=document.createElement('div'),cap=document.createElement('kbd');line.className='shortcut';
    cap.textContent=key;line.append(label,cap);$('list').append(line);
  }
};
window.addEventListener('keydown',e=>{
  if($('modal').open||$('types').open||busy)return;
  if(!$('details').hidden&&['Escape','i'].includes(e.key)){fileInfo(false);return}
  if(!$('options').hidden){
    if(e.key==='Escape'){menu(false);$('more').focus()}
    return;
  }
  if(e.key===' '&&e.target?.className==='play')return;
  if(e.key==='Enter'&&!e.metaKey&&!e.ctrlKey&&e.target?.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&e.target.closest('#options,.directory,.empty'))return;
  const key=e.key, cmd=e.metaKey||e.ctrlKey;
  const actions=cmd?{z:undo,o:()=>choose(),Enter:review,r:()=>$('reveal').click()}:
    {Enter:enterFolder,Backspace:upLevel,i:()=>{if(document.body.classList.contains('big'))Motion.focus(false);$('identity').click()},f:()=>$('filter').click(),b:()=>{if(!$('backdrop').hidden)$('backdrop').click()},
      p:()=>playKey(),a:()=>setAuto(!$('auto').checked),ArrowDown:()=>playKey(true),
      ArrowLeft:()=>decide('trash'),ArrowRight:()=>decide('keep'),ArrowUp:()=>decide('later'),
      ' ':()=>$('expand').click(),Escape:()=>document.body.classList.contains('big')?Motion.focus(false):upLevel(),'?':()=>$('help').click(),
      '[':()=>{if(!$('pages').hidden)$('previous').click()},']':()=>{if(!$('pages').hidden)$('next').click()}};
  if(Object.hasOwn(actions,key)&&!e.altKey){
    e.preventDefault(); if(!e.repeat) actions[key]();
  }
});
Motion.bind();
function practice(){
  start('Sample files',[{id:0,name:'Helix vase.stl',size:1641684},{id:2,name:'Orbit.svg'},
    {id:3,name:'Glass chime.wav',size:132344},{id:1,name:'Knurled sleeve.obj'}],'demo');
}
practice();
