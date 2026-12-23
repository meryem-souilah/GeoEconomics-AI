/* Explorer : filtres compacts, trois modes (carte, composition, comparaison) synchronisés, panneau de contexte. */
(function () {
  "use strict";
  const { D, FL, $, $$, esc, F, P, name, PI, PE, PR, prod, chapName, secName, h2, cls, tag, dl, scale, Legend, AtlasMap, C, go, setParams, register, searchBox, suppliers, interp, CEN } = window.GE;
  const K = D.kpi;
  const S = { flow: "i", sec: null, ch: null, partner: null, hs: null, mode: "carte", prio: false, sort: null, n: 60 };
  let el, gm, tmPath = [];
  /* pays dont la rupture est précalculée dans sim.js (15 premiers fournisseurs des produits prioritaires) */
  const SIMC = ["ESP", "USA", "CHN", "FRA", "TUR", "BRA", "DEU", "ITA", "KAZ", "ROU", "ARE", "BEL", "PRT", "EGY", "CAN"];

  /* index inverse partenaire → produits (flux complets partner_product_shares) */
  const BYP = { i: null, e: null };
  function byPartner(flow) {
    if (BYP[flow]) return BYP[flow];
    const o = {}; Object.entries(FL[flow]).forEach(([hs, rows]) => { const tot = rows.reduce((s, r) => s + r[1], 0); rows.forEach((r, i) => (o[r[0]] = o[r[0]] || []).push([hs, r[1], 100 * r[1] / tot, i === 0])); });
    Object.values(o).forEach(l => l.sort((a, b) => b[1] - a[1]));
    return BYP[flow] = o;
  }
  const secOfCh = h => (D.chapters.find(c => c.h === h) || {}).s;

  function mount(root) {
    el = root;
    const parts = D.partners.filter(p => p.k !== "MAR").slice().sort((a, b) => a.n.localeCompare(b.n, "fr"));
    el.innerHTML = `<div class="app">
      <div class="fbar" role="search">
        <div class="field"><span>Produit, code SH ou pays</span><div id="ex-search"></div></div>
        <label class="field"><span>Catégorie</span><select class="sel" id="ex-sec"><option value="">Toutes les catégories</option>${D.sections.map((s, i) => `<option value="${i}">${esc(s.n)}</option>`).join("")}</select></label>
        <label class="field"><span>Partenaire</span><select class="sel" id="ex-part"><option value="">Tous les partenaires</option>${parts.map(p => `<option value="${p.k}">${esc(p.n)}</option>`).join("")}</select></label>
        <div class="field"><span>Type d'échange</span><div class="seg" id="ex-flow"><button type="button" data-f="i">Importations</button><button type="button" data-f="e">Exportations</button></div></div>
        <div class="field"><span>Année</span><div class="yr" title="Seule l'année 2024 est intégrée au projet (BACI 2024)">2024</div></div>
        <div class="grow"></div>
        <button type="button" class="reset" id="ex-reset">Réinitialiser</button>
      </div>
      <div class="split">
        <div class="stage">
          <div class="stage-h"><div class="seg" id="ex-mode"><button type="button" data-m="carte">Carte</button><button type="button" data-m="composition">Composition</button><button type="button" data-m="table">Comparaison</button></div><div class="ttl" id="ex-ttl"></div></div>
          <div class="stage-b"><div id="ex-map"></div><div class="pane tmwrap" id="ex-tm" hidden><div class="crumbs" id="ex-crumbs"></div><div class="tm" id="ex-tmc"></div><div id="ex-tmleg" class="note" style="margin-top:8px"></div></div><div class="pane" id="ex-tbl" hidden></div></div>
        </div>
        <aside class="ctx" id="ex-ctx" aria-live="polite"></aside>
      </div></div>`;
    searchBox($("#ex-search", el), { placeholder: "ex. 100199, wheat, Chine", small: true, onPick: x => { if (x.t === "c") set({ partner: x.k, hs: null }); else set({ hs: x.hs, flow: x.flow }); } });
    $("#ex-sec", el).onchange = e => set({ sec: e.target.value === "" ? null : +e.target.value, ch: null, hs: null });
    $("#ex-part", el).onchange = e => set({ partner: e.target.value || null, hs: null });
    $$("#ex-flow button", el).forEach(b => b.onclick = () => set({ flow: b.dataset.f, hs: S.hs && prod(S.hs, b.dataset.f) ? S.hs : null }));
    $$("#ex-mode button", el).forEach(b => b.onclick = () => set({ mode: b.dataset.m }));
    $("#ex-reset", el).onclick = () => set({ sec: null, ch: null, partner: null, hs: null, prio: false, flow: "i" }, true);
    gm = new AtlasMap($("#ex-map", el));
    $("#ex-map", el).style.position = "absolute"; $("#ex-map", el).style.inset = "0";
    addEventListener("resize", () => { if (el.classList.contains("on") && S.mode === "composition") drawTM(); });
  }

  function set(o, reframe = true) {
    const prevHs = S.hs, prevP = S.partner;
    Object.assign(S, o); if (o.sec !== undefined || o.ch !== undefined || o.partner !== undefined || o.hs !== undefined || o.flow !== undefined) { S.n = 60; tmPath = []; }
    if (S.ch != null && S.sec == null) S.sec = secOfCh(S.ch);
    setParams({ hs: S.hs, partner: S.partner, sec: S.sec, ch: S.ch, flow: S.flow === "e" ? "e" : null, mode: S.mode === "carte" ? null : S.mode, prio: S.prio ? 1 : null });
    render(reframe && (prevHs !== S.hs || prevP !== S.partner || o.sec !== undefined || o.ch !== undefined || o.flow !== undefined || o.mode !== undefined));
  }

  function render(reframe) {
    $$("#ex-flow button", el).forEach(b => b.classList.toggle("on", b.dataset.f === S.flow));
    $$("#ex-mode button", el).forEach(b => b.classList.toggle("on", b.dataset.m === S.mode));
    $("#ex-sec", el).value = S.sec ?? ""; $("#ex-part", el).value = S.partner || "";
    $("#ex-map", el).hidden = S.mode !== "carte"; $("#ex-tm", el).hidden = S.mode !== "composition"; $("#ex-tbl", el).hidden = S.mode !== "table";
    $("#ex-ttl", el).innerHTML = title();
    if (S.mode === "carte") { drawMap(reframe); requestAnimationFrame(() => gm.resize()); }
    else if (S.mode === "composition") drawTM(); else drawTable();
    drawCtx();
  }
  const flowW = () => S.flow === "i" ? "importations" : "exportations";
  function title() {
    if (S.hs) { const p = prod(S.hs, S.flow); return `${S.flow === "i" ? "Fournisseurs" : "Clients"} du produit <small>SH ${S.hs}</small>`; }
    const parts = [];
    if (S.partner) parts.push(esc(name(S.partner)));
    if (S.ch != null) parts.push(`${h2(S.ch)} · ${esc(chapName(S.ch))}`); else if (S.sec != null) parts.push(esc(secName(S.sec)));
    return (parts.length ? parts.join(" · ") : `Toutes les ${flowW()}`) + ` <small>${S.flow === "i" ? "Importations" : "Exportations"} 2024</small>`;
  }

  /* ---------------------------------------------------------------- données de la sélection courante */
  function scopeProducts() {
    const base = S.flow === "i" ? D.prod_imp : D.prod_exp;
    let rows;
    if (S.partner) { const m = byPartner(S.flow)[S.partner] || []; rows = m.map(([hs, v, sh, dom]) => Object.assign({}, prod(hs, S.flow), { pv: v, psh: sh, pdom: dom })); }
    else rows = base.slice();
    if (S.ch != null) rows = rows.filter(p => p.h === S.ch); else if (S.sec != null) rows = rows.filter(p => secOfCh(p.h) === S.sec);
    if (S.prio && S.flow === "i") rows = rows.filter(p => PR[p.hs]);
    return rows;
  }
  /* valeurs par partenaire pour la carte selon le filtre de catégorie (agrégation exacte partner_product_shares) */
  function partnerValues() {
    const key = S.flow === "i" ? "imp" : "exp", px = D.pxc[S.flow] || {}, out = {};
    D.partners.forEach(p => {
      if (p.k === "MAR") return;
      let v;
      if (S.ch != null) v = (px[p.k] || {})[S.ch] || 0;
      else if (S.sec != null) v = Object.entries(px[p.k] || {}).reduce((s, [h, x]) => s + (secOfCh(+h) === S.sec ? x : 0), 0);
      else v = p[key];
      if (v > 0) out[p.k] = v;
    });
    return out;
  }

  /* ---------------------------------------------------------------- carte */
  function drawMap(reframe) {
    if (S.hs) return mapProduct(reframe);
    const vals = partnerValues(), keys = Object.keys(vals), col = scale(keys.map(k => vals[k]), "blue"), fill = {};
    keys.forEach(k => fill[k] = col(vals[k]));
    const tot = keys.reduce((s, k) => s + vals[k], 0), top = keys.sort((a, b) => vals[b] - vals[a]);
    const sel = S.partner ? [S.partner] : [];
    const arcs = S.partner && vals[S.partner] ? [{ a: S.flow === "i" ? S.partner : "MAR", b: S.flow === "i" ? "MAR" : S.partner, v: 1, w: 2.4, col: "#4840A8", op: 0.85, k: S.partner }] : [];
    gm.set({
      fill, missing: [""], sel, arcs, labels: sel.concat(top.slice(0, 8)),
      frame: S.partner ? ["MAR", S.partner] : ["MAR"].concat(top.slice(0, 12)), maxZoom: 4.5,
      tip: (k, n) => { if (!k) return `<b>${esc(n)}</b>Territoire non rattaché à une entité BACI`; if (!vals[k]) return `<b>${esc(n)}</b>Aucun flux observé pour cette sélection`;
        return `<b>${esc(name(k))}</b>${dl([[S.flow === "i" ? "Importations du Maroc" : "Exportations du Maroc", F.money(vals[k])], ["Part de la sélection", F.pct(100 * vals[k] / tot)]])}<p>Cliquez pour filtrer sur ce partenaire.</p>`; },
      click: k => { if (vals[k]) set({ partner: S.partner === k ? null : k }, false); },
      arcTip: k => `<b>${esc(name(k))} ${S.flow === "i" ? "→" : "←"} Maroc</b>Relation commerciale schématique (BACI), pas un itinéraire maritime.`,
      legend: Legend.ramp(`${S.flow === "i" ? "Importations" : "Exportations"} 2024${S.ch != null ? " · chapitre " + h2(S.ch) : S.sec != null ? " · " + esc(secName(S.sec)) : ""}`, col, v => F.money(v))
        + Legend.sw("#E3E5EA", "Aucun flux observé") + Legend.sw(null, "Territoire non rattaché", true),
      note: arcs.length ? "Lien schématique, pas un itinéraire" : "",
    }, reframe);
  }
  function mapProduct(reframe) {
    const rows = suppliers(S.hs, S.flow), vals = {}; rows.forEach(r => vals[r[0]] = r);
    const col = scale(rows.map(r => r[1]), "blue"), fill = {}; rows.forEach(r => { if (r[0] !== "MAR") fill[r[0]] = col(r[1]); });
    const dom = rows[0], conc = S.flow === "i" && dom && dom[2] >= 50;
    const outline = {}; if (conc) outline[dom[0]] = "#B33545";
    const top = rows.filter(r => r[0] !== "MAR").slice(0, 8), vmax = top.length ? top[0][1] : 1;
    const arcs = top.map((r, i) => ({ a: S.flow === "i" ? r[0] : "MAR", b: S.flow === "i" ? "MAR" : r[0], v: r[1], col: i === 0 && conc ? "#B33545" : "#4840A8", op: i === 0 ? 0.85 : 0.5, k: r[0] }));
    const cover = []; let acc = 0; rows.forEach(r => { if (acc < 92 || cover.length < 3) { cover.push(r[0]); acc += r[2]; } });
    gm.set({
      fill, missing: [""], outline, sel: S.partner ? [S.partner] : [], arcs, arcMax: vmax, labels: top.slice(0, 7).map(r => conc && r === dom ? { n: name(r[0]), c: CEN(r[0]), cls: "red" } : r[0]),
      frame: ["MAR"].concat(cover.slice(0, 10)), maxZoom: 4.5,
      tip: (k, n) => { const r = vals[k]; if (!k) return `<b>${esc(n)}</b>Territoire non rattaché à une entité BACI`; if (!r) return `<b>${esc(n)}</b>${S.flow === "i" ? "Ne fournit pas ce produit au Maroc en 2024" : "N'achète pas ce produit au Maroc en 2024"}`;
        return `<b>${esc(name(k))}</b>${dl([["Valeur", F.money(r[1])], ["Part", F.pct(r[2])], ["Rang", rows.indexOf(r) + 1 + " / " + rows.length]])}`; },
      click: k => { if (vals[k]) set({ partner: S.partner === k ? null : k }, false); },
      arcTip: k => `<b>${esc(name(k))}</b>${F.money(vals[k][1])} · ${F.pct(vals[k][2])}<p>Relation commerciale schématique, pas un itinéraire maritime.</p>`,
      legend: Legend.ramp(`Valeur ${S.flow === "i" ? "importée" : "exportée"} par pays (USD)`, col, v => F.money(v))
        + (conc ? Legend.line("#B33545", `Fournisseur dominant (≥ 50 %)`) : "") + Legend.line("#4840A8", "Lien schématique vers le Maroc") + Legend.sw("#E3E5EA", S.flow === "i" ? "Pas un fournisseur en 2024" : "Pas un client en 2024"),
      note: "Liens schématiques, pas des routes maritimes",
    }, reframe);
  }

  /* ---------------------------------------------------------------- composition (treemap) */
  function drawTM() {
    const box = $("#ex-tmc", el), crumbs = $("#ex-crumbs", el), leg = $("#ex-tmleg", el);
    let items = [], cr = [];
    const imp = S.flow === "i";
    if (S.hs) {
      const rows = suppliers(S.hs, S.flow), dom = rows[0];
      items = rows.map((r, i) => ({ id: r[0], n: name(r[0]), short: r[0], v: r[1], leaf: true, col: i === 0 && imp && r[2] >= 50 ? "#B33545" : ["#4840A8", "#5A53B3", "#6C66BE", "#9B97D4"][Math.min(3, i)], k: r[0],
        tip: `<b>${esc(name(r[0]))}</b>${F.money(r[1])} · ${F.pct(r[2])}` }));
      cr = [`<span class="cur">${imp ? "Fournisseurs" : "Clients"} · SH ${S.hs}</span>`];
      leg.innerHTML = imp && dom && dom[2] >= 50 ? `Rouge : fournisseur dominant (part ≥ 50 %). Cliquez un pays pour le sélectionner.` : "Cliquez un pays pour le sélectionner.";
      C.treemap(box, items, { sel: S.partner, onLeaf: d => set({ partner: S.partner === d.k ? null : d.k }, false) });
      crumbs.innerHTML = cr.join(""); return;
    }
    /* hiérarchie catégorie → famille → produit, restreinte au partenaire si filtré */
    const prods = scopeProducts(), val = p => S.partner ? p.pv : p.v;
    const lvl = S.ch != null ? 2 : S.sec != null ? 1 : 0;
    if (lvl === 0) {
      const by = {}; prods.forEach(p => { const s = secOfCh(p.h); by[s] = (by[s] || 0) + val(p); });
      items = Object.entries(by).map(([s, v]) => ({ id: "s" + s, n: secName(+s), v, sec: +s, col: GE.secCol(s) }));
    } else if (lvl === 1) {
      const by = {}; prods.forEach(p => by[p.h] = (by[p.h] || 0) + val(p));
      items = Object.entries(by).map(([h, v]) => { const c = D.chapters.find(x => x.h === +h); return { id: "c" + h, n: c.n, short: h2(+h), v, ch: +h, col: imp && !S.partner ? C.cr1Col(c.cr1) : GE.secCol(S.sec),
        tip: `<b>${h2(+h)} · ${esc(c.n)}</b>${dl([["Valeur", F.money(v)], imp && !S.partner && c.dk ? ["Premier fournisseur", `${esc(name(c.dk))} (${F.pct(c.cr1)})`] : null])}` }; });
    } else {
      const list = prods.slice().sort((a, b) => val(b) - val(a)), top = list.slice(0, 60), rest = list.slice(60);
      items = top.map(p => ({ id: p.hs, n: p.d, short: p.hs, v: val(p), hs: p.hs, leaf: true, col: imp ? C.cr1Col(p.cr1) : GE.secCol(S.sec),
        tip: `<b>${p.hs} · ${esc(p.d)}</b>${dl([["Valeur", F.money(val(p))], [imp ? "Premier fournisseur" : "Premier client", `${esc(name(p.dk))} (${F.pct(p.cr1)})`]])}` }));
      if (rest.length) items.push({ id: "rest", n: `${rest.length} autres produits`, short: "Autres", v: rest.reduce((s, p) => s + val(p), 0), leaf: true, col: "#C8CBD2" });
    }
    cr.push(lvl === 0 ? `<span class="cur">${S.partner ? esc(name(S.partner)) + " · " : ""}Toutes les catégories</span>` : `<button type="button" data-l="0">${S.partner ? esc(name(S.partner)) + " · " : ""}Toutes les catégories</button>`);
    if (lvl >= 1) cr.push(`<i>›</i>`, lvl === 1 ? `<span class="cur">${esc(secName(S.sec))}</span>` : `<button type="button" data-l="1">${esc(secName(S.sec))}</button>`);
    if (lvl === 2) cr.push(`<i>›</i><span class="cur">${h2(S.ch)} · ${esc(chapName(S.ch))}</span>`);
    crumbs.innerHTML = cr.join(" ");
    $$("button", crumbs).forEach(b => b.onclick = () => b.dataset.l === "0" ? set({ sec: null, ch: null }) : set({ ch: null }));
    leg.innerHTML = imp && !S.partner && lvl > 0 ? `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span>Couleur : part du premier fournisseur ${tag("calc")}</span>${C.cr1Legend()}</div>` : (lvl === 0 ? GE.sectLegend() : "") + (S.partner ? `<span>Valeur des ${flowW()} échangées avec ${esc(name(S.partner))}.</span>` : "");
    C.treemap(box, items, { onClick: d => d.sec != null ? set({ sec: d.sec }) : set({ ch: d.ch }), onLeaf: d => { if (d.hs) set({ hs: d.hs }); else set({ mode: "table" }); } });
  }

  /* ---------------------------------------------------------------- comparaison (graphique + tableau) */
  function drawTable() {
    const box = $("#ex-tbl", el);
    if (S.hs) return tableSuppliers(box);
    const rows = scopeProducts(), imp = S.flow === "i", pv = !!S.partner;
    const cols = [
      { k: "hs", l: "Code SH", f: p => `<span class="mono">${p.hs}</span>` },
      { k: "d", l: "Produit", f: p => `<span>${esc(p.d)}</span><small>${esc(chapName(p.h))}</small>`, cls: "desc" },
      pv ? { k: "pv", l: `Valeur avec ${name(S.partner)}`, n: 1, f: p => F.money(p.pv) } : { k: "v", l: imp ? "Importations" : "Exportations", n: 1, f: p => F.money(p.v) },
      pv ? { k: "psh", l: "Part du partenaire", n: 1, f: p => F.pct(p.psh) } : { k: "np", l: imp ? "Fournisseurs" : "Clients", n: 1, f: p => p.np, hide: "hide-s" },
      { k: "dk", l: imp ? "Premier fournisseur" : "Premier client", f: p => esc(name(p.dk)), hide: "hide-xs" },
      { k: "cr1", l: "Part du premier", n: 1, f: p => F.pct(p.cr1) },
      { k: "hhi", l: "HHI", n: 1, f: p => F.n(p.hhi), hide: "hide-s" },
      imp ? { k: "sc", l: "Criticité", n: 1, f: p => PR[p.hs] ? `${F.n(PR[p.hs].sc, 1)}` : `<span class="muted" title="Hors des 511 produits prioritaires">—</span>`, get: p => PR[p.hs] ? PR[p.hs].sc : -1 } : null,
    ].filter(Boolean);
    const sk = S.sort || (imp && S.prio ? "sc" : pv ? "pv" : "v"), c = cols.find(x => x.k === sk) || cols[2], dir = S.sortDir || -1;
    const get = c.get || (p => p[c.k]);
    rows.sort((a, b) => { const x = get(a), y = get(b); return (typeof x === "string" ? x.localeCompare(y) : (x ?? -1) - (y ?? -1)) * (c.n ? dir : -dir); });
    const tot = rows.reduce((s, p) => s + (pv ? p.pv : p.v), 0);
    box.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:10px;flex-wrap:wrap">
        <div class="small muted">${F.n(rows.length)} produits · ${F.money(tot)}${S.prio ? " · produits prioritaires uniquement" : ""}</div>
        ${imp ? `<label class="small" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="ex-prio" ${S.prio ? "checked" : ""} style="accent-color:#18181B">Produits prioritaires uniquement (${K.prio_n})</label>` : ""}</div>
      ${rows.length ? `<table class="tbl"><thead><tr>${cols.map(x => `<th class="sort${x.n ? " n" : ""} ${x.hide || ""}" data-k="${x.k}">${esc(x.l)}${x.k === sk ? `<span class="ar">${(c.n ? dir : -dir) < 0 ? "▼" : "▲"}</span>` : ""}</th>`).join("")}</tr></thead>
      <tbody>${rows.slice(0, S.n).map(p => `<tr class="clk" data-hs="${p.hs}">${cols.map(x => `<td class="${x.n ? "n" : ""} ${x.cls || ""} ${x.hide || ""}">${x.f(p)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      ${rows.length > S.n ? `<div style="text-align:center;margin-top:12px"><button class="btn ghost sm" type="button" id="ex-more">Afficher ${Math.min(100, rows.length - S.n)} produits de plus</button></div>` : ""}` : `<div class="empty">Aucun produit pour cette combinaison de filtres.</div>`}`;
    $$("th.sort", box).forEach(th => th.onclick = () => { if (S.sort === th.dataset.k || (!S.sort && th.dataset.k === sk)) S.sortDir = -(S.sortDir || -1); else { S.sort = th.dataset.k; S.sortDir = -1; } drawTable(); });
    $$("tr.clk", box).forEach(r => r.onclick = () => set({ hs: r.dataset.hs }));
    if ($("#ex-prio", box)) $("#ex-prio", box).onchange = e => set({ prio: e.target.checked });
    if ($("#ex-more", box)) $("#ex-more", box).onclick = () => { S.n += 100; drawTable(); };
  }
  function tableSuppliers(box) {
    const rows = suppliers(S.hs, S.flow), imp = S.flow === "i", alts = imp ? (D.alts[S.hs] || []) : [], altK = {}; alts.forEach(a => altK[a.k] = a);
    box.innerHTML = `<div class="small" style="font-weight:500;margin-bottom:8px">Part de chaque ${imp ? "fournisseur" : "client"} ${tag("obs")}</div><div id="ex-sb" style="max-width:720px"></div>
      <div class="small" style="font-weight:500;margin:20px 0 8px">Profil des ${imp ? "fournisseurs" : "clients"} ${tag("obs")}</div>
      <table class="tbl"><thead><tr><th>Pays</th><th class="n">Valeur</th><th class="n">Part</th><th class="n hide-xs">Distance CEPII</th><th class="n hide-s">LPI</th><th class="n hide-s" title="Stabilité politique (WGI, de −2,5 à +2,5)">Stabilité</th><th class="n hide-s">Ports</th>${imp ? `<th class="hide-xs">Alternative classée</th>` : ""}</tr></thead>
      <tbody>${rows.map(r => { const p = P[r[0]] || {}, m = D.macro[r[0]] || {}, a = altK[r[0]];
        return `<tr class="clk${S.partner === r[0] ? " on" : ""}" data-k="${r[0]}"><td>${esc(name(r[0]))}</td><td class="n">${F.money(r[1])}</td><td class="n">${F.pct(r[2])}</td><td class="n hide-xs">${F.km(p.km)}</td><td class="n hide-s">${m.lpi != null ? F.n(m.lpi, 2) : `<span class="muted" title="Donnée non disponible">n.d.</span>`}</td><td class="n hide-s">${m.pv != null ? F.n(m.pv, 2) : `<span class="muted" title="Donnée non disponible">n.d.</span>`}</td><td class="n hide-s">${p.ports ?? `<span class="muted">n.d.</span>`}</td>${imp ? `<td class="hide-xs">${a ? `rang ${a.rk}` : ""}</td>` : ""}</tr>`; }).join("")}</tbody></table>
      <p class="note" style="margin-top:10px">Distance CEPII : distance moyenne pondérée entre les populations (GeoDist), pas une distance de navigation. LPI : indice de performance logistique (WDI, 2022). n.d. : donnée non disponible (distincte d'une valeur nulle).</p>`;
    C.hbars($("#ex-sb", box), rows.slice(0, 12).map((r, i) => ({ l: name(r[0]), v: r[2], k: r[0], col: i === 0 && imp && r[2] >= 50 ? "#B33545" : "#4840A8" })), { max: 100, fmt: v => F.pct(v), onClick: r => set({ partner: S.partner === r.k ? null : r.k }, false) });
    $$("tr.clk", box).forEach(r => r.onclick = () => set({ partner: S.partner === r.dataset.k ? null : r.dataset.k }, false));
  }

  /* ---------------------------------------------------------------- panneau de contexte */
  function drawCtx() {
    const box = $("#ex-ctx", el);
    if (S.hs) return ctxProduct(box);
    if (S.partner) return ctxPartner(box);
    const rows = scopeProducts(), imp = S.flow === "i", tot = rows.reduce((s, p) => s + p.v, 0);
    const scopeName = S.ch != null ? `${h2(S.ch)} · ${chapName(S.ch)}` : S.sec != null ? secName(S.sec) : (imp ? "Toutes les importations" : "Toutes les exportations");
    const np = imp ? rows.filter(p => PR[p.hs]).length : 0, top = rows.slice().sort((a, b) => b.v - a.v).slice(0, 6);
    box.innerHTML = `<div><div class="kicker">${S.ch != null ? "Famille de produits" : S.sec != null ? "Catégorie" : "Périmètre"}</div><h2>${esc(scopeName)}</h2></div>
      <div class="big"><div><span>${imp ? "Importations" : "Exportations"} 2024 ${tag("obs")}</span><b>${F.money(tot)}</b><em>${F.pct(100 * tot / (imp ? K.imp : K.exp))} du total</em></div>
      <div><span>Produits SH6</span><b>${F.n(rows.length)}</b>${imp ? `<em>dont ${np} prioritaires</em>` : ""}</div></div>
      <section><h4>Premiers produits</h4><div id="cx-top"></div></section>
      <p class="note">Sélectionnez un produit (recherche, treemap ou tableau) pour afficher son fournisseur dominant, la répartition des fournisseurs et lancer une simulation de rupture.</p>`;
    C.hbars($("#cx-top", box), top.map(p => ({ l: p.d, v: p.v, hs: p.hs })), { onClick: r => set({ hs: r.hs }) });
  }
  function ctxPartner(box) {
    const p = P[S.partner], imp = S.flow === "i", list = byPartner(S.flow)[S.partner] || [], pctx = D.spatial.pctx[p.k] || [];
    const domL = imp ? list.filter(r => r[3]) : [], m = D.macro[p.k] || {};
    box.innerHTML = `<div><div class="kicker">Partenaire</div><h2>${esc(p.n)}</h2><div class="small muted">${esc(window.GE.regName(p.reg))}</div></div>
      <div class="big"><div><span>Importations du Maroc ${tag("obs")}</span><b>${F.money(p.imp)}</b><em>${F.pct(p.sh)} du total</em></div><div><span>Exportations du Maroc ${tag("obs")}</span><b>${F.money(p.exp)}</b><em>${F.pct(p.esh)} du total</em></div></div>
      ${imp ? `<p class="interp">${p.dom ? `${esc(p.n)} est le premier fournisseur de ${p.dom} des ${K.prio_n} produits prioritaires, pour ${F.money(p.expo)} d'importations exposées.` : `${esc(p.n)} n'est le fournisseur dominant d'aucun produit prioritaire.`}</p>` : ""}
      <section><h4>Principaux produits ${imp ? "importés" : "exportés"} <span>${tag("obs")}</span></h4><div id="cx-pp"></div></section>
      <details class="more"><summary>Contexte géographique et économique</summary>
        ${dl([["Distance CEPII", F.km(p.km)], ["Ports attribués (jointure Sedona)", pctx[0] ?? "n.d."], ["Port le plus proche de Tanger Med", pctx[1] != null ? F.km(pctx[1]) : "n.d."], ["Ports à moins de 2 000 km de Tanger Med", pctx[2] ?? "n.d."],
          ["Ports en zone de détroit", pctx[3] ? `${pctx[3]} (${esc(pctx[4])})` : "0"], ["Indice logistique (LPI)", m.lpi != null ? F.n(m.lpi, 2) : "n.d."], ["Stabilité politique (WGI)", m.pv != null ? F.n(m.pv, 2) : "n.d."]])}
      </details>
      ${imp && SIMC.includes(p.k) ? `<a class="btn red sm" href="#/simuler?rule=${encodeURIComponent("c:" + p.k)}&scope=portfolio" style="align-self:flex-start">Simuler une rupture de ${esc(p.n)}</a>` : ""}`;
    C.hbars($("#cx-pp", box), list.slice(0, 6).map(r => ({ l: prod(r[0], S.flow).d, v: r[1], hs: r[0] })), { onClick: r => set({ hs: r.hs }) });
  }
  function ctxProduct(box) {
    const imp = S.flow === "i", p = prod(S.hs, S.flow), rows = suppliers(S.hs, S.flow), d = rows[0], r = PR[S.hs];
    if (!p || !d) { box.innerHTML = `<div class="empty">Ce produit n'a pas de ${imp ? "importation" : "exportation"} enregistrée en 2024.</div>`; return; }
    const ch = D.chapters.find(c => c.h === p.h);
    const recos = (D.reco[S.hs] || []);
    box.innerHTML = `<div><div class="kicker">${imp ? "Produit importé" : "Produit exporté"} · <span class="hs">SH ${p.hs}</span></div><h2>${esc(p.d)}</h2><div class="small muted">${h2(p.h)} · ${esc(chapName(p.h))} · ${esc(secName(ch ? ch.s : 0))}</div></div>
      <div class="big"><div><span>${imp ? "Valeur importée" : "Valeur exportée"} ${tag("obs")}</span><b>${F.money(p.v)}</b><em>${p.np} ${imp ? "fournisseur" : "client"}${p.np > 1 ? "s" : ""}</em></div>
        <div><span>${imp ? "Fournisseur dominant" : "Premier client"} ${tag("obs")}</span><b style="${imp && d[2] >= 50 ? "color:#B33545" : ""}">${esc(name(d[0]))}</b><em>${F.pct(d[2])} de la valeur</em></div></div>
      <section><h4>Répartition des ${imp ? "fournisseurs" : "clients"}</h4>${C.dist(rows, { name, firstRed: imp && d[2] >= 50 })}</section>
      ${imp ? `<p class="interp">${esc(interp(S.hs))}</p>` : ""}
      ${imp ? (r ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn red" href="#/simuler?hs=${S.hs}&rule=dominant">Simuler une rupture</a><a class="btn ghost" href="#/simuler?hs=${S.hs}&rule=dominant&step=3">Voir les alternatives</a></div>`
        : `<div><button class="btn red" disabled>Simuler une rupture</button><p class="note" style="margin-top:6px">Les simulations couvrent les ${K.prio_n} produits prioritaires (concentration élevée et valeur ≥ ${F.money(K.min_usd)}). Ce produit n'en fait pas partie.</p></div>`) : ""}
      <details class="more"${r ? "" : ""}><summary>Concentration et criticité</summary>
        ${dl([["Indice HHI " + tag("calc"), `${F.n(p.hhi)} <span class="muted">/ 10 000</span>`], ["Part du premier " + (imp ? "fournisseur" : "client"), F.pct(p.cr1)], ["Nombre de " + (imp ? "fournisseurs" : "clients"), p.np],
          imp ? ["Produit prioritaire", r ? "oui" : "non"] : null, r ? ["Score de criticité " + tag("calc"), `${F.n(r.sc, 1)} / 100`] : null, r ? ["Classe", cls(r.cls)] : null, r ? ["Rang", `${r.rk} / ${K.prio_n}`] : null,
          r ? ["Part via le corridor mer Rouge–Suez", F.pct(r.cor)] : null, r ? ["Alternatives classées", `${r.ra} (dont ${r.sa} stables)`] : null])}
        ${r ? `<div style="margin-top:14px"><div class="small" style="font-weight:500;margin-bottom:8px">Composantes du score (points sur 100)</div><div class="contrib">${[["concentration", "Part du premier fournisseur"], ["hhi", "Concentration HHI"], ["economic_weight", "Poids économique"], ["crisis_gap", "Écart de substitution (S5)"], ["corridor", "Exposition mer Rouge–Suez"], ["alternative_fragility", "Fragilité des alternatives"]]
          .map(([k, l]) => `<div><span>${l}</span><span class="bar"><i style="width:${Math.min(100, 100 * r.con[k] / 25)}%"></i></span><span class="num">${F.n(r.con[k], 1)}</span></div>`).join("")}</div>
          <p class="note" style="margin-top:6px">Score pondéré du notebook 12 ; le classement reste stable pour 4 jeux de pondération sur 5 (Spearman ≥ 0,94).</p></div>` : ""}
      </details>
      ${recos.length ? `<details class="more"><summary>Recommandations ${tag("reco")}</summary><ul class="acts">${recos.map(a => `<li><b>${a[0]}</b>${esc(a[1])}<small>${esc(a[2])}</small></li>`).join("")}</ul><p class="note" style="margin-top:8px">Règles déterministes du moteur de recommandation (notebook 12), à valider par une analyse métier.</p></details>` : ""}`;
  }

  function show(params, entering) {
    const o = { hs: params.hs || null, partner: params.partner || null, sec: params.sec != null ? +params.sec : null, ch: params.ch != null ? +params.ch : null,
      flow: params.flow === "e" ? "e" : "i", mode: ["composition", "table"].includes(params.mode) ? params.mode : "carte", prio: params.prio === "1" };
    if (o.hs && !prod(o.hs, o.flow)) o.flow = prod(o.hs, "i") ? "i" : "e";
    if (o.ch != null) o.sec = secOfCh(o.ch);
    if (o.prio && !params.mode) o.mode = "table";
    S.sort = null; S.sortDir = null;
    set(o, true);
  }
  register("explorer", { mount, show, title: "Explorer" });
})();
