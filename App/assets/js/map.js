/* GeoEconomics AI — moteur cartographique (MapLibre GL JS 4.7, fond clair construit à partir de Natural Earth simplifié).
   Pas de tuiles externes : pays (Natural Earth), ports (World Port Index) et résultats viennent des tables du projet. */
(function () {
  "use strict";
  const { GEO, D, P, F, esc, Tip, name, dl } = window.GE;
  const FC = features => ({ type: "FeatureCollection", features });
  const LAND = "#E3E5EA", OCEAN = "#EEF1F6", BORDER = "#FFFFFF", MARF = "#3F3F46";
  const ID = {}; GEO.countries.features.forEach(f => { if (f.properties.k) (ID[f.properties.k] = ID[f.properties.k] || []).push(f.id); });
  /* emprise du plus grand polygone de chaque pays : cadrage sur le territoire principal */
  const MAINBOX = {};
  GEO.countries.features.forEach(f => {
    const k = f.properties.k; if (!k) return;
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach(pl => { let x0 = 180, y0 = 90, x1 = -180, y1 = -90; pl[0].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      const a = (x1 - x0) * (y1 - y0); if (!MAINBOX[k] || a > MAINBOX[k].a) MAINBOX[k] = { b: [x0, y0, x1, y1], a }; });
  });
  const CEN = k => k === "MAR" ? D.mar : (P[k] && P[k].c) || D.cen[k] || null;
  const PORT_METH = ["ST_Contains : port dans le polygone du territoire", "Règle côtière : polygone le plus proche à ≤ 10 km", "Non attribué"];

  function arcLine(a, b, bend = 0.2, n = 40) {
    let [x0, y0] = a, [x1, y1] = b;
    if (x1 - x0 > 180) x1 -= 360; else if (x0 - x1 > 180) x1 += 360;
    if (!bend) return [[x0, y0], [x1, y1]];
    const dx = x1 - x0, dy = y1 - y0, cx = (x0 + x1) / 2 - dy * bend, cy = (y0 + y1) / 2 + dx * bend, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]); }
    return pts;
  }
  /* cercle géodésique (affichage du rayon ; le calcul de distance est fait par Sedona) */
  function ring(c, km, n = 96) {
    const R = 6371.0088, d = km / R, la = c[1] * Math.PI / 180, lo = c[0] * Math.PI / 180, out = [];
    for (let i = 0; i <= n; i++) {
      const br = 2 * Math.PI * i / n, la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(br));
      const lo2 = lo + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
      out.push([lo2 * 180 / Math.PI, la2 * 180 / Math.PI]);
    }
    return out;
  }
  function hatch() {
    const c = document.createElement("canvas"); c.width = c.height = 8; const x = c.getContext("2d");
    x.fillStyle = LAND; x.fillRect(0, 0, 8, 8); x.strokeStyle = "#BEC2CA"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0, 8); x.lineTo(8, 0); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(6, 10); x.lineTo(10, 6); x.stroke();
    return { width: 8, height: 8, data: new Uint8Array(x.getImageData(0, 0, 8, 8).data.buffer) };
  }
  const ICON = {
    plus: `<svg viewBox="0 0 14 14"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.5"/></svg>`,
    minus: `<svg viewBox="0 0 14 14"><path d="M2 7h10" stroke="currentColor" stroke-width="1.5"/></svg>`,
    frame: `<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1.5 5V1.5H5M9 1.5h3.5V5M12.5 9v3.5H9M5 12.5H1.5V9"/><circle cx="7" cy="7" r="1.6"/></svg>`,
    layers: `<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M7 1.5l5.5 3L7 7.5 1.5 4.5z"/><path d="M1.5 7.2L7 10.2l5.5-3"/><path d="M1.5 9.8L7 12.8l5.5-3"/></svg>`,
  };

  class AtlasMap {
    constructor(host) {
      this.host = host; this.cfg = {}; this.ok = false; this.fillKeys = []; this.hoverId = null; this.markers = []; this.vis = {}; this.overPt = false;
      host.classList.add("map");
      host.innerHTML = `<div class="ml"></div><div class="mctl"><button type="button" data-z="1" aria-label="Zoom avant">${ICON.plus}</button><button type="button" data-z="-1" aria-label="Zoom arrière">${ICON.minus}</button><button type="button" data-z="0" aria-label="Recentrer sur les entités affichées" title="Recentrer">${ICON.frame}</button></div><div class="layers" hidden></div><div class="legend"></div><div class="mnote"></div>`;
      host.querySelectorAll(".mctl button").forEach(b => b.onclick = () => { const z = +b.dataset.z; if (!this.map) return; if (z) this.map.zoomTo(this.map.getZoom() + z * .7, { duration: 0 }); else this.frame(); });
      if (!window.maplibregl) { host.querySelector(".ml").innerHTML = `<div class="maperr">La bibliothèque cartographique MapLibre GL n'a pas pu être chargée (connexion Internet requise). Les tableaux et graphiques restent disponibles.</div>`; return; }
      try {
        this.map = new maplibregl.Map({ container: host.querySelector(".ml"), attributionControl: false, dragRotate: false, pitchWithRotate: false, renderWorldCopies: false,
          center: [8, 28], zoom: 1.4, minZoom: 0.7, maxZoom: 10, fadeDuration: 0, style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": OCEAN } }] } });
      } catch (e) { host.querySelector(".ml").innerHTML = `<div class="maperr">WebGL est indisponible dans ce navigateur : la carte ne peut pas s'afficher. Les tableaux restent disponibles.</div>`; this.map = null; return; }
      const m = this.map;
      m.touchZoomRotate.disableRotation();
      m.on("load", () => {
        m.addImage("hatch", hatch(), { pixelRatio: 1 });
        m.addSource("c", { type: "geojson", data: GEO.countries });
        ["arcs", "zones", "pts", "rings", "lines"].forEach(s => m.addSource(s, { type: "geojson", data: FC([]) }));
        m.addSource("ports", { type: "geojson", data: FC(GEO.ports.map((p, i) => ({ type: "Feature", id: i, geometry: { type: "Point", coordinates: [p[0], p[1]] }, properties: { m: p[4], i } }))) });
        m.addLayer({ id: "c-fill", type: "fill", source: "c", paint: { "fill-color": ["coalesce", ["feature-state", "col"], LAND] } });
        m.addLayer({ id: "c-hatch", type: "fill", source: "c", filter: ["in", ["get", "k"], ["literal", []]], paint: { "fill-pattern": "hatch" } });
        m.addLayer({ id: "c-line", type: "line", source: "c", paint: { "line-color": BORDER, "line-width": 0.7 } });
        m.addLayer({ id: "c-hover", type: "line", source: "c", paint: { "line-color": "#18181B", "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0] } });
        m.addLayer({ id: "c-ring", type: "line", source: "c", filter: ["in", ["get", "k"], ["literal", []]], paint: { "line-color": "#18181B", "line-width": 1.6 } });
        m.addLayer({ id: "c-sel", type: "line", source: "c", filter: ["in", ["get", "k"], ["literal", []]], paint: { "line-color": "#18181B", "line-width": 1.8 } });
        m.addLayer({ id: "rings", type: "line", source: "rings", paint: { "line-color": ["get", "col"], "line-width": ["get", "w"], "line-dasharray": [4, 3] } });
        m.addLayer({ id: "zones-f", type: "fill", source: "zones", paint: { "fill-color": ["get", "col"], "fill-opacity": ["case", ["get", "hl"], 0.14, 0.05] } });
        m.addLayer({ id: "zones-l", type: "line", source: "zones", paint: { "line-color": ["get", "col"], "line-width": ["case", ["get", "hl"], 1.6, 0.9] } });
        m.addLayer({ id: "arcs", type: "line", source: "arcs", layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["get", "col"], "line-width": ["get", "w"], "line-opacity": ["get", "op"] } });
        m.addLayer({ id: "lines", type: "line", source: "lines", paint: { "line-color": ["get", "col"], "line-width": ["get", "w"], "line-opacity": 0.9 } });
        m.addLayer({ id: "ports", type: "circle", source: "ports", paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 1.3, 4, 2.4, 8, 4.2],
          "circle-color": "#71717A", "circle-opacity": 0.7 } });
        m.addLayer({ id: "pts", type: "circle", source: "pts", paint: { "circle-radius": ["get", "r"], "circle-color": ["get", "col"], "circle-stroke-color": ["get", "sc"], "circle-stroke-width": ["get", "sw"] } });
        this.ok = true; this.bind(); this.apply(true);
      });
      this.ro = new ResizeObserver(() => { if (this.map && host.offsetWidth) { this.map.resize(); if (this.ok && this.cfg.frameOnResize !== false && this.pendingFrame) { this.pendingFrame = false; this.frame(); } else this.labels(); } });
      this.ro.observe(host);
    }

    bind() {
      const m = this.map, cfg = () => this.cfg;
      m.on("mousemove", "c-fill", e => {
        const f = e.features[0];
        if (this.hoverId !== f.id) { if (this.hoverId != null) m.setFeatureState({ source: "c", id: this.hoverId }, { hover: false }); this.hoverId = f.id; m.setFeatureState({ source: "c", id: f.id }, { hover: true }); }
        if (this.overPt) return;
        const k = f.properties.k, h = cfg().tip ? cfg().tip(k, f.properties.n) : `<b>${esc(f.properties.n)}</b>`;
        if (h) Tip.show(h, e.originalEvent); else Tip.hide();
        m.getCanvas().style.cursor = cfg().click && k ? "pointer" : "";
      });
      m.on("mouseleave", "c-fill", () => { if (this.hoverId != null) m.setFeatureState({ source: "c", id: this.hoverId }, { hover: false }); this.hoverId = null; Tip.hide(); m.getCanvas().style.cursor = ""; });
      m.on("click", "c-fill", e => { if (this.overPt) return; const k = e.features[0].properties.k; if (k && cfg().click) cfg().click(k); });
      const ptTip = (layer, fn, click) => {
        m.on("mousemove", layer, e => { this.overPt = true; const h = fn(e.features[0]); if (h) Tip.show(h, e.originalEvent); m.getCanvas().style.cursor = click && click(e.features[0]) !== false ? "pointer" : ""; });
        m.on("mouseleave", layer, () => { this.overPt = false; Tip.hide(); m.getCanvas().style.cursor = ""; });
      };
      ptTip("ports", f => this.portTip(f.properties.i), () => !!cfg().portClick);
      ptTip("pts", f => f.properties.tip || `<b>${esc(f.properties.n)}</b>`, f => !!(cfg().ptClick && f.properties.k));
      ptTip("arcs", f => cfg().arcTip ? cfg().arcTip(f.properties.k) : null);
      ptTip("lines", f => f.properties.tip || null);
      m.on("click", "pts", e => { const k = e.features[0].properties.k; if (k && cfg().ptClick) cfg().ptClick(k); });
      m.on("click", "ports", e => { if (cfg().portClick) cfg().portClick(e.features[0].properties.i); });
      m.on("click", "arcs", e => { const k = e.features[0].properties.k; if (k && cfg().click) cfg().click(k); });
      m.on("moveend", () => this.labels());
    }
    portTip(i) {
      const p = GEO.ports[i];
      return `<b>${esc(p[2])}</b>${dl([["Territoire attribué", p[3] ? esc(name(p[3])) : "non attribué"], ["Méthode", PORT_METH[p[4]].split(" :")[0]], ["Taille (WPI)", p[5] ? esc(p[5]) : "non renseignée"]])}<p>World Port Index ; jointure spatiale Sedona (notebook 09).</p>`;
    }

    set(c, reframe) { this.cfg = Object.assign({}, c); if (this.cfg.layers) this.cfg.layers.forEach(l => { if (!(l.id in this.vis)) this.vis[l.id] = l.on !== false; }); this.controls(); if (this.ok) this.apply(reframe); else this.firstFrame = true; return this; }

    apply(reframe) {
      if (!this.ok) return;
      const m = this.map, c = this.cfg, on = id => this.vis[id] !== false;
      this.fillKeys.forEach(k => (ID[k] || []).forEach(id => m.setFeatureState({ source: "c", id }, { col: null })));
      const fill = on("fill") ? (c.fill || {}) : {};
      this.fillKeys = Object.keys(fill);
      this.fillKeys.forEach(k => (ID[k] || []).forEach(id => m.setFeatureState({ source: "c", id }, { col: fill[k] })));
      if (!fill.MAR) { (ID.MAR || []).forEach(id => m.setFeatureState({ source: "c", id }, { col: MARF })); this.fillKeys.push("MAR"); }
      m.setFilter("c-hatch", ["in", ["get", "k"], ["literal", on("fill") ? (c.missing || []) : []]]);
      m.setFilter("c-sel", ["in", ["get", "k"], ["literal", [].concat(c.sel || [])]]);
      const rk = Object.keys(c.outline || {});
      m.setFilter("c-ring", ["in", ["get", "k"], ["literal", rk]]);
      m.setPaintProperty("c-ring", "line-color", rk.length ? ["match", ["get", "k"], ...rk.flatMap(k => [k, c.outline[k]]), "#18181B"] : "#18181B");

      const arcs = on("arcs") ? (c.arcs || []) : [], vmax = c.arcMax || Math.max(1, ...arcs.map(a => a.v || 0));
      m.getSource("arcs").setData(FC(arcs.map(a => {
        const A = Array.isArray(a.a) ? a.a : CEN(a.a), B = Array.isArray(a.b) ? a.b : CEN(a.b); if (!A || !B) return null;
        return { type: "Feature", geometry: { type: "LineString", coordinates: arcLine(A, B, a.bend ?? 0.2) },
          properties: { k: a.k || "", col: a.col || "#4840A8", w: a.w ?? (0.8 + 5 * Math.sqrt((a.v || 0) / vmax)), op: a.op ?? 0.6 } };
      }).filter(Boolean)));
      m.getSource("lines").setData(FC((on("lines") ? (c.lines || []) : []).map(l => ({ type: "Feature", geometry: { type: "LineString", coordinates: arcLine(l.a, l.b, 0) }, properties: { col: l.col || "#4840A8", w: l.w || 1.4, tip: l.tip || "" } }))));
      m.getSource("zones").setData(FC((on("zones") ? (c.zones || []) : []).map(z => ({ type: "Feature", geometry: { type: "Polygon", coordinates: [[[z.box[0], z.box[1]], [z.box[2], z.box[1]], [z.box[2], z.box[3]], [z.box[0], z.box[3]], [z.box[0], z.box[1]]]] }, properties: { col: z.col || "#9A6A12", hl: !!z.hl, n: z.n } }))));
      m.getSource("pts").setData(FC((on("pts") ? (c.points || []) : []).map(p => ({ type: "Feature", geometry: { type: "Point", coordinates: p.p }, properties: { col: p.col || "#18181B", r: p.r || 4, n: p.n || "", tip: p.tip || "", k: p.k ?? "", sc: p.sc || "#FFFFFF", sw: p.sw ?? 1.2 } }))));
      m.getSource("rings").setData(FC((on("rings") ? (c.rings || []) : []).map(r => ({ type: "Feature", geometry: { type: "LineString", coordinates: ring(r.c, r.km) }, properties: { col: r.col || "#52525B", w: r.w || 1 } }))));
      const portsOn = !!c.ports && on("ports");
      m.setLayoutProperty("ports", "visibility", portsOn ? "visible" : "none");
      m.setFilter("ports", c.ports && c.ports !== true ? ["in", ["get", "i"], ["literal", c.ports]] : null);
      m.setPaintProperty("ports", "circle-color", c.portStyle === "method" ? ["match", ["get", "m"], 0, "#4840A8", 1, "#9B97D4", "#B33545"] : (c.portColor || "#71717A"));
      m.setPaintProperty("ports", "circle-opacity", c.portOpacity ?? (c.portStyle === "method" ? 0.85 : 0.6));
      if (reframe || this.firstFrame) { this.firstFrame = false; this.frame(); } else this.labels();
    }

    bounds() {
      const pts = [];
      (this.cfg.frame || []).forEach(x => {
        if (Array.isArray(x)) return pts.push(x);
        const mb = MAINBOX[x] && MAINBOX[x].b, cc = CEN(x);
        if (mb && mb[2] - mb[0] < 60) pts.push([mb[0], mb[1]], [mb[2], mb[3]]); else if (cc) pts.push(cc);
      });
      if (!pts.length) return null;
      let [x0, y0, x1, y1] = [180, 90, -180, -90];
      pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      const mx = Math.max(0.6, (x1 - x0) * 0.03), my = Math.max(0.6, (y1 - y0) * 0.05);
      return [[Math.max(-179, x0 - mx), Math.max(-62, y0 - my)], [Math.min(179, x1 + mx), Math.min(78, y1 + my)]];
    }
    frame() {
      if (!this.ok) return;
      const el = this.map.getContainer();
      if (!el.clientWidth) { this.pendingFrame = true; return; }
      const b = this.bounds();
      if (b) {
        const pad = this.pad();
        try { this.map.fitBounds(b, { padding: pad, animate: false, maxZoom: this.cfg.maxZoom || 5 }); } catch (e) { this.map.fitBounds(b, { animate: false }); }
      }
      this.labels();
    }
    pad() {
      const el = this.map.getContainer(), W = el.clientWidth, H = el.clientHeight, p = this.cfg.pad || {};
      return { top: p.top ?? Math.min(56, H * .1), bottom: p.bottom ?? Math.min(90, H * .2), left: p.left ?? Math.min(40, W * .06), right: p.right ?? Math.min(56, W * .08) };
    }
    labels() {
      this.markers.forEach(x => x.remove()); this.markers = [];
      if (!this.ok || this.cfg.noLabels) return;
      const el = this.map.getContainer(), W = el.clientWidth, H = el.clientHeight, boxes = [];
      const leg = this.host.querySelector(".legend"), lb = leg && leg.offsetWidth ? [leg.offsetLeft, leg.offsetTop, leg.offsetLeft + leg.offsetWidth, leg.offsetTop + leg.offsetHeight] : null;
      if (lb) boxes.push(lb);
      boxes.push([W - 48, 0, W, 110]);
      const sel = [].concat(this.cfg.sel || []);
      const list = (this.cfg.marLabel === false ? [] : [{ n: "Maroc", c: D.mar, cls: "mar" }]).concat((this.cfg.labels || []).map(l => typeof l === "string" ? { n: name(l), c: CEN(l), cls: sel.includes(l) ? "on" : "" } : l));
      list.forEach(l => {
        if (!l.c) return;
        const p = this.map.project(l.c), w = l.n.length * 6.2 + 6, h = 13, dy = l.dy ?? 7;
        const b = [p.x - w / 2, p.y - dy - h, p.x + w / 2, p.y - dy];
        if (b[0] < 4 || b[2] > W - 4 || b[1] < 4 || b[3] > H - 4) return;
        if (boxes.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]))) return;
        boxes.push(b);
        const d = document.createElement("div"); d.className = "mlabel " + (l.cls || ""); d.textContent = l.n;
        this.markers.push(new maplibregl.Marker({ element: d, anchor: "bottom", offset: [0, -dy + 4] }).setLngLat(l.c).addTo(this.map));
      });
    }
    controls() {
      const c = this.cfg, h = this.host;
      h.querySelector(".legend").innerHTML = c.legend || "";
      h.querySelector(".mnote").innerHTML = c.note || "";
      const L = h.querySelector(".layers");
      if (!c.layers || !c.layers.length) { L.hidden = true; return; }
      L.hidden = false;
      const open = L.classList.contains("open");
      L.innerHTML = `<button type="button" aria-expanded="${open}">${ICON.layers}Couches</button><div class="lp">${c.layers.map(l => `<label><input type="checkbox" data-l="${l.id}" ${this.vis[l.id] !== false ? "checked" : ""}><span>${esc(l.label)}${l.note ? `<small>${l.note}</small>` : ""}</span></label>`).join("")}</div>`;
      L.querySelector("button").onclick = () => { L.classList.toggle("open"); L.querySelector("button").setAttribute("aria-expanded", L.classList.contains("open")); };
      L.querySelectorAll("input").forEach(i => i.onchange = () => { this.vis[i.dataset.l] = i.checked; this.apply(false); });
    }
    resize() { if (this.map) { this.map.resize(); this.labels(); } }
  }

  /* légendes */
  const Legend = {
    ramp(title, col, fmt, extra = []) {
      const b = col.breaks || [], r = col.ramp;
      const lab = i => i === 0 ? "&lt; " + fmt(b[0]) : i === b.length ? "≥ " + fmt(b[b.length - 1]) : fmt(b[i - 1]) + "–" + fmt(b[i]);
      return `<h6>${title}</h6>` + (b.length ? r.map((c, i) => `<div class="row"><span class="sw" style="background:${c}"></span>${lab(i)}</div>`).join("") : "") + extra.join("");
    },
    sw: (col, label, hatch) => `<div class="row"><span class="sw${hatch ? " hatch" : ""}" style="${hatch ? "" : "background:" + col}"></span>${label}</div>`,
    dot: (col, label) => `<div class="row"><span class="dot" style="background:${col}"></span>${label}</div>`,
    line: (col, label, dash) => `<div class="row"><span class="ln${dash ? " dash" : ""}" style="border-color:${col}"></span>${label}</div>`,
  };

  window.GE.AtlasMap = AtlasMap; window.GE.Legend = Legend; window.GE.CEN = CEN; window.GE.PORT_METH = PORT_METH; window.GE.LAND = LAND;
})();
