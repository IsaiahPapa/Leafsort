// Read topological edges in ordinary Part 21 files if no solid tessellator
// is installed. A wireframe is an approximation, particularly for assemblies.
function wireSTEP(buffer){
  const text=new TextDecoder().decode(buffer);
  if(!/ISO-10303-21/i.test(text))throw Error('Not Part 21');
  const rows=new Map(),segments=[];
  const accept=/^(CARTESIAN_POINT|VERTEX_POINT|EDGE_CURVE|CIRCLE|DIRECTION|AXIS2_PLACEMENT_3D|SURFACE_CURVE|SEAM_CURVE|POLYLINE|POLY_LOOP|B_SPLINE_CURVE_WITH_KNOTS)$/;
  for(const m of text.matchAll(/#(\d+)\s*=\s*([A-Z0-9_]+)\s*\(([^;]*)\)\s*;/ig)){
    const kind=m[2].toUpperCase();
    if(!accept.test(kind))continue;
    if(rows.size>550000)throw Error('Too many entities');
    const args=m[3].replace(/'(?:''|[^'])*'/g,'');
    const refs=Array.from(args.matchAll(/#(\d+)/g),x=>Number(x[1]));
    let xyz=null;
    if(kind==='CARTESIAN_POINT'||kind==='DIRECTION'){
      const match=args.match(/\(([^()]+)\)/);
      const values=match?.[1].split(',').map(x=>Number(x.trim().replace(/[dD]/g,'E')));
      if(values?.length===3&&values.every(Number.isFinite))xyz=values;
    }
    rows.set(+m[1],{kind,refs,xyz,reverse:/\.F\.\s*$/i.test(args)});
  }
  function point(id){
    const ref=rows.get(id);
    return ref?.kind==='VERTEX_POINT'?rows.get(ref.refs[0])?.xyz:ref?.xyz;
  }
  function add(a,b){
    if(!a||!b)return;
    if(segments.length>=3000000)throw Error('Too many segments');
    segments.push(...a,...b);
  }
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  for(const obj of rows.values()){
    if(obj.kind==='POLY_LOOP'||obj.kind==='POLYLINE'){
      for(let k=1;k<obj.refs.length;k++)add(point(obj.refs[k-1]),point(obj.refs[k]));
      if(obj.kind==='POLY_LOOP')add(point(obj.refs.at(-1)),point(obj.refs[0]));
    }
    if(obj.kind!=='EDGE_CURVE')continue;
    const [start,end,geo]=obj.refs,a=point(start),b=point(end);
    if(!a||!b)continue;
    let curve=rows.get(geo);
    if(['SURFACE_CURVE','SEAM_CURVE'].includes(curve?.kind))curve=rows.get(curve.refs[0]);
    if(curve?.kind==='CIRCLE'){
      const plane=rows.get(curve.refs[0]),center=point(plane?.refs[0]),normal=point(plane?.refs[1])||[0,0,1];
      if(center){
        const u=sub(a,center),w=sub(b,center),v=cross(unit(normal),u);
        let angle=Math.atan2(dot(w,v),dot(w,u));
        if(obj.reverse&&angle>=0)angle-=Math.PI*2;
        else if(!obj.reverse&&angle<=0)angle+=Math.PI*2;
        const steps=Math.max(2,Math.ceil(Math.abs(angle)*10));
        let last=a;
        for(let i=1;i<=steps;i++){
          const t=angle*i/steps;
          const next=i===steps?b:center.map((x,k)=>x+u[k]*Math.cos(t)+v[k]*Math.sin(t));
          add(last,next);last=next;
        }
        continue;
      }
    }
    if(curve?.kind==='B_SPLINE_CURVE_WITH_KNOTS'){
      for(let k=1;k<curve.refs.length;k++)add(point(curve.refs[k-1]),point(curve.refs[k]));
    }else add(a,b);
  }
  if(!segments.length)throw Error('No drawable edges');
  return new Float32Array(segments);
}
function unpackCAD(result){
  if(!result.success)throw Error('STEP import failed');
  const size=result.meshes.reduce((n,m)=>n+m.index.array.length,0);
  if(!size||size%3||size>4500000)throw Error('Mesh outside preview budget');
  const xyz=new Float32Array(size*3);
  let i=0;
  for(const mesh of result.meshes){
    const p=mesh.attributes.position.array;
    for(const id of mesh.index.array){
      xyz[i++]=p[id*3];xyz[i++]=p[id*3+1];xyz[i++]=p[id*3+2];
    }
  }
  return xyz;
}
function renderStep(buffer,ticket){
  const kit=window.stepKit;
  function load(solid){
    if(ticket!==epoch)return;
    const boot=solid?atob(kit.js)+'\n;':'';
    const init=solid?'const core=await occtimportjs({wasmBinary:Uint8Array.from(atob(e.data.wasm),c=>c.charCodeAt(0))});const a=unpackCAD(core.ReadStepFile(new Uint8Array(e.data.bytes),null));':'const a=wireSTEP(e.data.bytes);';
    const script=boot+wireSTEP.toString()+'\n'+unpackCAD.toString()+'\nonmessage=async function(e){try{'+init+'postMessage(a,[a.buffer])}catch{postMessage(null)}}';
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=activeWorker=new Worker(url);
    URL.revokeObjectURL(url);
    let finished=false;
    const finish=a=>{
      if(finished)return;
      finished=true;clearTimeout(timer);worker.terminate();
      if(ticket!==epoch)return;
      activeWorker=null;
      try{if(!a)throw Error();showMesh(a,!solid)}
      catch{if(solid)load(false);else fallback(ticket)}
    };
    const timer=setTimeout(()=>finish(null),solid?22000:10000);
    worker.onmessage=e=>finish(e.data);
    worker.onerror=()=>finish(null);
    worker.postMessage({bytes:buffer,wasm:solid?kit.wasm:''});
  }
  try{load(!!kit)}catch{fallback(ticket)}
}
if(typeof module!=='undefined')module.exports={wireSTEP,unpackCAD};
