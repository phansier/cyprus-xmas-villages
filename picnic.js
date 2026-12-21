// Picnic sites (beta): map + list of picnic sites from data/picnic.json.
// Corrections and new sites go through GitHub issues (templates in .github/ISSUE_TEMPLATE/).
const FEATS = [
  { k: "tables",     icon: "🪑", label: "Tables" },
  { k: "grill",      icon: "🔥", label: "Built-in grill" },
  { k: "no_fire",    icon: "🚫", label: "No fire allowed" },
  { k: "water",      icon: "💧", label: "Water" },
  { k: "wc",         icon: "🚻", label: "WC" },
  { k: "playground", icon: "🛝", label: "Kids playground" },
];
// filter chips: a feature key, or "checked" for verified sites only
const FILTERS = [
  { k: "grill", icon: "🔥", label: "Grill" },
  { k: "no_fire", icon: "🚫", label: "No fire" },
  { k: "water", icon: "💧", label: "Water" },
  { k: "wc", icon: "🚻", label: "WC" },
  { k: "playground", icon: "🛝", label: "Playground" },
  { k: "checked", icon: "✓", label: "Checked only" },
];

const gmapsUrl = s => `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`;
const qs = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
// issue checklist: ticked = the site has it, unticked = it doesn't (scripts/picnic_apply.py reads it back)
const featList = s => FEATS.map(f => `- [${s[f.k] === true ? "x" : " "}] ${f.icon} ${f.label}`).join("\n");
const fixUrl = s => `${REPO}/issues/new?` + qs({
  template: "picnic-site.yml", title: `Picnic site: ${s.name}`,
  site_id: s.id, name: s.name, coords: `${s.lat}, ${s.lon}`, features: featList(s),
});
const newUrl = () => `${REPO}/issues/new?` + qs({
  template: "picnic-new-site.yml", title: "New picnic site: ",
  features: featList({}),
});
const markIcon = s => (s.grill ? "🔥" : s.no_fire ? "🚫" : "🧺");

(async function () {
  const $ = id => document.getElementById(id);
  const setTopbarH = () => document.documentElement.style.setProperty("--topbar-h", $("topbar").offsetHeight + "px");
  setTopbarH(); addEventListener("resize", setTopbarH);
  $("ghLink").href = REPO; $("ghLink").innerHTML = GITHUB_ICON;
  $("issuesLink").href = `${REPO}/issues`;
  $("addSite").href = newUrl();

  $("legendList").innerHTML =
    FEATS.map(f => `<li><span class="k">${f.icon}</span>${f.label}</li>`).join("") +
    `<li><span class="k">🧺</span>Fire rules unknown</li>
     <li><span class="k"><span class="stat checked">✓</span></span>Checked on site</li>
     <li><span class="k"><span class="stat draft">?</span></span>Draft, not checked yet</li>`;

  const data = await fetch("data/picnic.json").then(r => r.json());
  const sites = data.sites;

  const map = L.map("map", { zoomSnap: 0.25, attributionControl: /^(localhost|127\.0\.0\.1)$/.test(location.hostname) });
  drawBaseMap(map, $("map"));
  map.fitBounds(L.latLngBounds(sites.map(s => [s.lat, s.lon])).pad(0.05));
  const layer = L.layerGroup().addTo(map);
  const markers = {};

  let on = new Set((store("pfilter") || []).filter(k => FILTERS.some(f => f.k === k)));
  const pass = s => [...on].every(k => (k === "checked" ? s.status === "checked" : s[k] === true));

  function popupHtml(s) {
    const have = FEATS.filter(f => s[f.k] === true);
    const unknown = FEATS.filter(f => s[f.k] == null && !(f.k === "grill" && s.no_fire) && !(f.k === "no_fire" && s.grill));
    const meta = [s.district, s.region === "north" ? "North" : "", s.official ? "Forestry Dept. site" : "", s.capacity ? `for ${s.capacity} people` : ""]
      .filter(Boolean).map(esc).join(" · ");
    const status = s.status === "checked"
      ? `<span class="stat checked">✓ Checked${s.checked_on ? " " + esc(s.checked_on) : ""}</span>`
      : `<span class="stat draft">Draft · not checked yet</span>`;
    return `<div class="pop">
      <h3>${esc(s.name)}${s.name_el || s.name_tr ? ` <small class="muted">${esc(s.name_el || s.name_tr)}</small>` : ""}</h3>
      <div class="sub">${meta}</div>
      ${status}
      <div class="feats">${have.length ? have.map(f => `<span>${f.icon} ${f.label}</span>`).join("") : `<span class="unk">No features confirmed yet</span>`}</div>
      ${unknown.length ? `<div class="unk">Unknown: ${unknown.map(f => f.icon).join(" ")}</div>` : ""}
      ${s.notes ? `<div class="pnote">ℹ️ ${esc(s.notes)}</div>` : ""}
      <div class="btns">
        <a class="btn" href="${gmapsUrl(s)}" target="_blank" rel="noopener">📍 Google Maps</a>
        <a class="btn ghost" href="${fixUrl(s)}" target="_blank" rel="noopener">✏️ Suggest a correction</a>
      </div></div>`;
  }

  function draw() {
    layer.clearLayers();
    const shown = sites.filter(pass);
    shown.forEach(s => {
      const cls = ["pmark", s.grill ? "grill" : s.no_fire ? "nofire" : "", s.status === "checked" ? "checked" : "draft"].join(" ");
      markers[s.id] = L.marker([s.lat, s.lon], {
        title: s.name,
        icon: L.divIcon({ className: cls, html: `<div class="dot">${markIcon(s)}</div>`, iconSize: [0, 0] }),
        zIndexOffset: s.status === "checked" ? 200 : 0,
      }).bindPopup(() => popupHtml(s), { maxWidth: 320, autoPanPaddingTopLeft: [10, 70] }).addTo(layer);
    });
    $("chips").innerHTML = FILTERS.map(f =>
      `<button class="chip ${on.has(f.k) ? "on" : ""}" data-k="${f.k}" aria-pressed="${on.has(f.k)}"><span>${f.icon}</span>${f.label}</button>`).join("");
    const nChecked = sites.filter(s => s.status === "checked").length;
    $("sideHead").innerHTML = `<b>${shown.length}</b> of ${sites.length} sites · ${nChecked} checked on site`;
    $("plist").innerHTML = shown.map(s => `
      <li class="vrow psite ${s.status}" data-id="${s.id}">
        <div class="count">${markIcon(s)}</div>
        <div class="vinfo"><div class="name">${esc(s.name)}</div>
          <div class="mini">${esc(s.district || "")} · <span class="stat ${s.status}">${s.status === "checked" ? "✓ checked" : "draft"}</span></div></div>
        <div class="ficons" title="${FEATS.filter(f => s[f.k] === true).map(f => f.label).join(", ")}">${FEATS.filter(f => s[f.k] === true).map(f => f.icon).join("")}</div>
      </li>`).join("") || `<li class="empty">No sites match these filters.</li>`;
  }

  $("chips").onclick = ev => {
    const b = ev.target.closest(".chip"); if (!b) return;
    const k = b.dataset.k;
    on.has(k) ? on.delete(k) : on.add(k);
    if (k === "grill" && on.has("no_fire")) on.delete("no_fire");
    if (k === "no_fire" && on.has("grill")) on.delete("grill");
    store("pfilter", [...on]);
    map.closePopup(); draw(); setTopbarH();
  };
  function openSite(id) {
    const s = sites.find(x => x.id === id); if (!s) return;
    if (!markers[s.id] || !layer.hasLayer(markers[s.id])) { on.clear(); store("pfilter", []); draw(); }
    map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 11), { duration: .5 });
    setTimeout(() => markers[s.id].openPopup(), 550);
  }
  $("plist").addEventListener("click", ev => {
    const row = ev.target.closest(".psite"); if (!row) return;
    openSite(row.dataset.id);
    if (innerWidth <= 820) $("map").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("credits").innerHTML = `${esc(data.source)} Fire rules can change: in summer only charcoal in the grills provided. Data updated ${esc(data.updated)}.`;

  draw();
  const fromHash = () => location.hash.length > 1 && openSite(decodeURIComponent(location.hash.slice(1)));
  addEventListener("hashchange", fromHash);
  fromHash();
})();
