///////////// SCRIPTS //////////

// ////////// SETTINGS //////////
const API = "http://localhost:5001"; // the server address
const HIST = 150; // 15 second length mic trace

////////// HELPERS //////////
const $ = (id) => document.getElementById(id);
const clock = (t) =>
  new Date(t * 1000).toLocaleTimeString([], { timeStyle: "medium" });
const hm = (t) =>
  new Date(t * 1000).toLocaleTimeString([], { timeStyle: "short" });
const dbNorm = (l) =>
  Math.min(1, Math.max(0, ((l > 0 ? 20 * Math.log10(l) : -90) + 60) / 60)); // -60 decibels etc.
const getJSON = async (path) => (await fetch(API + path)).json();
const cloneTemplate = (id) => $(id).content.firstElementChild.cloneNode(true);
const makeSvgNode = (templateId, attributes, text) => {
  const node =
    $(templateId).content.firstElementChild.firstElementChild.cloneNode();
  Object.entries(attributes).forEach(([name, value]) =>
    node.setAttribute(name, value),
  );
  if (text !== undefined) node.textContent = text;
  return node;
};

////////// STATE //////////
let last = null, // latest data from the server
  peak = 0, // peak marker
  peakT = 0;
const hist = []; // recent mic levels

////////// LIVE AUDIO //////////
// Asks the server for the mic level
// If no server, returns a fake level for the demo mode
async function pollLevel() {
  let d;
  try {
    d = await getJSON("/level");
  } catch {
    d = fakeLevel();
  }
  onLevel(d);
  setTimeout(pollLevel, 100);
}

// Moves the mic meter, peak, status box and rolling trace
function onLevel(d) {
  const n = dbNorm(d.level),
    now = performance.now();
  if (n >= peak) [peak, peakT] = [n, now];
  else if (now - peakT > 1200) peak = Math.max(n, peak - 0.03);

  $("micFill").style.height = Math.min(n, 0.8) * 100 + "%";
  $("micHot").style.height = Math.max(0, n - 0.8) * 100 + "%";
  $("micPeak").style.bottom = peak * 100 + "%";
  $("micGate").style.bottom = dbNorm(d.gate) * 100 + "%";
  $("micDb").textContent =
    d.level > 0 ? (20 * Math.log10(d.level)).toFixed(0) + " dB" : "-- dB";
  $("status").textContent = (d.mode || "idle").toUpperCase();

  hist.push(n);
  if (hist.length > HIST) hist.shift();
  drawHist();
}

// Draws the rolling mic trace
function drawHist() {
  const c = $("hist"),
    d = window.devicePixelRatio || 1,
    w = c.clientWidth,
    h = c.clientHeight;
  c.width = w * d; // resizing also clears canvas
  c.height = h * d;
  const g = c.getContext("2d");
  g.scale(d, d);
  const bw = w / HIST;
  hist.forEach((n, i) => {
    const bh = Math.max(1, n * (h - 8));
    g.fillStyle = n > 0.8 ? "#e1a02a" : "#4a9d55";
    g.fillRect(
      w - (hist.length - i) * bw,
      (h - bh) / 2,
      Math.max(1, bw - 1),
      bh,
    );
  });
}

// ////////// LOGS, CALENDAR AND LIGHT //////////
// Gets all speech and light data.
// If no server, returns fake data for the demo mode
async function poll() {
  try {
    last = await getJSON("/data");
  } catch {
    last = demoData();
  }
  draw();
}

// Redraws everything on the page
function draw() {
  if (!last) return;
  const T = last.transcripts || [],
    S = (last.sensors || []).filter((s) => typeof s.light === "number");

  list(
    "log",
    T.filter((t) => !t.woke),
  );
  list(
    "wake",
    T.filter((t) => t.woke),
  );

  const midnight = new Date().setHours(0, 0, 0, 0) / 1000,
    today = T.filter((t) => t.woke && t.t >= midnight);
  day(today, midnight);
  $("meta").textContent =
    `${today.length} ACTIVATION${today.length === 1 ? "" : "S"} TODAY   ${clock(Date.now() / 1000)}`; // Alexa activations in one day

  light(S);
  profile(T, S);
}

// Fills a feed log with the latest 30 phrases
function list(id, items) {
  const target = $(id);
  target.replaceChildren();
  if (!items.length) {
    const empty = cloneTemplate("empty-list-template");
    empty.textContent = "NOTHING YET";
    target.append(empty);
    return;
  }

  // Items newest first, but oldest at the top of the list
  items
    .slice(-30)
    .reverse()
    .forEach((item) => {
      const entry = cloneTemplate("log-entry-template");
      entry.querySelector("time").textContent = clock(item.t);
      entry.querySelector("span").textContent =
        `${item.text.trim()}${item.reply ? " → " + item.reply : ""}`;
      target.append(entry);
    });
}

// ////////// DEMO MODE - Used if the server is offline //////////
// Fake data for the project demo mode.
function demoData() {
  const now = Date.now() / 1000,
    time = new Date().toLocaleTimeString([], { timeStyle: "short" }),
    say = (minsAgo, text, woke = false, reply) => ({
      t: now - minsAgo * 60,
      text,
      woke,
      reply,
    });
  return {
    mode: "demo data",
    sensors: Array.from({ length: 150 }, (_, i) => ({
      t: now - (150 - i) * 20,
      light: i > 60 && i < 100 ? 150 : 800,
    })),
    transcripts: [
      say(42, "I'm so tired, my head hurts"),
      say(36, "I need to buy new trainers before the sale ends"),
      say(30, "I can't afford the rent this month"),
      say(24, "Alexa, what's the time?", true, "The time is " + time),
      say(18, "I love rice cakes"),
      say(12, "Are you coming to church on Sunday"),
      say(
        6,
        "Alexa, give me a random number",
        true,
        "Your random number is 42",
      ),
    ],
  };
}

// Fake mic level for the demo display.
function fakeLevel() {
  const talking = Math.random() < 0.2;
  return {
    level: talking ? 0.15 + Math.random() * 0.35 : 0.01 + Math.random() * 0.02,
    mode: "demo data",
    gate: 0.2,
  };
}

////////// START //////////
setInterval(poll, 2000);
poll();
pollLevel();
