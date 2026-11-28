// Shared helpers for index.html
const CATS = {
  music:   { label: "Music",   icon: "🎵", color: "var(--c-music)" },
  show:    { label: "Shows",   icon: "🎭", color: "var(--c-show)" },
  kids:    { label: "Kids",    icon: "🧸", color: "var(--c-kids)" },
  special: { label: "Special", icon: "✨", color: "var(--c-special)" },
  other:   { label: "Other",   icon: "📍", color: "var(--c-other)" },
};

async function loadData() {
  const [main, truck] = await Promise.all([
    fetch("data/villages.json").then(r => r.json()),
    fetch("data/truck.json").then(r => r.json()).catch(() => ({ stops: [] })),
  ]);
  return { villages: main.villages, events: main.events, truck };
}

// ---- dates (local time of the viewer; Cyprus users) ----
const pad = n => String(n).padStart(2, "0");
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function todayISO() {
  const q = new URLSearchParams(location.search).get("today"); // ?today=2026-12-20 for testing
  return q || isoDate(new Date());
}
function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}
function prettyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}
function nowMinutes() {
  const q = new URLSearchParams(location.search).get("now"); // ?now=18:00 for testing
  if (q) { const [h, m] = q.split(":").map(Number); return h * 60 + m; }
  const d = new Date(); return d.getHours() * 60 + d.getMinutes();
}
const toMin = t => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };

// ---- state shared via URL + localStorage ----
function store(key, val) {
  try {
    if (val === undefined) return JSON.parse(localStorage.getItem("xv_" + key));
    localStorage.setItem("xv_" + key, JSON.stringify(val));
  } catch (e) { return null; }
}
// Tag filter: picked tags = show only those; nothing picked = show everything.
// `cats` is the effective set of visible categories, updated in place.
let PICKED = new Set((store("pick") || []).filter(k => CATS[k]));
function activeCats() {
  return new Set(PICKED.size ? PICKED : Object.keys(CATS));
}

// ---- event helpers ----
function eventsFor(events, villageId, date, cats) {
  return events
    .filter(e => e.village === villageId && e.date === date && (!cats || cats.has(e.category)))
    .sort((a, b) => (a.start || "99").localeCompare(b.start || "99") || a.title.localeCompare(b.title));
}
function isOpen(village, date) {
  if (!village.open_dates || !village.open_dates.length) return null; // unknown
  return village.open_dates.includes(date);
}
// counter = timed activities only (all-day things like cinema/Santa corner don't inflate it)
const countable = evs => evs.filter(e => e.start);

function catBreakdown(evs) {
  const c = {};
  countable(evs).forEach(e => (c[e.category] = (c[e.category] || 0) + 1));
  return Object.keys(CATS).filter(k => c[k]).map(k => `${CATS[k].icon}${c[k]}`).join(" ");
}

const esc = s => String(s ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

function renderTimetable(evs, { date, compact = false } = {}) {
  if (!evs.length) return `<div class="empty">No activities listed for this day.</div>`;
  const isToday = date === todayISO();
  const now = nowMinutes();
  const timed = evs.filter(e => e.start), allday = evs.filter(e => !e.start);
  const row = e => {
    let cls = "ev";
    if (isToday && e.start) {
      const s = toMin(e.start), en = toMin(e.end) ?? s + 60;
      if (now >= en) cls += " past"; else if (now >= s) cls += " now";
    }
    const time = e.start ? `${e.start}${e.end ? `<small>– ${e.end}</small>` : ""}` : `<small>all day</small>`;
    const desc = !compact && e.description ? `<div class="desc">${esc(e.description)}</div>` : "";
    const loc = e.location ? `<div class="loc">📌 ${esc(e.location)}</div>` : "";
    return `<li class="${cls}"><div class="time">${time}</div><div class="icon" title="${CATS[e.category]?.label}">${CATS[e.category]?.icon || "•"}</div>
      <div><div class="title">${esc(e.title)}</div>${desc}${loc}</div></li>`;
  };
  return `<ul class="tt">${timed.map(row).join("")}</ul>` +
    (allday.length ? `<div class="allday-h">All day / ongoing</div><ul class="tt">${allday.map(row).join("")}</ul>` : "");
}

function renderChips(el, cats, onChange) {
  const draw = () => {
    el.innerHTML = `<button class="chip all ${PICKED.size ? "" : "on"}" data-k="" aria-pressed="${!PICKED.size}">All</button>` +
      Object.entries(CATS).map(([k, c]) =>
        `<button class="chip ${PICKED.has(k) ? "on" : ""}" data-k="${k}" aria-pressed="${PICKED.has(k)}"><span>${c.icon}</span>${c.label}</button>`).join("");
  };
  el.onclick = ev => {
    const b = ev.target.closest(".chip"); if (!b) return;
    const k = b.dataset.k;
    if (!k) PICKED.clear(); else PICKED.has(k) ? PICKED.delete(k) : PICKED.add(k);
    store("pick", [...PICKED]);
    cats.clear(); activeCats().forEach(c => cats.add(c));
    draw(); onChange();
  };
  draw();
}

const SEASON = { from: "2026-11-21", to: "2027-01-06" };

// Today / Tomorrow / calendar picker.
// countFn(isoDate) -> number of activities that day (0 = nothing happens; day is marked empty).
function renderDaySwitch(el, getDate, setDate, countFn = () => null) {
  const t = todayISO(), tm = addDays(t, 1);
  let open = false;
  let month = getDate().slice(0, 7); // "YYYY-MM" shown in the calendar
  const clampMonth = m => (m < SEASON.from.slice(0, 7) ? SEASON.from.slice(0, 7) : m > SEASON.to.slice(0, 7) ? SEASON.to.slice(0, 7) : m);
  const shiftMonth = (m, n) => { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const shortDate = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };

  function calendarHtml(sel) {
    month = clampMonth(month);
    const [y, m] = month.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const days = new Date(y, m, 0).getDate();
    const counts = [];
    for (let d = 1; d <= days; d++) counts.push(countFn(`${month}-${pad(d)}`));
    const max = Math.max(1, ...counts.filter(c => c != null));
    let cells = "";
    for (let i = 0; i < lead; i++) cells += `<span></span>`;
    for (let d = 1; d <= days; d++) {
      const iso = `${month}-${pad(d)}`, c = counts[d - 1];
      const inSeason = iso >= SEASON.from && iso <= SEASON.to;
      const cls = ["cd", iso === sel && "sel", iso === t && "today", !inSeason && "out", inSeason && c === 0 && "empty"].filter(Boolean).join(" ");
      const heat = inSeason && c ? `style="--heat:${(0.15 + 0.6 * c / max).toFixed(2)}"` : "";
      const title = !inSeason ? "Outside the season" : c === 0 ? "Nothing happens" : c != null ? `${c} activities` : "";
      cells += `<button class="${cls}" data-d="${iso}" ${heat} ${inSeason ? "" : "disabled"} title="${title}">
        <b>${d}</b>${inSeason && c ? `<small>${c}</small>` : ""}</button>`;
    }
    const canPrev = month > SEASON.from.slice(0, 7), canNext = month < SEASON.to.slice(0, 7);
    return `<div class="cal" role="dialog" aria-label="Pick a date">
      <div class="cal-h">
        <button class="cal-nav" data-nav="-1" ${canPrev ? "" : "disabled"} aria-label="Previous month">‹</button>
        <span>${first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
        <button class="cal-nav" data-nav="1" ${canNext ? "" : "disabled"} aria-label="Next month">›</button>
      </div>
      <div class="cal-g">${["Mo","Tu","We","Th","Fr","Sa","Su"].map(w => `<span class="wd">${w}</span>`).join("")}${cells}</div>
      <div class="cal-legend"><span class="cd sample" style="--heat:.6"></span> more activities <span class="cd empty sample"></span> nothing on</div>
    </div>`;
  }

  const draw = () => {
    const d = getDate();
    const c = countFn(d);
    el.innerHTML = `<div class="daysw"><div class="seg">
        <button data-d="${t}" class="${d === t ? "on" : ""}">Today</button>
        <button data-d="${tm}" class="${d === tm ? "on" : ""}">Tomorrow</button>
      </div>
      <button class="datebtn ${c === 0 ? "is-empty" : ""}" data-toggle aria-expanded="${open}">📅 ${shortDate(d)}${c === 0 ? " · nothing on" : ""}</button>
      ${open ? calendarHtml(d) : ""}</div>`;
  };
  el.onclick = ev => {
    ev.stopPropagation();
    const nav = ev.target.closest("[data-nav]");
    if (nav) { month = shiftMonth(month, +nav.dataset.nav); draw(); return; }
    if (ev.target.closest("[data-toggle]")) { open = !open; month = getDate().slice(0, 7); draw(); return; }
    const b = ev.target.closest("button[data-d]");
    if (b && !b.disabled) { open = false; setDate(b.dataset.d); month = b.dataset.d.slice(0, 7); draw(); }
  };
  document.addEventListener("click", () => { if (open) { open = false; draw(); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && open) { open = false; draw(); } });
  draw();
  return draw;
}

function directionsUrl(v) { return `https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lon}`; }
