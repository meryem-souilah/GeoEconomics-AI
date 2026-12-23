"""Grille de simulations pour l'espace « Simuler », calculée avec le moteur réel du notebook 11.

Le script exécute en mémoire les cellules de configuration, de données et de simulation de
Crisis_Simulation/11_crisis_simulation.ipynb (cellules 1, 3, 5 et 7), sans modifier le notebook
et sans écrire dans Data_Preprocessing/reports. Deux adaptations seulement :
  - les fonctions d'écriture et d'affichage (save_csv, display) sont neutralisées ;
  - la fonction simulate() conserve aussi la table d'allocation par produit et par candidat.

Contrôle : les cinq scénarios de référence (α = 10 %) doivent reproduire exactement
reports/crisis/crisis_product_results.csv, sinon le script s'arrête.

    docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_simulations.py
Sortie : ../assets/data/sim.js (window.SIM)
"""
import json
import math
import time
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
NB = ROOT / "Crisis_Simulation" / "11_crisis_simulation.ipynb"
OUT = HERE.parent / "assets" / "data" / "sim.js"

cells = json.loads(NB.read_text(encoding="utf-8"))["cells"]
src = {i: "".join(cells[i]["source"]) for i in (1, 3, 5, 7)}
assert "def simulate(" in src[5] and "SCENARIOS={" in src[7], "structure du notebook 11 inattendue"
src[5] = src[5].replace("    return p,s,a,f[f.lost_usd.gt(0)]", "    LAST_ALLOC.append(alloc)\n    return p,s,a,f[f.lost_usd.gt(0)]")
assert "LAST_ALLOC.append" in src[5]

ns = {"__name__": "nb11"}
exec(compile(src[1], "nb11_cell1", "exec"), ns)
ns["save_csv"] = lambda *a, **k: None          # aucune écriture dans les rapports validés
ns["plot_save"] = lambda *a, **k: None
ns["display"] = lambda *a, **k: None
ns["LAST_ALLOC"] = []
for i in (3, 5, 7):
    exec(compile(src[i], f"nb11_cell{i}", "exec"), ns)
simulate, suez, dom_of, flows, pri = ns["simulate"], ns["suez"], ns["dom_of"], ns["flows"], ns["pri"]

# ---------------------------------------------------------------- contrôle de reproduction
ref = pd.read_csv(ROOT / "Data_Preprocessing" / "reports" / "crisis" / "crisis_product_results.csv", dtype={"hs6": str})
ref["hs6"] = ref.hs6.str.zfill(6)
mine = ns["prod"].copy()
m = ref.merge(mine, on=["scenario", "hs6"], suffixes=("_ref", "_new"))
assert len(m) == len(ref), (len(m), len(ref))
for c in ("lost_usd", "substituted_usd", "gap_usd"):
    assert np.allclose(m[c + "_ref"], m[c + "_new"], rtol=1e-9, atol=1e-3), c
print(f"reproduction notebook 11 : {len(m)} lignes produit × scénario identiques")

# ---------------------------------------------------------------- règles de perturbation
top = (flows.groupby("supplier_key").value_usd.sum().sort_values(ascending=False))
COUNTRIES = [k for k in top.index[:16] if isinstance(k, str)][:15]
RULES = {"dominant": lambda d: (lambda h, k, c, r: d if dom_of.get(h) == k else 0.0),
         "suez": lambda d: (lambda h, k, c, r: d if suez(k, c, r) else 0.0)}
for X in COUNTRIES:
    RULES["c:" + X] = (lambda X: lambda d: (lambda h, k, c, r: d if k == X else 0.0))(X)
ALPHAS, DS = ns["ALPHA_GRID"], ns["D_GRID"]

f = lambda x, n=0: None if x is None or (isinstance(x, float) and math.isnan(x)) else (round(float(x), n) if n else int(round(float(x))))
t0 = time.time()
grid, alloc_out = {}, {}
for rule, mk in RULES.items():
    for d in DS:
        for a in ALPHAS:
            ns["LAST_ALLOC"].clear()
            p, s, ag, fl = simulate(f"{rule}|{d}|{a}", mk(d), a)
            hit = p[p.lost_usd.gt(0)]
            key = f"{rule}|{d}|{a}"
            grid[key] = dict(n=int(s["affected_products"]), lost=f(s["lost_usd"]), sub=f(s["substituted_usd"]), gap=f(s["gap_usd"]),
                             cov=f(s["coverage_pct"], 2), nsub=int(s["distinct_substitutes"]), hhi0=f(s["weighted_hhi_before"]), hhi1=f(s["weighted_hhi_after"]),
                             km0=f(s["km_lost"]), km1=f(s["km_substitutes"]),
                             ls=[[k, f(v)] for k, v in fl.groupby("supplier_key").lost_usd.sum().sort_values(ascending=False).head(12).items()],
                             sb=[[r.candidate_entity_key, f(r.allocated_usd), int(r.products)] for r in ag.head(12).itertuples()],
                             p={r.hs6: [f(r.lost_usd), f(r.substituted_usd), int(r.substitutes_used)] for r in hit.itertuples()})
            if rule == "suez" and d == 1 and a == ALPHAS[0]:
                suez_lost = {h: [[r.supplier_key, f(r.lost_usd)] for r in g.sort_values("lost_usd", ascending=False).itertuples()] for h, g in fl.groupby("hs6")}
            if a == 0.10:
                al = ns["LAST_ALLOC"][0]
                alloc_out[key] = {h: [[r.candidate_entity_key, f(r.allocated_usd)] for r in g.sort_values("allocated_usd", ascending=False).head(6).itertuples()]
                                  for h, g in al.groupby("hs6")}
    print(rule, f"{time.time() - t0:.0f} s")

# ---------------------------------------------------------------- produits par pays fournisseur (options produit)
sup_of = {h: g.sort_values("value_usd", ascending=False).supplier_key.tolist() for h, g in flows.groupby("hs6")}
SIM = dict(alphas=ALPHAS, ds=DS, countries=COUNTRIES, ref_alpha=ns["ALPHA"], ref_d_suez=ns["RED_SEA_D"], grid=grid, alloc=alloc_out,
           suppliers={h: v for h, v in sup_of.items()}, suez_lost=suez_lost, checks=dict(reproduced_rows=len(m)))
OUT.write_text("/* Généré par build/build_simulations.py (moteur du notebook 11) */\nwindow.SIM=" +
               json.dumps(SIM, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + ";\n", encoding="utf-8")
print("sim.js", f"{OUT.stat().st_size / 1024:.0f} Ko", len(grid), "simulations", f"{time.time() - t0:.0f} s")
