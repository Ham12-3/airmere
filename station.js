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
// Paint slices from back to front so the nearer slopes hide the far ridges.
function drawTerrain(ctx, width, height, {signature, history, pointer, wave, age}) {
  const rows = signature ? 82 : 100;
  const cols = Math.ceil(Math.min(width / 5, 260));
  for (let row = 0; row < rows; row++) {
    const z = row / (rows - 1);
    const edge = [];
    for (let col = 0; col <= cols; col++) {
      const x = col / cols;
      const valley = x - .4 - .11 * Math.sin(5 * z + .6);
      const shoulder = 1 - Math.exp(-valley * valley * 85);
      const folds = .48 + .23 * Math.sin(x * 18 - z * 7)
        + .13 * Math.cos(x * 34 + z * 12) + .06 * Math.sin(x * 65 - z * 23)
        + .023 * Math.sin(x * 136 + z * 57);
      const relief = (.13 + .56 * shoulder) * folds;
      let y = (signature ? .45 : .29) + z * (signature ? .99 : 1.13) - relief * (signature ? .73 : .88);
      if (wave && age < 1) {
        const distance = Math.hypot(x - wave.x, (y - wave.y) * height / width);
        y -= .052 * (1 - age) * Math.exp(-Math.pow((distance - age * .82) * 22, 2));
      }
      edge.push(y * height);
    }
    const near = z * 18;
    const shade = history ? 11 : signature ? 20 : 45;
    const light = shade - near + 5 * Math.sin(z * 24);
    ctx.beginPath();
    edge.forEach((y,i) => i ? ctx.lineTo(i * width / cols,y) : ctx.moveTo(0,y));
    if (!history) {
      ctx.lineTo(width,height + 2); ctx.lineTo(0,height + 2); ctx.closePath();
      ctx.fillStyle = 'rgb(' + [light, light + 9, light + 26].join(",") + ')';
      ctx.fill();
      ctx.beginPath();
      edge.forEach((y,i) => i ? ctx.lineTo(i * width / cols,y) : ctx.moveTo(0,y));
    }
    const glow = pointer ? Math.max(0, 1 - Math.abs(pointer.y - z) * 5) * .17 : 0;
    ctx.strokeStyle = 'rgba(172,193,245,' + ((row % 7 ? .075 : .25) + glow) + ')';
    ctx.lineWidth = .7;
    ctx.stroke();
    if (history) continue;
    ctx.fillStyle = 'rgba(195,212,255,.42)';
    for (let i = row % 4; i < cols; i += 4) {
      const jitter = Math.sin(i * 78.23 + row * 37.17) * 8;
      if (jitter > 2) ctx.fillRect(i * width / cols,edge[i] + jitter,.9,.9);
    }
  }
}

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
    const signature = canvas.classList.contains("ridge-signature");
    drawTerrain(ctx, width, height, {signature, history:!signature && !board, pointer, wave, age});
    if (wave && age < 1) wake(); else wave = null;
  }
  function wake() { if (visible && !frame) frame = requestAnimationFrame(draw); }
  new ResizeObserver(() => {
    width = canvas.clientWidth; height = canvas.clientHeight;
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
document.querySelectorAll(".relief,.ridge-signature").forEach(ridgeMap);
