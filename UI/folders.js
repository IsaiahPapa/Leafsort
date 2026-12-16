// Each level keeps its own cursor, filter and undo stack. Trash review spans levels.
const levels=[], sessions=new Map();
function resetLevels(){
  levels.length=0;sessions.clear();
}
function stateAtLevel(){
  return {queue,cursor,other,typeFilter,total,kept,historyStack};
}
function loadLevel(s){
  ({queue,cursor,other,typeFilter,total,kept,historyStack}=s);
  busy=false;Motion.toast('');show();
}
function levelInfo(){
  $('back').hidden=!levels.length;
  $('back').disabled=busy;
  if(levels.length){
    const f=levels.at(-1).folder;
    $('levelName').textContent=f.name;
    $('back').title='Return to '+(levels.at(-2)?.folder.name||$('source').title)+' (Esc)';
  }
}
function enterFolder(){
  const f=current();
  if(!f?.folder||busy||$('modal').open||$('types').open)return;
  if(sessions.has(f.id)||mode!=='native')return openLevel(f.children||[]);
  busy=true;updateStatus();send('enter',{id:f.id,ticket:epoch});
}
function openLevel(items){
  const folder=current();
  if(!folder?.folder)return;
  levels.push({folder,parent:stateAtLevel()});
  const next=sessions.get(folder.id)||{queue:items.slice(),cursor:0,other:[],typeFilter:null,total:items.length,kept:0,historyStack:[]};
  sessions.delete(folder.id);
  loadLevel(next);
}
function upLevel(){
  if(!levels.length||busy)return;
  const {folder,parent}=levels.pop();
  sessions.set(folder.id,stateAtLevel());
  loadLevel(parent);
}
function invalidateHistory(){
  historyStack=[];
  for(const {parent} of levels)parent.historyStack=[];
  for(const item of sessions.values())item.historyStack=[];
}
function nested(item,folder){
  return !!folder.folder&&!!item.path&&item.path.startsWith(folder.path+'/');
}
function folderCard(data){
  const f=current();
  if(!f?.folder)return;
  const wrap=document.createElement('section');wrap.className='directory';
  const panel=document.createElement('div');panel.className='folderShape';
  const sheet=document.createElement('div');sheet.className='sheet';
  for(const file of data.files.slice(0,3)){
    const row=document.createElement('span'),i=document.createElement('i'),name=document.createElement('span');
    icon(i,file.folder?'folder':'doc');name.textContent=file.name;row.append(i,name);sheet.append(row);
  }
  panel.append(sheet);
  const caption=document.createElement('strong');
  caption.textContent=f.name;caption.title=f.path;
  const sub=document.createElement('div');sub.className='folderNote';
  const extra=data.count-data.visible;
  const staged=pending.filter(x=>nested(x,f)).length;
  sub.textContent=data.count.toLocaleString()+' immediate item'+(data.count===1?'':'s')+(extra?' · '+extra+' hidden or skipped':'')+(staged?' · '+staged+' queued inside':'');
  const enter=document.createElement('button');enter.className='enter';enter.textContent='Step inside';
  const cap=document.createElement('kbd');cap.textContent='↵';enter.append(cap);enter.onclick=enterFolder;
  const note=document.createElement('small');note.textContent='← queues the entire folder   ·   → leaves it in place';
  wrap.append(panel,caption,sub,enter,note);content.replaceChildren(wrap);
  $('hint').textContent='Trash includes all contents. Enter to inspect.';details('Folder');ready();
}
function grouped(items){
  const root=[],folders=new Map();
  for(const item of items){
    const parts=item.path.split('/');parts.pop();
    let target=root,path='';
    for(const name of parts){
      path=path?path+'/'+name:name;
      if(!folders.has(path)){
        const f={folder:true,id:'dir:'+path,path,name,children:[]};
        folders.set(path,f);target.push(f);
      }
      target=folders.get(path).children;
    }
    target.push(item);
  }
  for(const list of [root,...Array.from(folders.values(),f=>f.children)])list.sort((a,b)=>Number(!!b.folder)-Number(!!a.folder));
  return root;
}
