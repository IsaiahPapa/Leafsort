// Triangle positions only. Never follow a path from an OBJ or load material files.
function MeshFactory() {
  const LIMIT = 1500000;
  function parse(buffer, type) {
    const view = new DataView(buffer);
    if (type === 'stl' && buffer.byteLength >= 84) {
      const n = view.getUint32(80,true);
      if (n && 84 + n * 50 <= buffer.byteLength) {
        if (n > LIMIT) throw Error('Too many faces');
        const points = new Float32Array(n*9);
        for (let i=0, j=0; i<n; ++i) {
          for (let p=96+i*50, k=0; k<9; ++k) points[j++] = view.getFloat32(p+k*4,true);
        }
        return points;
      }
    }
    const text = new TextDecoder().decode(buffer);
    const obj = type === 'obj';
    const verts = [];
    let xyz = new Float32Array(9000), used=0;
    function add(x,y,z) {
      if (used >= LIMIT*9) throw Error('Too many faces');
      if (used === xyz.length) {
        const big = new Float32Array(xyz.length*2); big.set(xyz); xyz=big;
      }
      xyz[used++]=x; xyz[used++]=y; xyz[used++]=z;
    }
    function vertex(token) {
      const value=Number(token.split('/')[0]);
      const i=value<0 ? verts.length+value*3 : (value-1)*3;
      if (!Number.isInteger(value) || i<0 || i>=verts.length) throw Error('Broken face');
      add(verts[i],verts[i+1],verts[i+2]);
    }
    for (const match of text.matchAll(/[^\r\n]+/g)) {
      const line=match[0].split('#',1)[0].trim();
      if (!/^(v|f|vertex)\s/i.test(line)) continue;
      const tokens=line.split(/\s+/);
      if (obj && tokens[0]==='v') {
        if(verts.length>9000000) throw Error('Too many vertices');
        verts.push(+tokens[1],+tokens[2],+tokens[3]);
      } else if (obj && tokens[0]==='f') {
        for (let i=3;i<tokens.length;i++) {
          vertex(tokens[1]); vertex(tokens[i-1]); vertex(tokens[i]);
        }
      } else if (!obj && tokens[0].toLowerCase()==='vertex') {
        add(+tokens[1],+tokens[2],+tokens[3]);
      }
    }
    if (!used || used%9) throw Error('No complete mesh');
    return xyz.subarray(0,used);
  }

  function normalize(xyz) {
    const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<xyz.length;i++) {
      const v=xyz[i], k=i%3;
      if (!Number.isFinite(v)) throw Error('Invalid geometry');
      if(v<low[k]) low[k]=v;
      if(v>high[k]) high[k]=v;
    }
    const size=high.map((v,k)=>v-low[k]), scale=Math.max(...size);
    if(!scale) throw Error('Empty model');
    for(let i=0;i<xyz.length;i++) {
      const k=i%3;
      xyz[i]=((xyz[i]-low[k])-size[k]/2)/scale;
    }
    return size;
  }

  // A deterministic, faceted spiral vessel for the built-in practice folder.
  function sample(variant=0) {
    const out=[], N=variant ? 72 : 144, layers=variant ? 12 : 56;
    function ring(i,j,inset=0) {
      const t=j/layers, a=i*2*Math.PI/N + t*(variant ? 0 : 1.35);
      const r=(variant ? 38+4*Math.cos(i*Math.PI) :
        34 + 13*Math.sin(t*1.62*Math.PI+.1) + 7*t + 3*Math.cos(i*Math.PI/3))-inset;
      const h=variant?48:119;
      return [r*Math.cos(a),r*Math.sin(a),j===0 && inset ? 4 : h*t];
    }
    const quad=(a,b,c,d)=>out.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<N;i++){
      for(let j=0;j<layers;j++) {
        quad(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1));
        quad(ring(i,j,3),ring(i,j+1,3),ring(i+1,j+1,3),ring(i+1,j,3));
      }
      quad(ring(i,layers),ring(i+1,layers),ring(i+1,layers,3),ring(i,layers,3));
      out.push(...ring(i+1,0),...ring(i,0),0,0,0,...ring(i,0,3),...ring(i+1,0,3),0,0,4);
    }
    return new Float32Array(out);
  }
  return {parse,normalize,sample};
}
const Mesh = MeshFactory();
if(typeof module!=='undefined') module.exports=Mesh;
