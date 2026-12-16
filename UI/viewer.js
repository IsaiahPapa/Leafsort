// Share a single WebGL context across files. Only redraw on interaction.
function createViewer(canvas) {
  const g=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!g) throw Error('WebGL 2 unavailable');
  const program=g.createProgram();
  function shader(type,source){
    const s=g.createShader(type);
    g.shaderSource(s,'#version 300 es\n'+source);
    g.compileShader(s);
    if(!g.getShaderParameter(s,g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s));
    g.attachShader(program,s); g.deleteShader(s);
  }
  shader(g.VERTEX_SHADER,`
    in vec3 pos;
    uniform vec2 angle, scale;
    out vec3 v;
    void main(){
      vec2 c=cos(angle), s=sin(angle);
      vec2 p=mat2(c.x,s.x,-s.x,c.x)*pos.xy;
      v=vec3(p.x, c.y*pos.z+s.y*p.y, c.y*p.y-s.y*pos.z);
      gl_Position=vec4(v.xy*scale,v.z*.6,1.);
    }`);
  shader(g.FRAGMENT_SHADER,`
    precision highp float;
    in vec3 v; out vec4 color; uniform bool wire;
    void main(){
      if(wire){color=vec4(.22,.42,.91,1.);return;}
      vec3 n=normalize(cross(dFdx(v),dFdy(v)));
      vec3 key=normalize(vec3(-.58,.75,.52));
      float diffuse=max(dot(n,key),0.);
      float fill=max(dot(n,normalize(vec3(1.,.5,.13))),0.);
      float gloss=pow(max(dot(n,normalize(key+vec3(0.,0.,1.))),0.),22.);
      // Cool ceramic glaze. Broad studio light and a narrower, cool edge.
      float rim=pow(max(0.,1.-n.z),2.);
      float top=clamp(.5+.86*v.y,0.,1.);
      vec3 paint=mix(vec3(.06,.125,.48),vec3(.50,.665,1.),.13+.87*diffuse);
      paint+=vec3(.27,.23,.21)*gloss+vec3(.24,.245,.35)*fill;
      paint+=vec3(.23,.20,.13)*rim;
      paint*=.68+.26*top+.13*n.z;
      paint+=vec3(.095,.090,.08)*smoothstep(.55,1.,top);
      color=vec4(paint,1.);
    }`);
  g.linkProgram(program);
  if(!g.getProgramParameter(program,g.LINK_STATUS)) throw Error('Shader failure');
  g.useProgram(program);
  const a=g.getUniformLocation(program,'angle'), s=g.getUniformLocation(program,'scale');
  const pos=g.getAttribLocation(program,'pos');
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
  g.vertexAttribPointer(pos,3,g.FLOAT,false,0,0); g.enableVertexAttribArray(pos);
  g.enable(g.DEPTH_TEST);
  const wireMode=g.getUniformLocation(program,'wire');
  let isWire=false;
  let count=0,yaw=-.42,pitch=.34,zoom=1,drag=null,frame=0;
  let animation=0;
  function easeTo(a,b,z,ms) {
    cancelAnimationFrame(animation);
    const from=[yaw,pitch,zoom],start=performance.now();
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)ms=0;
    const move=t=>{
      const k=ms?Math.max(0,Math.min(1,(t-start)/ms)):1;
      const f=1-Math.pow(1-k,3.6);
      yaw=from[0]+(a-from[0])*f;pitch=from[1]+(b-from[1])*f;
      zoom=from[2]+(z-from[2])*f;
      update();if(k<1)animation=requestAnimationFrame(move);
    };
    move(start);
  }
  function draw(){
    frame=0;
    if(!count||!canvas.clientWidth||!canvas.clientHeight) return;
    const dpr=Math.min(2,devicePixelRatio||1);
    const w=Math.round(canvas.clientWidth*dpr), h=Math.round(canvas.clientHeight*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    g.viewport(0,0,w,h);
    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    const fit=Math.min(w,h)*1.49*zoom;
    g.uniform2f(s,fit/w,fit/h); g.uniform2f(a,yaw,pitch);
    g.uniform1i(wireMode,isWire?1:0);
    g.drawArrays(isWire?g.LINES:g.TRIANGLES,0,count);
  }
  function update(){ if(!frame) frame=requestAnimationFrame(draw) }
  const reset=()=>easeTo(-.42,.34,1,350);
  const magnify=(f,ms=180)=>easeTo(yaw,pitch,Math.min(10,Math.max(.15,zoom*f)),ms);
  new ResizeObserver(update).observe(canvas);
  canvas.onpointerdown=e=>{cancelAnimationFrame(animation);canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onpointermove=e=>{
    if (!drag) return;
    yaw+=(e.clientX-drag[0])*.012;
    pitch+=(e.clientY-drag[1])*.012;
    drag=[e.clientX,e.clientY]; update();
  };
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.002),0)};
  canvas.ondblclick=reset;
  return {reset,magnify,
    capture(out){
      // Redraw before the compositor discards the transient WebGL buffer.
      draw();
      const r=Math.min(1,1400/Math.max(canvas.width,canvas.height));
      out.width=Math.round(canvas.width*r);out.height=Math.round(canvas.height*r);
      out.getContext('2d').drawImage(canvas,0,0,out.width,out.height);
    },
    clear(){cancelAnimationFrame(animation);cancelAnimationFrame(frame);frame=0;count=0;drag=null;g.clear(g.COLOR_BUFFER_BIT);g.bufferData(g.ARRAY_BUFFER,0,g.STATIC_DRAW)},
    show(xyz,practice=false,wire=false){
      isWire=wire;
      count=xyz.length/3;g.bufferData(g.ARRAY_BUFFER,xyz,g.STATIC_DRAW);
      yaw=practice?-.83:-.42;pitch=.34;zoom=1;
      if(practice)easeTo(-.42,.34,1,1100);
      draw();
    }};
}
