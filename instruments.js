"use strict";
const Specimens = (() => {
  const full = Math.PI * 2;
  const brass = [173,133,64], gold = [213,177,103], steel = [64,84,92], mirror = [123,161,181];
  const surfaces = [[],[],[]];
  const facePhoto = new Image();
  facePhoto.src = document.documentElement.dataset.barometer || 'barometer.webp';
  const ringPoint = (x,y,z,r,t) => [x+r*Math.cos(t),y+r*Math.sin(t),z];
  function tube(mesh,a,b,r1,r2,colour,steps=36){
    const sub = b.map((v,i)=>v-a[i]), len=Math.hypot(...sub);
    const n=sub.map(v=>v/len);
    let u=Math.abs(n[2])>.91?[1,0,0]:[-n[1],n[0],0];
    const ul=Math.hypot(...u);u=u.map(v=>v/ul);
    const v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
    const edge=(c,r,t)=>c.map((q,i)=>q+r*(u[i]*Math.cos(t)+v[i]*Math.sin(t)));
    const end=[];
    for(let j=0;j<steps;j++){const t=j*full/steps,k=(j+1)*full/steps;
      mesh.push({points:[edge(a,r1,t),edge(a,r1,k),edge(b,r2,k),edge(b,r2,t)],colour});end.push(edge(b,r2,t))}
    mesh.push({points:end,colour});
  }
  function hoop(mesh,x,y,z,r,thick,colour){
    for(let i=0;i<28;i++)tube(mesh,ringPoint(x,y,z,r,full*i/28),ringPoint(x,y,z,r,full*(i+1)/28),thick,thick,colour,6)
  }
  tube(surfaces[0],[0,0,-.18],[0,0,.12],.80,.84,brass,72);
  tube(surfaces[0],[0,0,.12],[0,0,.17],.84,.8,gold,72);
  tube(surfaces[0],[0,.77,-.03],[0,.88,-.03],.065,.045,gold);
  hoop(surfaces[0],0,.995,-.03,.126,.027,gold);
  function stand(mesh){tube(mesh,[0,-.85,0],[0,-.76,0],.52,.48,brass);tube(mesh,[0,-.76,0],[0,-.64,0],.39,.18,gold);
    tube(mesh,[0,-.64,0],[0,.45,0],.065,.041,brass);tube(mesh,[0,-.25,0],[0,-.19,0],.095,.09,gold)}
  stand(surfaces[1]);
  tube(surfaces[1],[0,.44,0],[0,.58,0],.12,.07,gold);
  // Each wind cup is an open hemisphere on a tangent to its arm.
  for(let k=0;k<3;k++){
    const a=k*full/3, radial=[Math.cos(a),0,Math.sin(a)], tangent=[-radial[2],0,radial[0]];
    const centre=[radial[0]*.66,.43,radial[2]*.66];
    tube(surfaces[1],[0,.43,0],centre,.026,.024,gold,9);
    const point=(lat,lon)=>centre.map((v,i)=>v+.255*(tangent[i]*Math.cos(lat)+radial[i]*Math.sin(lat)*Math.cos(lon)+(i===1?1:0)*Math.sin(lat)*Math.sin(lon)));
    for(let j=0;j<6;j++)for(let s=0;s<20;s++){const p=j*Math.PI/12,q=(j+1)*Math.PI/12,u=s*full/20,v=(s+1)*full/20;surfaces[1].push({points:[point(p,u),point(q,u),point(q,v),point(p,v)],colour:j%2?brass:gold})}
    surfaces[1].push({points:Array.from({length:20},(_,i)=>point(Math.PI/2,i*full/20)),colour:[64,53,38]});
  }
  stand(surfaces[2]);
  const tilt=([x,y,z])=>[x,.2+y*.83-z*.56,y*.56+z*.83];
  const disc=Array.from({length:72},(_,i)=>tilt(ringPoint(0,0,.04,.71,full*i/72)));
  surfaces[2].push({points:disc,colour:mirror});
  const edge=[];hoop(edge,0,0,.05,.73,.034,gold);
  for(let k=-3;k<=3;k++){const a=k*.17,b=Math.sqrt(.7*.7-a*a);tube(edge,[a,-b,.063],[a,b,.063],.005,.005,steel,5);tube(edge,[-b,a,.063],[b,a,.063],.005,.005,steel,5)}
  edge.forEach(f=>surfaces[2].push({...f,points:f.points.map(tilt)}));
  function paint(canvas,index,yaw=0,pitch=-.05,scatter=0,stamp=0){
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;if(w<1||h<1)return;
    const dpr=Math.min(devicePixelRatio||1,1.7),cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const scale=Math.min(w*.47,h*(index===0?.47:.49)),cx=w*.5,cy=h*(index===0?.57:.53);
    const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch);
    function rot([x,y,z]){const xx=x*ca+z*sa,zz=z*ca-x*sa;return [xx,y*cb-zz*sb,zz*cb+y*sb]}
    const project=p=>[cx+p[0]*scale,cy-p[1]*scale];
    const faces=surfaces[index].map(f=>{let p=f.points.map(rot);return {p,c:f.colour,z:p.reduce((s,v)=>s+v[2],0)/p.length}}).sort((a,b)=>a.z-b.z);
    function drawPoly(f){
      const [a,b,c]=f.p,ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);
      let normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      const length=Math.hypot(...normal)||1;normal=normal.map(x=>x/length*(normal[2]<0?-1:1));
      const shine=Math.max(0,-normal[0]*.47+normal[1]*.65+normal[2]*.60);
      const intensity=.46+.63*shine, glint=95*Math.pow(shine,11);
      ctx.fillStyle='rgb('+f.c.map(v=>Math.min(255,Math.round(v*intensity+glint))).join(',')+')';ctx.beginPath();
      f.p.forEach((p,i)=>{let [x,y]=project(p);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});ctx.closePath();ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.stroke()
    }
    faces.forEach(drawPoly);
    if(index===0&&ca*cb>.015){
      const o=project(rot([0,0,.175])),u=project(rot([1,0,.175])),v=project(rot([0,-1,.175]));
      ctx.save();ctx.transform(u[0]-o[0],u[1]-o[1],v[0]-o[0],v[1]-o[1],o[0],o[1]);
      if(facePhoto.complete&&facePhoto.naturalWidth){
        ctx.drawImage(facePhoto,-.85,-1.12,1.70,1.98);
      } else {
        const fill=ctx.createRadialGradient(-.24,-.32,.01,0,0,.8);fill.addColorStop(0,'#f1e9cb');fill.addColorStop(.86,'#d4c6a0');fill.addColorStop(1,'#a29169');
        ctx.fillStyle=fill;ctx.beginPath();ctx.arc(0,0,.77,0,full);ctx.fill();ctx.strokeStyle='#37403a';
        for(let i=0;i<101;i++){const a=(138+i*2.62)*Math.PI/180,major=i%5===0,r=major?.61:.66;ctx.lineWidth=major?.008:.004;ctx.beginPath();ctx.moveTo(r*Math.cos(a),r*Math.sin(a));ctx.lineTo(.7*Math.cos(a),.7*Math.sin(a));ctx.stroke()}
        ctx.fillStyle='#293435';ctx.textAlign='center';ctx.font='.078px Georgia';ctx.fillText('A I R M E R E',0,-.27);ctx.font='.054px sans-serif';ctx.fillText('ANEROID  BAROMETER',0,.29);
        ctx.beginPath();ctx.moveTo(-.16,.09);ctx.lineTo(.52,-.31);ctx.lineTo(.02,.035);ctx.closePath();ctx.fill();ctx.beginPath();ctx.arc(0,0,.04,0,full);ctx.fill()
      }
      ctx.restore();
    }
    if(scatter>0){for(let i=0;i<160;i++){const a=i*2.399963,b=i*.741,rad=(index===0?.79:.70)+scatter*(.08+(i%13)/24);let q=rot([Math.cos(a)*rad,Math.sin(a)*rad+scatter*.08,Math.sin(b)*scatter*.45+.16]);let [x,y]=project(q);ctx.fillStyle='rgba(240,224,167,'+((.27+.63*(i%7)/7)*Math.sin(Math.PI*stamp))+')';ctx.beginPath();ctx.arc(x,y,.65+(i%4)*.32,0,full);ctx.fill()}}
  }
  return {paint,photo:facePhoto};
})();
