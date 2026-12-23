/* Simuler : paramétrer → évaluer → comparer les alternatives. Toutes les valeurs proviennent de sim.js,
   grille calculée par le moteur du notebook 11 (build/build_simulations.py, reproduction des scénarios validée). */
(function () {
  "use strict";
  const { D, $, $$, esc, F, P, name, PR, prod, chapName, tag, dl, scale, Legend, AtlasMap, C, go, setParams, register, searchBox, suppliers, load, RAMP, CEN } = window.GE;
  const K = D.kpi;
  const DS = ["0.25", "0.5", "0.75", "1.0"], AS = [0.02, 0.05, 0.1, 0.2, 0.3];
  const S = { scope: "product", hs: null, rule: "dominant", d: "1.0", a: 0.1 };
  let el, gm, SIM = null;
  const ZONES = () => D.zones.filter(z => z.sim);

  function mount(root) {
    el = root;
    el.innerHTML = `<div class="app"><div class="sim">
      <aside class="params" id="sm-params"><div class="empty">Chargement de la grille de simulations…</div></aside>
      <div class="simr">
        <section class="eval" id="sm-eval"></section>
        <section class="cmp"><div id="sm-map"></div><div class="list" id="sm-list"></div></section>
      </div></div></div>`;
    gm = new AtlasMap($("#sm-map", el));
  }

  const key = () => `${S.rule}|${S.d}|${S.a}`;
  const g = (k = key()) => SIM.grid[k];
  const ruleLabel = (r, hs) => r === "dominant" ? (S.scope === "product" && hs ? `Rupture du fournisseur dominant (${name(PR[hs].dk)})` : "Choc systémique : tous les fournisseurs dominants") : r === "suez" ? "Perturbation du corridor mer Rouge–Suez" : `Rupture des livraisons de ${name(r.slice(2))}`;
  /* options de perturbation compatibles avec la portée et le produit */
  function ruleOptions() {
    if (S.scope === "portfolio") return [["dominant", "Choc systémique", "Tous les fournisseurs dominants des 511 produits (scénario S5)"], ["suez", "Corridor mer Rouge–Suez", "Fournisseurs d'Asie, du Golfe et d'Afrique de l'Est (scénario S4)"]]
      .concat(SIM.countries.map(c => ["c:" + c, `Rupture : ${name(c)}`, ""]));
    const hs = S.hs, sup = SIM.suppliers[hs] || [], dom = PR[hs].dk, out = [["dominant", `Rupture du fournisseur dominant`, `${name(dom)} · ${F.pct(PR[hs].cr1)} de la valeur`]];
    sup.filter(k => k !== dom && SIM.countries.includes(k)).forEach(k => out.push(["c:" + k, `Rupture : ${name(k)}`, "Autre fournisseur de ce produit"]));
    if (SIM.suez_lost[hs]) out.push(["suez", "Corridor mer Rouge–Suez", `${SIM.suez_lost[hs].length} fournisseur(s) concerné(s)`]);
    return out;
  }

  /* ---------------------------------------------------------------- paramétrage */
  function drawParams() {
    const box = $("#sm-params", el), opts = ruleOptions();
    if (!opts.some(o => o[0] === S.rule)) S.rule = opts[0][0];
    const p = S.hs ? PR[S.hs] : null;
    box.innerHTML = `<div class="step"><b>01</b><h3>Paramétrer</h3></div>
      <div class="field"><span>Portée</span><div class="seg" id="sm-scope"><button type="button" data-s="product">Un produit</button><button type="button" data-s="portfolio">Portefeuille prioritaire</button></div></div>
      ${S.scope === "product" ? `<div class="field"><span>Produit (parmi les ${K.prio_n} produits prioritaires)</span><div id="sm-search"></div>
        <div style="margin-top:6px;font-size:13px"><span class="mono muted">SH ${p.hs}</span> ${esc(p.d)}<div class="small muted">${F.money(p.v)} importés · rang de criticité ${p.rk}</div></div></div>` : ""}
      <div class="field"><span>Perturbation</span><div class="opt" id="sm-rule">${(S.scope === "portfolio" ? opts.slice(0, 2) : opts).map(o => `<label class="${o[0] === S.rule ? "on" : ""}"><input type="radio" name="rule" value="${o[0]}" ${o[0] === S.rule ? "checked" : ""}><span>${esc(o[1])}${o[2] ? `<small>${esc(o[2])}</small>` : ""}</span></label>`).join("")}</div>
        ${S.scope === "portfolio" ? `<select class="sel" id="sm-country" style="margin-top:6px"><option value="">Rupture d'un pays fournisseur…</option>${SIM.countries.map(c => `<option value="c:${c}" ${S.rule === "c:" + c ? "selected" : ""}>${esc(name(c))}</option>`).join("")}</select>` : ""}</div>
      <div class="field"><span>Part des livraisons perdue (d) ${tag("hyp")}</span><div class="chips" id="sm-d">${DS.map(d => `<button type="button" data-d="${d}" class="${d === S.d ? "on" : ""}">${F.pct(100 * d, 0)}</button>`).join("")}</div></div>
      <div class="field"><span>Capacité mobilisable des substituts (α) ${tag("hyp")}</span><div class="chips" id="sm-a">${AS.map(a => `<button type="button" data-a="${a}" class="${a === S.a ? "on" : ""}">${F.pct(100 * a, 0)}</button>`).join("")}</div>
        <p class="note">Part des exportations observées d'un pays vers ses autres marchés qu'il pourrait réorienter vers le Maroc. Référence du projet : 10 %.</p></div>
      <details class="more"><summary>Hypothèses du modèle</summary><dl class="kv" style="grid-template-columns:auto 1fr">${D.assum.map(a => `<dt class="mono">${a[0]}</dt><dd style="text-align:left">${esc(a[1])}${a[2] && a[2] !== "—" ? ` <span class="muted">(${esc(a[2].length > 60 ? a[2].slice(0, 58) + "…" : a[2])})</span>` : ""}</dd>`).join("")}</dl></details>
      <p class="note">Scénario hypothétique, pas une prévision. Les capacités de substitution ne tiennent pas compte de la concurrence d'autres importateurs ni des contraintes de qualité ou de délais.</p>`;
    $$("#sm-scope button", box).forEach(b => { b.classList.toggle("on", b.dataset.s === S.scope); b.onclick = () => update({ scope: b.dataset.s, rule: "dominant" }); });
    if (S.scope === "product") searchBox($("#sm-search", box), { placeholder: "Changer de produit (code ou nom)", small: true, filter: x => x.t === "p" && PR[x.hs], onPick: x => update({ hs: x.hs, rule: "dominant" }) });
    $$("#sm-rule input", box).forEach(i => i.onchange = () => update({ rule: i.value, d: i.value === "suez" && S.rule !== "suez" ? "0.5" : S.d }));
    if ($("#sm-country", box)) $("#sm-country", box).onchange = e => e.target.value && update({ rule: e.target.value });
    $$("#sm-d button", box).forEach(b => b.onclick = () => update({ d: b.dataset.d }));
    $$("#sm-a button", box).forEach(b => b.onclick = () => update({ a: +b.dataset.a }));
  }

  /* ---------------------------------------------------------------- évaluation */
  function result() {
    const G = g();
    if (S.scope === "portfolio") return { lost: G.lost, sub: G.sub, gap: G.gap, G };
    const r = G.p[S.hs]; if (!r) return null;
    return { lost: r[0], sub: r[1], gap: r[0] - r[1], used: r[2], G };
  }
  function drawEval() {
    const box = $("#sm-eval", el), R = result();
    const ref = S.scope === "portfolio" ? refScenario() : null;
    if (!R) { box.innerHTML = `<div><div class="step"><b>02</b><h3>Évaluer</h3></div><div class="empty">Ce produit n'est pas touché par la perturbation choisie.</div></div><div></div>`; return; }
    const cov = R.lost ? 100 * R.sub / R.lost : 0;
    box.innerHTML = `<div><div class="step" style="justify-content:space-between"><span style="display:flex;gap:10px;align-items:baseline"><b>02</b><h3>Évaluer</h3></span>${tag("hyp")}</div>
        <div class="small muted" style="margin-top:4px">${esc(ruleLabel(S.rule, S.hs))} · d = ${F.pct(100 * S.d, 0)} · α = ${F.pct(100 * S.a, 0)}${S.scope === "product" ? ` · SH ${S.hs}` : ""}</div>
        <div class="figs"><div><span>Approvisionnement touché</span><b style="color:#B33545">${F.money(R.lost)}</b><em>${S.scope === "portfolio" ? `${R.G.n} produits` : F.pct(100 * R.lost / PR[S.hs].v) + " des importations du produit"}</em></div>
          <div><span>Substitution potentielle</span><b style="color:#127B67">${F.money(R.sub)}</b><em>couverture ${F.pct(cov)}</em></div>
          <div><span>Déficit résiduel</span><b>${F.money(R.gap)}</b><em>${S.scope === "portfolio" ? `${R.G.nsub} substituts mobilisés` : `${R.used} substitut${R.used > 1 ? "s" : ""} mobilisé${R.used > 1 ? "s" : ""}`}</em></div></div>
        <div id="sm-wf"></div></div>
      <div><div class="small" style="font-weight:500">Sensibilité à la capacité mobilisable α</div><div class="note">Part de la perte couverte selon α, à perturbation constante.</div><div id="sm-sens" style="margin-top:6px"></div>
        ${S.scope === "portfolio" ? dl([["Concentration pondérée (HHI) avant → après", `${F.n(R.G.hhi0)} → ${F.n(R.G.hhi1)}`], ["Distance CEPII moyenne perdue → substituts", `${F.km(R.G.km0)} → ${F.km(R.G.km1)}`]]) : ""}
        ${ref ? `<p class="note" style="margin-top:8px">Ces paramètres reproduisent le scénario ${ref.id.split("_")[0]} du notebook 11 (${F.money(ref.lost)} touchés, couverture ${F.pct(ref.cov)}).</p>` : ""}</div>`;
    C.waterfall($("#sm-wf", box), R.lost, R.sub, { h: 140 });
    const pts = AS.map(a => { const G = SIM.grid[`${S.rule}|${S.d}|${a}`]; if (S.scope === "portfolio") return [a, G.cov]; const r = G.p[S.hs]; return [a, r && r[0] ? 100 * r[1] / r[0] : 0]; });
    C.line($("#sm-sens", box), pts, { h: 120, hl: S.a, xfmt: a => F.pct(100 * a, 0), yfmt: v => F.pct(v, 0), label: "Couverture selon α" });
  }
  function refScenario() {
    const map = { "dominant|1.0|0.1": "S5_systemic_dominant", "suez|0.5|0.1": "S4_red_sea", "c:ESP|1.0|0.1": "S1_spain", "c:CHN|1.0|0.1": "S2_china", "c:USA|1.0|0.1": "S3_usa" };
    const id = map[key()]; return id ? D.scen.find(s => s.id === id) : null;
  }

  /* ---------------------------------------------------------------- alternatives */
  function touched() {
    /* fournisseurs perdus : [clé, valeur perdue] */
    if (S.scope === "portfolio") return g().ls;
    const r = g().p[S.hs]; if (!r) return [];
    const d = +S.d;
    if (S.rule === "dominant") return [[PR[S.hs].dk, r[0]]];
    if (S.rule === "suez") return (SIM.suez_lost[S.hs] || []).map(([k, v]) => [k, v * d]);
    return [[S.rule.slice(2), r[0]]];
  }
  function drawCompare() {
    const box = $("#sm-list", el), R = result(), lost = touched(), lostK = new Set(lost.map(x => x[0]));
    const head = `<div class="step" style="justify-content:space-between;margin-bottom:8px"><span style="display:flex;gap:10px;align-items:baseline"><b>03</b><h3>Comparer les alternatives</h3></span></div>`;
    const caveat = `<p class="note" style="margin-top:10px">Les exportations observées vers d'autres marchés (BACI 2024) indiquent une présence sur le marché mondial, pas une capacité supplémentaire garantie. Distance CEPII : distance entre populations, pas une distance de navigation.</p>`;
    let rows = [], mapCands = [];
    if (!R) { box.innerHTML = head + `<div class="empty">Aucune perte à compenser pour ce produit avec cette perturbation.</div>`; drawMap([], []); return; }
    if (S.scope === "portfolio") {
      rows = g().sb.map(([k, v, n]) => ({ k, v, n, P: P[k] || {}, m: D.macro[k] || {} }));
      box.innerHTML = head + `<p class="small muted" style="margin-bottom:8px">Pays mobilisés par le modèle pour compenser la perte, classés par apport simulé. ${tag("calc")}</p>
        <table class="tbl"><thead><tr><th>Pays</th><th class="n">Apport simulé</th><th class="n hide-xs">Produits</th><th class="n hide-s">Distance CEPII</th><th class="n hide-s">LPI</th><th class="n hide-s">Stabilité</th></tr></thead>
        <tbody>${rows.map(r => `<tr class="clk" data-k="${r.k}"><td>${esc(name(r.k))}</td><td class="n">${F.money(r.v)}</td><td class="n hide-xs">${r.n}</td><td class="n hide-s">${F.km(r.P.km)}</td><td class="n hide-s">${nd(r.m.lpi, 2)}</td><td class="n hide-s">${nd(r.m.pv, 2)}</td></tr>`).join("")}</tbody></table>
        <div class="small" style="font-weight:500;margin-top:16px">Fournisseurs touchés</div><div id="sm-lost" style="margin-top:8px"></div>` + caveat;
      C.hbars($("#sm-lost", box), lost.slice(0, 8).map(([k, v]) => ({ l: name(k), v, col: "#B33545" })));
      $$("tr.clk", box).forEach(t => t.onclick = () => go("explorer", { partner: t.dataset.k }));
      drawMap(lost, rows.map(r => [r.k, r.v]));
      return;
    }
    const alloc = ((SIM.alloc[`${S.rule}|${S.d}|0.1`] || {})[S.hs] || []), A = {}; alloc.forEach(([k, v]) => A[k] = v);
    const cands = (D.alts[S.hs] || []).filter(a => !lostK.has(a.k));
    const lostKm = (P[lost[0] && lost[0][0]] || {}).km;
    rows = cands.map(a => ({ ...a, al: A[a.k] }));
    alloc.forEach(([k, v]) => { if (!rows.some(r => r.k === k)) rows.push({ k, n: name(k), al: v, tx: null, km: (P[k] || {}).km, lpi: (D.macro[k] || {}).lpi, pv: (D.macro[k] || {}).pv, typ: (P[k] || {}).imp ? "existing_secondary" : "new_candidate", extra: true }); });
    const at10 = S.a === 0.1;
    box.innerHTML = head + `<p class="small muted" style="margin-bottom:8px">Candidats classés par le notebook 08 (score équilibré : échelle, distance, stabilité, logistique), fournisseur touché exclu.</p>
      <table class="tbl"><thead><tr><th>Pays</th><th class="n" title="Exportations 2024 du pays vers ses autres marchés, pour ce produit">Export. observées</th><th class="n hide-xs">Distance</th><th class="n hide-s">LPI</th><th class="n hide-s" title="Stabilité politique (WGI, −2,5 à +2,5)">Stab.</th><th class="n">Apport simulé${at10 ? "" : "*"}</th></tr></thead>
      <tbody>${rows.map(r => `<tr class="clk" data-k="${r.k}"><td style="white-space:nowrap">${r.rk ? `<span class="muted mono">${r.rk}</span> ` : ""}${esc(name(r.k))}<small style="display:block;color:#71717A;font-size:11.5px">${r.typ === "new_candidate" ? "nouveau" : "fournisseur actuel"}</small></td>
        <td class="n">${r.tx != null ? F.money(r.tx) : `<span class="muted" title="Hors liste courte du notebook 08">—</span>`}</td><td class="n hide-xs">${F.km(r.km)}</td><td class="n hide-s">${nd(r.lpi, 2)}</td><td class="n hide-s">${nd(r.pv, 2)}</td><td class="n">${r.al ? F.money(r.al) : "—"}</td></tr>`).join("")}</tbody></table>
      ${at10 ? "" : `<p class="note" style="margin-top:6px">* L'apport par pays est conservé pour α = 10 % (référence) ; les totaux de l'étape 02 suivent la valeur de α choisie.</p>`}
      ${rows.length ? prosCons(rows[0], lostKm, R) : `<div class="warn" style="margin-top:10px">Aucun candidat classé avec un score complet pour ce produit.</div>`}` + caveat;
    $$("tr.clk", box).forEach(t => t.onclick = () => go("explorer", { hs: S.hs, partner: t.dataset.k, mode: "table" }));
    drawMap(lost, rows.filter(r => !r.extra || r.al).map(r => [r.k, r.al || 0, r.rk]));
  }
  const nd = (v, d) => v != null ? F.n(v, d) : `<span class="muted" title="Donnée non disponible">n.d.</span>`;
  function prosCons(c, lostKm, R) {
    const pros = [], cons = [], m = D.macro[c.k] || {};
    if (c.typ !== "new_candidate") pros.push("Déjà fournisseur du Maroc en 2024"); else cons.push("Aucune livraison au Maroc en 2024 : relation à construire");
    if (lostKm && c.km && c.km < lostKm) pros.push(`Plus proche que le fournisseur touché (${F.km(c.km)} contre ${F.km(lostKm)})`); else if (lostKm && c.km) cons.push(`Plus éloigné que le fournisseur touché (${F.km(c.km)})`);
    if (c.lpi != null) (c.lpi >= 3.5 ? pros : c.lpi < 3 ? cons : []).push(`Performance logistique ${c.lpi >= 3.5 ? "élevée" : "faible"} (LPI ${F.n(c.lpi, 2)})`);
    if (c.pv != null) (c.pv >= 0.5 ? pros : c.pv < 0 ? cons : []).push(`Stabilité politique ${c.pv >= 0.5 ? "favorable" : "défavorable"} (${F.n(c.pv, 2)})`);
    if (c.tx != null && R.lost) (c.tx >= R.lost ? pros : cons).push(`Exportations observées ${c.tx >= R.lost ? "supérieures" : "inférieures"} à la perte simulée (${F.money(c.tx)})`);
    if (c.st === false) cons.push("Classement sensible aux pondérations (rang non stable)");
    return `<div class="pc"><div><h5>Atouts de ${esc(name(c.k))} ${tag("calc")}</h5><ul>${(pros.length ? pros : ["—"]).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><h5>Contraintes</h5><ul>${(cons.length ? cons : ["—"]).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>`;
  }

  function drawMap(lost, cands) {
    const fill = {}, lmax = Math.max(1, ...lost.map(x => x[1])), cmax = Math.max(1, ...cands.map(x => x[1]));
    const lr = RAMP.red, gr = RAMP.green;
    lost.forEach(([k, v]) => fill[k] = lr[Math.min(5, 2 + Math.round(3 * Math.sqrt(v / lmax)))]);
    cands.forEach(([k, v]) => { if (!fill[k]) fill[k] = v ? gr[Math.min(5, 2 + Math.round(3 * Math.sqrt(v / cmax)))] : gr[1]; });
    const pts = cands.filter(c => CEN(c[0])).map(([k, v, rk]) => ({ p: CEN(k), r: v ? 4 + 8 * Math.sqrt(v / cmax) : 4, col: "#127B67", k,
      tip: `<b>${esc(name(k))}</b>${dl([rk ? ["Rang (notebook 08)", rk] : null, ["Apport simulé", v ? F.money(v) : "aucun à α = 10 %"]])}<p>Candidat de substitution (hypothèse).</p>` }));
    const lpts = lost.filter(x => CEN(x[0])).slice(0, 10).map(([k, v]) => ({ p: CEN(k), r: 3 + 7 * Math.sqrt(v / lmax), col: "#B33545", k, tip: `<b>${esc(name(k))}</b>Livraisons perdues : ${F.money(v)}<p>Fournisseur touché par la perturbation (hypothèse).</p>` }));
    const sz = S.rule === "suez";
    gm.set({
      fill, missing: [""], points: lpts.concat(pts), zones: sz ? ZONES().map(z => ({ box: z.box, col: "#B33545", hl: true, n: z.n })) : [],
      labels: lost.slice(0, 5).map(([k]) => ({ n: name(k), c: CEN(k), cls: "red" })).concat(cands.slice(0, 6).map(([k]) => ({ n: name(k), c: CEN(k), cls: "green" }))),
      frame: ["MAR"].concat(lost.slice(0, 6).map(x => x[0]), cands.slice(0, 8).map(x => x[0])), maxZoom: 4,
      tip: (k, n) => fill[k] ? null : `<b>${esc(n)}</b>Non concerné par ce scénario`,
      ptClick: k => go("explorer", { partner: k }),
      legend: `<h6>Scénario hypothétique</h6>` + Legend.dot("#B33545", "Fournisseur touché (taille : valeur perdue)") + Legend.dot("#127B67", "Substitut candidat (taille : apport simulé)") + (sz ? Legend.sw("rgba(179,53,69,.15)", "Zones Suez et Bab el-Mandeb (requête Sedona)") : "") + Legend.sw("#E3E5EA", "Non concerné"),
      note: "Aucun itinéraire maritime n'est représenté",
    }, true);
  }

  function update(o) {
    Object.assign(S, o);
    setParams({ hs: S.scope === "product" ? S.hs : null, scope: S.scope === "portfolio" ? "portfolio" : null, rule: S.rule, d: S.d, a: S.a });
    drawParams(); drawEval(); drawCompare();
  }

  function show(params) {
    const go2 = () => {
      SIM = window.SIM;
      const hs = params.hs && PR[params.hs] ? params.hs : (S.hs || D.prio[0].hs);
      const scope = params.scope === "portfolio" ? "portfolio" : (params.hs ? "product" : S.scope);
      const rule = params.rule || "dominant";
      const d = DS.includes(params.d) ? params.d : (rule === "suez" ? "0.5" : "1.0");
      const a = AS.includes(+params.a) ? +params.a : 0.1;
      update({ hs, scope, rule: SIM.grid[`${rule}|${d}|${a}`] ? rule : "dominant", d, a });
      if (params.step === "3") setTimeout(() => $("#sm-list", el).scrollIntoView({ block: "nearest" }), 50);
    };
    if (window.SIM) return go2();
    load("assets/data/sim.js").then(go2).catch(() => { $("#sm-params", el).innerHTML = `<div class="err">La grille de simulations (assets/data/sim.js) n'a pas pu être chargée. Exécutez App/build/build_simulations.py.</div>`; });
  }
  register("simuler", { mount, show, title: "Simuler" });
})();
