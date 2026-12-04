"use strict";
const $=s=>document.querySelector(s);
const tools=[
 {id:'pressure',name:'Aneroid barometer',kind:'Air pressure',unit:'hPa',values:[1012.8,1013.1,1013.9,1014.2,1015.1,1016.4],desc:'A sealed metal capsule moves the needle as the air pressure changes.',story:'What a rising needle tells us',copy:'At noon the needle read 1012.8 hPa. By five it had climbed to 1016.4 hPa. Taken in the same place over five hours, the readings show a steady rise of 3.6 hPa.',at:5},
 {id:'wind',name:'Cup anemometer',kind:'Wind speed',unit:'m/s',values:[2.1,3.4,4.7,5.2,4.4,3.8],desc:'Wind turns the three cups. Their speed around the spindle gives the wind speed.',story:'Finding the afternoon’s strongest breeze',copy:'The cups spun fastest at three o’clock. The 5.2 m/s reading was the highest hourly sample of the afternoon. By five the cups had slowed to 3.8 m/s.',at:3},
 {id:'cloud',name:'Cloud mirror',kind:'Cloud drift',unit:'°',values:[52,55,58,61,65,68],desc:'A cloud’s reflection crosses the engraved grid. Its path gives the direction of travel, measured clockwise from north.',story:'Following a cloud across the mirror',copy:'An observer followed one cloud edge across the grid. Its bearing shifted from 52° at noon to 68° at five, moving closer to due east.',at:5}
];
const logs=[
 ['Cloud on the ridge','The cloud edge moves north-east across the mirror.',2],
 ['The breeze picks up','Wind speed rises from 2.1 to 3.4 m/s in an hour.',1],
 ['A rising needle','The barometer climbs to 1013.9 hPa as the afternoon clears.',0],
 ['The strongest breeze','The wind cups reach their fastest speed of the six hourly samples.',1],
 ['Clouds turn eastwards','The mirror shows a drift of 65° from north.',2],
 ['The evening reading','Air pressure reaches its highest value of the afternoon.',0]
];
const hour=n=>(12+n)+':00', value=(t,n)=>t.values[n]+(t.unit==='°'?'':' ')+t.unit;
const byId=id=>tools.findIndex(t=>t.id===id);
const storeKey='airmere.field-notebook.v1';
function read(key){try{return localStorage.getItem(key)}catch{return null}}
function write(key,v){try{localStorage.setItem(key,v);return true}catch{return false}}
function notes(){try{const list=JSON.parse(read(storeKey)||'[]');return Array.isArray(list)?list.filter(n=>n&&byId(n.id)>=0&&Number.isInteger(n.hour)&&n.hour>=0&&n.hour<6):[]}catch{return []}}
const motion=matchMedia('(prefers-reduced-motion: reduce)'), mobile=matchMedia('(max-width:680px)');
const panel=$('#panel'), body=$('#panel-body');
let spec=0,yaw=-.19,pitch=.02,phase=0,frozen=motion.matches,burst=-10000,drag=null;
let visible=true,last=0,raf=0,age=0,playTimer,opener=null,logHour=3;
function drawSpec(now){
 raf=0;if(!visible||document.hidden||panel.open)return;
 const elapsed=Math.min(60,now-last);last=now;
 if(!frozen&&!motion.matches&&!drag){phase+=elapsed*.00036;age+=elapsed;if(age>=16000){choose(spec+1,false);age=0}}
 const progress=Math.min(1,Math.max(0,(now-burst)/1250));
 Specimens.paint($('#model'),spec,yaw+Math.sin(phase)*.22,pitch+Math.sin(phase*.7)*.035,Math.sin(Math.PI*progress),progress);
 if(!raf&&(!frozen&&!motion.matches||progress<1))raf=requestAnimationFrame(throttle);
}
function throttle(now){if(now-last<40)raf=requestAnimationFrame(throttle);else drawSpec(now)}
function wake(){if(!raf&&visible&&!document.hidden&&!panel.open)raf=requestAnimationFrame(drawSpec)}
function choose(index,manual){spec=(index+3)%3;phase=0;age=0;yaw=spec===1?-.48:-.19;pitch=spec===2?.21:.02;
 if(manual)setFrozen(true);$('#spec-name').textContent=tools[spec].name;$('#specimen').setAttribute('aria-label','Turn the '+tools[spec].name.toLowerCase());wake()}
function setFrozen(v){frozen=v;$('#pause').textContent=v?'▷':'Ⅱ';$('#pause').setAttribute('aria-pressed',String(v));$('#pause').setAttribute('aria-label',(v?'Resume':'Pause')+' specimen motion');wake()}
function scatter(){if(!motion.matches){burst=performance.now();wake()}}
const specimen=$('#specimen');let skipClick=false;
specimen.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:yaw,b:pitch,moved:false};skipClick=false;specimen.setPointerCapture(e.pointerId)});
specimen.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<5)return;drag.moved=true;setFrozen(true);yaw=drag.a+dx*.012;pitch=Math.max(-1.1,Math.min(1.1,drag.b+dy*.009));wake()});
specimen.addEventListener('lostpointercapture',()=>{skipClick=!!drag?.moved;drag=null});
specimen.onclick=e=>{if(!skipClick||e.detail===0)scatter();skipClick=false};
specimen.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home',' '].includes(e.key))return;e.preventDefault();if(e.key===' '){setFrozen(!frozen);return}setFrozen(true);if(e.key==='Home'){yaw=-.19;pitch=.02;phase=0}else if(e.key==='ArrowLeft')yaw-=.24;else if(e.key==='ArrowRight')yaw+=.24;else pitch=Math.max(-1.1,Math.min(1.1,pitch+(e.key==='ArrowUp'?-.17:.17)));wake()};
$('#next').onclick=()=>choose(spec+1,true);$('#prev').onclick=()=>choose(spec-1,true);$('#pause').onclick=()=>setFrozen(!frozen);
function appearance(light){document.documentElement.classList.toggle('light',light);$('#theme').textContent=light?'☾':'☼';$('#theme').setAttribute('aria-label','Switch to '+(light?'dark':'light')+' appearance');drawStatic()}
function menu(open){$('#navigation').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',String(open));$('#menu').setAttribute('aria-label',open?'Close navigation':'Open navigation')}
$('#menu').onclick=()=>menu($('#menu').getAttribute('aria-expanded')!=='true');$('#navigation').onclick=()=>menu(false);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu,#navigation'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#menu').getAttribute('aria-expanded')==='true'){menu(false);$('#menu').focus()}});
function plot(canvas,item,selected,small=false){
 const ctx=canvas.getContext('2d'),r=canvas.getBoundingClientRect();if(!ctx||!r.width||!r.height)return;
 const d=Math.min(devicePixelRatio||1,2),w=r.width,h=r.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.scale(d,d);
 const pad=small?3:12,low=Math.min(...item.values),high=Math.max(...item.values);
 const points=item.values.map((n,i)=>[pad+(w-pad*2)*i/5,h-pad-(h-2*pad)*(n-low)/(high-low||1)]);
 const accent=small?'#d5dcb8':getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
 ctx.strokeStyle=small?'#b4d6da30':getComputedStyle(document.documentElement).getPropertyValue('--line').trim();ctx.lineWidth=1;
 for(let i=0;i<3;i++){let y=pad+(h-2*pad)*i/2;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
 ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=accent;ctx.lineWidth=small?1.5:2;ctx.stroke();
 if(selected!=null){const [x,y]=points[selected];ctx.save();ctx.setLineDash([2,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.lineWidth=1;ctx.stroke();ctx.restore();ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=accent;ctx.fill()}
}
function drawStatic(){
 document.querySelectorAll('[data-tool-art]').forEach(c=>Specimens.paint(c,+c.dataset.toolArt,-.2,.06));
 document.querySelectorAll('[data-plot]').forEach(c=>plot(c,tools[+c.dataset.plot],null,true));
 if($('#chart'))plot($('#chart'),tools[+$('#chart').dataset.tool],+$('#sample').value);
}
$('#instruments-grid').innerHTML=tools.map((t,i)=>`<button class="tool-card" data-detail="${i}"><span class="unit">${t.kind}</span><canvas data-tool-art="${i}" aria-hidden="true"></canvas><strong>${t.name}</strong><small>${value(t,5)} at 17:00</small></button>`).join('');
function showLog(n){logHour=n;$('#hours').innerHTML=logs.map((_,i)=>`<button aria-pressed="${i===n}" data-hour="${i}">${hour(i)}</button>`).join('');
 const [name,description,index]=logs[n];$('#log-entry').innerHTML=`<div><h3>${name}</h3><p>${description}</p></div><button class="outline" data-detail="${index}" data-at="${n}">Inspect ${tools[index].kind.toLowerCase()}</button>`}
function searchStudies(term=''){const query=term.trim().toLowerCase();$('#stories').innerHTML=tools.map((t,i)=>(t.story+' '+t.copy+' '+t.kind).toLowerCase().includes(query)?`<button class="study" data-story="${i}"><span class="study-kind">${t.kind}</span><strong>${t.story}</strong><span class="open" aria-hidden="true">＋</span></button>`:'').join('')||'<p role="status">No studies match that search. Try wind, cloud or pressure.</p>'}
$('#search').oninput=e=>searchStudies(e.target.value);
function stopPlay(){clearInterval(playTimer);playTimer=undefined}
function openPanel(markup){stopPlay();if(!panel.open)opener=document.activeElement;body.innerHTML=markup;if(!panel.open)panel.showModal();panel.scrollTop=0;$('#panel-title').focus({preventScroll:true})}
function book(){
 const saved=notes();
 openPanel(`<h2 id="panel-title" tabindex="-1">Field notebook</h2><p>Choose an instrument to take a reading at the ridge.</p><div class="choices">${tools.map((t,i)=>`<button data-detail="${i}" data-from="book">${t.kind}</button>`).join('')}</div><h3>Saved readings (${saved.length})</h3>${saved.length?saved.map(n=>{const i=byId(n.id),t=tools[i];return `<button class="saved-row" data-detail="${i}" data-at="${n.hour}" data-from="book"><span>${t.name}<small>Ridge station · ${hour(n.hour)}</small></span><b>${value(t,n.hour)}</b></button>`}).join(''):'<p>Save a time and measurement to return to it here.</p>'}`)
}
function story(i){const t=tools[i];openPanel(`<h2 id="panel-title" tabindex="-1">${t.story}</h2><p>${t.copy}</p><button class="primary" data-detail="${i}" data-at="${t.at}" data-from="study">Inspect ${t.kind.toLowerCase()}</button>`)}
function detail(i,n=5,from=null){const t=tools[i];openPanel(`${from?'<button class="bag-back" id="back">'+(from==='book'?'Back to notebook':'Back to field study')+'</button>':''}<h2 tabindex="-1" id="panel-title">${t.name}</h2><p>${t.desc}</p><div class="chart-card"><div class="chart-top"><span class="chart-meta">${t.kind}</span><b id="measure"></b></div><canvas id="chart" data-tool="${i}" role="img" aria-label="${t.kind} across six hourly samples"></canvas></div><label class="range-label" for="sample">Observation time <output id="clock" for="sample"></output></label><input id="sample" type="range" min="0" max="5" step="1"><div class="ends"><span>12:00</span><span>17:00</span></div><div class="panel-actions"><button class="primary" id="save">Save reading</button><button class="outline" id="play" aria-pressed="false">Play readings</button></div><p class="notice" role="status"></p>`);
 const slider=$('#sample'),save=$('#save'),play=$('#play');
 function paint(k){n=k;slider.value=k;slider.setAttribute('aria-valuetext',hour(k)+', '+value(t,k));$('#measure').textContent=value(t,k);$('#clock').textContent=hour(k);save.disabled=notes().some(a=>a.id===t.id&&a.hour===k);save.textContent=save.disabled?'Reading saved':'Save reading';$('.notice').textContent='';plot($('#chart'),t,k)}
 function playing(on){stopPlay();play.setAttribute('aria-pressed',String(on));play.textContent=on?'Pause readings':'Play readings';if(on){if(n===5)paint(0);playTimer=setInterval(()=>{paint(n+1);if(n===5)playing(false)},1100)}}
 slider.oninput=()=>{playing(false);paint(+slider.value)};play.onclick=()=>playing(!playTimer);
 save.onclick=()=>{playing(false);const saved=notes();if(!saved.some(a=>a.id===t.id&&a.hour===n))saved.unshift({id:t.id,hour:n});const ok=write(storeKey,JSON.stringify(saved));paint(n);$('.notice').textContent=ok?hour(n)+' reading saved to your notebook.':'Your browser could not save this reading.'};
 if(from)$('#back').onclick=()=>from==='book'?book():story(i);paint(n)
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-book'))book();else if(b.dataset.detail!==undefined)detail(+b.dataset.detail,+(b.dataset.at??5),b.dataset.from);else if(b.dataset.story!==undefined)story(+b.dataset.story);else if(b.dataset.hour!==undefined){showLog(+b.dataset.hour);$('#hours [aria-pressed=true]').focus({preventScroll:true})}});
$('#close').onclick=()=>panel.close();panel.addEventListener('close',()=>{stopPlay();if(opener?.isConnected)opener.focus({preventScroll:true});opener=null;wake()});
panel.addEventListener('click',e=>{if(e.target!==panel)return;const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)panel.close()});
document.querySelectorAll('.float').forEach(card=>{
 let x=0,y=0,pointer=null;const grip=card.querySelector('.grip');
 function reset(){x=0;y=0;card.style.removeProperty('--dx');card.style.removeProperty('--dy')}
 function move(dx,dy){const a=card.getBoundingClientRect(),b=$('.stage').getBoundingClientRect();const left=a.left-x,top=a.top-y;x=Math.max(b.left-left,Math.min(dx,b.right-left-a.width));y=Math.max(b.top-top,Math.min(dy,b.bottom-top-a.height));card.style.setProperty('--dx',x+'px');card.style.setProperty('--dy',y+'px')}
 grip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();pointer={id:e.pointerId,x:e.clientX-x,y:e.clientY-y};grip.setPointerCapture(e.pointerId);card.focus({preventScroll:true})};grip.onpointermove=e=>{if(pointer?.id===e.pointerId)move(e.clientX-pointer.x,e.clientY-pointer.y)};grip.onlostpointercapture=()=>pointer=null;grip.onclick=e=>e.stopPropagation();card.onkeydown=e=>{if(mobile.matches)return;if(e.key==='Home'){e.preventDefault();reset()}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(x+(e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0),y+(e.key==='ArrowUp'?-10:e.key==='ArrowDown'?10:0))}};window.addEventListener('resize',reset)
});
$('#theme').onclick=()=>{const light=!document.documentElement.classList.contains('light');appearance(light);write('airmere.theme',light?'light':'dark')};
motion.addEventListener('change',e=>{if(e.matches)setFrozen(true)});mobile.addEventListener('change',()=>menu(false));
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)wake()}).observe($('.hero'));
new ResizeObserver(()=>{drawStatic();wake()}).observe($('.stage'));
Specimens.photo.addEventListener('load',()=>{drawStatic();wake()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playTimer)$('#play')?.click();wake()});
window.addEventListener('storage',e=>{if(e.key==='airmere.theme')appearance(e.newValue==='light');if(e.key===storeKey&&panel.open&&$('#panel-title')?.textContent==='Field notebook')book()});
showLog(logHour);searchStudies();appearance(read('airmere.theme')==='light');setFrozen(frozen);choose(0,false);
