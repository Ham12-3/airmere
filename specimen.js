"use strict";

(() => {
  const stage = document.querySelector(".hero");
  const button = document.querySelector("#turntable");
  const photo = document.querySelector("#hero-object");
  let canvas = document.querySelector("#specimen-scene");
  const dust = document.querySelector("#specimen-dust");
  const dustContext = dust.getContext("2d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let yaw = 0, pitch = 0, drag = null, scatterTime = -10000;
  let request = 0, visible = true, lastPaint = 0, elapsed = 0, swapTime = -1000;
  let renderer = null, model = null, generation = 0;
  const models = new Map();
  let previousModel=null, changing=false, dustFrame=null, dustVisible=false;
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
    // Sample both faces. The outline, engraved marks and bright metal carry
    // more light than flat areas when the solid surface dissolves.
    const shell=new Float32Array(24000*4);
    let seed=417;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for (let n=0;n<shell.length;n+=4) {
      const i=points[Math.floor((n+4*random())/shell.length*points.length)], k=i*6;
      const front=random()>.27;
      const luma=pixels[i*4+1]/255;
      const edge=1-Math.min(1,distance[i]/5);
      const engraving=Math.abs(pixels[i*4+1]-pixels[(i%width ? i-1 : i)*4+1])/255;
      shell[n]=vertices[k]+(random()-.5)*2/height;
      shell[n+1]=vertices[k+1]+(random()-.5)*2/height;
      shell[n+2]=(front ? 1 : -1)*vertices[k+2];
      shell[n+3]=Math.min(1,(.13+.30*luma+.43*edge+.92*engraving+random()*.26)*(front ? 1 : .65));
    }
    return {vertices:new Float32Array(vertices), indices:new Uint16Array(indices), points:new Uint16Array(points),shell};
  }

  function createRenderer() {
    const gl = canvas.getContext("webgl", {alpha:true, antialias:true, premultipliedAlpha:false});
    if (!gl) return null;
    const vertexSource = `
      attribute vec3 position;
      attribute vec2 uv;
      attribute float side;
      uniform vec2 angle;
      uniform float aspect, size, bob;
      varying vec2 texcoord;
      varying float face, glint;
      void main(){
        vec3 p=position;
        float cy=cos(angle.x),sy=sin(angle.x),cx=cos(angle.y),sx=sin(angle.y);
        vec3 q=vec3(cy*p.x+sy*p.z,p.y,-sy*p.x+cy*p.z);
        vec3 r=vec3(q.x,cx*q.y-sx*q.z,sx*q.y+cx*q.z);
        float perspective=1.-r.z*.13;
        gl_Position=vec4(r.x*size/aspect,(r.y*size+bob),-r.z*.26,perspective);
        texcoord=uv;face=side;glint=abs(sy)*.13;
      }`;
    const fragmentSource = `
      precision mediump float;
      uniform sampler2D picture;

      varying vec2 texcoord; varying float face,glint;
      void main(){
        vec4 colour=texture2D(picture,texcoord);
        if(colour.a<.24)discard;
        float lum=dot(colour.rgb,vec3(.3,.55,.15));
        vec3 back=vec3(.20,.15,.095)+lum*vec3(.44,.38,.26);
        vec3 paint=mix(back,colour.rgb,clamp(face,0.,1.));
        gl_FragColor=vec4(paint+vec3(.56,.69,.95)*glint,colour.a);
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
    for (const key of ["angle","aspect","size","bob"]) uniform[key]=gl.getUniformLocation(program,key);
    const attributes=["position","uv","side"].map(name=>gl.getAttribLocation(program,name));
    attributes.forEach(loc=>gl.enableVertexAttribArray(loc));
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    function buffer(target,data) {
      const object=gl.createBuffer(); gl.bindBuffer(target,object); gl.bufferData(target,data,gl.STATIC_DRAW); return object;
    }
    return {
      hit(x,y) {
        const pixel = new Uint8Array(4);
        gl.readPixels(x,canvas.height-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return pixel[3]>18;
      },
      upload(image) {
        const mesh=buildSurface(image);
        const texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
        for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
        for (const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        return {texture,shell:mesh.shell,vertices:buffer(gl.ARRAY_BUFFER,mesh.vertices),surface:buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices),
          count:mesh.indices.length};
      },
      draw(mesh,x,y,bob) {
        const ratio=Math.min(devicePixelRatio||1,1.6);
        const width=Math.max(1,Math.round(canvas.clientWidth*ratio)),height=Math.max(1,Math.round(canvas.clientHeight*ratio));
        if (canvas.width!==width||canvas.height!==height) { canvas.width=width;canvas.height=height; }
        gl.viewport(0,0,width,height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
        for (const [i,num,offset] of [[0,3,0],[1,2,12],[2,1,20]]) gl.vertexAttribPointer(attributes[i],num,gl.FLOAT,false,24,offset);
        gl.bindTexture(gl.TEXTURE_2D,mesh.texture);
        gl.uniform2f(uniform.angle,x,y); gl.uniform1f(uniform.aspect,width/height);
        gl.uniform1f(uniform.size,Math.min(.81,width/height*1.12));
        gl.uniform1f(uniform.bob,bob); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.surface); gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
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
      hit(x,y) { return screen.getImageData(x,y,1,1).data[3]>18; },
      upload(image) {
        const mesh = buildSurface(image);
        const sample = document.createElement("canvas");
        sample.width = Math.max(3, Math.round(160 * image.naturalWidth / image.naturalHeight));
        sample.height = 160;
        const sampler = sample.getContext("2d", {willReadFrequently:true});
        sampler.drawImage(image,0,0,sample.width,sample.height);
        const rgba = sampler.getImageData(0,0,sample.width,sample.height).data;
        const points = [], colours = [];
        const push = (x,y,z,red,green,blue) => {
          points.push(x,y,z);
          colours.push((255<<24)|(blue<<16)|(green<<8)|red);
        };
        for (const i of mesh.points) {
          const [x,y,z]=mesh.vertices.subarray(i*6,i*6+3);
          const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2];
          push(x,y,z,r,g,b);
          const l=(r+g+b)/3;
          push(x,y,-z,50+l*.45,39+l*.36,26+l*.25);
          if (z<.11) push(x,y,0,r*.75,g*.75,b*.75);
        }
        return {image,shell:mesh.shell,points:new Float32Array(points), colours:new Uint32Array(colours)};
      },
      draw(mesh,yaw,pitch,bob) {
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
        const size=Math.min(.81,width/height*1.12);
        const photoMix=clamp((cy-.24)/.52,0,1)*clamp((cx-.2)/.6,0,1);
        if (photoMix<.998) {
          depth.fill(-10);packed.fill(0);
          const scale=h*.5*size, centreY=h*(.5-bob*.5);
          const radius=Math.max(1,Math.round(scale/140));
          for (let i=0,j=0;i<mesh.colours.length;i++,j+=3) {
            const x=mesh.points[j];
            const y=mesh.points[j+1];
            const z=mesh.points[j+2];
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
          ctx.putImageData(frame,0,0);screen.globalAlpha=1;screen.drawImage(surface,0,0,width,height);
        }
        if (photoMix>.002) {
          const imageH=size*height,imageW=imageH*mesh.image.naturalWidth/mesh.image.naturalHeight;
          screen.save();screen.globalAlpha=photoMix;
          screen.translate(width*.5+sy*imageH*.08,height*(.5-bob*.5));
          screen.transform(Math.max(.02,cy),-sx*sy*.5,0,cx,0,0);
          screen.drawImage(mesh.image,-imageW*.5,-imageH*.5,imageW,imageH);screen.restore();
        }
        screen.globalAlpha=1;
      }
    };
  }
  // One particle renderer keeps the transition identical with or without WebGL.
  function drawShell(from,to,morph,turn,tilt,bob,edge,amount,now) {
    if (!dustContext) return;
    const scale=Math.min(devicePixelRatio||1,1.4,840/Math.max(1,button.clientHeight));
    const w=Math.max(1,Math.round(button.clientWidth*scale)),h=Math.max(1,Math.round(button.clientHeight*scale));
    if (!dustFrame || dust.width!==w || dust.height!==h) {
      dust.width=w; dust.height=h; dustFrame=dustContext.createImageData(w,h);
    }
    const pixels=dustFrame.data;
    pixels.fill(0);
    const cy=Math.cos(turn),sy=Math.sin(turn),cx=Math.cos(tilt),sx=Math.sin(tilt);
    const size=h*.5*Math.min(.81,w/h*1.12);
    const spread=Math.sin(Math.PI*morph), time=now*.001;
    const shimmer=Math.sin(time*4.2), drift=Math.cos(time*3.1);
    for (let i=0;i<to.length;i+=4) {
      const light=to[i+3];
      const mist=(light-.36)*(.025+.15*spread);
      const x=from[i]+(to[i]-from[i])*morph+mist*shimmer;
      const y=from[i+1]+(to[i+1]-from[i+1])*morph+mist*drift;
      const z=from[i+2]+(to[i+2]-from[i+2])*morph;
      const zz=-sy*x+cy*z, depth=sx*y+cx*zz;
      const k=size/(1-depth*.13);
      const px=Math.round(w*.5+(cy*x+sy*z)*k);
      const py=Math.round(h*(.5-bob*.5)-(cx*y-sx*zz)*k);
      if (px<0 || py<0 || px>=w || py>=h) continue;
      const band=py/h-edge;
      if (band<-.045) continue;
      const rim=Math.max(0,1-Math.abs(band)/.045);
      const a=(py*w+px)*4;
      pixels[a]=195+55*light; pixels[a+1]=217+35*light; pixels[a+2]=255;
      pixels[a+3]+=Math.round((35+160*light+70*rim)*amount*clamp((band+.045)/.045,0,1));
    }
    dustContext.putImageData(dustFrame,0,0);
    dustVisible=true;
  }
  function paint(now) {
    const t=elapsed*.00055;
    const turn=yaw+Math.sin(t)*.48, tilt=pitch+Math.cos(t*.66)*.055;
    const bob=.015+Math.sin(t*1.1)*.018;
    const age=now-(changing ? swapTime : scatterTime);
    const outgoing=changing && previousModel;
    const dissolve=changing && !outgoing ? 0 : 550;
    const gather=changing && outgoing ? 750 : 480;
    const phase=age-dissolve;
    const active=!motion.matches && model && dustContext && age>=0 && phase<gather+1050;
    const solid=active && outgoing && phase<0 ? previousModel : model;
    if (renderer && solid) renderer.draw(solid,turn,tilt,bob);
    else { photo.style.transform="perspective(850px) rotateY("+turn+"rad) rotateX("+tilt+"rad)"; }
    if (active) {
      const morph=clamp(phase/gather,0,1);
      const edge=phase<0 ? 1.08-1.16*age/dissolve : -.08+1.16*clamp((phase-gather)/1050,0,1);
      button.parentElement.style.setProperty("--dust-light",clamp(1-edge,0,1).toFixed(2));
      canvas.style.maskImage='linear-gradient(to bottom,black '+((edge-.02)*100)+'%,transparent '+((edge+.02)*100)+'%)';
      drawShell((outgoing||model).shell,model.shell,morph*morph*(3-2*morph),turn,tilt,bob,edge,1,now);
    } else if (dustVisible) {
      canvas.style.removeProperty("mask-image");
      button.parentElement.style.removeProperty("--dust-light");
      dustContext.clearRect(0,0,dust.width,dust.height); dustVisible=false;
    }
    if (!active) previousModel=null;
    return active;
  }
  function draw(now) {
    request=0;
    if (!visible || document.hidden) return;
    const moving=!paused && !motion.matches && !modal.open;
    if (moving && !drag) elapsed+=Math.min(50,now-lastPaint);
    lastPaint=now;
    const animating=paint(now);
    if (moving || animating) wake();
  }
  function wake() { if (!request && visible && !document.hidden) request=requestAnimationFrame(draw); }
  async function select() {
    const id=++generation, src=photo.src;
    const old=model;
    if (renderer) {
      try {
        const image=new Image();
        image.src=src;
        if (!models.has(src)) await image.decode();
        if (id!==generation) return;
        if (!models.has(src)) models.set(src,renderer.upload(image));
        model=models.get(src); button.classList.add("model-ready");
      } catch { if (id!==generation) return; model=null; button.classList.remove("model-ready"); }
    }
    previousModel=old; changing=true;
    yaw=0; pitch=0; elapsed=0; swapTime=performance.now(); wake();
  }
  function scatter() {
    if (!motion.matches) { previousModel=null; changing=false; scatterTime=performance.now(); }
    if (!renderer && !motion.matches) photo.animate([{opacity:1},{opacity:.3,filter:"blur(3px)"},{opacity:1}],{duration:450});
    wake();
  }
  function onInstrument(event) {
    if (!renderer || !model) {
      const bounds=photo.getBoundingClientRect();
      return event.clientX>=bounds.left && event.clientX<bounds.right &&
        event.clientY>=bounds.top && event.clientY<bounds.bottom;
    }
    // WebGL can discard its drawing buffer between frames. Sample a fresh
    // frame only on press so transparent pixels behave like the open sky.
    paint(performance.now());
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((event.clientX-rect.left)*canvas.width/rect.width);
    const y=Math.floor((event.clientY-rect.top)*canvas.height/rect.height);
    return x>=0 && y>=0 && x<canvas.width && y<canvas.height && renderer.hit(x,y);
  }
  let suppressClick=false, pressedInstrument=false;
  button.addEventListener("pointerdown",e=>{
    if (e.button!==0 || !e.isPrimary) return;
    pressedInstrument=onInstrument(e);
    suppressClick=false;
    if (!pressedInstrument) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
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
  button.onclick=event=>{
    if (!event.detail || !suppressClick) {
      if (!event.detail || pressedInstrument) scatter();
      button.dispatchEvent(new CustomEvent("skygust", {bubbles:true,
        detail:event.detail ? {x:event.clientX, y:event.clientY} : null}));
    }
    suppressClick=false;
  };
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
