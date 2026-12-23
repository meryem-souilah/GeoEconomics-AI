"""Construit les données de l'application GeoEconomics AI à partir des sorties validées du pipeline.

Lecture seule : aucun calcul métier n'est refait ici. Les seules opérations sont des sélections, des jointures
et des regroupements (somme par section du Système harmonisé, premiers produits par partenaire).

    docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_data.py

Sorties : ../assets/data/data.js (window.D) et ../assets/data/geo.js (window.GEO).
"""
import json
import math
from datetime import date
from pathlib import Path

import geopandas as gpd
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT / "Data_Preprocessing"
REP = BASE / "reports"
OUT = HERE.parent / "assets" / "data"
KEYS = {k: str for k in ["dominant_partner_key", "candidate_entity_key", "candidate_country_key", "country_key", "partner_key", "key", "supplier_key",
                         "source_country_key", "partner_entity_key", "best_candidate_key", "assigned_country_key", "hs2"]}


def rd(rel, **kw):
    df = pd.read_csv(REP / rel, dtype=KEYS, **kw)
    if "hs6" in df:
        df["hs6"] = df.hs6.astype(str).str.zfill(6)
    return df


def f(x, d=2):
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return x
    return None if math.isnan(x) else (round(x, d) if d else int(round(x)))


def b(x):
    return str(x).strip().lower() == "true"


names = pd.read_csv(HERE / "country_names_fr.csv", dtype=str)
FR = dict(zip(names.key, names.name_fr))
FR.update({"BHR": "Bahreïn"})


def fr(k, fb=None):
    return FR.get(k, fb if isinstance(fb, str) else k)


def short(s, n=90):
    s = str(s)
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


# ------------------------------------------------------------------------------------------- nomenclature
SECTIONS = [(1, 5, "Animaux et produits animaux"), (6, 14, "Produits végétaux"), (15, 15, "Graisses et huiles"), (16, 24, "Produits alimentaires et boissons"),
            (25, 27, "Produits minéraux et énergie"), (28, 38, "Produits chimiques"), (39, 40, "Plastiques et caoutchouc"), (41, 43, "Cuirs et peaux"),
            (44, 46, "Bois"), (47, 49, "Papier et carton"), (50, 63, "Textiles et habillement"), (64, 67, "Chaussures et coiffures"),
            (68, 70, "Pierre, céramique et verre"), (71, 71, "Métaux précieux"), (72, 83, "Métaux communs"), (84, 85, "Machines et électronique"),
            (86, 89, "Matériel de transport"), (90, 92, "Instruments d'optique et de mesure"), (93, 93, "Armes et munitions"), (94, 96, "Articles divers"),
            (97, 99, "Objets d'art et non classés")]
CH = {1: "Animaux vivants", 2: "Viandes", 3: "Poissons et crustacés", 4: "Produits laitiers, œufs, miel", 5: "Autres produits animaux", 6: "Plantes vivantes",
      7: "Légumes", 8: "Fruits", 9: "Café, thé, épices", 10: "Céréales", 11: "Produits de la minoterie", 12: "Graines oléagineuses", 13: "Gommes et résines",
      14: "Matières à tresser", 15: "Graisses et huiles", 16: "Préparations de viande ou de poisson", 17: "Sucres", 18: "Cacao", 19: "Préparations de céréales",
      20: "Préparations de légumes ou de fruits", 21: "Préparations alimentaires diverses", 22: "Boissons", 23: "Résidus et aliments pour animaux", 24: "Tabacs",
      25: "Sel, soufre, pierres, ciments", 26: "Minerais", 27: "Combustibles minéraux", 28: "Chimie inorganique", 29: "Chimie organique",
      30: "Produits pharmaceutiques", 31: "Engrais", 32: "Tanins, colorants, peintures", 33: "Huiles essentielles, cosmétiques", 34: "Savons, lubrifiants",
      35: "Matières albuminoïdes, colles", 36: "Explosifs", 37: "Produits photographiques", 38: "Produits chimiques divers", 39: "Matières plastiques",
      40: "Caoutchouc", 41: "Peaux et cuirs", 42: "Ouvrages en cuir", 43: "Pelleteries", 44: "Bois", 45: "Liège", 46: "Vannerie", 47: "Pâtes de bois",
      48: "Papiers et cartons", 49: "Produits de l'édition", 50: "Soie", 51: "Laine", 52: "Coton", 53: "Autres fibres végétales", 54: "Filaments synthétiques",
      55: "Fibres synthétiques discontinues", 56: "Ouates, feutres, ficelles", 57: "Tapis", 58: "Tissus spéciaux", 59: "Tissus enduits ou techniques",
      60: "Étoffes de bonneterie", 61: "Vêtements en bonneterie", 62: "Vêtements autres qu'en bonneterie", 63: "Autres articles textiles", 64: "Chaussures",
      65: "Coiffures", 66: "Parapluies", 67: "Plumes, fleurs artificielles", 68: "Ouvrages en pierre", 69: "Produits céramiques", 70: "Verre",
      71: "Perles, métaux précieux", 72: "Fonte, fer et acier", 73: "Ouvrages en fonte, fer ou acier", 74: "Cuivre", 75: "Nickel", 76: "Aluminium",
      78: "Plomb", 79: "Zinc", 80: "Étain", 81: "Autres métaux communs", 82: "Outils et coutellerie", 83: "Ouvrages divers en métaux",
      84: "Machines et appareils mécaniques", 85: "Machines et appareils électriques", 86: "Matériel ferroviaire", 87: "Véhicules automobiles",
      88: "Aéronefs", 89: "Navires", 90: "Instruments d'optique et de mesure", 91: "Horlogerie", 92: "Instruments de musique", 93: "Armes et munitions",
      94: "Meubles", 95: "Jouets et articles de sport", 96: "Ouvrages divers", 97: "Objets d'art", 99: "Non classés"}


def section_of(h):
    h = int(h)
    for i, (a, z, _) in enumerate(SECTIONS):
        if a <= h <= z:
            return i
    return len(SECTIONS) - 1


# ------------------------------------------------------------------------------------------- géographie
w = gpd.read_parquet(BASE / "integrated" / "dimensions" / "dim_geography.parquet").to_crs("EPSG:4326")
w = w[w.continent.ne("Antarctica")].dropna(subset=["geometry"])
CEN = {k: (round(p.x, 3), round(p.y, 3)) for k, p in zip(w.country_key, w.geometry.representative_point()) if isinstance(k, str)}
REGION = {k: s for k, s in zip(w.country_key, w.subregion) if isinstance(k, str)}
ws = w.copy()
ws["geometry"] = ws.geometry.simplify(0.04, preserve_topology=True)


def rnd(c):
    if isinstance(c[0], (list, tuple)):
        return [rnd(x) for x in c]
    return [round(c[0], 2), round(c[1], 2)]


feats = []
for i, (k, nm, g) in enumerate(zip(ws.country_key, ws.country_name, ws.geometry)):
    if g is None or g.is_empty:
        continue
    gj = g.__geo_interface__
    feats.append(dict(type="Feature", id=i + 1, properties=dict(k=k if isinstance(k, str) else "", n=fr(k, nm) if isinstance(k, str) else nm),
                      geometry=dict(type=gj["type"], coordinates=rnd(gj["coordinates"]))))

ports = rd("spatial_queries/spatial_join_port_territory_assignment.csv")
METH = {"spatial_contains": 0}
port_rows = [[round(r.lon, 3), round(r.lat, 3), r.port_name, r.assigned_country_key if isinstance(r.assigned_country_key, str) else "",
              0 if r.assignment_method == "spatial_contains" else (1 if "nearest" in str(r.assignment_method) else 2),
              str(r.harbor_size) if isinstance(r.harbor_size, str) else "", r.port_site_id]
             for r in ports.itertuples()]
PIDX = {r[6]: i for i, r in enumerate(port_rows)}

# ------------------------------------------------------------------------------------------- tables
IMP = rd("dependency/global_dependency_summary.csv").set_index("direction")
EXPL = rd("exploration/global_exploration_summary.csv").iloc[0]
REC = rd("recommendations/global_recommendation_summary.csv").iloc[0]
CRI = rd("crisis/global_crisis_summary.csv").iloc[0]
ALTS = rd("alternatives/global_alternatives_summary.csv").iloc[0]
SQ = rd("spatial_queries/global_spatial_queries_summary.csv").iloc[0]
R = rd("recommendations/product_risk_scores.csv")
R = R[R.priority_rank.notna()].sort_values("risk_rank")
SUP = rd("recommendations/supplier_recommendations.csv").set_index("dominant_partner_key")
TP = rd("exploration/case_trade_partners.csv")
TP = TP[~TP.is_self.astype(str).eq("True")]

wdi = pd.read_parquet(BASE / "harmonized" / "wdi" / "economic_indicators_harmonized.parquet")
wgi = pd.read_parquet(BASE / "harmonized" / "wgi" / "governance_2024_harmonized.parquet")
MAC = {}
for r in wdi.itertuples():
    if isinstance(r.country_key, str) and r.value == r.value:
        MAC.setdefault(r.country_key, {})[r.indicator] = float(r.value)
for r in wgi[wgi.indicator == "pv"].itertuples():
    if isinstance(r.country_key, str) and r.governance_score == r.governance_score:
        MAC.setdefault(r.country_key, {})["pv"] = float(r.governance_score)
macro = {k: dict(gdp=f(v.get("gdp"), 0), gr=f(v.get("gdp_growth"), 2), inf=f(v.get("inflation"), 2), fdi=f(v.get("fdi"), 0), lpi=f(v.get("lpi"), 2),
                 pv=f(v.get("pv"), 2)) for k, v in MAC.items()}

imp_i, exp_i = IMP.loc["import"], IMP.loc["export"]
tot_imp, tot_exp = float(TP.imports_usd.sum()), float(TP.exports_usd.sum())

partners = []
for r in TP.sort_values("imports_usd", ascending=False).itertuples():
    k = r.partner_entity_key
    s = SUP.loc[k] if k in SUP.index else None
    partners.append(dict(k=k, n=fr(k, r.entity_name), c=CEN.get(k), reg=REGION.get(k), imp=f(r.imports_usd, 0), exp=f(r.exports_usd, 0),
                         bal=f(r.trade_balance_usd, 0), sh=f(r.import_share_pct, 3), esh=f(r.export_share_pct, 3), km=f(r.import_distance_cepii_km, 0),
                         ports=None if pd.isna(r.listed_port_sites) else int(r.listed_port_sites),
                         dom=0 if s is None else int(s.priority_products), expo=0 if s is None else f(s.exposure_usd, 0),
                         crit=0 if s is None else int(s.critical_products), cov=None if s is None else f(s.s5_coverage_pct, 2),
                         gap=None if s is None else f(s.s5_gap_usd, 0), risk=None if s is None else f(s.mean_risk_score, 1),
                         scen=None if s is None or not isinstance(s.dedicated_scenario, str) else s.dedicated_scenario))

hs2 = rd("exploration/hs2_trade_summary.csv")
hs2["hs2"] = hs2.hs2.astype(int)
dep2 = rd("dependency/dependency_hs2.csv")
dep2["hs2"] = dep2.hs2.astype(int)
d2i = dep2[dep2.direction == "import"].set_index("hs2")
chapters = []
for r in hs2.itertuples():
    if r.case_imports_usd <= 0 and r.case_exports_usd <= 0:
        continue
    di = d2i.loc[r.hs2] if r.hs2 in d2i.index else None
    chapters.append(dict(h=r.hs2, n=CH.get(r.hs2, f"Chapitre {r.hs2}"), s=section_of(r.hs2), imp=f(r.case_imports_usd, 0), exp=f(r.case_exports_usd, 0),
                         hhi=None if di is None else f(di.hhi, 0), cr1=None if di is None else f(di.cr1_pct, 1),
                         dk=None if di is None else di.dominant_partner_key))

sections = [dict(n=n, imp=sum(c["imp"] for c in chapters if c["s"] == i), exp=sum(c["exp"] for c in chapters if c["s"] == i)) for i, (_, _, n) in enumerate(SECTIONS)]


def prod_table(rel):
    t = rd(rel)
    return [dict(hs=r.hs6, h=int(r.hs2), d=short(r.product_description), v=f(r.total_value_usd, 0), np=int(r.partner_count), hhi=f(r.hhi, 0),
                 cr1=f(r.cr1_pct, 1), dk=r.dominant_partner_key, pr=b(r.priority_screen)) for r in t.itertuples()]


prod_imp = prod_table("dependency/import_dependency_hs6.csv")
prod_exp = prod_table("dependency/export_dependency_hs6.csv")

pps = pd.read_parquet(BASE / "analysis" / "dependency" / "partner_product_shares.parquet")
pps["hs6"] = pps.hs6.astype(str).str.zfill(6)
pp = {}
for (dirn, k), g in pps.groupby(["direction", "partner_entity_key"]):
    top = g.sort_values("value_usd", ascending=False).head(10 if dirn == "import" else 6)
    pp.setdefault(k, {})["i" if dirn == "import" else "e"] = [[r.hs6, short(r.product_description, 70), f(r.value_usd, 0), f(r.share_pct, 1)] for r in top.itertuples()]

pbp = {"i": {}, "e": {}}
for (dirn, h), g in pps.groupby(["direction", "hs6"]):
    top = g.sort_values("value_usd", ascending=False).head(10 if dirn == "import" else 6)
    pbp["i" if dirn == "import" else "e"][h] = [[r.partner_entity_key, f(r.value_usd, 0), f(r.share_pct, 1)] for r in top.itertuples()]

CONTRIB = ["concentration", "hhi", "economic_weight", "crisis_gap", "corridor", "alternative_fragility"]
prio = [dict(hs=r.hs6, h=int(r.hs2), d=short(r.product_description, 120), v=f(r.total_value_usd, 0), dk=r.dominant_partner_key,
             dn=fr(r.dominant_partner_key, r.dominant_partner_name), x=f(r.dominant_exposure_usd, 0), cr1=f(r.cr1_pct, 1), hhi=f(r.hhi, 0),
             cls=r.risk_class, sc=f(r.risk_score, 1), rk=int(r.risk_rank), con={k: f(getattr(r, f"contrib_{k}"), 2) for k in CONTRIB},
             ind={k: f(getattr(r, f"ind_{k}"), 3) for k in CONTRIB}, s5=[f(r.s5_lost_usd, 0), f(r.s5_substituted_usd, 0), f(r.s5_gap_usd, 0), f(r.s5_coverage_pct, 1)],
             s4=f(r.s4_lost_usd, 0), cor=f(100 * r.corridor_import_share, 1), ra=int(r.ranked_alternatives), sa=int(r.stable_alternatives),
             rob=b(r.top50_in_all_weight_sets)) for r in R.itertuples()]

SH = rd("alternatives/alternative_supplier_shortlist.csv")
SH = SH[SH.review_status.eq("complete_ranked")].sort_values(["hs6", "rank_balanced"])
alts = {}
for r in SH.itertuples():
    k = r.candidate_country_key
    alts.setdefault(r.hs6, []).append(dict(k=k, n=fr(k, r.candidate_name), rk=int(r.rank_balanced), sc=f(r.score_balanced, 1),
                                           nm=[f(r.norm_scale, 3), f(r.norm_distance, 3), f(r.norm_stability, 3), f(r.norm_logistics, 3)],
                                           tx=f(r.third_market_exports_usd, 0), cur=f(r.current_case_import_usd, 0), csh=f(r.current_case_share_pct, 2),
                                           km=f(r.cepii_distance_km, 0), lpi=f(r.wdi_lpi, 2), pv=f(r.wgi_pv, 2), ports=None if pd.isna(r.listed_port_sites) else int(r.listed_port_sites),
                                           typ=r.candidate_type, st=b(r.stable_top_k), ratio=f(r.third_export_to_exposure_ratio, 3)))

rec = rd("recommendations/product_recommendations.csv")
reco = {}
for r in rec.itertuples():
    reco.setdefault(r.hs6, []).append([r.action_code, r.action, r.trigger, r.evidence])
acts = [dict(a=r.action_code, n=r.action, p=int(r.products), v=f(r.exposure_usd, 0)) for r in rd("recommendations/action_summary.csv").itertuples()]

# ------------------------------------------------------------------------------------------- scénarios
CSUM = rd("crisis/crisis_scenario_summary.csv").set_index("scenario")
SENS = rd("crisis/crisis_sensitivity.csv")
LOST = rd("crisis/crisis_lost_flows.csv")
SUBS = rd("crisis/crisis_substitute_suppliers.csv")
CPR = rd("crisis/crisis_product_results.csv")
SCL = {"S1_spain": ("Rupture : Espagne", "Partenaire majeur"), "S2_china": ("Rupture : Chine", "Partenaire majeur"),
       "S3_usa": ("Rupture : États-Unis", "Partenaire majeur"), "S4_red_sea": ("Corridor mer Rouge–Suez", "Corridor maritime"),
       "S5_systemic_dominant": ("Choc systémique", "Plusieurs partenaires")}
scen = []
for s, (lab, typ) in SCL.items():
    r = CSUM.loc[s]
    lf = LOST[LOST.scenario.eq(s)].groupby("supplier_key").lost_usd.sum().sort_values(ascending=False)
    sb = SUBS[SUBS.scenario.eq(s)].groupby("candidate_entity_key").agg(v=("allocated_usd", "sum"), p=("products", "sum")).sort_values("v", ascending=False)
    cp = CPR[CPR.scenario.eq(s)]
    st = cp.status.value_counts().to_dict()
    scen.append(dict(id=s, n=lab, t=typ, desc=r.description, alpha=f(r.alpha, 3), affected=int(r.affected_products), lost=f(r.lost_usd, 0),
                     sub=f(r.substituted_usd, 0), gap=f(r.gap_usd, 0), cov=f(r.coverage_pct, 2), lsh=f(r.lost_share_of_priority_imports_pct, 2),
                     covered=int(r.products_covered), partial=int(r.products_partial), none=int(r.products_not_covered), nsub=int(r.distinct_substitutes),
                     hhi0=f(r.weighted_hhi_before, 0), hhi1=f(r.weighted_hhi_after, 0), km0=f(r.km_lost, 0), km1=f(r.km_substitutes, 0),
                     noport=f(r.substituted_from_suppliers_without_port_pct, 1),
                     curve=[[f(a, 3), f(c, 2)] for a, c in zip(SENS[SENS.scenario.eq(s)].sort_values("alpha").alpha, SENS[SENS.scenario.eq(s)].sort_values("alpha").coverage_pct)],
                     lostby=[[k, fr(k), f(v, 0)] for k, v in lf.head(12).items()], subby=[[k, fr(k), f(x.v, 0), int(x.p)] for k, x in sb.head(10).iterrows()],
                     prods=[dict(hs=x.hs6, d=short(x.product_description, 80), dn=fr(None, x.dominant_partner_name), lost=f(x.lost_usd, 0), sub=f(x.substituted_usd, 0),
                                 gap=f(x.gap_usd, 0), cov=f(x.coverage_pct, 1)) for x in cp.sort_values("gap_usd", ascending=False).head(15).itertuples()],
                     status=st))
# résultats de rupture produit par produit (notebook 11, sans recalcul)
cpr, lf = {}, {}
for r in CPR.itertuples():
    if r.lost_usd > 0:
        cpr.setdefault(r.hs6, {})[r.scenario] = [f(r.lost_usd, 0), f(r.substituted_usd, 0), f(r.gap_usd, 0), f(r.coverage_pct, 1), int(r.substitutes_used),
                                                 int(r.usable_candidates), f(r.km_lost, 0), f(r.km_substitutes, 0), r.status]
for r in LOST[LOST.lost_usd > 0].itertuples():
    lf.setdefault(r.hs6, {}).setdefault(r.scenario, []).append([r.supplier_key, f(r.lost_usd, 0), f(r.rate, 2)])
s4d = SENS[SENS.scenario.eq("S4_red_sea_d")]
s4d = [[f(r.alpha, 3), f(r.d, 2), f(r.lost_usd, 0), f(r.coverage_pct, 2)] for r in s4d.itertuples()]
assum = [[r.id, r.assumption, str(r.value)] for r in rd("crisis/crisis_assumptions.csv").itertuples()]

# ------------------------------------------------------------------------------------------- spatial
ZDEF = rd("spatial_queries/strategic_zones_definition.csv")
ZSUM = rd("spatial_queries/range_query_strategic_zones_summary.csv")
zones = [dict(id=z.zone_id, n=z.zone_name, role=z.strategic_role, box=[z.min_lon, z.min_lat, z.max_lon, z.max_lat], ports=int(z.ports), terr=int(z.territories),
              sim=z.zone_id in ("suez", "bab_el_mandeb")) for z in ZDEF.merge(ZSUM[["zone_id", "ports", "territories"]], on="zone_id").itertuples()]
jq = rd("spatial_queries/spatial_join_quality.csv")
rc = rd("spatial_queries/distance_query_radius_counts.csv")
knn = rd("spatial_queries/knn_reference_port.csv")
dfc = rd("spatial_queries/distance_function_comparison.csv").iloc[0]
pc = rd("spatial_queries/range_query_predicate_comparison.csv")
tim = rd("spatial_queries/spatial_step_timings.csv")
ops = rd("spatial_queries/spatial_operator_plans.csv")
agg = rd("spatial_queries/aggregation_ports_by_territory.csv").sort_values("ports_inclusive", ascending=False)
ref = ports[ports.port_name.str.contains("Tangier-Mediterranean", na=False)].iloc[0]
spatial = dict(ports=int(SQ.port_sites), territories=int(SQ.territories), join={r.metric: f(r.value, 0) for r in jq.itertuples()},
               radius=[dict(r=int(x.radius_km), n=int(x.st_dwithin_spheroid), exact=int(x.exact_spheroid), terr=int(x.territories)) for x in rc.itertuples()],
               knn=[dict(rank=int(k.rank), n=k.port_name, c=fr(k.source_country_key, k.source_country_name), km=f(k.distance_km, 2), p=[k.lon, k.lat]) for k in knn.itertuples()],
               ref=dict(n="Tanger Med", p=[f(ref.lon, 4), f(ref.lat, 4)]),
               dist=dict(deg=f(dfc.st_distance_degrees, 4), naive=f(dfc.naive_degrees_x_111km, 1), sphere=f(dfc.sphere_km, 1), spheroid=f(dfc.spheroid_km, 1)),
               predicates=[[x.predicate, int(x.ports)] for x in pc.itertuples()], timings=[[r.step, f(r.seconds, 3)] for r in tim.itertuples()],
               operators=[[r.query, r.operators if isinstance(r.operators, str) else ""] for r in ops.itertuples()],
               byterr=[[r.country_key, fr(r.country_key, r.territory_name), int(r.ports_strict), int(r.coastal_assigned), int(r.ports_inclusive)] for r in agg.head(15).itertuples()])

# compléments pour l'espace « Analyse spatiale » : résultats Sedona du notebook 09, relus tels quels
SQD = REP / "spatial_queries"
rad = rd("spatial_queries/distance_query_ports_within_max_radius.csv").sort_values("distance_km")
bands = rd("spatial_queries/distance_query_band_summary.csv")
dterr = rd("spatial_queries/distance_query_territories.csv")
knn_all = rd("spatial_queries/knn_all_case_ports.csv")
zp = rd("spatial_queries/range_query_strategic_zone_ports.csv")
zt = rd("spatial_queries/range_query_zone_territories_summary.csv").set_index("zone_id")
zpt = rd("spatial_queries/aggregation_strategic_zone_ports_by_territory.csv")
reg = rd("spatial_queries/aggregation_ports_by_region.csv")
pctx = rd("spatial_queries/aggregation_case_partner_spatial_context.csv")
actx = rd("spatial_queries/aggregation_alternative_supplier_spatial_context.csv")
pcov = rd("spatial_queries/aggregation_partner_coverage.csv")
polycmp = rd("spatial_queries/range_query_case_polygon_comparison.csv")
cases = []
for (cid, cn), g in knn_all.groupby(["case_port_id", "case_port"], sort=False):
    cases.append(dict(id=cid, i=PIDX.get(cid), n=cn, size=g.case_harbor_size.iloc[0],
                      nb=[[PIDX.get(r.port_site_id), f(r.distance_km, 2), int(r.rank)] for r in g.sort_values("rank").itertuples()]))
spatial.update(
    rad=[[PIDX.get(r.port_site_id), f(r.distance_km, 1)] for r in rad.itertuples()],
    bands=[[r.distance_band, int(r.ports), int(r.territories), f(r.nearest_km, 1), f(r.farthest_km, 1)] for r in bands.itertuples()],
    dterr=[[r.source_country_key, fr(r.source_country_key, r.source_country_name), int(r._3), int(r._4), int(r._5), int(r.total_within_max), f(r.nearest_port_km, 1)]
           for r in dterr.itertuples()],
    refi=PIDX.get(ref.port_site_id), cases=cases,
    zp={z: [PIDX.get(x) for x in g.port_site_id] for z, g in zp.groupby("zone_id")},
    zterr={z: [int(r.territories_intersecting), int(r.territories_fully_contained), r.intersecting_names] for z, r in zt.iterrows()},
    zpt=[[r.zone_name, r.assigned_territory if isinstance(r.assigned_territory, str) else "Non attribué", int(r.ports)] for r in zpt.itertuples()],
    terr={r.country_key: [int(r.ports_strict), int(r.large_medium_strict), int(r.container_facility_strict), int(r.ports_inclusive), int(r.coastal_assigned),
                          f(r.share_world_ports_pct, 2)] for r in agg.itertuples() if isinstance(r.country_key, str)},
    region=[[r.continent, r.subregion, int(r.territories), int(r.territories_with_ports), int(r.ports_strict), int(r.ports_inclusive), int(r.large_medium),
             f(r.share_world_ports_pct, 2)] for r in reg.itertuples()],
    pctx={r.partner_entity_key: [None if pd.isna(r.assigned_ports) else int(r.assigned_ports), f(r.nearest_port_to_reference_km, 0),
                                 None if pd.isna(r.ports_within_2000km) else int(r.ports_within_2000km),
                                 None if pd.isna(r.strategic_zone_ports) else int(r.strategic_zone_ports), r.strategic_zones if isinstance(r.strategic_zones, str) else ""]
          for r in pctx.itertuples()},
    actx={r.candidate_entity_key: [int(r.shortlisted_products), int(r.rank1_products), f(r.mean_score_balanced, 1), f(r.cepii_distance_km, 0),
                                   None if pd.isna(r.assigned_ports) else int(r.assigned_ports), f(r.nearest_port_to_reference_km, 0),
                                   None if pd.isna(r.ports_within_2000km) else int(r.ports_within_2000km), r.port_context] for r in actx.itertuples()},
    pcov=[[r.metric, f(r.matched, 0), f(r.total, 0), f(r.coverage_pct, 2)] for r in pcov.itertuples()],
    polycmp=[[r.metric, str(r.value)] for r in polycmp.itertuples()],
    jq=[[r.metric, f(r.value, 0), f(r.pct_of_ports, 2)] for r in jq.itertuples()],
    radius_full=[[int(x.radius_km), int(x.st_dwithin_spheroid), int(x.exact_spheroid), int(x.exact_sphere), int(x.territories), int(x.large_or_medium)] for x in rc.itertuples()])

# flux complets Maroc × partenaire × HS6 (partner_product_shares, notebook 07) : chargés à part
FL = {"i": {}, "e": {}}
for (dirn, h), g in pps.groupby(["direction", "hs6"]):
    FL["i" if dirn == "import" else "e"][h] = [[r.partner_entity_key, f(r.value_usd, 0)] for r in g.sort_values("value_usd", ascending=False).itertuples()]
pps["sec"] = pps.hs2.astype(int).map(section_of)
pxs = {}
for (dirn, k, h2), v in pps.groupby(["direction", "partner_entity_key", pps.hs2.astype(int)]).value_usd.sum().items():
    pxs.setdefault("i" if dirn == "import" else "e", {}).setdefault(k, {})[int(h2)] = f(v, 0)

# ------------------------------------------------------------------------------------------- méthode et performance
CHECK_FILES = {"03": ("Nettoyage", "cleaning/global_cleaning_checks.csv"), "04": ("Harmonisation", "harmonization/global_harmonization_checks.csv"),
               "05": ("Intégration", "integration/global_integration_checks.csv"), "06": ("Exploration", "exploration/exploration_checks.csv"),
               "07": ("Dépendance", "dependency/dependency_checks.csv"), "08": ("Alternatives", "alternatives/alternatives_checks.csv"),
               "09": ("Requêtes spatiales", "spatial_queries/spatial_queries_checks.csv"), "10": ("Performance", "performance/performance_checks.csv"),
               "11": ("Crises", "crisis/crisis_checks.csv"), "12": ("Recommandations", "recommendations/recommendation_checks.csv")}
checks = []
for ph, (n, rel) in CHECK_FILES.items():
    c = rd(rel)
    if "observed" in c:
        c = c.rename(columns={"observed": "actual"})
    if "dataset" in c:
        c["check"] = c.dataset.astype(str) + " · " + c.check.astype(str)
    ok = c.passed.astype(str).str.lower().eq("true")
    checks.append(dict(ph=ph, n=n, ok=int(ok.sum()), tot=int(len(c)), ex=[[r.check, str(r.actual)[:60], str(r.expected)[:60], b(r.passed)] for r in c.head(6).itertuples()]))
clean = [[r.dataset, f(r.rows_in_scope, 0), f(r.rows_cleaned, 0), f(r.rows_excluded, 0), r.notes] for r in rd("cleaning/global_cleaning_summary.csv").itertuples()]
cov_sp = rd("exploration/spatial_coverage.csv")
cov_in = rd("integration/integration_coverage.csv")


def cov(df, scope, metric):
    r = df[(df.scope == scope) & (df.metric == metric)].iloc[0]
    return [f(r.coverage_pct, 2), f(r.matched, 0), f(r.total, 0)]


coverage = dict(geom=cov(cov_sp, "world", "trading_entities_with_geometry"), mar_val=cov(cov_sp, "MAR", "imports_with_sedona_distance"),
                keys=cov(cov_in, "trade", "both_country_keys_mapped"), wgi=cov(cov_in, "trading_entities", "has_wgi"),
                wdi=cov(cov_in, "trading_entities", "has_wdi"), wpi=cov(cov_in, "trading_entities", "has_wpi"))
PERF = rd("performance/performance_summary.csv")
rdd = rd("performance/performance_rdd_summary.csv")
row = lambda r, sp: dict(e=r.experiment, c=r.config, s=int(r.scale), n=int(r.n_warm), cold=f(r.cold_s, 3), med=f(r.median_s, 3), mn=f(r.min_s, 3),
                         mx=f(r.max_s, 3), cv=f(r.cv_pct, 1), rows=int(r.rows), sh=f(r.shuffle_write_mb, 2), st=f(r.stages, 0), tk=f(r.tasks, 0), sp=sp)
perf = dict(env=[[r.item, str(r.value)] for r in rd("performance/performance_environment.csv").itertuples() if "UI" not in str(r.item)],
            geom=[dict(v=r.version, pieces=int(r.pieces), vertices=int(r.vertices), maxv=int(r.max_vertices)) for r in rd("performance/performance_geometry_complexity.csv").itertuples()],
            rows=[row(r, f(r.speedup_vs_reference, 2)) for r in PERF.itertuples()] + [row(r, None) for r in rdd.itertuples()],
            rdd=[dict(c=r.config, a=f(r.analyze_s, 3), p=f(r.partitioning_s, 3), i=f(r.index_build_s, 3), q=f(r.query_s, 3)) for r in rd("performance/performance_rdd_stage_medians.csv").itertuples()],
            runs=int(rd("performance/global_performance_summary.csv").iloc[0].runs_measured), configs=int(rd("performance/global_performance_summary.csv").iloc[0].configurations))
rsens = [[r.weight_set, int(r.top50_overlap), f(r.spearman_vs_base, 3)] for r in rd("recommendations/risk_weight_sensitivity.csv").itertuples()]

D = dict(
    built=date.today().isoformat(),
    kpi=dict(imp=f(tot_imp, 0), exp=f(tot_exp, 0), bal=f(tot_exp - tot_imp, 0), hs6=int(imp_i.observed_hs6), hs6x=int(exp_i.observed_hs6),
             suppliers=int(EXPL.case_suppliers), partners=int(EXPL.case_partner_count), rows=int(EXPL.trade_rows), world=f(EXPL.trade_value_usd, 0),
             prio_n=int(imp_i.priority_products), prio_v=f(imp_i.priority_products_value_usd, 0), prio_pct=f(imp_i.priority_value_pct, 2),
             expo=f(imp_i.priority_dominant_exposure_usd, 0), expo_pct=f(imp_i.exposure_pct, 2), min_usd=f(imp_i.minimum_material_usd, 0),
             hhi_thr=f(imp_i.high_hhi_threshold, 0), cr1_thr=f(imp_i.high_cr1_threshold_pct, 0), crit_n=int(REC.critical_products),
             crit_expo=f(REC.critical_exposure_usd, 0), alpha=f(CRI.alpha, 3)),
    sections=sections, chapters=chapters, partners=partners, macro=macro, pp=pp, pbp=pbp, cpr=cpr, lf=lf, prod_imp=prod_imp, prod_exp=prod_exp, prio=prio, alts=alts,
    alts_sum=dict(observed=int(ALTS.observed_non_dominant_candidates), eligible=int(ALTS.eligible_candidates), ranked=int(ALTS.ranked_candidates),
                  incomplete=int(ALTS.incomplete_eligible_candidates), short=int(ALTS.shortlisted_candidates), min_exp=f(ALTS.minimum_third_exports_usd, 0),
                  topk=int(ALTS.top_k), with_ranked=int(ALTS.products_with_ranked_alternative)),
    reco=reco, acts=acts, scen=scen, s4d=s4d, assum=assum, zones=zones, spatial=spatial, checks=checks, clean=clean, coverage=coverage, perf=perf,
    rsens=rsens, mar=CEN["MAR"], cen=CEN, pxc=pxs,
    en={**{k: n for k, n in zip(w.country_key, w.country_name) if isinstance(k, str) and isinstance(n, str)}, **{r.partner_entity_key: r.entity_name for r in TP.itertuples() if isinstance(r.entity_name, str)}},
)
OUT.mkdir(parents=True, exist_ok=True)
def _nan(o, path="D"):
    if isinstance(o, float) and o != o: print("NaN at", path)
    elif isinstance(o, dict): [_nan(v, f"{path}.{k}") for k, v in list(o.items())[:5000]]
    elif isinstance(o, list): [_nan(v, f"{path}[{i}]") for i, v in enumerate(o[:5000])]
_nan(D)
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
(OUT / "data.js").write_text("/* Généré par build/build_data.py */\nwindow.D=" + dump(D) + ";\n", encoding="utf-8")
(OUT / "geo.js").write_text("/* Généré par build/build_data.py — Natural Earth (simplifié), World Port Index */\nwindow.GEO=" +
                            dump(dict(countries=dict(type="FeatureCollection", features=feats), ports=port_rows)) + ";\n", encoding="utf-8")
(OUT / "flows.js").write_text("/* Généré par build/build_data.py — partner_product_shares (notebook 07) */\nwindow.FL=" + dump(FL) + ";\n", encoding="utf-8")
for p in ("data.js", "geo.js", "flows.js"):
    print(p, f"{(OUT / p).stat().st_size / 1024:.0f} Ko")
print("partenaires", len(partners), "produits prioritaires", len(prio), "alternatives", sum(len(v) for v in alts.values()), "pays", len(feats), "ports", len(port_rows))
