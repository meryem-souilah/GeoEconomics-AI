/* GeoEconomics AI — noyau : formats, index des données, recherche, infobulle, routage. */
(function () {
  "use strict";
  const D = window.D, GEO = window.GEO, FL = window.FL;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  /* ---------------------------------------------------------------- formats (français, chiffres tabulaires) */
  const nf = (d) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const NF = [0, 1, 2, 3].map(nf);
  const F = {
    n: (x, d = 0) => x == null || isNaN(x) ? "—" : NF[d].format(x),
    money(x, d) {
      if (x == null || isNaN(x)) return "—";
      const a = Math.abs(x);
      if (a >= 1e9) return NF[d ?? (a >= 1e11 ? 0 : 1)].format(x / 1e9) + " Md$";
      if (a >= 1e6) return NF[d ?? (a >= 1e8 ? 0 : 1)].format(x / 1e6) + " M$";
      if (a >= 1e3) return NF[d ?? 0].format(x / 1e3) + " k$";
      return NF[0].format(x) + " $";
    },
    /* valeur + unité séparées, pour les grands chiffres */
    split(x) { const s = F.money(x); const i = s.lastIndexOf(" "); return [s.slice(0, i), s.slice(i + 1)]; },
    pct: (x, d = 1) => x == null || isNaN(x) ? "—" : NF[d].format(x) + " %",
    km: x => x == null || isNaN(x) ? "—" : NF[0].format(x) + " km",
  };

  /* ---------------------------------------------------------------- index */
  const P = {}; D.partners.forEach(p => P[p.k] = p);
  const FR = {}; GEO.countries.features.forEach(f => { if (f.properties.k) FR[f.properties.k] = f.properties.n; });
  D.partners.forEach(p => FR[p.k] = p.n);
  const REG = { "Northern Africa": "Afrique du Nord", "Western Africa": "Afrique de l'Ouest", "Eastern Africa": "Afrique de l'Est", "Middle Africa": "Afrique centrale", "Southern Africa": "Afrique australe",
    "Northern America": "Amérique du Nord", "Central America": "Amérique centrale", "Caribbean": "Caraïbes", "South America": "Amérique du Sud", "Eastern Asia": "Asie de l'Est", "South-Eastern Asia": "Asie du Sud-Est",
    "Southern Asia": "Asie du Sud", "Western Asia": "Asie de l'Ouest", "Central Asia": "Asie centrale", "Northern Europe": "Europe du Nord", "Western Europe": "Europe de l'Ouest", "Eastern Europe": "Europe de l'Est",
    "Southern Europe": "Europe du Sud", "Australia and New Zealand": "Australie et Nouvelle-Zélande", "Melanesia": "Mélanésie", "Micronesia": "Micronésie", "Polynesia": "Polynésie", "Antarctica": "Antarctique", "Seven seas (open ocean)": "Océans" };
  const regName = r => REG[r] || r || "";
  const name = k => k === "MAR" ? "Maroc" : (FR[k] || k || "—");
  const CH = {}; D.chapters.forEach(c => CH[c.h] = c);
  const PI = {}; D.prod_imp.forEach(p => PI[p.hs] = p);
  const PE = {}; D.prod_exp.forEach(p => PE[p.hs] = p);
  const PR = {}; D.prio.forEach(p => PR[p.hs] = p);
  const prod = (hs, flow = "i") => (flow === "e" ? PE : PI)[hs] || null;
  const chapName = h => (CH[h] && CH[h].n) || ("Chapitre " + h);
  const secName = i => (D.sections[i] && D.sections[i].n) || "";
  /* palette catégorielle des secteurs (treemaps) : 7 teintes validées (contraste, daltonisme) + gris pour « Autres » ; les cellules portent toujours leur nom */
  const SECT = [["Agroalimentaire", "#C7861F", [0, 1, 2, 3]], ["Énergie et minéraux", "#A3365E", [4]], ["Chimie et plastiques", "#1F6FB8", [5, 6]], ["Textiles, cuirs et chaussures", "#109A76", [7, 10, 11]],
    ["Métaux", "#8F63C4", [13, 14]], ["Matériel de transport", "#D9622B", [16]], ["Machines et électronique", "#4840A8", [15]], ["Autres secteurs", "#9A9CA6", [8, 9, 12, 17, 18, 19, 20]]];
  const secCol = i => (SECT.find(g => g[2].includes(+i)) || SECT[7])[1];
  const sectLegend = () => `<div class="seclg">${SECT.map(g => `<span><i style="background:${g[1]}"></i>${g[0]}</span>`).join("")}</div>`;
  const h2 = h => String(h).padStart(2, "0");
  const CLASS = { critique: ["Critique", "#B33545"], "élevé": ["Élevée", "#D9757F"], "modéré": ["Modérée", "#D6B27A"], faible: ["Faible", "#C4C6CC"] };
  const cls = c => { const x = CLASS[c] || [c, "#C4C6CC"]; return `<span class="cls"><i style="background:${x[1]}"></i>${esc(x[0])}</span>`; };
  const TAG = { obs: ["Observé", "Donnée BACI ou source externe, sans transformation analytique"], calc: ["Calculé", "Résultat d'un traitement du pipeline (indicateur, score, requête spatiale)"],
    hyp: ["Hypothèse", "Scénario hypothétique simulé ; ce n'est pas une prévision"], reco: ["Recommandation", "Règle d'aide à la décision du notebook 12"] };
  const tag = t => `<span class="tag ${t}" title="${esc(TAG[t][1])}">${TAG[t][0]}</span>`;
  const dl = rows => `<dl class="kv">${rows.filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;

  /* rampes séquentielles : bleu = échanges, rouge = vulnérabilités, vert = alternatives */
  const RAMP = {
    blue: ["#E7E6F4", "#D2D0EC", "#B0ADDD", "#8580CA", "#5F58B6", "#4840A8"],
    red: ["#F4DFE1", "#E8B5BC", "#D7838F", "#C25564", "#B33545", "#7E2230"],
    green: ["#D8EEE7", "#A8D6CA", "#6DB5A3", "#3A9481", "#127B67", "#0C5446"],
  };
  /* seuils logarithmiques (puissances de 10 et demi-décades) : lisibles et stables d'une sélection à l'autre */
  function bins(values, n = 6) {
    const v = values.filter(x => x > 0); if (!v.length) return [];
    const lo = Math.log10(Math.min(...v)), hi = Math.log10(Math.max(...v));
    const steps = []; for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) [1, 3].forEach(m => steps.push(m * Math.pow(10, e)));
    let b = steps.filter(x => x > Math.pow(10, lo) && x < Math.pow(10, hi));
    while (b.length > n - 1) b = b.filter((_, i) => i % 2 === 1);
    return b;
  }
  function scale(values, ramp, n = 6) {
    const b = bins(values, n), r = RAMP[ramp];
    const off = r.length - (b.length + 1);
    const col = x => { if (!(x > 0)) return null; let i = 0; while (i < b.length && x >= b[i]) i++; return r[Math.max(0, off) + i]; };
    col.breaks = b; col.ramp = r.slice(Math.max(0, off)); return col;
  }

  /* ---------------------------------------------------------------- infobulle */
  const Tip = {
    el: null,
    show(html, ev) {
      const t = this.el || (this.el = $("#tip")); t.innerHTML = html; t.style.display = "block";
      const w = t.offsetWidth, h = t.offsetHeight; let x = ev.clientX + 14, y = ev.clientY + 14;
      if (x + w > innerWidth - 8) x = ev.clientX - w - 14; if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
      t.style.left = Math.max(4, x) + "px"; t.style.top = Math.max(4, y) + "px";
    },
    hide() { if (this.el) this.el.style.display = "none"; },
  };

  /* ---------------------------------------------------------------- recherche produits / partenaires */
  const IDX = [];
  D.prod_imp.forEach(p => IDX.push({ t: "p", hs: p.hs, flow: "i", v: p.v, s: norm(p.hs + " " + p.d + " " + chapName(p.h)) }));
  D.prod_exp.forEach(p => { if (!PI[p.hs]) IDX.push({ t: "p", hs: p.hs, flow: "e", v: p.v, s: norm(p.hs + " " + p.d + " " + chapName(p.h)) }); });
  D.partners.forEach(p => IDX.push({ t: "c", k: p.k, v: p.imp + p.exp, s: norm(p.n + " " + p.k) }));
  function search(q, lim = 8) {
    const n = norm(q).trim(); if (!n) return [];
    const words = n.split(/\s+/);
    const hit = IDX.filter(x => words.every(w => x.s.includes(w)));
    const code = /^\d{2,6}$/.test(n);
    hit.sort((a, b) => (code ? (a.hs || "").startsWith(n) ? -1 : 1 : 0) - (code ? (b.hs || "").startsWith(n) ? -1 : 1 : 0) || (a.t === "c" ? -1 : 0) - (b.t === "c" ? -1 : 0) || b.v - a.v);
    return hit.slice(0, lim);
  }
  const ICON_SEARCH = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5"/></svg>`;
  /* champ de recherche avec suggestions ; onPick({t:"p",hs,flow} | {t:"c",k}) */
  function searchBox(el, { placeholder, onPick, small, filter }) {
    el.classList.add("search"); if (small) el.classList.add("sm");
    el.innerHTML = `${ICON_SEARCH}<input type="search" autocomplete="off" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"><div class="sug" role="listbox"></div>`;
    const inp = $("input", el), box = $(".sug", el); let act = -1, res = [];
    const render = () => {
      res = search(inp.value, 9).filter(x => !filter || filter(x));
      if (!inp.value.trim()) { box.classList.remove("on"); return; }
      if (!res.length) { box.innerHTML = `<div class="empty">Aucun produit ni partenaire ne correspond. Essayez un code SH (ex. 2709) ou un mot en anglais (wheat, tea…).</div>`; box.classList.add("on"); return; }
      const ps = res.filter(x => x.t === "p"), cs = res.filter(x => x.t === "c");
      box.innerHTML = (cs.length ? `<h6>Partenaires</h6>` + cs.map(x => `<button type="button" data-i="${res.indexOf(x)}"><span class="mono">${x.k}</span><span>${esc(name(x.k))}</span><em>${F.money(P[x.k].imp)} importés</em></button>`).join("") : "")
        + (ps.length ? `<h6>Produits (SH6)</h6>` + ps.map(x => { const p = prod(x.hs, x.flow); return `<button type="button" data-i="${res.indexOf(x)}"><span class="mono">${x.hs}</span><span>${esc(p.d)}</span><em>${F.money(p.v)}${x.flow === "e" ? " exportés" : ""}</em></button>`; }).join("") : "");
      box.classList.add("on"); act = -1;
    };
    const pick = i => { const x = res[i]; if (!x) return; box.classList.remove("on"); inp.value = ""; inp.blur(); onPick(x); };
    inp.addEventListener("input", render);
    inp.addEventListener("focus", render);
    inp.addEventListener("keydown", e => {
      const b = $$("button", box);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); act = (act + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle("act", i === act)); }
      else if (e.key === "Enter") { e.preventDefault(); pick(act >= 0 ? +b[act].dataset.i : 0); }
      else if (e.key === "Escape") { box.classList.remove("on"); }
    });
    box.addEventListener("mousedown", e => { const b = e.target.closest("button"); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
    inp.addEventListener("blur", () => setTimeout(() => box.classList.remove("on"), 120));
    return inp;
  }

  /* ---------------------------------------------------------------- lecture des flux et interprétation */
  /* fournisseurs (ou clients) d'un produit : [[clé, valeur, part%]] depuis partner_product_shares */
  function suppliers(hs, flow = "i") {
    const rows = (FL[flow] || {})[hs] || []; const tot = rows.reduce((s, r) => s + r[1], 0);
    return rows.map(r => [r[0], r[1], tot ? 100 * r[1] / tot : 0]);
  }
  function interp(hs) {
    const p = PI[hs]; if (!p) return "";
    const s = suppliers(hs), d = s[0]; if (!d) return "";
    const n = s.length, second = s[1];
    let t;
    if (d[2] >= 90) t = `L'approvisionnement repose presque entièrement sur ${name(d[0])}.`;
    else if (d[2] >= 50) t = `${name(d[0])} fournit à lui seul plus de la moitié des importations de ce produit.`;
    else if (d[2] >= 30) t = `${name(d[0])} est le premier fournisseur, sans position majoritaire.`;
    else t = `Les importations sont réparties entre plusieurs fournisseurs ; aucun ne dépasse 30 %.`;
    if (second && d[2] >= 50) t += ` Le deuxième fournisseur, ${name(second[0])}, pèse ${F.pct(second[2])}.`;
    if (n === 1) t += " Aucun autre fournisseur n'est observé en 2024.";
    const r = PR[hs];
    if (r) t += r.cls === "critique" || r.cls === "élevé" ? ` Le score de criticité le classe au rang ${r.rk} sur 511 produits prioritaires.` : ` Le produit fait partie des 511 produits prioritaires (rang ${r.rk}).`;
    return t;
  }

  /* ---------------------------------------------------------------- routage */
  const views = {};
  let cur = null;
  function parse() {
    const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?");
    const params = {}; new URLSearchParams(qs || "").forEach((v, k) => params[k] = v);
    return { r: path || "vue", params };
  }
  function go(r, params = {}, replace) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString();
    const h = "#/" + r + (qs ? "?" + qs : "");
    if (location.hash === h) return route();
    if (replace) { history.replaceState(null, "", h); route(); } else location.hash = h;
  }
  /* met à jour l'URL sans relancer la vue (synchronisation de l'état partagé) */
  function setParams(params) {
    const { r } = parse();
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString();
    history.replaceState(null, "", "#/" + r + (qs ? "?" + qs : ""));
  }
  function route() {
    const { r, params } = parse();
    const v = views[r] ? r : "vue";
    $$(".nav a, .tools .lnk").forEach(a => a.classList.toggle("on", a.dataset.r === v));
    $$(".view").forEach(x => x.classList.toggle("on", x.id === "v-" + v));
    const V = views[v];
    if (!V.mounted) { V.mount($("#v-" + v)); V.mounted = true; }
    Tip.hide();
    V.show(params, cur !== v);
    if (cur !== v) window.scrollTo(0, 0);
    cur = v;
    document.title = (V.title ? V.title + " — " : "") + "GeoEconomics AI";
  }
  function register(id, v) {
    views[id] = v;
    const el = document.createElement("div"); el.className = "view"; el.id = "v-" + id; $("#main").appendChild(el);
  }

  /* chargement différé d'un script de données (simulations) */
  const loaded = {};
  function load(src) {
    return loaded[src] || (loaded[src] = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; ko(new Error(src)); }; document.head.appendChild(s); }));
  }

  window.GE = { regName, D, GEO, FL, $, $$, esc, norm, F, P, name, CH, PI, PE, PR, prod, chapName, secName, secCol, sectLegend, SECT, h2, cls, CLASS, tag, dl, RAMP, scale, Tip,
    search, searchBox, ICON_SEARCH, suppliers, interp, go, setParams, route, register, parse, load };
})();
