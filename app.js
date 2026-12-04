"use strict";

const instruments = [
  { id: "pressure", name: "Aneroid barometer", kind: "Air pressure", alt: "A round brass barometer with a midnight blue dial", unit: "hPa", values: [1012.8, 1013.1, 1013.9, 1014.2, 1015.1, 1016.4], trend: "Pressure rising", description: "A sealed metal capsule flexes as air pressure changes. A linkage carries that movement to the needle on the dial." },
  { id: "wind", name: "Cup anemometer", kind: "Wind speed", alt: "Three bronze wind cups on a brass stand", unit: "m/s", values: [2.1, 3.4, 4.7, 5.2, 4.4, 3.8], trend: "Wind easing", description: "Wind pushes the cups around a spindle. Counting how quickly they turn gives a measure of wind speed." },
  { id: "cloud", name: "Cloud mirror", kind: "Cloud drift", alt: "A tilted cloud mirror with an engraved grid", unit: "°", values: [52, 55, 58, 61, 65, 68], trend: "Drifting eastwards", description: "Watch a cloud's reflection cross the etched grid. Its path shows the direction it is travelling, measured clockwise from north." }
];
const times = ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
const session = [
  ["Cloud at the ridge", "A low shelf of cloud sits beside the ridge. The cups are turning slowly."],
  ["The breeze picks up", "Gaps appear in the cloud. The wind cups begin to turn more quickly."],
  ["A clearer horizon", "The far ridge comes into view as the cloud moves towards the north-east."],
  ["The strongest breeze", "The cups reach their fastest speed in this session. The pressure is still rising."],
  ["Late light", "The wind eases. Cloud reflections continue to drift across the mirror."],
  ["The evening reading", "The wind has settled below its afternoon peak. The barometer reaches its highest reading of the session."]
];
const studies = [
  { instrument: 0, title: "What a rising needle tells us", body: "At noon the barometer read 1012.8 hPa. By five it had reached 1016.4 hPa. Readings taken in the same spot show a rise of 3.6 hPa over five hours. One reading gives a pressure. A series of readings gives a trend.", prompt: "Compare the first and last pressure readings in the station log." },
  { instrument: 1, title: "Finding the afternoon’s strongest breeze", body: "At three o’clock the anemometer recorded 5.2 metres per second, the highest of the six hourly samples. By five the reading had fallen to 3.8. Short gusts between samples may have been stronger.", prompt: "Find the hour with the fastest wind and save it to your notebook." },
  { instrument: 2, title: "Following a cloud across the mirror", body: "Pick one recognisable edge of a cloud and follow its reflection across the grid. In this session the drift shifted from 52° to 68°, moving closer to due east. The mirror records where the cloud is heading.", prompt: "Open the cloud mirror and compare its noon and evening bearings." },
  { instrument: 0, title: "The last hour on the dial", body: "Between four and five the reading rose from 1015.1 to 1016.4 hPa. That was the largest hourly rise in the afternoon record.", prompt: "Compare the two late readings on the barometer." },
  { instrument: 1, title: "When the wind eased", body: "The cups recorded 5.2 m/s at three, 4.4 at four and 3.8 at five. Two successive falls show the afternoon breeze easing.", prompt: "Follow the three readings after the peak." },
  { instrument: 2, title: "Reading an evening bearing", body: "At five the mirror recorded 68 degrees clockwise from north. The drift had turned 16 degrees towards the east since noon.", prompt: "Compare the first and last cloud bearings." },
  { instrument: 1, title: "A kilometre on the wind", body: "The noon sample was 2.1 metres per second. Air moving at that speed for an hour would travel about 7.6 kilometres. As the cups sped up, that estimate changed too.", prompt: "Open Wind run in the instrument gallery to compare the hourly estimates." },
  { instrument: 0, title: "Taking the noon reading", body: "At noon the needle stood at 1012.8 hPa. Each later sample uses that first reading as its starting point when measuring the afternoon change.", prompt: "Open Pressure change to see the difference from noon." }
];
const $ = selector => document.querySelector(selector);
const modal = $("#modal");
const body = $("#modal-body");
const notesKey = "airmere.field-notebook.v1";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let current = 0;
let hour = 5;
let paused = reducedMotion.matches;
let timer;

function stored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function getNotes() {
  try {
    const notes = JSON.parse(stored(notesKey) || "[]");
    return Array.isArray(notes) ? notes.filter(n => n && instruments.some(i => i.id === n.id) && Number.isInteger(n.hour) && n.hour >= 0 && n.hour < times.length) : [];
  } catch { return []; }
}
function countNotes() { document.querySelectorAll(".count").forEach(el => el.textContent = getNotes().length); }
const imageMap = JSON.parse(document.getElementById("instrument-images")?.textContent || "{}");
function instrumentImage(item) { return imageMap[item.id] || "assets/" + item.id + ".webp"; }
function picture(item) { return '<img src="' + instrumentImage(item) + '" alt="">'; }
function value(item, index) { return item.values[index] + (item.unit === "°" ? "" : " ") + item.unit; }
function graph(values) {
  const canvas = $("#spark");
  const ctx = canvas.getContext("2d");
  const min = Math.min(...values), range = Math.max(...values) - min || 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#71828a55";
  ctx.beginPath();
  for (const y of [10, 22, 34]) { ctx.moveTo(0, y); ctx.lineTo(180, y); }
  ctx.stroke();
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = 3 + i * 174 / (values.length - 1), y = 36 - (v - min) / range * 28;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#a5d7ec"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
}
function showSpecimen(index) {
  current = (index + instruments.length) % instruments.length;
  const item = instruments[current];
  $("#hero-object").src = instrumentImage(item);
  $("#turntable").setAttribute("aria-label", "Turn the " + item.name.toLowerCase());
  $("#specimen-name").textContent = item.name;
  $("#inspect-specimen").dataset.detail = current;
  $("#pin-label").textContent = ["Inspect dial","Inspect cups","Inspect mirror"][current];
  window.dispatchEvent(new Event("specimenchange"));
}
function setPlayback(stop) {
  paused = stop;
  $(".hero").classList.toggle("paused", stop);
  $("#pause").setAttribute("aria-pressed", String(stop));
  $("#pause").setAttribute("aria-label", (stop ? "Resume" : "Pause") + " specimen rotation");
  $("#pause").textContent = stop ? "▷" : "Ⅱ";
  clearInterval(timer);
  if (!stop) timer = setInterval(() => {
    if (!document.hidden && !modal.open && !$(".selector").contains(document.activeElement) && document.activeElement !== $("#turntable") && !$(".readout").contains(document.activeElement) && window.scrollY < $(".hero").offsetHeight) showSpecimen(current + 1);
  }, 14000);
}
function openPanel(markup) {
  stopReadingPlayback();
  modal.classList.remove("reading-dialog");
  body.innerHTML = markup;
  modal.setAttribute("aria-labelledby", "panel-title");
  if (!modal.open) modal.showModal();
  $("#close").focus();
  modal.scrollTop = 0;
}
function timeButtons(selected, attr) {
  return times.map((time, i) => '<button class="time-button" ' + attr + '="' + i + '" aria-pressed="' + (i === selected) + '">' + time + '</button>').join("");
}
let readingTimer;
function stopReadingPlayback() {
  clearInterval(readingTimer);
  readingTimer = undefined;
}
modal.addEventListener("close", stopReadingPlayback);

const comparisons = [
  {name:"Pressure change", description:"Compare each pressure reading with the first one at noon.", unit:"hPa", convert:(n,first) => Number((n-first).toFixed(1))},
  {name:"Wind run", description:"See how far air travelling at each recorded speed would move in one hour if the speed stayed steady.", unit:"km", convert:n => Number((n*3.6).toFixed(1))},
  {name:"Cloud turn", description:"Measure how far the cloud bearing has turned clockwise since noon.", unit:"°", convert:(n,first) => n-first}
];
function detail(index, selected = 5, compare = false, autoPlay = false) {
  const original = instruments[index], comparison = comparisons[index];
  const item = compare ? {...original,...comparison,kind:comparison.name,values:original.values.map(n => comparison.convert(n,original.values[0]))} : original;
  const low = Math.min(...item.values), high = Math.max(...item.values);
  const plotX = i => 12 + i * 296 / (times.length - 1);
  const plotY = n => 110 - (n - low) * 86 / (high - low || 1);
  const path = item.values.map((n,i) => (i ? "L" : "M") + plotX(i) + " " + plotY(n)).join(" ");
  openPanel(`<div class="reading-toolbar"><button class="text-button" data-notebook>‹ Field notebook</button><button class="save-reading" id="save">Save reading</button></div>
    <h2 id="panel-title">${item.name}</h2><p class="dialog-copy">${item.description}</p>
    <div class="reading-figure"><figure>${picture(item)}<figcaption>${item.kind}</figcaption></figure>
    <div class="reading-plot"><span>Ridge station · Sample session</span><strong id="reading-value"></strong>
    <svg viewBox="0 0 320 135" role="img" aria-label="${item.kind} readings from noon to five o’clock">
      <path class="grid-lines" d="M12 24H308 M12 67H308 M12 110H308"></path>
      <path class="trace-fill" d="${path} L308 119 H12 Z"></path><path class="trace-line" d="${path}"></path>
      <line id="time-marker" y1="14" y2="119"></line><circle id="sample-dot" r="4.5"></circle>
    </svg></div></div>
    <div class="time-heading"><label for="reading-time">Observation time</label><output for="reading-time" id="reading-clock"></output></div>
    <div class="reading-controls"><button id="play-reading" aria-label="Play readings" aria-pressed="false">▷</button><input id="reading-time" type="range" min="0" max="${times.length-1}" step="1"></div>
    <div class="time-ends"><span>${times[0]}</span><span>${times.at(-1)}</span></div>
    <p class="notice" role="status"></p>`);
  modal.classList.add("reading-dialog");
  const play = $("#play-reading"), slider = $("#reading-time"), save = $("#save");
  function paint(hour) {
    selected = hour;
    slider.value = hour;
    slider.setAttribute("aria-valuetext", times[hour] + ", " + value(item,hour));
    $("#reading-value").textContent = value(item,hour);
    $("#reading-clock").textContent = times[hour];
    $("#sample-dot").setAttribute("cx", plotX(hour));
    $("#sample-dot").setAttribute("cy", plotY(item.values[hour]));
    for (const attribute of ["x1","x2"]) $("#time-marker").setAttribute(attribute, plotX(hour));
    save.disabled = getNotes().some(n => n.id === item.id && n.hour === hour);
    save.textContent = save.disabled ? "Reading saved ✓" : compare ? "Save source reading" : "Save reading";
    $(".notice").textContent = "";
  }
  function playback(on) {
    stopReadingPlayback();
    play.setAttribute("aria-pressed", String(on));
    play.setAttribute("aria-label", on ? "Pause readings" : "Play readings");
    play.textContent = on ? "Ⅱ" : "▷";
    if (on) {
      if (selected === times.length - 1) paint(0);
      readingTimer = setInterval(() => {
        paint(selected + 1);
        if (selected === times.length - 1) playback(false);
      }, 1250);
    }
  }
  play.onclick = () => playback(!readingTimer);
  slider.oninput = () => { playback(false); paint(Number(slider.value)); };
  save.onclick = () => {
    playback(false);
    const notes = getNotes();
    if (!notes.some(n => n.id === item.id && n.hour === selected)) notes.unshift({id:item.id, hour:selected, savedAt:new Date().toISOString()});
    try {
      localStorage.setItem(notesKey, JSON.stringify(notes));
      paint(selected); countNotes();
      $(".notice").textContent = times[selected] + " reading saved to your field notebook.";
    } catch { $(".notice").textContent = "Your browser could not save this reading. Please check your storage settings."; }
  };
  paint(selected);
  if (autoPlay && !reducedMotion.matches) playback(true);
}

function notebook(observing = false) {
  const notes = getNotes();
  const picker = instruments.map((item,index) => '<button data-detail="' + index + '">' + item.kind + '</button>').join("");
  const entries = notes.map(n => {
    const index = instruments.findIndex(i => i.id === n.id), item = instruments[index];
    return '<button class="saved-entry" data-reopen="' + index + '" data-at="' + n.hour + '"><span><strong>' +
      item.name + '</strong><small>Ridge station · ' + times[n.hour] + '</small></span><b>' + value(item,n.hour) + '</b></button>';
  }).join("");
  openPanel('<h2 id="panel-title">' + (observing ? "Start observing" : "Field notebook") +
    '</h2><p class="dialog-copy">Keep your readings on this device.</p><form class="goal-form"><label for="sample-goal">Notebook goal (samples)</label><input id="sample-goal" type="number" min="1" max="18" required><button>Save goal</button></form><p class="goal-status" role="status"></p><h3 class="notebook-subhead">Take a reading</h3>' +
    '<div class="reading-picker">' + picker + '</div><h3 class="notebook-subhead">Saved readings <small>' + notes.length + '</small></h3>' +
    (entries || '<p class="empty">Choose an instrument above to record your first observation.</p>'));
  body.querySelectorAll("[data-reopen]").forEach(b => b.onclick = () => detail(Number(b.dataset.reopen), Number(b.dataset.at)));
  const goal = $("#sample-goal");
  const savedGoal = Number(stored("airmere.goal"));
  goal.value = savedGoal >= 1 && savedGoal <= 18 ? savedGoal : 3;
  const progress = () => notes.length + " of " + goal.value + " samples collected";
  $(".goal-status").textContent = progress();
  $(".goal-form").onsubmit = event => {
    event.preventDefault();
    try {
      localStorage.setItem("airmere.goal", goal.value);
      $(".goal-status").textContent = "Goal saved · " + progress();
    } catch { $(".goal-status").textContent = "This browser could not save your goal."; }
  };
}

function showLog(selected) {
  hour = selected;
  $("#log-times").innerHTML = timeButtons(selected, "data-log-time");
  $("#log-entry").innerHTML = '<h3>' + session[selected][0] + '</h3><p>' + session[selected][1] + '</p><div class="log-values">' + instruments.map((item,i) =>
    '<button data-hour-reading="' + i + '">' + item.kind + ' · ' + value(item,selected) + ' ↗</button>').join("") + '</div>';
  window.dispatchEvent(new Event("stationtime"));
}
function showStudies(query = "") {
  const matches = studies.filter(s => (s.title + " " + instruments[s.instrument].kind + " " + s.body).toLowerCase().includes(query.trim().toLowerCase()));
  $("#studies").innerHTML = matches.length ? matches.map(s => {
    const item = instruments[s.instrument];
    return '<button class="study" data-study="' + studies.indexOf(s) + '"><span class="plate"><small>Ridge station</small>' + picture(item) + '</span><span class="study-info"><span class="plate-meta">' + item.kind + '</span><strong>' + s.title + '</strong><em>Read field note</em></span></button>';
  }).join("") : '<p class="empty" role="status">No matching field studies. Try wind, cloud or pressure.</p>';
  $("#search-count").textContent = matches.length + (matches.length === 1 ? " field study" : " field studies");
}
const systemLight = matchMedia("(prefers-color-scheme: light)");
function setTheme(scheme) {
  const light = scheme === "light" || (scheme === "system" && systemLight.matches);
  document.documentElement.classList.toggle("light-mode", light);
  $("#theme").setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
  document.querySelectorAll("[data-scheme]").forEach(b => b.setAttribute("aria-pressed",String(b.dataset.scheme === scheme)));
}
function chooseTheme(scheme) {
  setTheme(scheme);
  try { localStorage.setItem("airmere.theme",scheme); } catch {}
}
$("#theme").onclick = () => chooseTheme(document.documentElement.classList.contains("light-mode") ? "dark" : "light");
systemLight.addEventListener("change", () => { if (stored("airmere.theme") === "system") setTheme("system"); });
function setMenu(open) {
  $("#nav").classList.toggle("open", open);
  $("#menu").setAttribute("aria-expanded", String(open));
  $("#menu").setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
$("#menu").onclick = () => setMenu(!$("#nav").classList.contains("open"));
$("#nav").onclick = () => setMenu(false);
document.addEventListener("pointerdown", event => {
  if ($("#nav").classList.contains("open") && !event.target.closest("#menu,#nav")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && $("#nav").classList.contains("open")) {
    setMenu(false);
    $("#menu").focus();
  }
});
matchMedia("(max-width:700px)").addEventListener("change", () => setMenu(false));
const featureOrder = [[0,false],[1,false],[2,false],[0,true],[1,true],[2,true]];
$("#instrument-list").innerHTML = featureOrder.map(([index,compare]) => {
  const item = instruments[index], metric = compare ? comparisons[index] : item;
  const label = compare ? metric.name : item.kind;
  const reading = compare ? metric.convert(item.values[5],item.values[0]) + metric.unit : value(item,5);
  const samples = item.values.map(v => compare ? Number(metric.convert(v,item.values[0])) : v);
  const min = Math.min(...samples), range = Math.max(...samples) - min || 1;
  const points = samples.map((v,i) => [4 + i * 30, 48 - (v - min) / range * 40]);
  const graph = '<svg class="feature-trace" aria-hidden="true" viewBox="0 0 160 58"><path class="trace-grid" d="M0 8h160 M0 28h160 M0 48h160"/><polyline points="' +
    points.map(p => p.join(",")).join(" ") + '"/>' + points.map(([x,y]) => '<circle cx="' + x + '" cy="' + y + '" r="2"/>').join("") + '</svg>';
  return '<button class="feature-card" data-feature="' + index + '" data-view="' + (compare ? "comparison" : "instrument") + '"><h3>' + label + '</h3><p>' + metric.description + '</p><span class="feature-art">' + (compare ? '' : picture(item)) + graph + '</span><span class="feature-value">17:00 · ' + reading + '</span></button>';
}).join("");
document.addEventListener("click", event => {
  const b = event.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-notebook")) notebook();
  if (b.hasAttribute("data-detail")) detail(Number(b.dataset.detail));
  if (b.hasAttribute("data-feature")) detail(Number(b.dataset.feature),0,b.dataset.view === "comparison",true);
  if (b.hasAttribute("data-hour-reading")) detail(Number(b.dataset.hourReading),hour);
  if (b.hasAttribute("data-scheme")) chooseTheme(b.dataset.scheme);
  if (b.hasAttribute("data-log-time")) {
    showLog(Number(b.dataset.logTime));
    $("#log-times").querySelector('[aria-pressed="true"]').focus();
  }
  if (b.hasAttribute("data-study")) {
    const study = studies[Number(b.dataset.study)];
    const item = instruments[study.instrument];
    openPanel('<div class="study-plate plate"><small>Ridge station · ' + item.kind + '</small>' + picture(item) + '</div><h2 id="panel-title">' + study.title + '</h2><p class="dialog-copy">' + study.body + '</p><p class="dialog-copy">' + study.prompt + '</p><button class="primary" data-detail="' + study.instrument + '">Open instrument ↗</button>');
    turnArtwork($(".study-plate"),item.name);
  }
});
$("#close").onclick = () => modal.close();
modal.onclick = e => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
};
$("#start").onclick = () => notebook(true);
$("#prev").onclick = () => { setPlayback(true); showSpecimen(current - 1); };
$("#next").onclick = () => { setPlayback(true); showSpecimen(current + 1); };
$("#pause").onclick = () => setPlayback(!paused);
$("#search").oninput = e => showStudies(e.target.value);
window.addEventListener("storage", event => {
  if (event.key === notesKey || event.key === null) { countNotes(); if (modal.open && $("#panel-title")?.textContent === "Field notebook") notebook(); }
});
reducedMotion.addEventListener("change", event => { if (event.matches) setPlayback(true); });
setTheme(stored("airmere.theme") || "dark");
const stripCopy = $(".strip-items").cloneNode(true);
stripCopy.setAttribute("aria-hidden", "true");
stripCopy.querySelectorAll("a,button").forEach(link => link.tabIndex = -1);
$(".strip-track").append(stripCopy);
const compactHero = matchMedia("(max-width:700px)");
document.querySelectorAll(".reading").forEach(card => {
  const grip = card.querySelector(".grip");
  let x = 0, y = 0, drag = null;
  function place(nextX, nextY) {
    const frame = $(".hero-body").getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    const originalLeft = rect.left - x, originalTop = rect.top - y;
    x = Math.max(frame.left + 6 - originalLeft, Math.min(nextX, frame.right - 6 - rect.width - originalLeft));
    y = Math.max($(".mast").getBoundingClientRect().bottom - originalTop, Math.min(nextY, frame.bottom - rect.height - originalTop));
    card.style.setProperty("--dx", x + "px");
    card.style.setProperty("--dy", y + "px");
  }
  grip.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    drag = {id:e.pointerId, x:e.clientX-x, y:e.clientY-y};
    grip.setPointerCapture(e.pointerId);
    card.focus({preventScroll:true});
  });
  grip.addEventListener("pointermove", e => {
    if (drag?.id === e.pointerId) place(e.clientX-drag.x,e.clientY-drag.y);
  });
  grip.addEventListener("lostpointercapture", () => { drag = null; });
  grip.addEventListener("click", e => e.stopPropagation());
  card.addEventListener("keydown", e => {
    if (compactHero.matches || !["Home","ArrowDown","ArrowUp","ArrowLeft","ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const step = e.shiftKey ? 25 : 8;
    if (e.key === "Home") place(0,0);
    else place(x + (e.key==="ArrowRight" ? step : e.key==="ArrowLeft" ? -step : 0),
      y + (e.key==="ArrowDown" ? step : e.key==="ArrowUp" ? -step : 0));
  });
  window.addEventListener("resize", () => { x=0; y=0; card.style.removeProperty("--dx"); card.style.removeProperty("--dy"); });
});
graph(instruments[1].values);
showSpecimen(0); setPlayback(paused); showLog(hour); showStudies(); countNotes();
if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./offline.js").catch(() => {});
}
