// ZIP directory preview. Read a bounded tail, never open or extract an entry.
function zipIndex(buffer, fileSize) {
  const view=new DataView(buffer), n=buffer.byteLength;
  const u16=p=>view.getUint16(p,true), u32=p=>view.getUint32(p,true);
  let end=n-22;
  for(;end>=Math.max(0,n-65557);end--){
    if(u32(end)===0x06054b50 && end+22+u16(end+20)===n)break;
  }
  if(end<Math.max(0,n-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('Invalid ZIP');
  const count=u16(end+10),length=u32(end+12),offset=u32(end+16)-(fileSize-n);
  if(count===65535 || offset<0 || offset+length!==end)throw Error('Directory too large');
  const rows=[],decoder=new TextDecoder();
  let at=offset;
  for(let i=0;i<Math.min(count,400);i++){
    if(at+46>end||u32(at)!==0x02014b50)throw Error('Invalid member');
    const nameLength=u16(at+28),next=at+46+nameLength+u16(at+30)+u16(at+32);
    if(next>end)throw Error('Truncated ZIP');
    const name=decoder.decode(new Uint8Array(buffer,at+46,Math.min(nameLength,1024))).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'�');
    rows.push({name,bytes:u32(at+24),folder:name.endsWith('/')});
    at=next;
  }
  return {count,rows};
}
if(typeof module!=='undefined')module.exports=zipIndex;
const imageTypes={svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',avif:'image/avif',bmp:'image/bmp',ico:'image/x-icon',gif:'image/gif',heic:'image/heic'};
const mediaTypes={wave:'audio/wav',aif:'audio/aiff',aiff:'audio/aiff',caf:'audio/x-caf',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',opus:'audio/ogg',ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mpeg:'video/mpeg'};
const fonts=['otf','ttf','woff','woff2'];
const textTypes='txt md csv log json swift js py xml html css ts tsx jsx yml yaml scss less ino ini sh ppd srt vtt php sql scad mtl lua lock h c cpp patch ndjson tex tsv gltf webmanifest ics gcode rs toml'.split(' ');
const has=(map,key)=>Object.prototype.hasOwnProperty.call(map,key);
let activeMedia=null, face=null, backdrop=0;
function clearFormats(){
  if(activeMedia){
    if(activeMedia.native){activeMedia=null;return}
    activeMedia.onloadedmetadata=null;activeMedia.onerror=null;activeMedia.pause();activeMedia.removeAttribute('src');activeMedia.load();
    activeMedia=null;
  }
  if(face){document.fonts.delete(face);face=null}
  $('backdrop').hidden=true;
}
function setBackdrop(){
  $('stage').className=['','light','dark','grid'][backdrop];
}
function archive(buffer,f){
  const {count,rows}=zipIndex(buffer,f.size);
  const pane=document.createElement('div');pane.className='archive';
  for(const row of rows){
    const entry=document.createElement('div'),i=document.createElement('i'),label=document.createElement('span'),bytes=document.createElement('small');
    icon(i,row.folder?'folder':'doc');label.textContent=row.name;label.title=row.name;
    bytes.textContent=row.folder?'Folder':row.bytes===4294967295?'—':size(row.bytes);
    entry.append(i,label,bytes);pane.append(entry);
  }
  if(!count)message('Empty archive');
  else content.replaceChildren(pane);
  details((count>400?'First 400 of ':'')+count.toLocaleString()+' entries');ready();
}
function previewFont(blob,ticket){
  const font=face=new FontFace('SortPreview'+ticket,'url("'+(objectURL=URL.createObjectURL(blob))+'")');
  font.load().then(()=>{
    if(ticket!==epoch)return;
    document.fonts.add(font);
    const box=document.createElement('div'),line=document.createElement('div');
    box.className='specimen';box.style.fontFamily=font.family;box.textContent='Aa Gg Rr';
    line.textContent='Leafsort   0123456789';box.append(line);
    content.replaceChildren(box);ready();
  }).catch(()=>fallback(ticket));
}
function audioPlayer(el,wrap,waves,ticket){
  const controls=document.createElement('div'),toggle=document.createElement('button');
  const now=document.createElement('span'),totalTime=document.createElement('span');
  const line=document.createElement('input'),bar=document.createElement('div');
  const fmt=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'–:––';
  line.type='range';line.min=0;line.max=1000;line.value=0;
  line.setAttribute('aria-label','Playback position');
  controls.className='transport';bar.className='seek';
  toggle.title='Play or pause (P)';toggle.className='play';
  const state=()=>{
    const playing=!el.paused&&!el.ended;
    toggle.setAttribute('aria-label',playing?'Pause':'Play');
    toggle.innerHTML=playing?'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>':
      '<svg viewBox="0 0 24 24"><path d="M7 4q0-1 1-.5l13 8q1 .5 0 1l-13 8Q7 21 7 20Z"/></svg>';
  };
  const update=()=>{
    if(ticket!==epoch)return;
    now.textContent=fmt(el.currentTime||0);totalTime.textContent=fmt(el.duration);
    const fraction=el.duration?el.currentTime/el.duration:0;
    line.value=Math.round(fraction*1000);
    bar.style.setProperty('--played',(fraction*100)+'%');
    waves.style.setProperty('--played',(fraction*100)+'%');
  };
  el.onplay=el.onpause=el.onended=state;
  el.ontimeupdate=el.ondurationchange=update;
  line.oninput=()=>{if(el.duration){el.currentTime=line.value/1000*el.duration;update()}};
  line.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))e.stopPropagation()};
  toggle.onclick=()=>el.paused?el.play().catch(()=>Motion.toast('Audio playback unavailable')):el.pause();
  state();update();
  bar.append(line);controls.append(toggle,now,bar,totalTime);
  el.hidden=true;el.controls=false;wrap.append(controls);
}

function previewMedia(blob,ticket,type,converted=false){
  const audio=type.startsWith('audio');
  const el=activeMedia=document.createElement(audio?'audio':'video');
  const wrap=document.createElement('div');
  const waves=document.createElement('canvas');
  if(audio){
    wrap.className='sound';waves.width=1400;waves.height=280;waves.hidden=true;
    wrap.append(waves,el);content.replaceChildren(wrap);
  } else content.replaceChildren(el);
  el.controls=true;el.preload='metadata';el.playsInline=true;
  if(audio)audioPlayer(el,wrap,waves,ticket);
  el.onerror=async()=>{
    if(ticket!==epoch)return;
    if(!converted&&type==='audio/wav'&&blob.size<=33554432){
      try{
        const bytes=await blob.arrayBuffer();
        if(ticket!==epoch)return;
        const data=pcmWave(bytes);
        clearFormats();URL.revokeObjectURL(objectURL);
        previewMedia(new Blob([data],{type:'audio/wav'}),ticket,type,true);return;
      }catch{}
    }
    if(audio){
      clearFormats();message('Audio could not be decoded',mode==='native'?'Press ⌘R to inspect it in Finder.':'Try native playback in the Mac app.');ready();
    }else fallback(ticket);
  };
  el.onloadedmetadata=()=>{
    if(ticket!==epoch)return;
    const t=Math.round(el.duration);
    if(Number.isFinite(t))details(Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
    ready();
    if(audio)maybePlay(el);
    if(audio&&t>0&&t<=300&&blob.size<=16000000)drawWave(blob,el,waves,ticket).catch(()=>{});
  };
  el.src=objectURL=URL.createObjectURL(blob);
}
async function drawWave(blob,el,canvas,ticket){
  const ctx=new OfflineAudioContext(1,1,12000);
  const data=await ctx.decodeAudioData(await blob.arrayBuffer());
  if(ticket!==epoch)return;
  const samples=data.getChannelData(0),levels=[];
  const count=175;
  for(let i=0;i<count;i++){
    let peak=0;
    for(let j=Math.floor(i*samples.length/count);j<(i+1)*samples.length/count;j++)peak=Math.max(peak,Math.abs(samples[j]));
    levels.push(Math.sqrt(peak));
  }
  paintPeaks(levels,el,canvas,ticket);
}
function paintPeaks(levels,el,canvas,ticket){
  const count=levels.length;
  const g=canvas.getContext('2d');
  const max=Math.max(.001,...levels);
  function paint(){
    if(ticket!==epoch)return;
    g.clearRect(0,0,1400,280);g.fillStyle=getComputedStyle(canvas).color;
    levels.forEach((v,i)=>{
      g.globalAlpha=i/count<=el.currentTime/el.duration?1:.30;
      const h=4+268*v/max;
    if(g.roundRect){g.beginPath();g.roundRect(i*8,140-h/2,5,h,2.5);g.fill()}
    else g.fillRect(i*8,140-h/2,5,h);
    });
  }
  canvas.hidden=false;paint();
  canvas.onclick=e=>el.currentTime=el.duration*e.offsetX/canvas.clientWidth;
  el.addEventListener('timeupdate',paint);
}
function previewBlob(blob,ticket,f){
  const type=ext(f);
  if(has(imageTypes,type)) {
    // SVG is an image source, never inserted into the page as live markup.
    const src=blob.slice(0,blob.size,imageTypes[type]);
    picture(objectURL=URL.createObjectURL(src),ticket);
  } else if(has(mediaTypes,type))previewMedia(blob.slice(0,blob.size,mediaTypes[type]),ticket,mediaTypes[type]);
  else if(fonts.includes(type))previewFont(blob,ticket);
  else fallback(ticket);
}

// Local examples for the practice queue.
function sampleWave(){
  const hz=22050, n=hz*3, data=new ArrayBuffer(44+n*2), v=new DataView(data);
  const str=(i,s)=>[...s].forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)));
  const word=(i,val)=>v.setUint16(i,val,true);
  const long=(i,val)=>v.setUint32(i,val,true);
  str(0,'RIFF');long(4,36+n*2);str(8,'WAVEfmt ');long(16,16);word(20,1);word(22,1);
  long(24,hz);long(28,hz*2);word(32,2);word(34,16);str(36,'data');long(40,n*2);
  const notes=[[0,392],[.22,493.88],[.41,587.33],[.72,739.99],[1.1,1174.66]];
  for(let i=0;i<n;i++){
    let value=0;
    for(const [start,h] of notes){
      const t=i/hz-start;if(t<0)continue;
      const a=2*Math.PI*h*t;
      value+=Math.min(1,t*110)*Math.exp(-3.8*t)*(.76*Math.sin(a)+.21*Math.sin(a*2.01)+.03*Math.sin(a*4.06));
    }
    v.setInt16(44+2*i,Math.round(value*13200),true);
  }
  return data;
}
function sampleArt(){
  let lines='';
  for(let i=0;i<56;i++){
    const angle=i*360/56;
    lines+='<ellipse cx="250" cy="179" rx="90" ry="141" transform="rotate('+angle+' 250 250)" stroke="hsl('+(210+i*.68)+',80%,'+(53+Math.cos(i*.112)*13)+'%)"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" viewBox="0 0 500 500" fill="none" stroke-width="1.8">'+lines+'</svg>';
}
