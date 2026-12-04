"use strict";

function turnArtwork(element, name) {
  let angle = 0;
  let drag;
  element.classList.add("sculpture");
  element.tabIndex = 0;
  element.setAttribute("role", "slider");
  element.setAttribute("aria-label", "Turn the " + name.toLowerCase());
  element.setAttribute("aria-valuemin", "-180");
  element.setAttribute("aria-valuemax", "180");
  function turn(value) {
    angle = Math.max(-180, Math.min(180, Math.round(value)));
    element.style.setProperty("--angle", angle + "deg");
    element.setAttribute("aria-valuenow", angle);
    element.setAttribute("aria-valuetext", angle + " degrees");
  }
  element.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {start:event.clientX, angle, id:event.pointerId};
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener("pointermove", event => {
    if (drag?.id === event.pointerId) turn(drag.angle + event.clientX - drag.start);
  });
  element.addEventListener("lostpointercapture", () => { drag = null; });
  element.addEventListener("keydown", event => {
    const changes = {ArrowLeft:angle-12, ArrowRight:angle+12, ArrowUp:angle+12, ArrowDown:angle-12, Home:0, End:180};
    if (!(event.key in changes)) return;
    event.preventDefault();
    turn(changes[event.key]);
  });
  turn(0);
}

document.querySelectorAll(".turn-object").forEach(element => {
  const item = instruments[Number(element.dataset.object)];
  element.innerHTML = picture(item);
  turnArtwork(element,item.name);
});
$("#footer-instruments").innerHTML = instruments.map((item,i) =>
  '<button data-detail="' + i + '">' + item.kind + ' ↗</button>').join("");
$("#earlier").onclick = () => showLog((hour + times.length - 1) % times.length);
$("#later").onclick = () => showLog((hour + 1) % times.length);

function arrowNavigation(container, selector, select) {
  container.addEventListener("keydown", event => {
    if (!["ArrowLeft","ArrowRight"].includes(event.key)) return;
    const buttons = [...container.querySelectorAll(selector)];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    if (select) select(next);
    container.querySelectorAll(selector)[next].focus();
  });
}
arrowNavigation($("#instrument-list"), "button");
arrowNavigation($("#log-times"), "button", showLog);
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !modal.open) {
    event.preventDefault();
    $("#search").focus();
    $("#search").select();
  }
});
const accessRows = [...document.querySelectorAll(".access-list details")];
accessRows.forEach(row => row.addEventListener("toggle", () => {
  if (row.open) accessRows.filter(other => other !== row).forEach(other => { other.open = false; });
}));
$("#privacy").onclick = () => openPanel('<h2 id="panel-title">Your field notebook</h2><p class="dialog-copy">Airmere saves your readings, goal, appearance and field list entry in this browser. The field list is a local demonstration. You can clear these records in your browser’s site settings.</p>');
const listKey = "airmere.field-list";
function showListState() {
  const saved = stored(listKey);
  if (saved) {
    $("#list-email").value = saved;
    $("#list-status").textContent = "Your address is saved on this device.";
    $("#list-form button").textContent = "Update address";
  }
}
$("#list-form").onsubmit = event => {
  event.preventDefault();
  try {
    localStorage.setItem(listKey,$("#list-email").value.trim());
    showListState();
  } catch { $("#list-status").textContent = "This browser could not save your address."; }
};
showListState();

// Draw a ridge from stacked survey lines. Each line shares the same terrain
// profile so a pointer or a travelling wave affects neighbouring lines together.
function ridgeMap(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const board = canvas.closest(".relief-board");
  const host = canvas.parentElement;
  let width, height, visible = false, frame = 0;
  let pointer = null, wave = null;
  function draw(now) {
    frame = 0;
    if (!visible || !width || !height) return;
    ctx.clearRect(0,0,width,height);
    const age = wave ? (now-wave.start)/1150 : 1;
    const selected = hour/(times.length-1);
    const rows = board ? 46 : 35;
    for (let row=0; row<rows; row++) {
      const depth = row/(rows-1);
      ctx.beginPath();
      for (let col=0; col<=120; col++) {
        const x = col/120;
        const crest = .45 + .14*Math.sin(x*7) - .1*Math.cos(x*12);
        const ridge = Math.exp(-Math.pow((depth-crest)*3.3,2));
        const rise = ridge*(.14+.1*Math.sin(x*5)+.09*Math.cos(x*11));
        let y = .19 + depth*.79 - rise;
        if (wave && age < 1) {
          const distance = Math.hypot(x-wave.x,(y-wave.y)*height/width);
          y -= .06*(1-age)*Math.exp(-Math.pow((distance-age*.8)*15,2));
        }
        if (col===0) ctx.moveTo(0,y*height); else ctx.lineTo(x*width,y*height);
      }
      const highlight = pointer ? Math.max(0,1-Math.abs(pointer.y-depth)*4) : 0;
      const alpha = board ? .19+.32*depth+.25*highlight : .08+.19*(1-Math.abs(depth-selected));
      ctx.strokeStyle = "rgba(166,185,248," + alpha + ")";
      ctx.lineWidth = board && row%6===0 ? 1.5 : .85;
      ctx.stroke();
    }
    if (wave && age < 1) wake(); else wave = null;
  }
  function wake() { if (visible && !frame) frame = requestAnimationFrame(draw); }
  new ResizeObserver(() => {
    width = host.clientWidth; height = host.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1,2);
    canvas.width = Math.round(width*ratio); canvas.height = Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    wake();
  }).observe(host);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(host);
  if (!board) { window.addEventListener("stationtime",wake); return; }
  const position = event => {
    const rect = board.getBoundingClientRect();
    return {x:(event.clientX-rect.left)/rect.width, y:(event.clientY-rect.top)/rect.height};
  };
  board.onpointermove = event => { pointer = position(event); wake(); };
  board.onpointerleave = () => { pointer = null; wake(); };
  board.onclick = event => {
    const origin = event.detail ? position(event) : {x:.5,y:.5};
    if (reducedMotion.matches) { pointer = origin; } else wave = {...origin,start:performance.now()};
    wake();
  };
}
document.querySelectorAll(".relief").forEach(ridgeMap);
