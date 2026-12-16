// The Mac player holds its file URL in Swift. Only playback commands, clock
// sync and waveform envelopes cross the bridge.
let pendingPlay=false;
function createNativeAudio(m){
  const ticket=m.ticket,id=current().id;
  const control=(op,time=0)=>send('audioControl',{ticket,id,op,time});
  let seconds=0;
  const el=activeMedia={
    native:true,duration:m.duration,paused:true,ended:false,events:{},
    get currentTime(){return seconds},
    set currentTime(t){seconds=t;control('seek',t)},
    play(){this.paused=false;this.ended=false;this.onplay?.();control('play');return Promise.resolve()},
    pause(){this.paused=true;this.onpause?.();control('pause')},
    sync(t,playing){
      const changed=this.paused===playing;
      seconds=t;this.paused=!playing;this.ontimeupdate?.();
      if(changed)this.onplay?.();
      this.events.timeupdate?.()
    },
    addEventListener(k,f){this.events[k]=f}
  };
  const wrap=document.createElement('div'),wave=document.createElement('canvas');
  wave.width=1400;wave.height=280;wave.hidden=true;el.wave=wave;
  wrap.className='sound';wrap.append(wave);content.replaceChildren(wrap);
  audioPlayer(el,wrap,wave,ticket);
  const t=Math.floor(m.duration);
  details(Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
  ready();maybePlay(el);
}
function maybePlay(el){
  const shouldPlay=pendingPlay||$('auto').checked;
  pendingPlay=false;
  if(shouldPlay&&!$('modal').open&&!$('types').open&&!busy)
    el.play().catch(()=>Motion.toast('Press P to start playback'));
}
function playKey(restart=false){
  if(!activeMedia){
    if(current()&&!loaded&&isSound(current()))pendingPlay=true;
    return;
  }
  if(restart)activeMedia.currentTime=0;
  if(restart||activeMedia.paused)activeMedia.play().catch(()=>Motion.toast('Playback unavailable'));
  else activeMedia.pause();
}
function isSound(f){return !f.folder&&['wav','wave','aiff','aif','caf','mp3','m4a','ogg','opus'].includes(ext(f))}
function setAuto(value){
  $('auto').checked=value;$('autoState').hidden=!value;
  Motion.toast(value?'Audio autoplay on':'Audio autoplay off');
  if(current()&&isSound(current())&&activeMedia){
    if(value&&activeMedia.paused)playKey();
    if(!value)activeMedia.pause();
  }
}

// Browser fallback for PCM, float and WAVE_FORMAT_EXTENSIBLE files. Repack as
// 16-bit PCM when the source exceeds what the HTML media decoder can load.
function pcmWave(input){
  const v=new DataView(input),n=v.byteLength;
  const u32=i=>v.getUint32(i,true),u16=i=>v.getUint16(i,true);
  if(n<44||u32(0)!==0x46464952||u32(8)!==0x45564157)throw Error('Invalid RIFF');
  let span=0,pos=0,fmt=0,format=0;
  for(let i=12;i+8<=n;){
    const code=u32(i),length=u32(i+4);i+=8;
    if(code===0x20746d66&&length>=16&&length<=n-i){
      fmt=i;format=u16(i);
      if(format===65534&&length>=40)format=u16(i+24);
    }else if(code===0x61746164){span=Math.min(length,n-i);pos=i}
    if(fmt&&pos)break;
    i+=length+(length&1);
  }
  if(!fmt||!pos||![1,3].includes(format))throw Error('Unsupported WAV');
  const rate=u32(fmt+4),channels=u16(fmt+2),width=u16(fmt+14)/8,stride=u16(fmt+12);
  if(!channels||channels>32||!(format===3?[4,8]:[1,2,3,4]).includes(width)||stride<width*channels||!rate||rate>768000)throw Error('Invalid format');
  const frames=Math.floor(span/stride),outCh=Math.min(2,channels),length=frames*outCh*2;
  if(!frames||length>67108864)throw Error('Audio preview exceeds limit');
  const output=new ArrayBuffer(44+length),w=new DataView(output);
  const put=(at,value)=>w.setUint32(at,value,true);
  put(0,0x46464952);put(4,36+length);put(8,0x45564157);put(12,0x20746d66);put(16,16);
  put(20,1+outCh*65536);put(24,rate);put(28,rate*outCh*2);put(32,outCh*2+16*65536);put(36,0x61746164);put(40,length);
  for(let k=0,at=44;k<frames;k++)for(let c=0;c<outCh;c++,at+=2){
    const i=pos+k*stride+c*width;
    let value;
    if(format===3)value=(width===4?v.getFloat32(i,true):v.getFloat64(i,true))*32767;
    else value=width===1?(v.getUint8(i)-128)*256:v.getInt16(i+width-2,true);
    w.setInt16(at,Math.min(32767,Math.max(-32768,Math.round(value))),true);
  }
  return output;
}
