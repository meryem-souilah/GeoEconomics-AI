/* Analyse spatiale : six analyses adossées aux résultats Apache Sedona du notebook 09 (aucune requête simulée côté navigateur).
   Le navigateur se limite à afficher, filtrer et agréger des résultats déjà calculés par Sedona. */
(function () {
  "use strict";
  const { D, GEO, $, $$, esc, F, P, name, tag, dl, scale, Legend, AtlasMap, C, go, setParams, register, RAMP, CEN, PORT_METH, regName } = window.GE;
  const SP = D.spatial, PT = GEO.ports, REF = SP.ref.p;
  const T = Object.fromEntries(SP.timings), OPS = Object.fromEntries(SP.operators);
  const S = { a: "join", zone: "gibraltar", r: 1000, cp: 0, sup: "cur", sel: null };
  let el, gm;
  const pt = i => [PT[i][0], PT[i][1]];
  const sizeFr = s => ({ Large: "grand", Medium: "moyen", Small: "petit", "Very Small": "très petit" }[s] || "non renseignée");
  const secs = k => T[k] != null ? `${F.n(T[k], T[k] < 10 ? 2 : 1)} s` : "—";

  const AN = [
    { id: "join", n: "Ports du monde et territoires", op: "Spatial Join", q: "À quel territoire appartient chacun des 3 806 ports du World Port Index ?" },
    { id: "terr", n: "Ports par territoire", op: "Agrégation", q: "Quels territoires concentrent les infrastructures portuaires ?" },
    { id: "zones", n: "Détroits stratégiques", op: "Range Query", q: "Quels ports se trouvent dans les passages maritimes stratégiques ?" },
    { id: "radius", n: "Ports autour de Tanger Med", op: "Distance Query", q: "Quels ports étrangers se trouvent à moins d'une distance donnée de Tanger Med ?" },
    { id: "knn", n: "Ports voisins des ports marocains", op: "KNN", q: "Quels sont les cinq ports étrangers les plus proches de chaque port marocain ?" },
    { id: "sup", n: "Géographie des fournisseurs", op: "Agrégation spatiale", q: "Les fournisseurs du Maroc et les alternatives sont-ils proches de sa façade maritime ?" },
  ];

  function mount(root) {
    el = root;
    el.innerHTML = `<div class="app"><div class="spa">
      <aside class="alist" id="sp-list">
        <div style="padding:14px 18px 10px;border-bottom:1px solid var(--rule)"><div class="kicker">Analyse spatiale · Apache Sedona 1.9.1</div><p class="small muted" style="margin-top:4px">Chaque analyse affiche le résultat d'une requête exécutée dans le notebook 09, l'opération Sedona utilisée et son temps d'exécution.</p></div>
        ${AN.map(a => `<button type="button" class="an" data-a="${a.id}"><b>${esc(a.n)}</b><span class="op">${esc(a.op)}</span><small>${esc(a.q)}</small></button><div class="adetail" id="sp-d-${a.id}" hidden></div>`).join("")}
      </aside>
      <div class="spmap"><div id="sp-map"></div></div></div></div>`;
    $$(".an", el).forEach(b => b.onclick = () => set({ a: b.dataset.a, sel: null }));
    gm = new AtlasMap($("#sp-map", el));
  }
  function set(o, reframe = true) {
    const changed = o.a && o.a !== S.a; Object.assign(S, o);
    setParams({ a: S.a, zone: S.a === "zones" ? S.zone : null, r: S.a === "radius" ? S.r : null, port: S.a === "knn" ? S.cp : null });
    $$(".an", el).forEach(b => { b.classList.toggle("on", b.dataset.a === S.a); });
    AN.forEach(a => { $("#sp-d-" + a.id, el).hidden = a.id !== S.a; });
    ({ join, terr, zones, radius, knn, sup })[S.a](reframe);
    if (changed) $(".an.on", el).scrollIntoView({ block: "nearest" });
  }
  const detail = (html) => { $("#sp-d-" + S.a, el).innerHTML = html; return $("#sp-d-" + S.a, el); };
  const sedona = (code, plan, time, extra = "") => `<div class="sedona"><div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:12px">Opération Sedona ${tag("calc")}</b><span class="mono muted">${time}</span></div><code>${esc(code)}</code>${plan ? `<div class="ops">${plan.split(";").filter(Boolean).map(o => `<span>${esc(o)}</span>`).join("")}</div>` : ""}${extra}</div>`;
  const interp = t => `<div><div class="small" style="font-weight:500;margin-bottom:4px">Lecture économique</div><p class="interp" style="font-size:13px;padding-left:10px;border-left:2px solid var(--rule2)">${t}</p></div>`;

  /* ---------------------------------------------------------------- 1. jointure spatiale */
  function join(reframe) {
    const q = Object.fromEntries(SP.jq.map(r => [r[0], r]));
    detail(`<h3>${AN[0].q}</h3>
      <div class="ctx" style="padding:0;border:0;gap:12px;background:none"><div class="big"><div><span>Ports attribués par inclusion</span><b>${F.n(q.matched_st_contains[1])}</b><em>${F.pct(q.matched_st_contains[2])}</em></div><div><span>Rattachés par la règle côtière</span><b>${F.n(q["coastal_assigned_<=10km"][1])}</b><em>${F.pct(q["coastal_assigned_<=10km"][2])} · ≤ 10 km</em></div></div></div>
      ${dl([["Ports non attribués", `${F.n(q.unassigned_after_coastal_rule[1])} (${F.pct(q.unassigned_after_coastal_rule[2])})`], ["Cohérents avec le code pays WPI", F.pct(q.consistent_with_source_code[2])], ["Territoire différent du code WPI", q.different_territory[1]], ["Ports sur une frontière / multi-polygones", `${q.on_boundary_only[1]} / ${q.multiple_polygon_matches[1]}`]])}
      ${sedona("ports p JOIN territories g\n  ON ST_Contains(g.geometry, p.geometry)\n-- ports hors polygone (côte simplifiée) :\nST_DWithin(g.geometry, u.geometry, 0.5°)\n+ ST_DistanceSpheroid(u, ST_ClosestPoint(g, u)) ≤ 10 km", OPS.spatial_join_ports_territories_contains, secs("spatial_join_contains"),
        `<span class="note">Première exécution, cache froid. En régime établi, la jointure avec index diffusé sur les polygones prend ${F.n(benchMed("E1", "broadcast_index_on_polygons"), 2)} s (expérience E1).</span>`)}
      ${interp(`Près de la moitié des ports tombent en mer à cause de la simplification des côtes : sans la règle côtière, l'analyse sous-estimerait fortement les capacités portuaires des partenaires. Ce rattachement alimente le contexte portuaire des fournisseurs et des alternatives.`)}`);
    gm.set({ fill: {}, missing: [""], ports: true, portStyle: "method", frame: [[-150, -50], [170, 70]], noLabels: true, maxZoom: 2,
      layers: [{ id: "ports", label: "Ports (World Port Index)", note: "3 806 sites" }, { id: "fill", label: "Territoires", note: "Natural Earth" }],
      legend: `<h6>Méthode d'attribution (jointure Sedona)</h6>` + Legend.dot("#4840A8", "Inclus dans le polygone (ST_Contains)") + Legend.dot("#9B97D4", "Rattaché au territoire le plus proche (≤ 10 km)") + Legend.dot("#B33545", "Non attribué"),
      tip: (k, n) => `<b>${esc(n)}</b>${SP.terr[k] ? `${SP.terr[k][3]} ports attribués` : "Aucun port attribué"}`, note: "Survolez un port pour son attribution" }, reframe);
  }
  const benchMed = (e, c) => { const r = D.perf.rows.find(x => x.e === e && x.c === c && x.s === 1); return r ? r.med : null; };

  /* ---------------------------------------------------------------- 2. agrégation par territoire */
  function terr(reframe) {
    const vals = Object.entries(SP.terr).filter(([, v]) => v[3] > 0), col = scale(vals.map(([, v]) => v[3]), "blue"), fill = {};
    vals.forEach(([k, v]) => fill[k] = col(v[3]));
    const top = vals.sort((a, b) => b[1][3] - a[1][3]).slice(0, 12);
    const reg = SP.region.slice().sort((a, b) => b[5] - a[5]).slice(0, 6);
    const box = detail(`<h3>${AN[1].q}</h3>
      <div><div class="small" style="font-weight:500;margin-bottom:6px">Ports attribués par territoire (12 premiers)</div><div id="sp-terr"></div></div>
      <div><div class="small" style="font-weight:500;margin-bottom:6px">Par sous-région</div>
      <table class="tbl"><thead><tr><th>Sous-région</th><th class="n">Ports</th><th class="n">Part</th></tr></thead><tbody>${reg.map(r => `<tr><td>${esc(regName(r[1]))}</td><td class="n">${F.n(r[5])}</td><td class="n">${F.pct(r[7])}</td></tr>`).join("")}</tbody></table></div>
      ${dl([["Maroc", `${(SP.terr.MAR || [])[3] ?? "—"} ports, dont ${(SP.terr.MAR || [])[1] ?? "—"} grands ou moyens`]])}
      ${sedona("SELECT assigned_geo_id, COUNT(*) ports,\n  SUM(harbor_size IN ('Large','Medium')) large_medium\nFROM port_territory_assignment GROUP BY 1", "", secs("spatial_aggregation_territories"))}
      ${interp(`La densité portuaire reflète la longueur des côtes autant que la puissance commerciale. Un fournisseur doté de nombreux ports offre davantage d'options logistiques en cas de perturbation d'un terminal.`)}`);
    C.hbars($("#sp-terr", box), top.map(([k, v]) => ({ l: name(k), v: v[3], k })), { fmt: v => F.n(v), onClick: r => go("explorer", { partner: r.k }) });
    gm.set({ fill, missing: [""], frame: [[-150, -50], [170, 70]], maxZoom: 2, labels: top.slice(0, 8).map(x => x[0]),
      tip: (k, n) => SP.terr[k] ? `<b>${esc(n)}</b>${dl([["Ports attribués", SP.terr[k][3]], ["dont grands ou moyens", SP.terr[k][1]], ["Part mondiale", F.pct(SP.terr[k][5], 2)]])}` : `<b>${esc(n)}</b>${k ? "Aucun port attribué" : "Territoire non rattaché"}`,
      legend: Legend.ramp("Ports attribués par territoire", col, v => F.n(v)) + Legend.sw("#E3E5EA", "Aucun port (territoire enclavé ou non côtier)") + Legend.sw(null, "Territoire non rattaché", true) }, reframe);
  }

  /* ---------------------------------------------------------------- 3. requête par zone */
  function zones(reframe) {
    const z = D.zones.find(x => x.id === S.zone), ids = SP.zp[S.zone] || [], zt = SP.zterr[S.zone] || [];
    const byT = {}; ids.forEach(i => { const k = PT[i][3] || "?"; byT[k] = (byT[k] || 0) + 1; });
    const big = ids.filter(i => ["Large", "Medium"].includes(PT[i][5])).length;
    const box = detail(`<h3>${AN[2].q}</h3>
      <label class="field"><span>Zone (fenêtre rectangulaire définie dans le notebook 09)</span><select class="sel" id="sp-zone">${D.zones.map(x => `<option value="${x.id}" ${x.id === S.zone ? "selected" : ""}>${esc(x.n)} · ${x.ports} ports</option>`).join("")}</select></label>
      <div class="ctx" style="padding:0;border:0;gap:12px;background:none"><div class="big"><div><span>Ports dans la zone</span><b>${ids.length}</b><em>dont ${big} grands ou moyens</em></div><div><span>Territoires intersectés</span><b>${zt[0] ?? "—"}</b><em>${zt[1] ?? 0} entièrement inclus</em></div></div></div>
      <p class="small muted">${esc(z.role || "")}</p>
      <div><div class="small" style="font-weight:500;margin-bottom:6px">Ports par territoire</div><div id="sp-zt"></div></div>
      ${sedona(`ports p JOIN zones z\n  ON ST_Contains(z.geometry, p.geometry)\n-- z = ST_PolygonFromEnvelope(${z.box.map(v => F.n(v, 1)).join(", ")})`, OPS.range_join_all_zones, secs("range_join_all_zones"),
        `<span class="note">Contrôle : ${SP.predicates.map(p => `${esc(p[0])} → ${p[1]}`).join(" ; ")} ports (Gibraltar). Les trois prédicats donnent le même résultat.</span>`)}
      ${interp(z.sim ? `Cette zone fait partie du corridor mer Rouge–Suez utilisé dans les simulations : ${F.money(D.scen.find(s => s.id === "S4_red_sea").lost)} d'importations prioritaires dépendent de fournisseurs situés au-delà de ce passage.` : S.zone === "gibraltar" ? `Le détroit de Gibraltar borde directement Tanger Med : la concentration de ports espagnols et marocains dans cette fenêtre illustre l'intégration logistique du Maroc avec son premier fournisseur.` : `Un passage maritime concentré sur peu de ports constitue un point de vulnérabilité pour les flux qui le traversent ; la requête identifie les infrastructures directement exposées.`)}
      <div class="note">Seuls les flux du corridor mer Rouge–Suez sont reliés aux simulations ; les autres zones décrivent l'exposition portuaire sans hypothèse de route.</div>`);
    C.hbars($("#sp-zt", box), Object.entries(byT).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ l: k === "?" ? "Non attribué" : name(k), v })), { fmt: v => v + (v > 1 ? " ports" : " port") });
    $("#sp-zone", box).onchange = e => set({ zone: e.target.value });
    gm.set({ fill: {}, missing: [""], ports: true, portOpacity: 0.25, zones: D.zones.map(x => ({ box: x.box, col: x.id === S.zone ? "#B33545" : "#71717A", hl: x.id === S.zone, n: x.n })),
      points: ids.map(i => ({ p: pt(i), r: ["Large", "Medium"].includes(PT[i][5]) ? 5 : 3.5, col: "#B33545", tip: `<b>${esc(PT[i][2])}</b>${dl([["Territoire", PT[i][3] ? esc(name(PT[i][3])) : "non attribué"], ["Taille", sizeFr(PT[i][5])]])}` })),
      frame: [[z.box[0] - 1, z.box[1] - 1], [z.box[2] + 1, z.box[3] + 1]], maxZoom: 5.5, noLabels: false, marLabel: S.zone === "gibraltar",
      labels: Object.keys(byT).filter(k => k !== "?").slice(0, 6).map(k => ({ n: name(k), c: CEN(k) })),
      layers: [{ id: "ports", label: "Autres ports", note: "World Port Index" }, { id: "zones", label: "Fenêtres des 8 zones" }, { id: "pts", label: "Ports dans la zone" }],
      legend: `<h6>Range Query : ${esc(z.n)}</h6>` + Legend.dot("#B33545", "Port dans la fenêtre") + Legend.dot("#71717A", "Autre port") + Legend.sw("rgba(179,53,69,.15)", "Fenêtre de requête") }, reframe);
  }

  /* ---------------------------------------------------------------- 4. requête de distance */
  function radius(reframe) {
    const r = S.r, rows = SP.rad.filter(x => x[1] <= r), terrs = {}; rows.forEach(x => { const k = PT[x[0]][3] || "?"; terrs[k] = (terrs[k] || 0) + 1; });
    const big = rows.filter(x => ["Large", "Medium"].includes(PT[x[0]][5])).length;
    const chk = SP.radius_full.find(x => x[0] === r);
    const box = detail(`<h3>${AN[3].q}</h3>
      <div class="field"><span>Rayon autour de Tanger Med</span><div class="range"><input type="range" min="100" max="2000" step="50" value="${r}" id="sp-r" aria-label="Rayon en kilomètres"><output id="sp-ro">${F.km(r)}</output></div>
        <div class="chips">${[500, 1000, 2000].map(v => `<button type="button" data-r="${v}" class="${v === r ? "on" : ""}">${F.km(v)}</button>`).join("")}</div></div>
      <div class="ctx" style="padding:0;border:0;gap:12px;background:none"><div class="big"><div><span>Ports étrangers dans le rayon</span><b>${rows.length}</b><em>dont ${big} grands ou moyens</em></div><div><span>Territoires</span><b>${Object.keys(terrs).filter(k => k !== "?").length}</b><em>plus proche : ${rows[0] ? esc(PT[rows[0][0]][2]) + " · " + F.km(rows[0][1]) : "—"}</em></div></div></div>
      ${chk ? `<p class="small" style="color:#127B67">Contrôle : ${chk[1]} ports par ST_DWithin (ellipsoïde), ${chk[2]} par distance exacte. Résultat identique.</p>` : ""}
      <div><div class="small" style="font-weight:500;margin-bottom:6px">Ports par territoire</div><div id="sp-rt"></div></div>
      ${sedona(`ref r JOIN foreign_ports f\n  ON ST_DWithin(r.ref_geom, f.geometry, 2 000 km, true)\nST_DistanceSpheroid(r.ref_geom, f.geometry) / 1000`, OPS.distance_join_dwithin_spheroid, secs("distance_join_max_radius"),
        `<span class="note">Les distances sont calculées par Sedona pour tous les ports à moins de 2 000 km (${SP.rad.length} ports). Le curseur filtre ces distances ; au-delà de 2 000 km, une nouvelle exécution du notebook 09 serait nécessaire. Tanger Med → Casablanca : ${F.n(SP.dist.spheroid, 1)} km (ellipsoïde), ${F.n(SP.dist.sphere, 1)} km (sphère), ${F.n(SP.dist.naive, 1)} km en degrés × 111 km (approximation à éviter).</span>`)}
      ${interp(`Distance à vol d'oiseau sur l'ellipsoïde WGS84, pas une distance de navigation. Elle mesure la proximité potentielle d'options portuaires de repli : les ports espagnols du détroit sont à moins de 50 km, l'Europe atlantique et méditerranéenne entre ${F.km(1000)} et ${F.km(2000)}.`)}`);
    C.hbars($("#sp-rt", box), Object.entries(terrs).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ l: k === "?" ? "Non attribué" : name(k), v })), { fmt: v => v + (v > 1 ? " ports" : " port") });
    const inp = $("#sp-r", box); inp.oninput = () => { $("#sp-ro", box).textContent = F.km(+inp.value); }; inp.onchange = () => set({ r: +inp.value }, true);
    $$(".chips button", box).forEach(b => b.onclick = () => set({ r: +b.dataset.r }));
    const bandCol = d => d <= 500 ? "#2A2470" : d <= 1000 ? "#7C76CC" : "#BDB9E6";
    gm.set({ fill: { MAR: "#CDD1D8" }, missing: [""], ports: true, portOpacity: 0.2, rings: [{ c: REF, km: r, col: "#18181B", w: 1.3 }].concat([500, 1000, 2000].filter(v => v !== r && v < r).map(v => ({ c: REF, km: v, col: "#A1A1AA", w: 0.8 }))),
      points: rows.map(x => ({ p: pt(x[0]), r: 3.6, col: bandCol(x[1]), tip: `<b>${esc(PT[x[0]][2])}</b>${dl([["Distance à Tanger Med", F.km(x[1])], ["Territoire", PT[x[0]][3] ? esc(name(PT[x[0]][3])) : "non attribué"], ["Taille", sizeFr(PT[x[0]][5])]])}<p>ST_DistanceSpheroid (Sedona).</p>` }))
        .concat([{ p: REF, r: 6, col: "#18181B", sc: "#fff", sw: 2, tip: "<b>Tanger Med</b>Port de référence" }]),
      frame: [[REF[0] - r / 85, REF[1] - r / 111], [REF[0] + r / 85, REF[1] + r / 111]], maxZoom: 7, labels: [{ n: "Tanger Med", c: REF, cls: "on" }], marLabel: false,
      layers: [{ id: "ports", label: "Autres ports" }, { id: "rings", label: "Cercles de distance" }, { id: "pts", label: "Ports dans le rayon" }],
      legend: `<h6>Distance Query : ${F.km(r)}</h6>` + Legend.dot("#2A2470", "0–500 km") + (r > 500 ? Legend.dot("#7C76CC", "500–1 000 km") : "") + (r > 1000 ? Legend.dot("#BDB9E6", "1 000–2 000 km") : "") + Legend.line("#18181B", "Rayon (géodésique)", true),
      note: "Distances à vol d'oiseau, pas de navigation" }, reframe);
  }

  /* ---------------------------------------------------------------- 5. KNN */
  function knn(reframe) {
    const c = SP.cases[S.cp], cpos = pt(c.i);
    const box = detail(`<h3>${AN[4].q}</h3>
      <label class="field"><span>Port marocain (${SP.cases.length} ports de référence)</span><select class="sel" id="sp-cp">${SP.cases.map((x, i) => `<option value="${i}" ${i === S.cp ? "selected" : ""}>${esc(x.n === "Tangier-Mediterranean" ? "Tanger Med" : x.n)} · ${sizeFr(x.size)}</option>`).join("")}</select></label>
      <table class="tbl"><thead><tr><th class="n">Rang</th><th>Port</th><th>Territoire</th><th class="n">Distance</th></tr></thead><tbody>${c.nb.map(([i, km, rk]) => `<tr><td class="n">${rk}</td><td>${esc(PT[i][2])}</td><td>${PT[i][3] ? esc(name(PT[i][3])) : "—"}</td><td class="n">${F.km(km)}</td></tr>`).join("")}</tbody></table>
      ${sedona("cases q JOIN foreign_ports f\n  ON ST_KNN(q.case_geom, f.geometry, 5, true)\nST_DistanceSpheroid(q.case_geom, f.geometry) / 1000", OPS.knn_native_all_case_ports, secs("knn_native_reference"),
        `<span class="note">Vérification : le KNN natif et un calcul exhaustif des distances donnent les mêmes 5 voisins pour Tanger Med (${secs("knn_exact_reference")}).</span>`)}
      ${interp(`${c.nb[0] && c.nb[0][1] < 100 ? "Ce port dispose d'alternatives étrangères immédiates de l'autre côté du détroit." : c.nb[0] && c.nb[0][1] > 300 ? "Les ports étrangers les plus proches sont éloignés : un report de trafic vers l'étranger serait coûteux pour ce port." : "Des ports étrangers sont accessibles à distance moyenne."} Le voisinage mesure la redondance portuaire régionale, utile pour évaluer les options en cas d'indisponibilité d'un terminal.`)}`);
    $("#sp-cp", box).onchange = e => set({ cp: +e.target.value });
    gm.set({ fill: { MAR: "#CDD1D8" }, missing: [""], ports: true, portOpacity: 0.25,
      lines: c.nb.map(([i, km, rk]) => ({ a: cpos, b: pt(i), col: "#4840A8", w: 1.4, tip: `<b>${esc(PT[i][2])}</b>Rang ${rk} · ${F.km(km)}` })),
      points: c.nb.map(([i, km, rk]) => ({ p: pt(i), r: 5, col: "#4840A8", tip: `<b>${rk}. ${esc(PT[i][2])}</b>${F.km(km)} · ${PT[i][3] ? esc(name(PT[i][3])) : ""}` }))
        .concat(SP.cases.map((x, i) => ({ p: pt(x.i), r: i === S.cp ? 6.5 : 4, col: i === S.cp ? "#18181B" : "#52525B", sc: "#fff", sw: 1.5, k: String(i), tip: `<b>${esc(x.n === "Tangier-Mediterranean" ? "Tanger Med" : x.n)}</b>Port marocain de référence<p>Cliquez pour afficher ses voisins.</p>` }))),
      ptClick: k => set({ cp: +k }),
      labels: [{ n: c.n === "Tangier-Mediterranean" ? "Tanger Med" : c.n, c: cpos, cls: "on" }].concat(c.nb.slice(0, 5).map(([i]) => ({ n: PT[i][2], c: pt(i), cls: "port" }))), marLabel: false,
      frame: [cpos].concat(c.nb.map(([i]) => pt(i))), maxZoom: 7,
      layers: [{ id: "ports", label: "Autres ports" }, { id: "lines", label: "Liens aux plus proches voisins" }],
      legend: `<h6>KNN (k = 5)</h6>` + Legend.dot("#18181B", "Port marocain sélectionné") + Legend.dot("#52525B", "Autres ports marocains de référence") + Legend.dot("#4840A8", "5 plus proches ports étrangers"), note: "Segments à vol d'oiseau" }, reframe);
  }

  /* ---------------------------------------------------------------- 6. géographie des fournisseurs */
  function sup(reframe) {
    const cur = S.sup === "cur";
    let rows, fill = {}, col;
    if (cur) {
      rows = D.partners.filter(p => p.imp > 0 && p.k !== "MAR").map(p => ({ k: p.k, v: p.imp, c: SP.pctx[p.k] || [] }));
      const near = rows.filter(r => r.c[2] > 0), sumN = near.reduce((s, r) => s + r.v, 0), sumZ = rows.filter(r => r.c[3] > 0).reduce((s, r) => s + r.v, 0), noP = rows.filter(r => !(r.c[0] > 0)).reduce((s, r) => s + r.v, 0);
      col = v => v == null ? null : v <= 500 ? RAMP.blue[5] : v <= 2000 ? RAMP.blue[3] : v <= 5000 ? RAMP.blue[2] : RAMP.blue[0];
      rows.forEach(r => { const c2 = col(r.c[1]); if (c2) fill[r.k] = c2; });
      const top = rows.slice().sort((a, b) => b.v - a.v).slice(0, 10);
      detail(`<h3>${AN[5].q}</h3>
        <div class="seg" id="sp-sup"><button type="button" data-s="cur" class="on">Fournisseurs actuels</button><button type="button" data-s="alt">Alternatives classées</button></div>
        <div class="ctx" style="padding:0;border:0;gap:12px;background:none"><div class="big"><div><span>Importations de pays ayant un port à moins de 2 000 km de Tanger Med</span><b>${F.pct(100 * sumN / D.kpi.imp)}</b><em>${F.money(sumN)}</em></div><div><span>Importations de pays ayant des ports dans une zone de détroit</span><b>${F.pct(100 * sumZ / D.kpi.imp)}</b><em>${F.money(sumZ)}</em></div></div></div>
        <table class="tbl"><thead><tr><th>Fournisseur</th><th class="n">Importations</th><th class="n" title="Distance du port le plus proche à Tanger Med">Port le plus proche</th></tr></thead><tbody>${top.map(r => `<tr class="clk" data-k="${r.k}"><td>${esc(name(r.k))}</td><td class="n">${F.money(r.v)}</td><td class="n">${r.c[1] != null ? F.km(r.c[1]) : `<span class="muted">n.d.</span>`}</td></tr>`).join("")}</tbody></table>
        <p class="note">${F.money(noP)} d'importations proviennent de partenaires sans port attribué (pays enclavés ou entités non géolocalisées) : n.d. dans le tableau.</p>
        ${sedona("partners JOIN port_territory_assignment  -- jointure spatiale\n+ distance query Tanger Med (ST_DWithin 2 000 km)\n+ range query des 8 zones → agrégation par partenaire", "", secs("supplier_spatial_context"))}
        ${interp(`Une large part des importations provient de pays dont les ports sont proches de Tanger Med, ce qui favorise des solutions de repli régionales. À l'inverse, les fournisseurs d'Asie et du Golfe dépendent de passages maritimes contraints.`)}`);
    } else {
      rows = Object.entries(SP.actx).map(([k, c]) => ({ k, v: c[0], c }));
      const gc = v => v == null ? null : v <= 500 ? RAMP.green[5] : v <= 2000 ? RAMP.green[3] : v <= 5000 ? RAMP.green[2] : RAMP.green[0];
      col = gc; rows.forEach(r => { const c2 = gc(r.c[5]); if (c2) fill[r.k] = c2; });
      const top = rows.sort((a, b) => b.v - a.v).slice(0, 10);
      const near = rows.filter(r => r.c[6] > 0).length;
      detail(`<h3>${AN[5].q}</h3>
        <div class="seg" id="sp-sup"><button type="button" data-s="cur">Fournisseurs actuels</button><button type="button" data-s="alt" class="on">Alternatives classées</button></div>
        <div class="ctx" style="padding:0;border:0;gap:12px;background:none"><div class="big"><div><span>Pays candidats</span><b>${rows.length}</b><em>présents dans au moins une liste courte</em></div><div><span>Avec un port à moins de 2 000 km</span><b>${near}</b><em>de Tanger Med</em></div></div></div>
        <table class="tbl"><thead><tr><th>Candidat</th><th class="n">Produits</th><th class="n" title="Distance du port le plus proche à Tanger Med">Port le plus proche</th></tr></thead><tbody>${top.map(r => `<tr class="clk" data-k="${r.k}"><td>${esc(name(r.k))}</td><td class="n">${r.c[0]}</td><td class="n">${r.c[5] != null ? F.km(r.c[5]) : `<span class="muted">n.d.</span>`}</td></tr>`).join("")}</tbody></table>
        ${sedona("candidates JOIN port_territory_assignment\n+ distance query Tanger Med + range query zones\n→ agrégation par candidat", "", secs("supplier_spatial_context"))}
        ${interp(`Les candidats les plus fréquents sont européens et disposent de ports à moins de 2 000 km : la diversification réduit la dépendance aux corridors lointains, sous réserve de capacités réelles à confirmer.`)}`);
    }
    $$("#sp-sup button", el).forEach(b => b.onclick = () => set({ sup: b.dataset.s }));
    $$("#sp-d-sup tr.clk", el).forEach(t => t.onclick = () => go("explorer", { partner: t.dataset.k }));
    const ramp = cur ? RAMP.blue : RAMP.green;
    gm.set({ fill, missing: [""], frame: ["MAR", "CHN", "USA", "BRA", "ZAF", "RUS"], maxZoom: 3, labels: [], zones: D.zones.map(z => ({ box: z.box, col: "#9A6A12", n: z.n })),
      tip: (k, n) => { const r = rows.find(x => x.k === k); if (!r) return `<b>${esc(n)}</b>${cur ? "Pas un fournisseur en 2024" : "Pas un candidat classé"}`;
        const pc = cur ? r.c : [r.c[4], r.c[5], r.c[6]];
        return `<b>${esc(name(k))}</b>${dl([cur ? ["Importations du Maroc", F.money(r.v)] : ["Produits où il est candidat", r.v], ["Ports attribués", pc[0] ?? "n.d."], ["Port le plus proche de Tanger Med", pc[1] != null ? F.km(pc[1]) : "n.d."], ["Ports ≤ 2 000 km", pc[2] ?? "n.d."]])}`; },
      click: k => go("explorer", { partner: k }),
      layers: [{ id: "fill", label: cur ? "Fournisseurs actuels" : "Alternatives" }, { id: "zones", label: "Zones de détroit (8)" }],
      legend: `<h6>Distance du port le plus proche à Tanger Med</h6>` + Legend.sw(ramp[5], "≤ 500 km") + Legend.sw(ramp[3], "500–2 000 km") + Legend.sw(ramp[2], "2 000–5 000 km") + Legend.sw(ramp[0], "> 5 000 km") + Legend.sw("#E3E5EA", "Non concerné ou sans port attribué") + Legend.sw("rgba(154,106,18,.15)", "Zone de détroit"),
      note: "Distances ST_DistanceSpheroid à vol d'oiseau" }, reframe);
  }

  function show(params) {
    const o = { a: AN.some(a => a.id === params.a) ? params.a : S.a };
    if (params.zone && D.zones.some(z => z.id === params.zone)) o.zone = params.zone;
    if (params.r && +params.r >= 100 && +params.r <= 2000) o.r = Math.round(+params.r / 50) * 50;
    if (params.port != null && SP.cases[+params.port]) o.cp = +params.port;
    set(o, true);
  }
  register("spatial", { mount, show, title: "Analyse spatiale" });
})();
