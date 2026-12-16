// The decision is committed synchronously. The animation owns a visual copy only.
// No command, file read, or queue update waits for a transition to finish.
const Motion=(()=>{
  const reduce=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ease='cubic-bezier(.2,.8,.22,1)';
  const fly='cubic-bezier(.28,.07,.38,1)';
  let entrance,drag=0,resetTimer,idleTimer,toastTimer,focusTimer;
  let outgoing=null,arrive=null,lastDecision=0,pace=1;
  const surface=()=>$('surface');
  const enabled=()=>!reduce()&&typeof surface().animate==='function';
  const sign=a=>a==='trash'?-1:a==='keep'?1:0;
  const tilt=x=>'translate3d('+x+'px,0,0) rotate('+x*.022+'deg)';
  function run(el,frames,duration,options={}){
    if(!enabled())return null;
    return el.animate(frames,{duration,easing:ease,...options});
  }
  function wake(){
    clearTimeout(idleTimer);
    document.body.classList.remove('quiet');
    document.body.classList.add('awake');
    idleTimer=setTimeout(()=>{
      document.body.classList.remove('awake');
      if($('options').hidden && $('details').hidden)document.body.classList.add('quiet');
    },1750);
  }
  function toast(text){
    clearTimeout(toastTimer);
    $('notice').textContent=text;
    $('notice').classList.toggle('visible',!!text);
    if(text)toastTimer=setTimeout(()=>$('notice').classList.remove('visible'),1900);
  }
  function shift(x){
    clearTimeout(resetTimer);
    drag=x;
    if(enabled())surface().style.transform=tilt(x);
    $('keep').classList.toggle('suggest',x>14);
    $('trash').classList.toggle('suggest',x< -14);
  }
  function spring(){
    const x=drag;shift(0);surface().style.transform='';
    if(x)run(surface(),[{transform:tilt(x)},{transform:tilt(-x*.045),offset:.7},{transform:'none'}],240);
  }
  function copyPreview(){
    const node=document.createElement('div');
    node.className='flight '+$('stage').className;
    if(!$('mesh').hidden){
      const canvas=document.createElement('canvas');canvas.className='meshCopy';
      viewer.capture(canvas);node.append(canvas);
    }else{
      const source=content.firstElementChild;
      if(!source || source.tagName==='IFRAME' || source.tagName==='VIDEO')return null;
      const frame=document.createElement('div');frame.className='copy';
      const top=source.scrollTop;
      // Move the live image or waveform to the outgoing layer. No large image copy.
      frame.append(source);node.append(frame);
      $('flights').append(node);source.scrollTop=top;
      return node;
    }
    $('flights').append(node);
    return node;
  }
  function exit(action,undo=false){
    const now=performance.now();
    pace=now-lastDecision<260 ? .67 : 1;lastDecision=now;
    const from=drag;
    shift(0);surface().style.transform='';
    entrance?.cancel();
    outgoing?.();outgoing=null;
    arrive={action,undo,at:now};
    if(!enabled())return;
    let layer;
    try{layer=copyPreview()}catch{return}
    if(!layer)return;
    const prevURL=objectURL;objectURL=null;
    const x=sign(action)*Math.min(460,innerWidth*.4),y=action==='later'?-innerHeight*.42:16;
    const end=undo?'scale(.88) translateY(10px)':
      'translate3d('+x+'px,'+y+'px,0) rotate('+sign(action)*7+'deg) scale(.87)';
    const anim=run(layer,[{transform:tilt(from),opacity:1},{transform:end,opacity:0}],(undo?155:232)*pace,{easing:fly,fill:'forwards'});
    let released=false;
    const done=()=>{
      if(released)return;
      released=true;layer.remove();
      if(prevURL)URL.revokeObjectURL(prevURL);
      if(outgoing===done)outgoing=null;
    };
    outgoing=done;anim.onfinish=done;anim.oncancel=done;
  }
  function enter(){
    entrance?.cancel();
    const a=arrive;arrive=null;
    if(!enabled())return;
    const delay=a?Math.max(0,75*pace-(performance.now()-a.at)):0;
    const offset=a?.undo?
      'translate3d('+sign(a.action)*Math.min(230,innerWidth*.28)+'px,'+(a.action==='later'?-140:0)+'px,0) scale(.94) rotate('+sign(a.action)*3+'deg)':
      'translateY(9px) scale('+(a?'.91':'.975')+')';
    entrance=run(surface(),[
      {opacity:0,transform:offset},
      {opacity:1,transform:'translateY(-.6px) scale(1.004)',offset:.78},
      {opacity:1,transform:'none'}
    ],a?332*pace:270,{delay,fill:'backwards'});
    run($('identity'),[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],220*pace);
  }
  function press(action){
    const b=$(action);
    if(!enabled())return;
    b.getAnimations().forEach(a=>{if(a.id==='response')a.cancel()});
    const sequence=run(b,[{transform:'scale(.94)',backgroundColor:getComputedStyle(b).getPropertyValue('--tint').trim()||'rgba(78,116,226,.11)'},{transform:'scale(1.03)',offset:.6},{transform:'none',backgroundColor:'transparent'}],350);
    sequence.id='response';
    if(action==='trash')run($('nTrash'),[{transform:'scale(.7)'},{transform:'scale(1.18)',offset:.6},{transform:'none'}],255,{delay:65});
  }
  function focus(value){
    const body=document.body;
    if(body.classList.contains('big')===value)return;
    const stage=$('stage'),old=stage.getBoundingClientRect();
    body.classList.toggle('big',value);
    $('expand').setAttribute('aria-pressed',String(value));
    icon($('expand').firstElementChild,value?'contract':'expand');
    if(value && document.activeElement?.closest('header,footer'))document.activeElement.blur();
    clearTimeout(focusTimer);
    if(value){
      body.classList.remove('awake');
      focusTimer=setTimeout(()=>body.classList.remove('awake'),500);
    }else wake();
    const rect=stage.getBoundingClientRect();
    const factor=Math.min(old.width,old.height)/Math.min(rect.width,rect.height);
    run(stage,[{transform:'translateY('+(old.top+old.height/2-rect.top-rect.height/2)+'px) scale('+factor+')'},{transform:'none'}],365);
  }
  function bind(){
    window.addEventListener('pointermove',wake,{passive:true});
    window.addEventListener('pointerdown',wake,{passive:true});
    window.addEventListener('focusin',wake);
    window.addEventListener('blur',spring);
    let last=0,distance=0,sent=false;
    $('stage').addEventListener('wheel',e=>{
      if($('modal').open||$('types').open||!$('options').hidden||!$('details').hidden||e.ctrlKey||e.altKey||e.shiftKey||!e.deltaX||Math.abs(e.deltaX)<Math.abs(e.deltaY)*2)return;
      e.preventDefault();e.stopPropagation();
      const now=performance.now();
      if(now-last>340){sent=false;distance=0}
      last=now;
      if(sent||busy||!loaded||!current()||current().folder)return;
      distance-=e.deltaX*(e.deltaMode===1?16:1);
      shift(Math.tanh(distance/140)*88);
      if(Math.abs(distance)>115){
        sent=true;decide(distance<0?'trash':'keep');
      }else resetTimer=setTimeout(()=>{spring();distance=0},115);
    },{capture:true,passive:false});
    let pointer=null;
    surface().addEventListener('pointerdown',e=>{
      if(!loaded||busy||!current()||current().folder||e.button!==0||!e.isPrimary||!$('mesh').hidden||e.target.closest('pre,video,audio,button,.archive,.sound,iframe'))return;
      e.preventDefault();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,ticket:epoch};
      surface().setPointerCapture(e.pointerId);
    });
    surface().addEventListener('pointermove',e=>{
      if(!pointer||e.pointerId!==pointer.id||pointer.ticket!==epoch)return;
      const dx=e.clientX-pointer.x;
      if(Math.abs(dx)>Math.abs(e.clientY-pointer.y))shift(dx*.72);
    });
    surface().addEventListener('pointerup',e=>{
      if(!pointer||e.pointerId!==pointer.id)return;
      const valid=pointer.ticket===epoch;
      pointer=null;
      if(valid&&Math.abs(drag)>Math.min(96,innerWidth*.14))decide(drag<0?'trash':'keep');
      else spring();
    });
    surface().addEventListener('lostpointercapture',()=>{if(pointer){pointer=null;spring()}});
  }
  return {bind,enter,exit,press,focus,wake,toast,spring};
})();
