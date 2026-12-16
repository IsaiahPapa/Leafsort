// Node 18+. These tests do not access Finder or move any files.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
process.chdir(__dirname+'/..');
const mesh=require('../UI/mesh');
const buf=s=>new TextEncoder().encode(s).buffer;
const binary=fs.readFileSync('Samples/Helix vase.stl');
const actual=mesh.parse(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength),'stl');
assert.deepEqual(actual,mesh.sample());
assert.equal(mesh.normalize(actual)[2],119);
assert(Math.max(...actual.slice(0,9000))<=.5);
const ascii='solid s\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 0 4 0\nvertex 3 0 0\nendloop\nendfacet\nendsolid s';
assert.deepEqual(mesh.normalize(mesh.parse(buf(ascii),'stl')),[3,4,0]);
const pyramid=mesh.parse(buf(fs.readFileSync('Samples/Pyramid.obj','utf8')),'obj');
assert.equal(pyramid.length,54);assert.deepEqual(mesh.normalize(pyramid),[40,40,30]);
const neg=mesh.parse(buf('v 0 0 0\nv 1 0 0\nv 0 0 1\nf -3/1/1 -2/2/2 -1/3/3 # test'),'obj');
assert.deepEqual(Array.from(neg),[0,0,0,1,0,0,0,0,1]);
for (const [s,t] of [['v 0 0 0\nf 1 2 3','obj'],['vertex 2 2 3','stl'],['','stl'],['v 0 0 0\nv 1 0 0\nv 0 NaN 1\nf 1 2 3','obj']]) {
  assert.throws(()=>mesh.normalize(mesh.parse(buf(s),t)));
}
console.log('PASS binary STL, ASCII STL, OBJ, relative indices, polygons, invalid data');
class Element {
  constructor(){this.children=[];this.style={setProperty(k,v){this[k]=v}};this.classList={add(){},remove(){},toggle(){},contains(){return false}}}
  setAttribute(k,v){this[k]=v}
  focus(){}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
  get firstElementChild(){return this.children[0]||new Element()}
  addEventListener(type,fn){this[type]=fn}
  showModal(){this.open=true}
  close(){this.open=false}
  click(){if(!this.disabled)this.onclick()}
}
const html=fs.readFileSync('UI/index.html','utf8');
const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
elements.options.hidden=elements.details.hidden=true;
const sent=[];
const window=new Element();
window.webkit={messageHandlers:{leafsort:{postMessage(m){sent.push(m)}}}};
const document={getElementById:id=>elements[id],querySelectorAll:()=>[],createElement:()=>new Element(),body:new Element()};
const ctx=vm.createContext({document,window,Mesh:mesh,createViewer:()=>({show(){},clear(){}}),setTimeout:()=>1,clearTimeout(){},performance});
const run=s=>vm.runInContext(s,ctx);
run(fs.readFileSync('UI/formats.js','utf8'));
run(fs.readFileSync('UI/audio.js','utf8'));
run(fs.readFileSync('UI/folders.js','utf8'));
run(fs.readFileSync('UI/motion.js','utf8'));
run(fs.readFileSync('UI/app.js','utf8'));
function key(key,metaKey=false,repeat=false){window.keydown({key,metaKey,repeat,preventDefault(){}})}
assert.equal(run('current().id'),0);
assert.equal(run('filesLeft()'),4);
run("start('test',[{id:0,name:'sample.stl'},{id:1,name:'example.obj'}],'demo')");
key('ArrowUp');assert.equal(run('current().id'),1);
key('ArrowLeft');assert.equal(run('pending.length'),1);
key('ArrowRight',false,true);assert.equal(run('kept'),0);
key('ArrowRight');assert.equal(run('filesLeft()'),0);
key('z',true);key('z',true);key('z',true);
assert.equal(run('current().id'),0);assert.equal(run('pending.length'),0);assert.equal(run('filesLeft()'),2);
key('ArrowLeft');key('Enter',true);key('ArrowRight');assert.equal(run('kept'),0);
elements.ok.click();assert.equal(sent.length,0);assert.equal(run('pending.length'),0);
console.log('PASS keyboard, later, undo, key repeat, review, practice isolation');
run("start('test',[{id:'a',name:'Test.pdf'},{id:'b',name:'T.jpg'},{id:'c',name:'T.obj'}],'native')");
key('ArrowLeft');assert.equal(run('pending.length'),0,'unloaded file cannot be staged');
window.receive({action:'missing',ticket:run('epoch')-1});assert.equal(run('loaded'),false);
for(let i=0;i<2;i++){window.receive({action:'missing',ticket:run('epoch')});key('ArrowLeft')}
assert.equal(sent.filter(e=>e.action==='trash').length,0);
key('Enter',true);
let check=elements.list.children[0].children[0];check.checked=false;check.onchange();
elements.ok.click();
assert.equal(sent.at(-1).action,'trash');assert.equal(sent.at(-1).ids.join(),'b');
window.receive({action:'done',ids:['b'],failed:[]});
assert.equal(run('pending[0].id'),'a');assert.equal(run('historyStack.length'),0);
assert.equal(run('current().id'),'c');
console.log('PASS stale preview rejection, no early Trash, partial confirmation and selection');
run("start('types',[{id:'d',name:'a.SVG'},{id:'e',name:'b.txt'},{id:'f',name:'c.svg'},{id:'g',name:'README'}],'native')");
key('f');
assert.equal(elements.types.open,true);
assert.equal(elements.matches.children.length,4);
assert.equal(elements.matches.children[1].children[1].textContent,'2');
elements.matches.children[1].click();
assert.equal(run('filesLeft()'),2);
window.receive({action:'missing',ticket:run('epoch')});key('ArrowLeft');
assert.equal(run('current().id'),'f');
run("filterTo('txt')");
assert.equal(run('current().id'),'e');
window.receive({action:'text',ticket:run('epoch'),data:'<script>text</script>'});
assert.equal(elements.content.firstElementChild.textContent,'<script>text</script>');
key('ArrowRight');
assert.equal(run('other.length'),2);
key('z',true);key('z',true);
assert.equal(run('current().id'),'d');
assert.equal(run('new Set(queue.map(f=>f.id)).size'),4);
assert.equal(run('pending.length'),0);
run("start('mass',Array.from({length:13000},(_,id)=>({id,name:id%2?'logo.SVG':'image.png'})),'native');filterTo('svg')");
assert.equal(run('filesLeft()'),6500);
assert.equal(run('other.length'),6500);
console.log('PASS cross-filter decisions, undo, source as plain text, 13,000-item queue');
const zipIndex=require('../UI/formats');
const eocd=Buffer.alloc(22);eocd.writeUInt32LE(0x06054b50);
const name=Buffer.from('things/cat.svg'),header=Buffer.alloc(46);
header.writeUInt32LE(0x02014b50);header.writeUInt32LE(123,24);header.writeUInt16LE(name.length,28);
eocd.writeUInt16LE(1,8);eocd.writeUInt16LE(1,10);eocd.writeUInt32LE(header.length+name.length,12);
eocd.writeUInt32LE(100000000,16);const chunk=Uint8Array.from(Buffer.concat([header,name,eocd]));
assert.deepEqual(zipIndex(chunk.buffer,100000000+chunk.byteLength).rows,[{name:'things/cat.svg',bytes:123,folder:false}]);
chunk[0]=0;assert.throws(()=>zipIndex(chunk.buffer,100000000+chunk.byteLength));
assert.throws(()=>zipIndex(new ArrayBuffer(0),0));
assert.equal(run('sampleWave().byteLength'),132344);
assert.equal(run("sampleArt().includes('<ellipse')"),true);
console.log('PASS ZIP directory reading, corrupt input, SVG and WAV sample generation');
// Exercise each demo card with simulated image loading and player events.
ctx.Blob=Blob;ctx.URL=URL;
ctx.Image=class extends Element {set src(value){this.onload()}};
Element.prototype.pause=function(){this.paused=true};
Element.prototype.play=function(){this.paused=false;return Promise.resolve()};
Element.prototype.removeAttribute=function(name){delete this[name]};
Element.prototype.load=function(){};
run('practice()');
key('ArrowRight');assert.equal(elements.backdrop.hidden,false);
key('b');assert.equal(elements.stage.className,'light');
key('ArrowRight');assert.equal(elements.backdrop.hidden,true);
run('activeMedia.duration=3;activeMedia.paused=true;activeMedia.onloadedmetadata()');
key('p');assert.equal(run('activeMedia.paused'),false);
const previous=run('activeMedia');
key('ArrowRight');assert.equal(previous.paused,true);assert.equal(run('activeMedia'),null);
assert.equal(run('current().name'),'Knurled sleeve.obj');
console.log('PASS demo sequence, backdrop, playback toggle and pause on advance with stubs');
// Run the motion path too. Check keyframe targets, cancellation and cleanup
// independently from the native renderer or a particular screen refresh rate.
const events=[];
ctx.innerWidth=1000;ctx.innerHeight=740;
ctx.getComputedStyle=()=>({getPropertyValue(){return '#abc'}});
Element.prototype.getAnimations=function(){return []};
Element.prototype.animate=function(frames,opts){
  const record={el:this,frames,opts,cancel(){this.cancelled=true;this.oncancel?.()}};
  events.push(record);return record;
};
Element.prototype.remove=function(){this.removed=true};
Element.prototype.getBoundingClientRect=function(){return {top:50,width:1000,height:640}};
Element.prototype.setPointerCapture=function(){};
const flags=new Set();
document.body.classList={contains:k=>flags.has(k),toggle:(k,b)=>b?flags.add(k):flags.delete(k),add:k=>flags.add(k),remove:k=>flags.delete(k)};
let reduce=false;
window.matchMedia=()=>({matches:reduce});
run("viewer.capture=()=>{};practice()");
const lastFlight=()=>events.filter(x=>x.el.className?.startsWith('flight')).at(-1);
key('ArrowLeft');
const departing=lastFlight();
assert.match(departing.frames[1].transform,/translate3d\(-400px/);
key('z',true);
assert(departing.el.removed);
assert.match(events.filter(x=>x.el===elements.surface).at(-1).frames[0].transform,/translate3d\(-230px/);
key('ArrowRight');
assert.match(lastFlight().frames[1].transform,/translate3d\(400px/);
const down={preventDefault(){},isPrimary:true,button:0,pointerId:1,clientX:300,clientY:150,target:{closest:()=>null}};
elements.surface.pointerdown(down);
elements.surface.pointermove({...down,clientX:340});
elements.surface.pointerup(down);
assert.equal(run('current().id'),2,'short drag snaps back');
elements.surface.pointerdown(down);
elements.surface.pointermove({...down,clientX:50});
elements.surface.pointerup(down);
assert.equal(run('pending.length'),1);
assert.equal(run('current().id'),3);
lastFlight().onfinish();assert(lastFlight().el.removed);
key(' ');assert(flags.has('big'));key('Escape');assert(!flags.has('big'));
key('i');assert(!elements.details.hidden);key('i');assert(elements.details.hidden);
key('ArrowUp');assert.match(lastFlight().frames[1].transform,/translate3d\(0px,-/);
reduce=true;const before=events.length;
key('ArrowRight');assert.equal(events.length,before);
run("practice()");
const wheel={deltaX:130,deltaY:0,preventDefault(){},stopPropagation(){}};
elements.stage.wheel(wheel);elements.stage.wheel(wheel);elements.stage.wheel(wheel);
assert.equal(run('filesLeft()'),3,'continuous gesture skips exactly one item');
console.log('PASS motion keyframes, undo direction, rapid changes, short and long swipes, focus, reduced motion and one decision per gesture');
// Folder cards, returning to a level, and overlap between child and parent.
const kids=[{id:'n',folder:true,name:'Sounds',path:'Kit/Sounds'},{id:'p',name:'Part.step',path:'Kit/Part.step'}];
const nestedFiles=[{id:'w',name:'Hit.wav',size:99000000,path:'Kit/Sounds/Hit.wav'}];
const source=[{id:'k',folder:true,name:'Kit',path:'Kit'},{id:'b',name:'README',path:'README'}];
const receive=(action,data={})=>window.receive({action,ticket:run('epoch'),...data});
window.receive({action:'folder',name:'Samples',files:source});
receive('directory',{count:3,visible:2,files:kids});
elements.stage.wheel(wheel);
assert.equal(run('pending.length'),0);
key('Enter');assert.equal(sent.at(-1).action,'enter');
receive('children',{files:kids});
receive('directory',{count:1,visible:1,files:nestedFiles});
key('Enter');receive('children',{files:nestedFiles});
assert.equal(run('levels.length'),2);
key('a');receive('audioReady',{duration:297});
assert.equal(sent.at(-1).op,'play');
key('p');assert.equal(sent.at(-1).op,'pause');
key('ArrowDown');assert.equal(sent.at(-2).op,'seek');assert.equal(sent.at(-1).op,'play');
key('ArrowLeft');assert.equal(sent.at(-1).action,'stop');
key('Escape');assert.equal(run('current().id'),'n');
key('Escape');assert.equal(run('current().id'),'k');
receive('directory',{count:3,visible:2,files:kids});
key('ArrowLeft');assert.equal(run('pending.length'),1);assert.equal(run('pending[0].id'),'k');
key('Enter',true);
assert(elements.body.textContent.includes('entire folder'));
elements.cancel.click();
key('z',true);assert.equal(run('pending[0].id'),'w');
key('Enter');assert.equal(run('current().id'),'n');
key('Enter');assert.equal(run('filesLeft()'),0);
key('z',true);assert.equal(run('current().id'),'w');assert.equal(run('pending.length'),0);
key('Backspace');key('Backspace');assert.equal(run('current().id'),'k');
receive('directory',{count:3,visible:2,files:kids});
key('ArrowRight');assert.equal(run('pending.length'),0);
assert.equal(run('current().id'),'b');
console.log('PASS nested folders, autoplay and playback hotkeys, overlap, review, undo, resume, keep');
const wav=fs.readFileSync('Samples/Practice folder/Deeper/Chime 24-bit.wav');
ctx.wav=wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength);
const pcm=run('pcmWave(wav)');
assert.equal(pcm.byteLength,44+44100*2);
assert.equal(new DataView(pcm).getUint16(34,true),16);
assert.equal(new DataView(pcm).getInt16(4044,true),wav.readIntLE(6044,3)>>8);
const floatWav=Buffer.alloc(52);wav.copy(floatWav,0,0,44);
floatWav.writeUInt32LE(44,4);floatWav.writeUInt16LE(3,20);floatWav.writeUInt16LE(4,32);
floatWav.writeUInt16LE(32,34);floatWav.writeUInt32LE(8,40);
floatWav.writeFloatLE(-0.5,44);floatWav.writeFloatLE(0.5,48);
ctx.fw=Uint8Array.from(floatWav).buffer;
assert.equal(new DataView(run('pcmWave(fw)')).getInt16(46,true),16384);
assert.throws(()=>run('pcmWave(new ArrayBuffer(8))'));
const {wireSTEP,unpackCAD}=require('../UI/step');
const plate=wireSTEP(fs.readFileSync('Samples/Practice folder/Plate.step'));
assert(plate.length>1000);assert.deepEqual(mesh.normalize(plate),[42,26,7]);
const tri=unpackCAD({success:true,meshes:[{index:{array:[0,1,2]},attributes:{position:{array:[0,0,0,1,0,0,0,1,0]}}}]});
assert.equal(tri.length,9);
assert.throws(()=>wireSTEP(buf('bad input')));
console.log('PASS WAV 24-bit PCM, 32-bit float, STEP geometry, triangle indexing and invalid input');
