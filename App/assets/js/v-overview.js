/* Vue d'ensemble : identité, trois indicateurs vérifiés, composition des échanges, carte des partenaires, produits prioritaires. */
(function () {
  "use strict";
  const { D, $, $$, esc, F, P, name, PI, PE, PR, chapName, secName, secCol, sectLegend, h2, cls, tag, dl, scale, Legend, AtlasMap, C, go, register, searchBox, suppliers } = window.GE;
  const K = D.kpi;
  let el, tmState = { flow: "i", sec: null, ch: null, sel: null }, mapFlow = "i", mapSel = null, gm;

  function mount(root) {
    el = root;
    const ex = [D.prio[0], D.prio.slice().sort((a, b) => b.v - a.v)[0]];
    const [vi, ui] = F.split(K.imp), [ve, ue] = F.split(K.expo);
    el.innerHTML = `<div class="ov">
      <section class="ov-hero">
        <div>
          <div class="kicker">Atlas · Maroc · Commerce 2024</div>
          <h1>Dépendances commerciales du Maroc et résilience de ses approvisionnements</h1>
          <p class="lead">Un atlas interactif permettant de comprendre les dépendances commerciales du Maroc, d'analyser leurs dimensions géographiques et d'explorer les possibilités de diversification.</p>
          <div id="ov-search"></div>
          <p class="hint">Exemples : ${ex.map(p => `<button type="button" data-hs="${p.hs}">${esc(shortName(p))}</button>`).join(" · ")} · <button type="button" data-k="ESP">Espagne</button> · <button type="button" data-k="CHN">Chine</button></p>
        </div>
        <figure class="photo">
          <img src="assets/img/tanger-med.jpg" alt="Terminal à conteneurs de Tanger Med : portiques de manutention, porte-conteneurs à quai et parc de véhicules" width="1800" height="1196">
          <figcaption>Tanger Med, premier port à conteneurs du Maroc. Photo : Gottseidank, Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" target="_blank" rel="noopener">CC BY-SA 4.0</a></figcaption>
        </figure>
      </section>
      <section class="ind" aria-label="Indicateurs clés 2024">
        <div><div class="kicker">Importations 2024 ${tag("obs")}</div><div class="v">${vi}<small>${ui}</small></div><p>Valeur des importations marocaines dans BACI : ${F.n(K.hs6)} produits SH6 venant de ${K.suppliers} fournisseurs.</p></div>
        <div><div class="kicker">Exposition aux fournisseurs dominants ${tag("calc")}</div><div class="v">${ve}<small>${ue}</small></div><p>Importations venant du premier fournisseur des ${K.prio_n} produits prioritaires (part ≥ ${K.cr1_thr} % ou HHI ≥ ${F.n(K.hhi_thr)}, valeur ≥ ${F.money(K.min_usd)}).</p></div>
        <div><div class="kicker">Part des importations exposée ${tag("calc")}</div><div class="v">${F.n(K.expo_pct, 1)}<small>%</small></div><p>Exposition aux fournisseurs dominants rapportée au total des importations 2024.</p></div>
      </section>

      <section class="sec" id="ov-comp">
        <div class="sec-h"><div><div class="kicker">Composition ${tag("obs")}</div><h2 class="q">Que le Maroc importe-t-il et exporte-t-il ?</h2>
          <p class="lead">Surface proportionnelle à la valeur. Cliquez une catégorie pour descendre vers les familles puis les produits SH6.</p></div>
          <div class="seg" id="tm-flow"><button type="button" data-f="i" class="on">Importations</button><button type="button" data-f="e">Exportations</button></div></div>
        <div class="ov-tm"><div><div class="crumbs" id="tm-crumbs"></div><div class="tm" id="tm"></div></div><aside class="side" id="tm-side"></aside></div>
      </section>

      <section class="sec" id="ov-map">
        <div class="sec-h"><div><div class="kicker">Partenaires ${tag("obs")}</div><h2 class="q">Avec quels pays le Maroc échange-t-il ?</h2>
          <p class="lead">Valeur des échanges 2024 par pays partenaire. Sélectionnez un pays sur la carte ou dans la liste.</p></div>
          <div class="seg" id="map-flow"><button type="button" data-f="i" class="on">Importations</button><button type="button" data-f="e">Exportations</button></div></div>
        <div class="ov-map"><div id="ov-gm"></div><aside class="side" id="map-side"></aside></div>
      </section>

      <section class="sec" id="ov-prio">
        <div class="sec-h"><div><div class="kicker">Vulnérabilités ${tag("calc")}</div><h2 class="q">Quels produits importés sont les plus exposés ?</h2>
          <p class="lead">Classement des produits prioritaires par score de criticité (concentration, poids économique, écart de substitution, exposition au corridor mer Rouge–Suez, fragilité des alternatives).</p></div>
          <a class="btn ghost sm" href="#/explorer?mode=table&prio=1">Voir les ${K.prio_n} produits</a></div>
        <div style="overflow-x:auto"><table class="tbl" id="prio-tbl"></table></div>
      </section>
      <footer class="foot"><span>Sources : CEPII BACI 2024 (nomenclature HS92, version 202601), Banque mondiale WDI et WGI, CEPII GeoDist, Natural Earth, World Port Index. Traitements Apache Spark 4.0.1 et Apache Sedona 1.9.1.</span></footer>
    </div>`;
    const pick = x => x.t === "c" ? go("explorer", { partner: x.k }) : go("explorer", { hs: x.hs, flow: x.flow });
    searchBox($("#ov-search", el), { placeholder: "Rechercher un produit (code SH, nom) ou un pays partenaire", onPick: pick });
    $$(".hint button", el).forEach(b => b.onclick = () => b.dataset.hs ? go("explorer", { hs: b.dataset.hs }) : go("explorer", { partner: b.dataset.k }));
    $$("#tm-flow button", el).forEach(b => b.onclick = () => { tmState = { flow: b.dataset.f, sec: null, ch: null, sel: null }; $$("#tm-flow button", el).forEach(x => x.classList.toggle("on", x === b)); drawTM(); });
    $$("#map-flow button", el).forEach(b => b.onclick = () => { mapFlow = b.dataset.f; $$("#map-flow button", el).forEach(x => x.classList.toggle("on", x === b)); drawMap(false); });
    gm = new AtlasMap($("#ov-gm", el));
    drawPrio();
    addEventListener("resize", () => { if (el.classList.contains("on")) drawTM(); });
  }
  const shortName = p => { const s = p.d.split(/[;,:(]/)[0].trim(); return s.length > 28 ? s.slice(0, 27) + "…" : s; };

  /* ---------------------------------------------------------------- treemap */
  function tmItems() {
    const f = tmState.flow, key = f === "i" ? "imp" : "exp";
    if (tmState.sec == null) return D.sections.map((s, i) => ({ id: "s" + i, n: s.n, v: s[key], col: secCol(i), sec: i,
      tip: `<b>${esc(s.n)}</b>${F.money(s[key])} · ${F.pct(100 * s[key] / (f === "i" ? K.imp : K.exp))} du total<p>Section du Système harmonisé. Cliquez pour voir les familles de produits.</p>` }));
    if (tmState.ch == null) return D.chapters.filter(c => c.s === tmState.sec && c[key] > 0).map(c => ({ id: "c" + c.h, n: c.n, short: h2(c.h), v: c[key], ch: c.h,
      col: f === "i" ? C.cr1Col(c.cr1) : secCol(tmState.sec),
      tip: `<b>${h2(c.h)} · ${esc(c.n)}</b>${dl([["Valeur", F.money(c[key])], f === "i" && c.dk ? ["Premier fournisseur", `${esc(name(c.dk))} (${F.pct(c.cr1)})`] : null])}` }));
    const list = (f === "i" ? D.prod_imp : D.prod_exp).filter(p => p.h === tmState.ch).sort((a, b) => b.v - a.v);
    const top = list.slice(0, 40), rest = list.slice(40), out = top.map(p => ({ id: p.hs, n: p.d, short: p.hs, v: p.v, hs: p.hs, leaf: true,
      col: f === "i" ? C.cr1Col(p.cr1) : secCol(tmState.sec),
      tip: `<b>${p.hs} · ${esc(p.d)}</b>${dl([["Valeur", F.money(p.v)], [f === "i" ? "Premier fournisseur" : "Premier client", `${esc(name(p.dk))} (${F.pct(p.cr1)})`], ["Partenaires", p.np]])}<p>Cliquez pour ouvrir l'analyse du produit.</p>` }));
    if (rest.length) out.push({ id: "rest", n: `${rest.length} autres produits`, short: "Autres", v: rest.reduce((s, p) => s + p.v, 0), leaf: true, col: "#C8CBD2", rest: true,
      tip: `<b>${rest.length} autres produits SH6</b>${F.money(rest.reduce((s, p) => s + p.v, 0))}<p>Regroupés pour la lisibilité ; liste complète dans Explorer.</p>` });
    return out;
  }
  function drawTM() {
    const tm = $("#tm", el), s = tmState, f = s.flow;
    const cr = [`<button type="button" data-l="0">${f === "i" ? "Toutes les importations" : "Toutes les exportations"}</button>`];
    if (s.sec != null) cr.push(`<i>›</i>`, s.ch == null ? `<span class="cur">${esc(secName(s.sec))}</span>` : `<button type="button" data-l="1">${esc(secName(s.sec))}</button>`);
    if (s.ch != null) cr.push(`<i>›</i><span class="cur">${h2(s.ch)} · ${esc(chapName(s.ch))}</span>`);
    if (s.sec == null) cr[0] = `<span class="cur">${f === "i" ? "Toutes les importations" : "Toutes les exportations"}</span>`;
    $("#tm-crumbs", el).innerHTML = cr.join(" ");
    $$("#tm-crumbs button", el).forEach(b => b.onclick = () => { if (b.dataset.l === "0") { s.sec = null; s.ch = null; } else s.ch = null; drawTM(); });
    C.treemap(tm, tmItems(), {
      onClick: d => { if (d.sec != null) s.sec = d.sec; else if (d.ch != null) s.ch = d.ch; drawTM(); },
      onLeaf: d => { if (d.hs) go("explorer", { hs: d.hs, flow: f }); else go("explorer", { mode: "table", ch: s.ch, flow: f }); },
    });
    drawTMSide();
  }
  function drawTMSide() {
    const s = tmState, f = s.flow, key = f === "i" ? "imp" : "exp", tot = f === "i" ? K.imp : K.exp, side = $("#tm-side", el);
    let title, v, body = "";
    if (s.sec == null) { title = f === "i" ? "Importations 2024" : "Exportations 2024"; v = tot; body = `<p class="small muted">${F.n(f === "i" ? K.hs6 : K.hs6x)} produits SH6 · ${f === "i" ? K.suppliers + " fournisseurs" : "184 pays clients"}</p>`; }
    else if (s.ch == null) { const sec = D.sections[s.sec]; title = sec.n; v = sec[key]; body = `<p class="small muted">${F.pct(100 * v / tot)} du total · ${D.chapters.filter(c => c.s === s.sec && c[key] > 0).length} familles (chapitres SH)</p>`; }
    else {
      const c = D.chapters.find(x => x.h === s.ch); title = `${h2(c.h)} · ${c.n}`; v = c[key];
      const n = (f === "i" ? D.prod_imp : D.prod_exp).filter(p => p.h === s.ch).length, np = f === "i" ? D.prio.filter(p => p.h === s.ch).length : 0;
      body = `<p class="small muted">${F.pct(100 * v / tot)} du total · ${n} produits SH6</p>` + (f === "i" ? dl([["Premier fournisseur", c.dk ? `${esc(name(c.dk))}` : "—"], ["Part du premier fournisseur", F.pct(c.cr1)], ["Produits prioritaires", np]]) : "")
        + `<a class="btn ghost sm" href="#/explorer?mode=table&ch=${c.h}&flow=${f}" style="align-self:flex-start">Comparer ces produits</a>`;
    }
    side.innerHTML = `<div><div class="kicker">${s.ch != null ? "Famille" : s.sec != null ? "Catégorie" : "Ensemble"}</div><h3>${esc(title)}</h3></div><div class="ind" style="border:0;display:block"><div style="padding:0"><div class="v" style="font-size:26px">${F.split(v)[0]}<small>${F.split(v)[1]}</small></div></div></div>${body}
      ${f === "i" && s.sec != null ? `<div><div class="small" style="margin-bottom:6px;font-weight:500">Couleur : part du premier fournisseur ${tag("calc")}</div>${C.cr1Legend()}<p class="note" style="margin-top:6px">Rouge : approvisionnement concentré sur un seul pays. Violet clair : approvisionnement diversifié.</p></div>` : s.sec == null ? `<div><div class="small" style="margin-bottom:6px;font-weight:500">Couleur : secteur économique</div>${sectLegend()}</div>` : ""}`;
  }

  /* ---------------------------------------------------------------- carte des partenaires */
  function drawMap(reframe) {
    const key = mapFlow === "i" ? "imp" : "exp", rows = D.partners.filter(p => p[key] > 0 && p.k !== "MAR");
    const col = scale(rows.map(p => p[key]), "blue"), fill = {}; rows.forEach(p => fill[p.k] = col(p[key]));
    const top = rows.slice().sort((a, b) => b[key] - a[key]);
    gm.set({
      fill, missing: [""], sel: mapSel ? [mapSel] : [], labels: (mapSel ? [mapSel] : []).concat(top.slice(0, 10).map(p => p.k)),
      frame: ["MAR", "ESP", "CHN", "USA", "BRA", "RUS", "ZAF"], pad: { bottom: 70 },
      tip: (k, n) => { const p = P[k]; if (!p || !(p[key] > 0)) return `<b>${esc(n)}</b>${k ? "Aucun flux observé en 2024" : "Territoire non rattaché à une entité BACI"}`;
        return `<b>${esc(p.n)}</b>${dl([[mapFlow === "i" ? "Importations du Maroc" : "Exportations du Maroc", F.money(p[key])], ["Part du total", F.pct(mapFlow === "i" ? p.sh : p.esh)], ["Rang", (top.indexOf(p) + 1) + " / " + top.length]])}`; },
      click: k => { if (P[k] && P[k][key] > 0) { mapSel = mapSel === k ? null : k; drawMap(false); } },
      legend: Legend.ramp(mapFlow === "i" ? "Importations 2024 (USD)" : "Exportations 2024 (USD)", col, v => F.money(v)) + Legend.sw("#E3E5EA", "Aucun flux observé") + Legend.sw(null, "Territoire non rattaché", true) + Legend.sw("#3F3F46", "Maroc"),
    }, reframe);
    drawMapSide(top, key);
  }
  function drawMapSide(top, key) {
    const side = $("#map-side", el), tot = mapFlow === "i" ? K.imp : K.exp;
    if (!mapSel) {
      side.innerHTML = `<div><div class="kicker">Premiers partenaires</div><h3>${mapFlow === "i" ? "Fournisseurs" : "Clients"} du Maroc en 2024</h3></div><div id="ms-bars"></div>
        <p class="note">Les 10 premiers représentent ${F.pct(100 * top.slice(0, 10).reduce((s, p) => s + p[key], 0) / tot)} du total.</p>`;
      C.hbars($("#ms-bars", side), top.slice(0, 10).map(p => ({ l: p.n, v: p[key], k: p.k })), { onClick: r => { mapSel = r.k; drawMap(false); } });
      return;
    }
    const p = P[mapSel], pctx = D.spatial.pctx[p.k] || [];
    const prods = ((D.pp[p.k] || {})[mapFlow] || []).slice(0, 5);
    side.innerHTML = `<div><div class="kicker">Partenaire sélectionné</div><h3>${esc(p.n)}</h3></div>
      ${dl([["Importations du Maroc", F.money(p.imp)], ["Exportations du Maroc", F.money(p.exp)], ["Solde commercial", F.money(p.bal)], ["Part des importations", F.pct(p.sh)],
        ["Distance CEPII", F.km(p.km)], ["Ports recensés (WPI)", pctx[0] ?? "—"], ["Produits où il est fournisseur dominant", p.dom || 0]])}
      ${prods.length ? `<div><div class="small" style="font-weight:500;margin-bottom:6px">Principaux produits ${mapFlow === "i" ? "importés" : "exportés"}</div><div id="ms-prod"></div></div>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm" href="#/explorer?partner=${p.k}&flow=${mapFlow}">Explorer ce partenaire</a><button class="btn ghost sm" type="button" id="ms-clear">Tous les partenaires</button></div>`;
    if (prods.length) C.hbars($("#ms-prod", side), prods.map(r => ({ l: r[1], v: r[2], hs: r[0] })), { onClick: r => go("explorer", { hs: r.hs, flow: mapFlow }) });
    $("#ms-clear", side).onclick = () => { mapSel = null; drawMap(false); };
  }

  /* ---------------------------------------------------------------- produits prioritaires */
  function drawPrio() {
    const rows = D.prio.slice(0, 10);
    $("#prio-tbl", el).innerHTML = `<thead><tr><th class="n">Rang</th><th>Produit</th><th>Fournisseur dominant</th><th class="n">Part</th><th class="n hide-xs">Exposition</th><th class="n hide-s">Score</th><th>Criticité</th></tr></thead><tbody>${rows.map(p => `
      <tr class="clk" data-hs="${p.hs}" tabindex="0"><td class="n">${p.rk}</td><td class="desc">${esc(p.d)}<small>SH ${p.hs} · ${esc(chapName(p.h))}</small></td><td>${esc(p.dn)}</td><td class="n">${F.pct(p.cr1)}</td><td class="n hide-xs">${F.money(p.x)}</td><td class="n hide-s">${F.n(p.sc, 1)}</td><td>${cls(p.cls)}</td></tr>`).join("")}</tbody>`;
    $$("#prio-tbl tr.clk", el).forEach(r => { r.onclick = () => go("explorer", { hs: r.dataset.hs }); r.onkeydown = e => { if (e.key === "Enter") go("explorer", { hs: r.dataset.hs }); }; });
  }

  function show(params, entering) {
    if (entering) { requestAnimationFrame(() => { drawTM(); drawMap(true); }); }
  }
  register("vue", { mount, show, title: "Vue d'ensemble" });
})();
