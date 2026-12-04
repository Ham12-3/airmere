(() => {
  "use strict";
  const hero = document.querySelector(".hero");
  const canvas = hero.querySelector(".sky-air");
  const ctx = canvas.getContext("2d");
  const cards = [...hero.querySelectorAll(".reading")];
  const particles = [];
  const gusts = [];
  const aim = {x:0,y:0};
  const eye = {x:0,y:0};
  const opening = hero.querySelector(".hero-body");
  const forest=hero.querySelector(".forest-depth");
  const forestContext=forest.getContext("2d");
  const forestImage=new Image();
  const source=getComputedStyle(hero).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
  if (source) forestImage.src=source[1];
  forestImage.onload=()=>paintForest(0,0);
  let openingHeight=1, impulseStart=-2000, impulseX=0, impulseY=0;
  let pointer, width, height, frame = 0, previous = 0, visible = false;

  function wake() {
    if (!frame && visible && !document.hidden && !modal.open && !reducedMotion.matches)
      frame = requestAnimationFrame(draw);
  }

  // The near trunks sit at the sides of this photograph. Map contiguous
  // strips to one curved surface so they travel further than the clearing.
  function paintForest(pan,tilt) {
    if (!forestContext || !forestImage.naturalWidth || !width || !height || reducedMotion.matches) return;
    const w=Math.min(Math.ceil(width*1.1),1500), h=Math.round(w*height/width);
    if (forest.width!==w || forest.height!==h) { forest.width=w; forest.height=h; }
    const ratio=Math.max(w/forestImage.width,h/forestImage.height)*1.07;
    const sw=w/ratio, sh=h/ratio;
    const ox=(forestImage.width-sw)*.5, oy=(forestImage.height-sh)*.54;
    let sourceLeft=ox-pan*.54**2*4*sw*.017;
    for (let n=1;n<=64;n++) {
      const u=n/64, side=(u-.54)*2;
      const sourceRight=ox+sw*(u-pan*side*side*.017);
      const shift=tilt*side*side*sh*.018;
      const left=Math.round((n-1)*w/64), right=Math.round(u*w);
      forestContext.drawImage(forestImage,sourceLeft,oy+shift,sourceRight-sourceLeft,sh,left,0,right-left,h);
      sourceLeft=sourceRight;
    }
  }

  function sizeScene() {
    width = hero.clientWidth;
    height = hero.clientHeight;
    openingHeight = opening.offsetHeight || height;
    if (!width || !height || !ctx) return;
    const scale = Math.min(devicePixelRatio || 1,1.5,1600/width);
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    paintForest(eye.x,eye.y);
    particles.length = 0;
    const count = Math.min(140,Math.ceil(width*height/7200));
    for (let i=0; i<count; i++) particles.push({
      x:Math.random()*width, y:Math.random()*height, dx:0, dy:0,
      depth:.2+Math.random()*.8
    });
    wake();
  }

  function lightCards(client) {
    cards.forEach(card => {
      const bounds = card.getBoundingClientRect();
      const x = client ? (client.x-bounds.left)/bounds.width : .5;
      const y = client ? (client.y-bounds.top)/bounds.height : .5;
      const near = client ? Math.max(0,1-Math.hypot(x-.5,y-.5)/1.55) : 0;
      card.style.setProperty("--lamp",near.toFixed(2));
      card.style.setProperty("--lamp-x",Math.round(100*Math.max(0,Math.min(1,x)))+"%");
      card.style.setProperty("--lamp-y",Math.round(100*Math.max(0,Math.min(1,y)))+"%");
      card.style.setProperty("--tilt-axis",(.5-y).toFixed(2)+" "+(x-.5).toFixed(2)+" 0.001");
      card.style.setProperty("--tilt-angle",(near*8*Math.min(1,2*Math.hypot(x-.5,y-.5))).toFixed(2)+"deg");
    });
  }

  function draw(now) {
    frame = 0;
    if (!ctx || !width || !height || !visible || document.hidden || modal.open || reducedMotion.matches) return;
    const dt = previous ? Math.min(.045,(now-previous)/1000) : .016;
    previous = now;
    const follow = 1-Math.exp(-6*dt);
    const age=Math.min(1,Math.max(0,(now-impulseStart)/980));
    const recoil=Math.sin(age*Math.PI*2)*(1-age)**2;
    if (Math.abs(eye.x-aim.x)+Math.abs(eye.y-aim.y)>.001 || age<1 || impulseStart!==-2000) {
      eye.x += (aim.x-eye.x)*follow;
      eye.y += (aim.y-eye.y)*follow;
      const pan=eye.x+impulseX*recoil, tilt=eye.y+impulseY*recoil;
      paintForest(pan,tilt);
      hero.style.setProperty("--ridge-x",(-pan*Math.min(33,width*.027)).toFixed(2)+"px");
      hero.style.setProperty("--ridge-y",(-tilt*14).toFixed(2)+"px");
      hero.style.setProperty("--forest-yaw",(-pan*2.7).toFixed(3)+"deg");
      hero.style.setProperty("--forest-pitch",(tilt*1.7).toFixed(3)+"deg");
      hero.style.setProperty("--forest-scale",(1.04+.022*Math.sin(age*Math.PI)**2).toFixed(4));
      if (age===1) impulseStart=-2000;
      hero.style.setProperty("--haze-x",(eye.x*24).toFixed(2)+"px");
      hero.style.setProperty("--haze-y",(eye.y*16).toFixed(2)+"px");
      hero.style.setProperty("--scene-x",(-eye.x*Math.min(46,width*.034)).toFixed(2)+"px");
      hero.style.setProperty("--scene-y",(-eye.y*20).toFixed(2)+"px");
    }
    ctx.clearRect(0,0,width,height);
    if (pointer) {
      const light = ctx.createRadialGradient(pointer.x,pointer.y,0,pointer.x,pointer.y,190);
      light.addColorStop(0,"rgba(183,209,250,.045)");
      light.addColorStop(1,"rgba(167,201,255,0)");
      ctx.fillStyle = light;
      ctx.fillRect(pointer.x-190,pointer.y-190,380,380);
    }
    ctx.fillStyle = "#dee9ff";
    for (const p of particles) {
      if (pointer && !paused) {
        const dx = p.x-pointer.x, dy = p.y-pointer.y, dist = Math.hypot(dx,dy)||1;
        if (dist<95) {
          const push = (1-dist/95)*220*dt;
          p.dx += dx/dist*push; p.dy += dy/dist*push;
        }
      }
      const drag = Math.exp(-2.2*dt);
      p.dx *= drag; p.dy *= drag;
      p.x += ((paused ? 0 : 6+12*p.depth)+p.dx)*dt;
      p.y += ((paused ? 0 : -5*p.depth)+p.dy)*dt;
      if (p.x>width+3) p.x=-2; else if (p.x < -3) p.x=width+2;
      if (p.y < -3) p.y=height+2; else if (p.y>height+3) p.y=-2;
      ctx.globalAlpha = .06+p.depth*.26;
      ctx.beginPath();
      ctx.arc(p.x+eye.x*p.depth*5,p.y+eye.y*p.depth*3,.35+p.depth*.65,0,2*Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i=gusts.length-1; i>=0; i--) {
      const gust = gusts[i], age = (now-gust.born)/1250;
      if (age>=1) { gusts.splice(i,1); continue; }
      const travel = 1-(1-age)**2, fade = (1-age)**1.5;
      ctx.lineWidth = 1;
      for (const mote of gust.motes) {
        const x = gust.x+Math.cos(mote.angle)*mote.reach*travel+age*age*34;
        const y = gust.y+Math.sin(mote.angle)*mote.reach*travel*.75-age*age*18;
        ctx.strokeStyle = "rgba(218,230,255,"+(fade*mote.brightness)+")";
        ctx.beginPath(); ctx.moveTo(x,y);
        ctx.lineTo(x-Math.cos(mote.angle)*(2+4*fade),y-Math.sin(mote.angle)*3*fade); ctx.stroke();
      }
    }
    if (!paused || gusts.length || age<1 || Math.abs(eye.x-aim.x)+Math.abs(eye.y-aim.y)>.001) wake();
  }

  function position(client) {
    const rect = hero.getBoundingClientRect();
    return {x:client.x-rect.left,y:client.y-rect.top};
  }
  function burst(client) {
    if (reducedMotion.matches || !ctx) return;
    const origin = position(client);
    impulseStart=performance.now();
    impulseX=(origin.x/width-.5)*1.5;
    impulseY=(origin.y/openingHeight-.5)*1.2;
    if (gusts.length>=5) gusts.shift();
    const motes = Array.from({length:38},(_,i)=>({
      angle:2*Math.PI*(i+Math.random())/38,reach:28+Math.random()*95,brightness:.45+Math.random()*.5
    }));
    gusts.push({...origin,born:performance.now(),motes});
    for (const p of particles) {
      const dx = p.x-origin.x, dy = p.y-origin.y, d = Math.hypot(dx,dy)||1;
      const impulse = Math.max(0,1-d/150)*140;
      p.dx += dx/d*impulse; p.dy += dy/d*impulse;
    }
    wake();
  }
  function leave() {
    pointer = null; aim.x = aim.y = 0;
    lightCards(null); wake();
  }
  hero.addEventListener("pointermove",event=>{
    if (event.pointerType==="touch" || reducedMotion.matches) return;
    const client = {x:event.clientX,y:event.clientY};
    pointer = position(client);
    aim.x = Math.max(-1,Math.min(1,pointer.x/width*2-1));
    aim.y = Math.max(-1,Math.min(1,pointer.y/openingHeight*2-1));
    lightCards(client); wake();
  });
  hero.addEventListener("pointerleave",leave);
  hero.addEventListener("pointercancel",leave);
  hero.addEventListener("click",event=>{
    if (!event.detail || event.target.closest("a,button,input,nav,.field-strip") || window.getSelection()?.toString()) return;
    burst({x:event.clientX,y:event.clientY});
  });
  hero.addEventListener("skygust",event=>{
    const rect = event.target.getBoundingClientRect();
    burst(event.detail || {x:rect.left+rect.width*.5,y:rect.top+rect.height*.5});
  });
  reducedMotion.addEventListener("change",()=>{
    gusts.length=0; impulseStart=-2000; leave(); eye.x=eye.y=0;
    for (const prop of ["--ridge-x","--ridge-y","--forest-yaw","--forest-pitch","--forest-scale","--haze-x","--haze-y","--scene-x","--scene-y"]) hero.style.removeProperty(prop);
    if (ctx) ctx.clearRect(0,0,width,height);
    wake();
  });
  new ResizeObserver(sizeScene).observe(hero);
  new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; previous=0; if (!visible) leave(); else wake(); }).observe(hero);
  new MutationObserver(wake).observe(hero,{attributes:true,attributeFilter:["class"]});
  new MutationObserver(()=>{ if (modal.open) leave(); else wake(); }).observe(modal,{attributes:true,attributeFilter:["open"]});
  document.addEventListener("visibilitychange",()=>{previous=0; wake();});
})();
