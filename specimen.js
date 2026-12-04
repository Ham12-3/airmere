"use strict";

(() => {
  const stage = document.querySelector(".hero");
  const button = document.querySelector("#turntable");
  const photo = document.querySelector("#hero-object");
  let canvas = document.querySelector("#specimen-scene");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let yaw = 0, pitch = 0, drag = null, scatterTime = -10000;
  let request = 0, visible = true, lastPaint = 0, elapsed = 0, swapTime = -1000;
  let renderer = null, model = null, generation = 0;
  const models = new Map();
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  // The relief follows the outline and colour of each instrument photograph.
  // Both faces and the rim share one mesh so the edge stays closed as it turns.
  function buildSurface(image) {
    const height = 160;
    const width = Math.max(3, Math.round(height * image.naturalWidth / image.naturalHeight));
    const sample = document.createElement("canvas");
    sample.width = width; sample.height = height;
    const context = sample.getContext("2d", {willReadFrequently: true});
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    const total = width * height;
    const distance = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const x = i % width, y = Math.floor(i / width);
      distance[i] = pixels[i * 4 + 3] < 72 ? 0 : Math.min(x + 1, y + 1, width - x, height - y);
      if (x > 0) distance[i] = Math.min(distance[i], distance[i - 1] + 1);
      if (y > 0) distance[i] = Math.min(distance[i], distance[i - width] + 1);
    }
    for (let i = total - 1; i >= 0; i--) {
      if (i % width < width - 1) distance[i] = Math.min(distance[i], distance[i + 1] + 1);
      if (i + width < total) distance[i] = Math.min(distance[i], distance[i + width] + 1);
    }
    const vertices = [], indices = [], points = [];
    for (const face of [1, -1]) {
      for (let i = 0; i < total; i++) {
        const u = (i % width + .5) / width, v = (Math.floor(i / width) + .5) / height;
        const depth = .018 + .22 * Math.sqrt(Math.min(distance[i] / 25, 1));
        vertices.push((u - .5) * 2 * width / height, (1 - 2 * v), face * depth, u, v, face);
        if (face === 1 && distance[i] > 0) points.push(i);
      }
    }
    const filled = (x,y) => x >= 0 && y >= 0 && x < width-1 && y < height-1 &&
      distance[y*width+x] && distance[y*width+x+1] && distance[(y+1)*width+x] && distance[(y+1)*width+x+1];
    function rim(a,b) { indices.push(a,b,a+total,b,b+total,a+total); }
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        if (!filled(x,y)) continue;
        const a = y*width+x, b=a+1, c=a+width, d=c+1;
        indices.push(a,c,b,b,c,d,a+total,b+total,c+total,b+total,d+total,c+total);
        if (!filled(x-1,y)) rim(a,c);
        if (!filled(x+1,y)) rim(b,d);
        if (!filled(x,y-1)) rim(a,b);
        if (!filled(x,y+1)) rim(c,d);
      }
    }
    return {vertices:new Float32Array(vertices), indices:new Uint16Array(indices), points:new Uint16Array(points)};
  }

  function createRenderer() {
    const gl = canvas.getContext("webgl", {alpha:true, antialias:true, premultipliedAlpha:false});
    if (!gl) return null;
    const vertexSource = `
      attribute vec3 position;
      attribute vec2 uv;
      attribute float side;
      uniform vec2 angle;
      uniform float aspect, size, bob, burst, particles, pixelRatio;
      varying vec2 texcoord;
      varying float face, glint;
      float hash(vec2 p){return fract(sin(dot(p,vec2(53.17,21.49)))*43758.5453);}
      void main(){
        vec3 p=position;
        if(particles>.5){
          vec3 flow=vec3(hash(uv)-.38,hash(uv.yx+1.3)-.25,hash(uv+6.)-.5);
          p+=flow*burst*1.9;
        }
        float cy=cos(angle.x),sy=sin(angle.x),cx=cos(angle.y),sx=sin(angle.y);
        vec3 q=vec3(cy*p.x+sy*p.z,p.y,-sy*p.x+cy*p.z);
        vec3 r=vec3(q.x,cx*q.y-sx*q.z,sx*q.y+cx*q.z);
        float perspective=1.-r.z*.13;
        gl_Position=vec4(r.x*size/aspect,(r.y*size+bob),-r.z*.26,perspective);
        gl_PointSize=pixelRatio*(1.4+hash(uv)*1.9);
        texcoord=uv;face=side;glint=abs(sy)*.13;
      }`;
    const fragmentSource = `
      precision mediump float;
      uniform sampler2D picture;
      uniform float opacity,particles;
      varying vec2 texcoord; varying float face,glint;
      void main(){
        vec4 colour=texture2D(picture,texcoord);
        if(colour.a<.24)discard;
        if(particles>.5 && distance(gl_PointCoord,vec2(.5))>.5)discard;
        float lum=dot(colour.rgb,vec3(.3,.55,.15));
        vec3 back=vec3(.20,.15,.095)+lum*vec3(.44,.38,.26);
        vec3 paint=mix(back,colour.rgb,clamp(face,0.,1.));
        gl_FragColor=vec4(paint+vec3(.56,.69,.95)*glint,colour.a*opacity);
      }`;
    function compile(type, source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const program=gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniform={};
    for (const key of ["angle","aspect","size","bob","burst","particles","pixelRatio","opacity"]) uniform[key]=gl.getUniformLocation(program,key);
    const attributes=["position","uv","side"].map(name=>gl.getAttribLocation(program,name));
    attributes.forEach(loc=>gl.enableVertexAttribArray(loc));
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    function buffer(target,data) {
      const object=gl.createBuffer(); gl.bindBuffer(target,object); gl.bufferData(target,data,gl.STATIC_DRAW); return object;
    }
    return {
      upload(image) {
        const mesh=buildSurface(image);
        const texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
        for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
        for (const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        return {texture,vertices:buffer(gl.ARRAY_BUFFER,mesh.vertices),surface:buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices),
          points:buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.points),count:mesh.indices.length,pointCount:mesh.points.length};
      },
      draw(mesh,x,y,bob,burst,appear) {
        const ratio=Math.min(devicePixelRatio||1,1.6);
        const width=Math.max(1,Math.round(canvas.clientWidth*ratio)),height=Math.max(1,Math.round(canvas.clientHeight*ratio));
        if (canvas.width!==width||canvas.height!==height) { canvas.width=width;canvas.height=height; }
        gl.viewport(0,0,width,height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
        for (const [i,num,offset] of [[0,3,0],[1,2,12],[2,1,20]]) gl.vertexAttribPointer(attributes[i],num,gl.FLOAT,false,24,offset);
        gl.bindTexture(gl.TEXTURE_2D,mesh.texture);
        gl.uniform2f(uniform.angle,x,y); gl.uniform1f(uniform.aspect,width/height);
        gl.uniform1f(uniform.size,Math.min(.81,width/height*1.12)*(.96+.04*appear));
        gl.uniform1f(uniform.bob,bob); gl.uniform1f(uniform.pixelRatio,ratio);
        gl.uniform1f(uniform.burst,burst); gl.uniform1f(uniform.particles,0);
        gl.uniform1f(uniform.opacity,appear*(1-burst*.88));
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.surface); gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
        if (burst>.002) {
          gl.uniform1f(uniform.particles,1); gl.uniform1f(uniform.opacity,Math.min(1,burst*5)*appear);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.points); gl.drawElements(gl.POINTS,mesh.pointCount,gl.UNSIGNED_SHORT,0);
        }
      }
    };
  }
  // Some embedded browsers disable WebGL. Project the same coloured surface
  // samples into a small depth buffer, then composite the close-up photograph.
  function createCanvasRenderer() {
    const surface = document.createElement("canvas");
    const ctx = surface.getContext("2d");
    const screen = canvas.getContext("2d");
    if (!screen || !ctx) return null;
    let frame, depth, packed;
    return {
      upload(image) {
        const mesh = buildSurface(image);
        const sample = document.createElement("canvas");
        sample.width = Math.max(3, Math.round(160 * image.naturalWidth / image.naturalHeight));
        sample.height = 160;
        const sampler = sample.getContext("2d", {willReadFrequently:true});
        sampler.drawImage(image,0,0,sample.width,sample.height);
        const rgba = sampler.getImageData(0,0,sample.width,sample.height).data;
        const points = [], colours = [], random = [];
        const push = (x,y,z,red,green,blue,seed) => {
          points.push(x,y,z);
          colours.push((255<<24)|(blue<<16)|(green<<8)|red);
          for (const k of [1,2,3]) {
            const n=Math.sin(seed*13.71+k*75.19)*43758.54;
            random.push(n-Math.floor(n)-.5);
          }
        };
        for (const i of mesh.points) {
          const [x,y,z]=mesh.vertices.subarray(i*6,i*6+3);
          const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2];
          push(x,y,z,r,g,b,i);
          const l=(r+g+b)/3;
          push(x,y,-z,50+l*.45,39+l*.36,26+l*.25,i+3);
          if (z<.11) push(x,y,0,r*.75,g*.75,b*.75,i+5);
        }
        return {image,points:new Float32Array(points), colours:new Uint32Array(colours), random:new Float32Array(random)};
      },
      draw(mesh,yaw,pitch,bob,burst,appear) {
        const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
        const ratio=Math.min(1,440/height,600/width);
        const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
        if (!frame || w!==surface.width || h!==surface.height) {
          surface.width=w;surface.height=h;frame=ctx.createImageData(w,h);
          depth=new Float32Array(w*h);packed=new Uint32Array(frame.data.buffer);
        }
        const dpr=Math.min(devicePixelRatio||1,1.5);
        if (canvas.width!==Math.round(width*dpr) || canvas.height!==Math.round(height*dpr)) {
          canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
        }
        screen.setTransform(dpr,0,0,dpr,0,0);screen.clearRect(0,0,width,height);
        const cx=Math.cos(pitch),sx=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw);
        const size=Math.min(.81,width/height*1.12)*(.96+.04*appear);
        const photoMix=clamp((cy-.24)/.52,0,1)*(1-Math.min(1,burst*2.7))*clamp((cx-.2)/.6,0,1);
        if (photoMix<.998) {
          depth.fill(-10);packed.fill(0);
          const scale=h*.5*size, centreY=h*(.5-bob*.5);
          const radius=Math.max(1,Math.round(scale/140));
          for (let i=0,j=0;i<mesh.colours.length;i++,j+=3) {
            const x=mesh.points[j]+(mesh.random[j]+.12)*burst*1.7;
            const y=mesh.points[j+1]+(mesh.random[j+1]+.22)*burst*1.7;
            const z=mesh.points[j+2]+mesh.random[j+2]*burst*1.7;
            const qx=cy*x+sy*z,qz=-sy*x+cy*z;
            const zz=sx*y+cx*qz,k=scale/(1-zz*.13);
            const px=Math.round(w/2+qx*k),py=Math.round(centreY-(cx*y-sx*qz)*k);
            if (px<radius||py<radius||px>=w-radius||py>=h-radius) continue;
            for (let row=-radius;row<=radius;row++) {
              const start=(py+row)*w+px;
              for (let col=-radius;col<=radius;col++) {
                const p=start+col;
                if (zz<depth[p]) continue;
                packed[p]=mesh.colours[i];depth[p]=zz;
              }
            }
          }
          ctx.putImageData(frame,0,0);screen.globalAlpha=appear;screen.drawImage(surface,0,0,width,height);
        }
        if (photoMix>.002) {
          const imageH=size*height,imageW=imageH*mesh.image.naturalWidth/mesh.image.naturalHeight;
          screen.save();screen.globalAlpha=photoMix*appear;
          screen.translate(width*.5+sy*imageH*.08,height*(.5-bob*.5));
          screen.transform(Math.max(.02,cy),-sx*sy*.5,0,cx,0,0);
          screen.drawImage(mesh.image,-imageW*.5,-imageH*.5,imageW,imageH);screen.restore();
        }
        screen.globalAlpha=1;
      }
    };
  }
  function draw(now) {
    request=0;
    if (!visible || document.hidden) return;
    const moving=!paused && !motion.matches && !modal.open;
    if (moving && !drag) elapsed+=Math.min(50,now-lastPaint);
    lastPaint=now;
    const t=elapsed*.00055;
    const turn=yaw+Math.sin(t)*.48, tilt=pitch+Math.cos(t*.66)*.055;
    const progress=clamp((now-scatterTime)/1550,0,1);
    const burst=motion.matches ? 0 : Math.sin(progress*Math.PI);
    const appear=motion.matches ? 1 : clamp((now-swapTime)/480,0,1);
    if (renderer && model) renderer.draw(model,turn,tilt,.015+Math.sin(t*1.1)*.018,burst,appear);
    else { photo.style.transform="perspective(850px) rotateY("+turn+"rad) rotateX("+tilt+"rad)"; }
    if (moving || progress<1 || appear<1) wake();
  }
  function wake() { if (!request && visible && !document.hidden) request=requestAnimationFrame(draw); }
  async function select() {
    const id=++generation, src=photo.src;
    yaw=0; pitch=0; elapsed=0; model=null; button.classList.remove("model-ready");
    if (renderer) {
      try {
        await photo.decode();
        if (id!==generation) return;
        if (!models.has(src)) models.set(src,renderer.upload(photo));
        model=models.get(src); button.classList.add("model-ready");
      } catch { model=null; }
    }
    swapTime=performance.now(); wake();
  }
  function scatter() {
    if (!motion.matches) scatterTime=performance.now();
    if (!renderer && !motion.matches) photo.animate([{opacity:1},{opacity:.3,filter:"blur(3px)"},{opacity:1}],{duration:450});
    wake();
  }
  let suppressClick=false;
  button.addEventListener("pointerdown",e=>{
    if (e.button!==0 || !e.isPrimary) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false}; suppressClick=false;
    button.setPointerCapture(e.pointerId);
  });
  button.addEventListener("pointermove",e=>{
    if (drag?.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if (Math.abs(dx)+Math.abs(dy)>5) drag.moved=true;
    if (drag.moved) {
      yaw=drag.yaw+dx*.012; pitch=clamp(drag.pitch+dy*.009,-1.25,1.25);
      if (!paused) setPlayback(true);
      wake();
    }
  });
  function release(e) { if (drag?.id===e.pointerId) { suppressClick=drag.moved; drag=null; wake(); } }
  button.addEventListener("pointerup",release); button.addEventListener("lostpointercapture",release);
  button.onclick=()=>{ if (!suppressClick) scatter(); suppressClick=false; };
  button.addEventListener("keydown",e=>{
    const keys=["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home"," "];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    if (e.key===" ") { setPlayback(!paused); wake(); return; }
    setPlayback(true);
    if (e.key==="Home") { yaw=0; pitch=0; elapsed=0; }
    if (e.key==="ArrowLeft") yaw-=.22;
    if (e.key==="ArrowRight") yaw+=.22;
    if (e.key==="ArrowUp") pitch=clamp(pitch-.16,-1.25,1.25);
    if (e.key==="ArrowDown") pitch=clamp(pitch+.16,-1.25,1.25);
    wake();
  });
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting; wake();}).observe(stage);
  new ResizeObserver(wake).observe(button);
  new MutationObserver(wake).observe(stage,{attributes:true,attributeFilter:["class"]});
  new MutationObserver(wake).observe(modal,{attributes:true,attributeFilter:["open"]});
  document.addEventListener("visibilitychange",wake);
  window.addEventListener("specimenchange",select);
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault(); generation++; renderer=null;model=null;models.clear();button.classList.remove("model-ready");});
  function initialise() {
    try {renderer=createRenderer();} catch {renderer=null;}
    if (!renderer) {
      // A canvas that acquired a WebGL context cannot switch to a 2D context.
      const replacement=canvas.cloneNode(false);
      canvas.replaceWith(replacement);canvas=replacement;
      renderer=createCanvasRenderer();
    }
    select();
  }
  canvas.addEventListener("webglcontextrestored",initialise);
  initialise();
})();
