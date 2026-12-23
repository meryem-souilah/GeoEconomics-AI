/* GeoEconomics AI — graphiques sobres en SVG / HTML : treemap, barres, répartition, cascade, courbe. */
(function () {
  "use strict";
  const { esc, F, Tip } = window.GE;

  /* ---------------------------------------------------------------- treemap carré (Bruls et al.), aire = valeur réelle */
  function squarify(items, x, y, w, h) {
    const out = [], tot = items.reduce((s, d) => s + d.v, 0); if (!tot || w <= 0 || h <= 0) return out;
    const k = (w * h) / tot; let rest = items.map(d => ({ d, a: d.v * k })).filter(r => r.a > 0);
    while (rest.length) {
      const side = Math.min(w, h); let row = [], best = Infinity;
      for (let i = 0; i < rest.length; i++) {
        const r = row.concat(rest[i]), s = r.reduce((t, q) => t + q.a, 0), mx = Math.max(...r.map(q => q.a)), mn = Math.min(...r.map(q => q.a));
        const worst = Math.max(side * side * mx / (s * s), (s * s) / (side * side * mn));
        if (worst > best) break; best = worst; row = r;
      }
      const s = row.reduce((t, q) => t + q.a, 0), thick = s / side; let off = 0;
      row.forEach(q => { const len = q.a / thick; out.push(w >= h ? { d: q.d, x, y: y + off, w: thick, h: len } : { d: q.d, x: x + off, y, w: len, h: thick }); off += len; });
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
      rest = rest.slice(row.length);
    }
    return out;
  }
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
  /* items : [{id, n, v, col, tip, leaf, sub}] */
  function treemap(el, items, o = {}) {
    const W = el.clientWidth, H = el.clientHeight;
    if (!items.length) { el.innerHTML = `<div class="empty">Aucune valeur à représenter pour cette sélection.</div>`; return; }
    const cells = squarify(items.slice().sort((a, b) => b.v - a.v), 0, 0, W, H), tot = items.reduce((s, d) => s + d.v, 0);
    el.innerHTML = cells.map((c, i) => {
      const d = c.d, big = c.w > 70 && c.h > 36, mid = c.w > 40 && c.h > 18, fg = lum(d.col) > 0.62 ? "#18181B" : "#FFFFFF";
      const pct = 100 * d.v / tot;
      return `<div class="cell${d.leaf ? " leaf" : ""}${o.sel === d.id ? " sel" : ""}" data-i="${i}" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;background:${d.col};color:${fg}" ${d.leaf && !o.onLeaf ? "" : `role="button" tabindex="0"`} aria-label="${esc(d.n)}, ${F.money(d.v)}">`
        + (big ? `<b>${esc(d.n)}</b><span>${F.money(d.v)} · ${F.pct(pct)}</span>` : mid ? `<span>${esc(d.short || d.n)}</span>` : "") + `</div>`;
    }).join("");
    el.querySelectorAll(".cell").forEach(c => {
      const d = cells[+c.dataset.i].d;
      c.onmousemove = e => Tip.show(d.tip || `<b>${esc(d.n)}</b>${F.money(d.v)} · ${F.pct(100 * d.v / tot)}`, e);
      c.onmouseleave = () => Tip.hide();
      const act = () => { Tip.hide(); if (d.leaf) { if (o.onLeaf) o.onLeaf(d); } else if (o.onClick) o.onClick(d); };
      c.onclick = act; c.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } };
    });
  }

  /* ---------------------------------------------------------------- barres horizontales */
  function hbars(el, rows, o = {}) {
    const mx = o.max || Math.max(...rows.map(r => r.v), 1);
    el.innerHTML = `<div class="hb">${rows.map((r, i) => `<div class="r${o.onClick ? " clk" : ""}" data-i="${i}"><span class="l" title="${esc(r.l)}">${esc(r.l)}</span><span class="v">${o.fmt ? o.fmt(r.v, r) : F.money(r.v)}</span><span class="b"><i style="width:${Math.max(0.5, 100 * r.v / mx)}%;background:${r.col || "#4840A8"}"></i></span></div>`).join("")}</div>`;
    if (o.onClick) el.querySelectorAll(".r").forEach(x => x.onclick = () => o.onClick(rows[+x.dataset.i]));
  }

  /* ---------------------------------------------------------------- barre de répartition (fournisseurs) */
  function dist(rows, o = {}) {
    const top = o.top || 5, cols = o.cols || ["#B33545", "#4840A8", "#6C66BE", "#9B97D4", "#C2C0E6"], other = "#D6D9DF";
    const head = rows.slice(0, top), rest = rows.slice(top), restV = rest.reduce((s, r) => s + r[1], 0), restP = rest.reduce((s, r) => s + r[2], 0);
    const segs = head.map((r, i) => ({ k: r[0], n: o.name(r[0]), v: r[1], p: r[2], c: i === 0 && o.firstRed === false ? cols[1] : cols[Math.min(i, cols.length - 1)] }));
    if (rest.length) segs.push({ n: `${rest.length} autre${rest.length > 1 ? "s" : ""} fournisseur${rest.length > 1 ? "s" : ""}`, v: restV, p: restP, c: other });
    return `<div class="dist" role="img" aria-label="Répartition par fournisseur">${segs.map(s => `<i style="flex:${Math.max(s.p, 0.4)};background:${s.c}" title="${esc(s.n)} ${F.pct(s.p)}"></i>`).join("")}</div>
      <div class="dist-l">${segs.map(s => `<div><i style="background:${s.c}"></i><span>${esc(s.n)}</span><em>${F.money(s.v)}</em><em>${F.pct(s.p)}</em></div>`).join("")}</div>`;
  }

  /* ---------------------------------------------------------------- cascade perte → substitution → déficit */
  function waterfall(el, lost, sub, o = {}) {
    const gap = Math.max(0, lost - sub), W = el.clientWidth || 520, H = o.h || 150, L = 8, R = 8, T = 18, B = 34;
    const bw = (W - L - R) / 3, y = v => T + (H - T - B) * (1 - v / Math.max(lost, 1)), bar = 0.56 * bw;
    const bars = [
      { n: "Approvisionnement touché", v0: 0, v1: lost, c: "#B33545", t: F.money(lost) },
      { n: "Substitution potentielle", v0: gap, v1: lost, c: "#127B67", t: "− " + F.money(sub) },
      { n: "Déficit résiduel", v0: 0, v1: gap, c: "#7E2230", t: F.money(gap) },
    ];
    el.innerHTML = `<svg class="wf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cascade : ${F.money(lost)} touchés, ${F.money(sub)} substituables, ${F.money(gap)} de déficit">
      <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#CDD1D8"/>
      ${bars.map((b, i) => { const x = L + i * bw + (bw - bar) / 2, y1 = y(b.v1), y0 = y(b.v0), h = Math.max(1, y0 - y1);
        return `<rect x="${x}" y="${y1}" width="${bar}" height="${h}" fill="${b.c}" rx="1"/>`
          + (i < 2 ? `<line x1="${x + bar}" x2="${x + bw}" y1="${i === 0 ? y(gap) : y(gap)}" y2="${y(gap)}" stroke="#71717A" stroke-dasharray="2 2"/>` : "")
          + `<text x="${x + bar / 2}" y="${y1 - 5}" text-anchor="middle" font-size="12" font-weight="500" fill="#18181B">${b.t}</text>`
          + `<text x="${x + bar / 2}" y="${H - 14}" text-anchor="middle" font-size="11.5" fill="#52525B">${b.n}</text>`; }).join("")}
    </svg>`;
  }

  /* ---------------------------------------------------------------- petite courbe (sensibilité) */
  function line(el, pts, o = {}) {
    const W = el.clientWidth || 300, H = o.h || 130, L = 38, R = 12, T = 12, B = 26;
    const xs = pts.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), ymax = o.ymax ?? 100;
    const X = v => L + (W - L - R) * (v - x0) / ((x1 - x0) || 1), Y = v => T + (H - T - B) * (1 - v / ymax);
    const ticks = o.yticks || [0, 50, 100];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "")}">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#E0E3E8"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="10.5" fill="#71717A">${o.yfmt ? o.yfmt(t) : t}</text>`).join("")}
      ${pts.map(p => `<text x="${X(p[0])}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="#71717A">${o.xfmt ? o.xfmt(p[0]) : p[0]}</text>`).join("")}
      <polyline fill="none" stroke="${o.col || "#127B67"}" stroke-width="2" points="${pts.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}"/>
      ${pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${o.hl === p[0] ? 5 : 3.2}" fill="${o.hl === p[0] ? "#18181B" : (o.col || "#127B67")}" stroke="#fff" stroke-width="1.5"><title>${o.xfmt ? o.xfmt(p[0]) : p[0]} : ${o.yfmt ? o.yfmt(p[1]) : p[1]}</title></circle>`).join("")}
    </svg>`;
  }

  /* ---------------------------------------------------------------- barres de durée avec min–max (benchmarks) */
  function bench(el, rows, o = {}) {
    const W = el.clientWidth || 640, rh = 26, L = o.left || 250, R = 70, T = 8, H = T + rows.length * rh + 26;
    const mx = Math.max(...rows.map(r => r.mx || r.med)) * 1.05, X = v => L + (W - L - R) * v / mx;
    const ticks = niceTicks(mx);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "")}">
      ${ticks.map(t => `<line class="gl" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - 22}"/><text class="ax" x="${X(t)}" y="${H - 8}" text-anchor="middle">${F.n(t, t < 10 && t % 1 ? 1 : 0)} s</text>`).join("")}
      ${rows.map((r, i) => { const y = T + i * rh + 5;
        return `<text class="ax" x="${L - 8}" y="${y + 12}" text-anchor="end">${esc(r.l)}</text>
        <rect x="${L}" y="${y + 2}" width="${Math.max(1, X(r.med) - L)}" height="${rh - 12}" fill="${r.col || "#4840A8"}" rx="1"><title>${esc(r.l)} : médiane ${F.n(r.med, 3)} s (min ${F.n(r.mn, 3)}, max ${F.n(r.mx, 3)})</title></rect>
        ${r.mn != null ? `<line x1="${X(r.mn)}" x2="${X(r.mx)}" y1="${y + rh / 2 - 1}" y2="${y + rh / 2 - 1}" stroke="#18181B" stroke-width="1"/><line x1="${X(r.mn)}" x2="${X(r.mn)}" y1="${y + 5}" y2="${y + rh - 9}" stroke="#18181B"/><line x1="${X(r.mx)}" x2="${X(r.mx)}" y1="${y + 5}" y2="${y + rh - 9}" stroke="#18181B"/>` : ""}
        <text class="ax" x="${Math.max(X(r.mx || r.med), X(r.med)) + 6}" y="${y + 12}" fill="#18181B">${F.n(r.med, r.med < 10 ? 2 : 1)} s</text>`; }).join("")}
    </svg>`;
  }
  function niceTicks(mx) {
    const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100].find(s => mx / s <= 6) || 200; const out = [];
    for (let t = 0; t <= mx + 1e-9; t += step) out.push(+t.toFixed(3)); return out;
  }

  /* CR1 : bleu = diversifié, rouge = concentré (vulnérabilité) */
  const CR1 = [[25, "#9B97D4"], [50, "#C4C3D6"], [75, "#D7838F"], [90, "#C25564"], [101, "#8E2737"]];
  const cr1Col = v => v == null ? "#C8CBD2" : CR1.find(([t]) => v < t)[1];
  const cr1Legend = () => `<div class="dist-l" style="flex-direction:row;flex-wrap:wrap;gap:4px 12px;margin:0">${[["< 25 %", CR1[0][1]], ["25–50 %", CR1[1][1]], ["50–75 %", CR1[2][1]], ["75–90 %", CR1[3][1]], ["≥ 90 %", CR1[4][1]]].map(([l, c]) => `<span style="display:inline-flex;gap:5px;align-items:center;font-size:12px;color:#52525B"><i style="width:10px;height:10px;background:${c};display:inline-block"></i>${l}</span>`).join("")}</div>`;

  window.GE.C = { treemap, hbars, dist, waterfall, line, bench, cr1Col, cr1Legend, CR1 };
})();
