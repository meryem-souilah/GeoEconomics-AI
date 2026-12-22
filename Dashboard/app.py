"""GeoEconomics AI — plateforme d'intelligence géoéconomique (Streamlit).

Cas d'étude : importations du Maroc, BACI 2024. L'application lit uniquement les résultats produits par les
notebooks 06 à 12 et les tables légères de `Dashboard/data/` (extraites par `prepare_data.py`, sans recalcul).

Modules
    Briefing              synthèse exécutive et carte des dépendances
    Trade Intelligence    exploration filtrable pays × produits, carte synchronisée avec un panneau d'analyse
    Scenario Lab          paramétrage et lecture des scénarios de rupture simulés (phase 11)
    Dossier produit       fiche d'analyse par produit HS6 : fournisseurs, alternatives, facteurs de risque
    Spatial Intelligence  opérations Apache Sedona : jointure, fenêtre, distance, KNN, agrégation
    Méthode & performance architecture, volumes, benchmarks Spark/Sedona, contrôles d'intégrité
    Research Workspace    assistant ancré (FR, EN, AR, darija) aux réponses structurées

Lancement dans le conteneur :
    cd /opt/workspace/Dashboard && /opt/dashboard-venv/bin/streamlit run app.py --server.port 8085 --server.address 0.0.0.0
"""
from __future__ import annotations

import html
import json
import math
import os
from pathlib import Path

import altair as alt
import numpy as np
import pandas as pd
import pydeck as pdk
import streamlit as st

from assistant import HEAD, LANG_NAME, RTL, GeoEconomicsAssistant, ungrounded_numbers

ROOT = Path(os.environ.get("GEOECONOMICS_ROOT", Path(__file__).resolve().parents[1]))
BASE = ROOT / "Data_Preprocessing"
REP, ANA = BASE / "reports", BASE / "analysis"
DATA = Path(__file__).resolve().parent / "data"
AUTHORS = ["Meryem Souilah", "[Nom du binôme]"]

# ------------------------------------------------------------------------------------------------ système visuel
INK, MUTED, FAINT, LINE = "#1E2226", "#5E6670", "#8B929A", "#D8D1C2"
IVORY, PAPER = "#F5F2EB", "#FBF9F4"
PETROL, PETROL2, PETROL3 = "#0F3D45", "#1F5F68", "#5E9AA0"
RED, ORANGE, AMBER, GREEN = "#B8322A", "#D9822B", "#E3B867", "#2F7D55"
CLASS_COL = {"critique": RED, "élevé": ORANGE, "modéré": AMBER, "faible": "#A9B1AF"}
CLASS_TXT = {"critique": "Critique", "élevé": "Élevé", "modéré": "Modéré", "faible": "Faible"}
SC = {  # couleur fixe par scénario (catégorielle, hors rouge/orange/vert réservés au risque et à l'opportunité)
    "S1_spain": ("Rupture Espagne", "Arrêt total des livraisons espagnoles", "#4C6A92"),
    "S2_china": ("Rupture Chine", "Arrêt total des livraisons chinoises", "#A8863A"),
    "S3_usa": ("Rupture États-Unis", "Arrêt total des livraisons américaines", "#1F5F68"),
    "S4_red_sea": ("Corridor mer Rouge–Suez", "Perte de la moitié des flux des fournisseurs situés au-delà du corridor", "#7A6A9A"),
    "S5_systemic_dominant": ("Choc systémique", "Perte simultanée du fournisseur dominant de chaque produit", "#3A3F45"),
}
SCEN_COUNTRY = {"S1_spain": "ESP", "S2_china": "CHN", "S3_usa": "USA"}
IND_LBL = {"concentration": "Part du premier fournisseur", "hhi": "Concentration (HHI)", "economic_weight": "Poids économique",
           "crisis_gap": "Déficit en cas de rupture", "corridor": "Exposition mer Rouge–Suez", "alternative_fragility": "Fragilité des alternatives"}
ACTION_FR = {"A1": "Diversifier vers les alternatives classées", "A2": "Réduire la concentration",
             "A3": "Sécuriser : stock de sécurité ou contrats pluriannuels", "A4": "Surveiller le corridor mer Rouge–Suez",
             "A5": "Vérifier l'origine réelle (réexportation possible)", "A6": "Prévoir une logistique non maritime",
             "A7": "Valider le choix avant engagement"}
HS_SECTIONS = [  # nomenclature du Système harmonisé (sections I à XXI)
    (1, 5, "I", "Animaux et produits animaux"), (6, 14, "II", "Produits végétaux"), (15, 15, "III", "Graisses et huiles"),
    (16, 24, "IV", "Industries alimentaires"), (25, 27, "V", "Produits minéraux et énergie"), (28, 38, "VI", "Produits chimiques"),
    (39, 40, "VII", "Plastiques et caoutchouc"), (41, 43, "VIII", "Peaux et cuirs"), (44, 46, "IX", "Bois"),
    (47, 49, "X", "Pâtes et papiers"), (50, 63, "XI", "Textiles"), (64, 67, "XII", "Chaussures et coiffures"),
    (68, 70, "XIII", "Pierre, céramique, verre"), (71, 71, "XIV", "Métaux précieux"), (72, 83, "XV", "Métaux communs"),
    (84, 85, "XVI", "Machines et électrique"), (86, 89, "XVII", "Matériel de transport"), (90, 92, "XVIII", "Optique et précision"),
    (93, 93, "XIX", "Armes et munitions"), (94, 96, "XX", "Marchandises diverses"), (97, 99, "XXI", "Objets d'art")]
SEC_ORDER = [x[2] for x in HS_SECTIONS]
RAMP_VALUE = ["#1B4A52", "#2D6B72", "#4F8F8F", "#8DB8AA", "#DCE6CF"]      # observé : valeur (pétrole → ivoire)
RAMP_RISK = ["#5A3A2E", "#8C4526", "#BC5526", "#E0752F", "#F3A15A"]       # risque : exposition (brun → orange)
NO_DATA = "#2B3337"
MAP_STYLE = "dark_no_labels"

st.set_page_config(page_title="GeoEconomics AI", page_icon="◼", layout="wide", initial_sidebar_state="collapsed")

st.markdown(f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600;8..60,700&display=swap');
html, body, .stApp, .stMarkdown, p, li, label, input, textarea, button, td, th {{ font-family: 'IBM Plex Sans', system-ui, sans-serif !important; }}
.stApp {{ background: {IVORY}; }}
* {{ font-variant-numeric: tabular-nums; }}
.block-container {{ max-width: 1440px; padding: 3.6rem 2.2rem 2.5rem; }}
[data-testid="stDecoration"], footer {{ display: none !important; }}
header[data-testid="stHeader"] {{ background: {PETROL}; border-bottom: 1px solid #0a2a30; }}
header[data-testid="stHeader"] a, header[data-testid="stHeader"] span, header[data-testid="stHeader"] p {{ color: #E8E4DA !important; }}
header[data-testid="stHeader"] svg {{ fill: #E8E4DA; }}
h1, h2, h3, h4 {{ font-family: 'Source Serif 4', Georgia, serif !important; letter-spacing: -0.01em; color: {INK}; }}
.stButton > button, .stFormSubmitButton > button, .stDownloadButton > button {{ border-radius: 2px !important; font-weight: 500; }}
.stButton > button[kind="primary"], .stFormSubmitButton > button[kind="primary"] {{ background: {PETROL2}; border-color: {PETROL2}; color: #fff; }}
[data-testid="stExpander"] details {{ border-radius: 2px; border-color: {LINE}; background: {PAPER}; }}
[data-testid="stDataFrame"] {{ border: 1px solid {LINE}; }}
div[data-baseweb="select"] > div, .stTextInput input {{ border-radius: 2px !important; background: {PAPER} !important; }}

.mast {{ display:flex; justify-content:space-between; align-items:baseline; gap:20px; border-bottom: 2px solid {INK}; padding: 10px 0 8px; margin-bottom: 18px; flex-wrap: wrap; }}
.mast .brand {{ font-family:'Source Serif 4', serif; font-weight:700; font-size: 1.35rem; color:{INK}; letter-spacing:-0.01em; }}
.mast .scope {{ font-size:.78rem; color:{MUTED}; letter-spacing:.06em; text-transform:uppercase; }}
.mast .scope b {{ color:{INK}; font-weight:600; }}
.ptitle {{ margin: 0 0 4px; }}
.ptitle .k {{ font-size:.72rem; letter-spacing:.12em; text-transform:uppercase; color:{PETROL2}; font-weight:600; }}
.ptitle h1 {{ font-size: 2.05rem; font-weight:600; margin: 2px 0 6px; line-height:1.15; padding:0; }}
.ptitle p {{ color:{MUTED}; font-size: .95rem; max-width: 980px; margin:0 0 6px; line-height:1.5; }}
.sec {{ display:flex; align-items:baseline; gap:12px; border-top:1px solid {LINE}; padding-top:12px; margin: 22px 0 8px; flex-wrap: wrap; }}
.sec h3 {{ font-size:1.18rem; font-weight:600; margin:0; padding:0; }}
.sec .n {{ color:{MUTED}; font-size:.82rem; }}
.ledger {{ display:grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); border-top:1px solid {INK}; border-bottom:1px solid {LINE}; margin: 6px 0 14px; }}
.ledger > div {{ padding: 12px 16px 12px 0; border-right: 1px solid {LINE}; margin-right: 16px; }}
.ledger > div:last-child {{ border-right: none; }}
.ledger .v {{ font-size: 1.6rem; font-weight: 600; color:{INK}; line-height: 1.15; letter-spacing:-0.01em; }}
.ledger .l {{ font-size: .8rem; color:{INK}; margin-top: 3px; font-weight:500; }}
.ledger .s {{ font-size: .76rem; color:{MUTED}; margin-top: 2px; line-height:1.35; }}
.tag {{ display:inline-block; font-size:.6rem; letter-spacing:.09em; text-transform:uppercase; padding: 0 5px; margin-left:6px; vertical-align: middle; font-weight:600; font-family: 'IBM Plex Sans', sans-serif; line-height:1.5; }}
.t-obs {{ color:{INK}; border:1px solid {INK}; }} .t-calc {{ color:{PETROL2}; border:1px solid {PETROL2}; }}
.t-sim {{ color:{PETROL2}; border:1px dashed {PETROL2}; }} .t-reco {{ color:{GREEN}; border:1px solid {GREEN}; }}
.note {{ color:{MUTED}; font-size:.78rem; line-height:1.45; margin-top: 4px; }}
.src {{ color:{FAINT}; font-size:.72rem; margin-top: 3px; }}
.legend {{ display:flex; flex-wrap:wrap; gap: 4px 14px; align-items:center; font-size:.74rem; color:{MUTED}; margin-top:6px; }}
.legend .sw {{ display:inline-flex; align-items:center; gap:5px; }}
.legend i {{ display:inline-block; width:18px; height:10px; }}
.legend .ttl {{ color:{INK}; font-weight:600; margin-right:4px; }}
.rows .r {{ display:grid; grid-template-columns: 1fr auto; gap: 8px; padding: 6px 0; border-bottom:1px solid {LINE}; font-size:.86rem; }}
.rows .r > span:last-child {{ font-weight:600; text-align:right; white-space:nowrap; }}
.rows .r .d {{ display:block; color:{MUTED}; font-size:.74rem; font-weight:400; }}
.bar {{ height:4px; background:#E4DED1; margin-top:4px; }} .bar > span {{ display:block; height:100%; }}
.panel {{ background:{PAPER}; border:1px solid {LINE}; padding: 14px 16px; }}
.panel h4 {{ font-size:1.02rem; margin:0 0 8px; font-weight:600; padding:0; }}
.lead {{ font-family:'Source Serif 4', serif; font-size:1.12rem; line-height:1.5; color:{INK}; border-left: 3px solid {PETROL2}; padding: 2px 0 2px 14px; margin: 6px 0 12px; }}
.risk {{ display:inline-block; width:8px; height:8px; margin-right:6px; vertical-align: middle; }}
.foot {{ margin-top: 34px; border-top: 1px solid {INK}; padding-top: 10px; display:flex; justify-content:space-between; gap: 12px; flex-wrap:wrap; font-size:.72rem; color:{MUTED}; }}
.diagram {{ display:flex; flex-wrap:wrap; gap: 10px 0; align-items:stretch; margin: 6px 0 10px; }}
.diagram .st {{ flex: 1 1 150px; border:1px solid {LINE}; background:{PAPER}; padding: 10px 12px; position:relative; margin-right: 18px; }}
.diagram .st:not(:last-child):after {{ content:"→"; position:absolute; right:-15px; top: 40%; color:{PETROL2}; font-weight:700; }}
.diagram .st b {{ display:block; font-size:.78rem; color:{PETROL2}; letter-spacing:.05em; text-transform:uppercase; margin-bottom:4px; }}
.diagram .st span {{ font-size:.8rem; color:{INK}; line-height:1.4; }}
</style>
""", unsafe_allow_html=True)


# ------------------------------------------------------------------------------------------------ formats
def H(s):
    return html.escape(str(s))


def num(x, d=0):
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return "—"
    return f"{x:,.{d}f}".replace(",", " ").replace(".", ",")


def musd(x, d=1):
    return f"{num(x / 1e6, d)} M$"


def mdusd(x, d=2):
    return f"{num(x / 1e9, d)} Md$"


def money(x):
    if abs(x) >= 1e9:
        return mdusd(x)
    if abs(x) >= 1e6 or x == 0:
        return musd(x)
    return f"{num(x / 1e3)} k$"


def pct(x, d=1):
    return f"{num(x, d)} %"


def hs(s):
    return s.astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(6)


def rgb(h, a=255):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)] + [a]


def md(s):
    st.markdown(s, unsafe_allow_html=True)


TAGS = {"obs": ("t-obs", "Observé"), "calc": ("t-calc", "Calculé"), "sim": ("t-sim", "Simulé"), "reco": ("t-reco", "Recommandation")}


def tag(kind):
    c, l = TAGS[kind]
    return f'<span class="tag {c}">{l}</span>'


def masthead():
    md('<div class="mast"><span class="brand">GeoEconomics AI</span>'
       '<span class="scope"><b>Maroc</b> · commerce extérieur · importations <b>2024</b> · BACI (CEPII) · Spark 4.0.1 + Apache Sedona</span></div>')


def ptitle(kicker, title, text=""):
    md(f'<div class="ptitle"><div class="k">{kicker}</div><h1>{title}</h1>' + (f"<p>{text}</p>" if text else "") + "</div>")


def sec(title, note_="", kind=None):
    md(f'<div class="sec"><h3>{title}{tag(kind) if kind else ""}</h3><span class="n">{note_}</span></div>')


def ledger(items):
    md('<div class="ledger">' + "".join(
        f'<div><div class="v">{H(v)}</div><div class="l">{H(l)}{tag(k) if k else ""}</div><div class="s">{s}</div></div>'
        for v, l, s, k in items) + "</div>")


def rows(items, maxv=None, color=PETROL2, wrap=True):
    """items = (label HTML, valeur affichée, valeur numérique, détail HTML)."""
    out = '<div class="rows">' if wrap else ""
    for lab, txt, v, d in items:
        w = 0 if not maxv else max(0, min(100, 100 * v / maxv))
        out += (f'<div class="r"><span>{lab}' + (f'<span class="d">{d}</span>' if d else "") +
                (f'<div class="bar"><span style="width:{w:.1f}%;background:{color}"></span></div>' if maxv else "") +
                f'</span><span>{H(txt)}</span></div>')
    return out + ("</div>" if wrap else "")


def show_rows(*a, **k):
    md(rows(*a, **k))


def note(t):
    md(f'<div class="note">{t}</div>')


def source(t):
    md(f'<div class="src">Source : {t}</div>')


def footer():
    md(f'<div class="foot"><span>GeoEconomics AI — mini-projet Spatial Big Data, EHTP · {H(" & ".join(AUTHORS))}</span>'
       '<span>BACI 2024 (CEPII) · GeoDist · WGI et WDI (Banque mondiale) · World Port Index (NGA) · Natural Earth 5.1.1</span></div>')


ALT = dict(background="transparent", font="IBM Plex Sans", view=dict(stroke="transparent"),
           axis=dict(labelColor=MUTED, titleColor=MUTED, gridColor="#E4DED1", domainColor=LINE, tickColor=LINE,
                     labelFontSize=11, titleFontSize=11, titleFontWeight=500),
           legend=dict(labelColor=INK, titleColor=MUTED, labelFontSize=11, titleFontSize=11, orient="top", titleFontWeight=500),
           title=dict(color=INK, fontSize=13, anchor="start", fontWeight=600, font="IBM Plex Sans"))


def chart(c, height=None):
    if height:
        c = c.properties(height=height)
    st.altair_chart(c.configure(**ALT), width="stretch")


# ------------------------------------------------------------------------------------------------ données
@st.cache_data
def load(rel: str) -> pd.DataFrame:
    p = REP / rel
    if not p.exists():
        return pd.DataFrame()
    df = pd.read_csv(p, dtype={"dominant_partner_key": str, "candidate_entity_key": str, "supplier_key": str, "country_key": str,
                               "partner_entity_key": str, "candidate_country_key": str, "partner_key": str, "best_candidate_key": str})
    if "hs6" in df:
        df["hs6"] = hs(df.hs6)
    return df


@st.cache_data
def local(name: str) -> pd.DataFrame:
    p = DATA / name
    if not p.exists():
        return pd.DataFrame()
    df = pd.read_csv(p, dtype={"partner_key": str, "key": str})
    if "hs6" in df:
        df["hs6"] = hs(df.hs6)
    return df


@st.cache_data
def geo():
    """Polygones simplifiés (fond hors ligne), point représentatif par territoire."""
    import geopandas as gpd
    w = gpd.read_parquet(BASE / "integrated" / "dimensions" / "dim_geography.parquet").to_crs("EPSG:4326")
    w = w[w.continent.ne("Antarctica")] if "continent" in w else w
    pts = w.geometry.representative_point()
    cent = pd.DataFrame({"key": w.country_key, "lon": pts.x, "lat": pts.y}).dropna(subset=["key"]).drop_duplicates("key")
    simp = w[["country_key", "geo_id", "country_name", "geometry"]].copy()
    simp["geometry"] = simp.geometry.simplify(0.1, preserve_topology=True)
    return json.loads(simp.to_json()), cent.set_index("key")


@st.cache_data
def trade_rows():
    import pyarrow.dataset as ds
    out = {}
    for f in ["fact_trade_2024", "fact_bilateral_2024", "fact_country_trade_2024"]:
        try:
            out[f] = ds.dataset(BASE / "integrated" / "facts" / f"{f}.parquet", format="parquet").count_rows()
        except Exception:
            out[f] = None
    return out


@st.cache_resource
def assistant():
    return GeoEconomicsAssistant(REP, DATA / "country_names_fr.csv")


R = load("recommendations/product_risk_scores.csv").sort_values("risk_rank")
R["hs2n"] = R.hs6.str[:2].astype(int)
SUP = load("recommendations/supplier_recommendations.csv")
PARTNERS = load("spatial_queries/aggregation_case_partner_spatial_context.csv")
PARTNERS = PARTNERS[~PARTNERS.is_self.astype(str).eq("True")]
PSUP = local("mar_priority_suppliers.csv")
NAMES = local("country_names_fr.csv")
FR = dict(zip(NAMES.key, NAMES.name_fr)) if len(NAMES) else {}
PORTS = load("spatial_queries/spatial_join_port_territory_assignment.csv")
TM = PORTS[PORTS.unlocode.eq("MAPTM")].iloc[0]
WORLD, CENT = geo()
DEP = load("dependency/global_dependency_summary.csv")
IMP = DEP[DEP.direction.eq("import")].iloc[0]
REC = load("recommendations/global_recommendation_summary.csv").iloc[0]
CRI = load("crisis/global_crisis_summary.csv").iloc[0]
SQ = load("spatial_queries/global_spatial_queries_summary.csv").iloc[0]
CSUM = load("crisis/crisis_scenario_summary.csv").set_index("scenario")
PERF = load("performance/performance_summary.csv")
SHORT = load("alternatives/alternative_supplier_shortlist.csv")
RECS = load("recommendations/product_recommendations.csv")
TIP = {"backgroundColor": "#0B2B31", "color": "#EDEAE2", "fontSize": "12px", "fontFamily": "IBM Plex Sans", "border": "1px solid #2D5A61"}


def fr(key, fallback=None):
    return FR.get(key, fallback if fallback is not None else key)


def section_of(hs2n):
    for a, b, code, lab in HS_SECTIONS:
        if a <= hs2n <= b:
            return code, lab
    return "—", "Non classé"


R["section"] = R.hs2n.map(lambda x: section_of(x)[0])
R["section_lab"] = R.hs2n.map(lambda x: section_of(x)[1])
R["partner_fr"] = [fr(k, n) for k, n in zip(R.dominant_partner_key, R.dominant_partner_name)]
MAR_PT = CENT.loc["MAR"]


# ------------------------------------------------------------------------------------------------ cartographie
def breaks_for(values, k=5):
    v = np.array([x for x in values if x is not None and not (isinstance(x, float) and np.isnan(x)) and x > 0])
    if len(v) < k:
        return sorted(set(float(x) for x in v))[:-1] if len(v) > 1 else []
    qs = np.quantile(v, np.linspace(0, 1, k + 1)[1:-1])
    return sorted(set(float(f"{q:.2g}") for q in qs))


def classify(v, br):
    if v is None or (isinstance(v, float) and np.isnan(v)) or v <= 0:
        return -1
    return int(np.searchsorted(br, v, side="right"))


def choropleth(values: dict, ramp, fmt, label, tipf=None, selected=None):
    """Couche pays colorée par classes (quantiles) ; renvoie (couche, légende HTML)."""
    br = breaks_for(values.values(), len(ramp))
    feats = []
    for f in WORLD["features"]:
        p = dict(f["properties"])
        k = p.get("country_key")
        v = values.get(k)
        c = classify(v, br)
        col = rgb(NO_DATA, 235) if c < 0 else rgb(ramp[min(c, len(ramp) - 1)], 235)
        sel = bool(selected) and k == selected
        tip = f"<b>{H(fr(k, p.get('country_name')))}</b><br>" + ((tipf(k, v) if tipf else f"{label} : {fmt(v)}") if c >= 0
                                                                 else "aucune valeur dans ce périmètre")
        p.update(fill=col, line=rgb("#F5F2EB") if sel else [16, 40, 46, 255], lw=2.5 if sel else 0.4, tip=tip, key=k)
        feats.append({"type": "Feature", "geometry": f["geometry"], "properties": p, "tip": tip, "key": k})
    layer = pdk.Layer("GeoJsonLayer", {"type": "FeatureCollection", "features": feats}, id="countries", pickable=True, stroked=True,
                      filled=True, get_fill_color="properties.fill", get_line_color="properties.line",
                      get_line_width="properties.lw", line_width_units="pixels", auto_highlight=True, highlight_color=[245, 242, 235, 70])
    edges = [0] + br
    items = []
    for i, c in enumerate(ramp[:len(br) + 1]):
        lo, hi = edges[i], (br[i] if i < len(br) else None)
        txt = f"> {fmt(lo)}" if hi is None else (f"< {fmt(hi)}" if i == 0 else f"{fmt(lo)} – {fmt(hi)}")
        items.append((c, txt))
    leg = (f'<div class="legend"><span class="ttl">{label}</span>' + "".join(f'<span class="sw"><i style="background:{c}"></i>{t}</span>' for c, t in items)
           + f'<span class="sw"><i style="background:{NO_DATA}"></i>Sans valeur dans le périmètre</span><span>classes par quantiles</span></div>')
    return layer, leg


def flow_layer(df, value_col, color, top_n):
    """Arcs schématiques partenaire → Maroc (centroïdes de pays, pas des routes maritimes)."""
    d = df.dropna(subset=["lon", "lat"])
    d = d[d[value_col] > 0].nlargest(top_n, value_col).copy()
    if not len(d):
        return None
    mx = d[value_col].max()
    d["w"] = 1.2 + 11 * np.sqrt(d[value_col] / mx)
    d["c"] = [rgb(color, int(a)) for a in np.linspace(235, 110, len(d))]
    d["src"] = d[["lon", "lat"]].values.tolist()
    d["dst"] = [[float(MAR_PT.lon), float(MAR_PT.lat)]] * len(d)
    return pdk.Layer("ArcLayer", d[["src", "dst", "w", "c", "tip"]], id="flows", get_source_position="src", get_target_position="dst",
                     get_width="w", get_source_color="c", get_target_color="c", great_circle=True, pickable=True, auto_highlight=True)


def point(lon, lat, tip, color=IVORY, r=60000, lid="pt"):
    return pdk.Layer("ScatterplotLayer", pd.DataFrame([{"p": [float(lon), float(lat)], "tip": tip}]), id=lid, get_position="p", get_radius=r,
                     get_fill_color=rgb(color), get_line_color=rgb(PETROL), stroked=True, line_width_min_pixels=2, pickable=True)


def mar_point():
    return point(MAR_PT.lon, MAR_PT.lat, "<b>Maroc</b>", IVORY, 70000, "mar")


def scale_bar(lon, lat, km=200):
    """Barre d'échelle géodésique (valable à la latitude indiquée)."""
    dlon = km / (111.32 * math.cos(math.radians(lat)))
    bar_ = pd.DataFrame([{"path": [[lon, lat], [lon + dlon, lat]]}])
    ticks = pd.DataFrame([{"path": [[x, lat - 0.02 * km / 50], [x, lat + 0.02 * km / 50]]} for x in (lon, lon + dlon)])
    txt = pd.DataFrame([{"p": [lon + dlon / 2, lat], "t": f"{num(km)} km"}])
    return [pdk.Layer("PathLayer", pd.concat([bar_, ticks]), get_path="path", get_color=[237, 234, 226, 255], width_min_pixels=2),
            pdk.Layer("TextLayer", txt, get_position="p", get_text="t", get_color=[237, 234, 226, 255], get_size=12,
                      get_pixel_offset=[0, -12])]


TIP_KEYS = ("t0", "t1", "t2", "t3", "t4")


def tip_fields(tip):
    """Découpe une infobulle HTML en champs texte (l'infobulle PyDeck de Streamlit échappe le HTML des valeurs)."""
    import re as _re
    parts = [html.unescape(_re.sub(r"<[^>]+>", "", x)).strip() for x in str(tip or "").split("<br>")]
    parts = (parts + [""] * len(TIP_KEYS))[:len(TIP_KEYS)]
    return dict(zip(TIP_KEYS, parts))


def _tipify(layer):
    data = getattr(layer, "data", None)
    if isinstance(data, pd.DataFrame) and "tip" in data:
        f = pd.DataFrame([tip_fields(t) for t in data["tip"]], index=data.index)
        layer.data = pd.concat([data.drop(columns=[c for c in TIP_KEYS if c in data]), f], axis=1)
    elif isinstance(data, dict) and data.get("type") == "FeatureCollection":
        for ft in data["features"]:
            tf = tip_fields(ft.get("tip") or ft["properties"].get("tip"))
            ft.update(tf)
            ft["properties"].update(tf)
    return layer


def show_map(layers, view, height=560, key=None, select=False):
    tpl = '<div style="font-weight:600;margin-bottom:2px">{t0}</div><div>{t1}</div><div>{t2}</div><div>{t3}</div><div>{t4}</div>'
    deck = pdk.Deck(layers=[_tipify(l) for l in layers if l is not None], initial_view_state=view, map_provider="carto", map_style=MAP_STYLE,
                    tooltip={"html": tpl, "style": TIP})
    if select:
        return st.pydeck_chart(deck, height=height, width="stretch", on_select="rerun", selection_mode="single-object", key=key)
    st.pydeck_chart(deck, height=height, width="stretch")
    return None


def picked_country(event, layer="countries"):
    try:
        objs = event.selection["objects"].get(layer, [])
    except Exception:
        return None
    if not objs:
        return None
    o = objs[0]
    return (o.get("properties") or {}).get("key") or o.get("key")


WORLD_VIEW = pdk.ViewState(latitude=24, longitude=12, zoom=1.15)


def map_caption(extra=""):
    note("Projection Web Mercator : l'échelle varie avec la latitude, d'où l'absence de barre d'échelle sur les cartes mondiales. "
         "Les arcs relient des centroïdes de pays : ils schématisent des échanges bilatéraux BACI, ce ne sont ni des itinéraires "
         "maritimes ni des trajectoires de navires. " + extra)


# ------------------------------------------------------------------------------------------------ navigation interne
def go(page, **state):
    for k, v in state.items():
        st.session_state[k] = v
    st.switch_page(PAGES[page])


# ================================================================================================= 1. BRIEFING
def page_briefing():
    masthead()
    ptitle("Executive briefing", "Dépendances d'approvisionnement du Maroc",
           "Importations 2024 analysées produit par produit (HS6) : concentration des fournisseurs, capacité de substitution simulée, "
           "actions recommandées. Toutes les valeurs proviennent des résultats validés du pipeline.")
    ledger([(mdusd(IMP.external_trade_usd), "Importations totales", f"{num(IMP.observed_hs6)} produits HS6 importés", "obs"),
            (mdusd(IMP.priority_products_value_usd), f"{num(IMP.priority_products)} produits surveillés",
             f"{pct(IMP.priority_value_pct)} des importations ; sélection de la phase 07", "calc"),
            (mdusd(IMP.priority_dominant_exposure_usd), "Exposition aux fournisseurs dominants",
             f"{pct(IMP.exposure_pct)} des importations totales", "calc"),
            (num(REC.critical_products), "Produits en risque critique", f"{pct(REC.critical_exposure_share_pct)} de l'exposition dominante", "calc"),
            (pct(CRI.S5_systemic_dominant_coverage_pct), "Couverture d'un choc systémique",
             f"déficit {mdusd(CRI.S5_systemic_dominant_gap_usd)} ; hypothèse α = 10 %", "sim")])

    left, right = st.columns([2.35, 1], gap="medium")
    with left:
        mode = st.segmented_control("Lecture de la carte", ["Importations par pays", "Exposition dominante"], default="Importations par pays",
                                    key="brief_mode", label_visibility="collapsed") or "Importations par pays"
        if mode == "Importations par pays":
            vals = dict(zip(PARTNERS.partner_entity_key, PARTNERS.imports_usd))
            share = dict(zip(PARTNERS.partner_entity_key, PARTNERS.import_share_pct))
            layer, leg = choropleth(vals, RAMP_VALUE, money, "Importations 2024 (observé)",
                                    tipf=lambda k, v: f"Importations marocaines : {money(v)}<br>Part : {pct(share.get(k, 0))}")
            fl = PARTNERS.merge(CENT, left_on="partner_entity_key", right_index=True)
            fl["tip"] = [f"<b>{H(fr(k, n))}</b> → Maroc<br>{money(v)} · {pct(s)} des importations" for k, n, v, s in
                         zip(fl.partner_entity_key, fl.entity_name, fl.imports_usd, fl.import_share_pct)]
            arcs = flow_layer(fl, "imports_usd", "#EDE6D2", 12)
        else:
            vals = dict(zip(SUP.dominant_partner_key, SUP.exposure_usd))
            g = SUP.set_index("dominant_partner_key")
            layer, leg = choropleth(vals, RAMP_RISK, money, "Exposition aux fournisseurs dominants (calculé)",
                                    tipf=lambda k, v: f"Fournisseur dominant de {int(g.loc[k].priority_products)} produit(s)<br>"
                                                      f"Exposition : {money(v)}<br>Produits critiques : {int(g.loc[k].critical_products)}<br>"
                                                      f"Couverture en cas de défaillance : {pct(g.loc[k].s5_coverage_pct)} (simulé)")
            fl = SUP.merge(CENT, left_on="dominant_partner_key", right_index=True)
            fl["tip"] = [f"<b>{H(fr(k, n))}</b> → Maroc<br>exposition {money(v)}" for k, n, v in zip(fl.dominant_partner_key, fl.dominant_partner_name, fl.exposure_usd)]
            arcs = flow_layer(fl, "exposure_usd", "#F3A15A", 10)
        show_map([layer, arcs, mar_point()], WORLD_VIEW, 560)
        md(leg)
        map_caption("Les 12 premiers partenaires (10 en mode exposition) sont reliés au Maroc ; épaisseur proportionnelle à la valeur.")
        source("BACI 2024 ; phase 09 (agrégation par partenaire) et phase 12 (exposition par fournisseur dominant).")
    with right:
        top = SUP.nlargest(6, "exposure_usd")
        top5 = 100 * SUP.nlargest(5, "exposure_usd").exposure_usd.sum() / SUP.exposure_usd.sum()
        body = rows([(f'<span class="risk" style="background:{RED if r.s5_coverage_pct < 90 else ORANGE if r.s5_coverage_pct < 99 else "#A9B1AF"}"></span>'
                      f'{H(fr(r.dominant_partner_key, r.dominant_partner_name))}', money(r.exposure_usd), r.exposure_usd,
                      f"{int(r.priority_products)} produits dominés · {int(r.critical_products)} critiques · couverture {pct(r.s5_coverage_pct)}")
                     for r in top.itertuples()], top.exposure_usd.max(), PETROL2)
        md(f'<div class="panel"><h4>Concentrations à surveiller{tag("calc")}</h4>{body}'
           f'<div class="note">Les cinq premiers fournisseurs dominants portent {pct(top5)} de l\'exposition. Pastille : rouge si moins de 90 % '
           'de la perte serait compensable en cas de défaillance (simulation, α = 10 %), orange entre 90 et 99 %.</div></div>')
        st.write("")
        with st.form("brief_q", border=False, clear_on_submit=True):
            q = st.text_input("Interroger les résultats", placeholder="Ex. : comparer l'Espagne et la Chine ; sucre ; crise en mer Rouge")
            if st.form_submit_button("Ouvrir dans le Research Workspace", type="primary", width="stretch") and q.strip():
                go("assistant", pending_q=q.strip())
        note("Approfondir : Trade Intelligence pour filtrer pays et produits, Scenario Lab pour les ruptures, Dossier produit pour une fiche détaillée.")

    c1, c2, c3 = st.columns([1.25, 1, 1], gap="large")
    with c1:
        sec("Produits les plus exposés", "classement par score de risque", "calc")
        t = R.head(8)
        show_rows([(f'<span class="risk" style="background:{CLASS_COL[r.risk_class]}"></span>{H(r.hs6)} · {H(r.product_description[:58])}',
                    num(r.risk_score, 1), r.risk_score, f"{H(r.partner_fr)} {pct(r.cr1_pct)} · compensable {pct(r.s5_coverage_pct)}")
                   for r in t.itertuples()], 100, INK)
        if st.button("Explorer les 511 produits", key="b_tim"):
            go("tim")
    with c2:
        sec("Scénarios de rupture", "part de la perte compensable", "sim")
        show_rows([(H(lab), pct(CRI[f"{k}_coverage_pct"]), CRI[f"{k}_coverage_pct"], f"déficit {money(CRI[f'{k}_gap_usd'])}")
                   for k, (lab, _, col) in SC.items()], 100, PETROL3)
        note("Simulation statique sous hypothèses (phase 11), pas une prévision.")
        if st.button("Ouvrir le Scenario Lab", key="b_lab"):
            go("lab")
    with c3:
        sec("Décisions envisageables", "produits concernés par règle", "reco")
        acts = load("recommendations/action_summary.csv")
        show_rows([(f"{H(a.action_code)} · {H(ACTION_FR.get(a.action_code, a.action))}", num(a.products), a.products,
                    f"exposition {money(a.exposure_usd)}") for a in acts.itertuples()], acts.products.max(), GREEN)
    footer()


# ================================================================================================= 2. TRADE INTELLIGENCE
def squarify(vals, x, y, w, h):
    tot = sum(vals)
    if tot <= 0 or w <= 0 or h <= 0:
        return [(x, y, 0, 0)] * len(vals)
    areas = [v * w * h / tot for v in vals]
    rects, i = [], 0

    def worst(r, short):
        s = sum(r)
        return max(max(short * short * a / (s * s), (s * s) / (short * short * a)) for a in r if a > 0) if s > 0 else 0
    while i < len(areas):
        short = min(w, h) or 1e-9
        row = [areas[i]]
        i += 1
        while i < len(areas) and worst(row + [areas[i]], short) <= worst(row, short):
            row.append(areas[i])
            i += 1
        s = sum(row)
        if w >= h:
            cw, cy = (s / h if h else 0), y
            for a in row:
                ch = a / cw if cw else 0
                rects.append((x, cy, cw, ch))
                cy += ch
            x, w = x + cw, w - cw
        else:
            rh, cx = (s / w if w else 0), x
            for a in row:
                rw = a / rh if rh else 0
                rects.append((cx, y, rw, rh))
                cx += rw
            y, h = y + rh, h - rh
    return rects


def treemap(df):
    """Treemap à deux niveaux : sections SH (blocs) puis produits ; surface = exposition, couleur = classe de risque."""
    W, Hh = 160.0, 100.0
    secs = df.groupby(["section", "section_lab"], as_index=False).dominant_exposure_usd.sum().sort_values("dominant_exposure_usd", ascending=False)
    srect = squarify(secs.dominant_exposure_usd.tolist(), 0, 0, W, Hh)
    recs, labels = [], []
    for (s, lab, v), (x, y, w, h) in zip(secs[["section", "section_lab", "dominant_exposure_usd"]].values, srect):
        sub = df[df.section.eq(s)].sort_values("dominant_exposure_usd", ascending=False)
        pad = 0.4
        pr = squarify(sub.dominant_exposure_usd.tolist(), x + pad, y + pad, max(w - 2 * pad, 0), max(h - 2 * pad, 0))
        for r, (px, py, pw, ph) in zip(sub.itertuples(), pr):
            recs.append(dict(x=px, x2=px + pw, y=py, y2=py + ph, hs6=r.hs6, prod=r.product_description[:80], cls=r.risk_class,
                             partner=r.partner_fr, expo=r.dominant_exposure_usd / 1e6, cr1=r.cr1_pct, section=f"{s} · {lab}"))
        if w > 22 and h > 9:
            labels.append(dict(x=x + 1.2, y=y + 1.2, t=f"{s} · {lab}", v=money(v)))
    d = pd.DataFrame(recs)
    base = alt.Chart(d).mark_rect(stroke=IVORY, strokeWidth=0.6).encode(
        x=alt.X("x:Q", axis=None, scale=alt.Scale(domain=[0, W], nice=False)), x2="x2:Q",
        y=alt.Y("y:Q", axis=None, scale=alt.Scale(domain=[Hh, 0], nice=False)), y2="y2:Q",
        color=alt.Color("cls:N", title="Classe de risque", scale=alt.Scale(domain=list(CLASS_COL), range=list(CLASS_COL.values()))),
        tooltip=[alt.Tooltip("hs6:N", title="Code HS6"), alt.Tooltip("prod:N", title="Produit"), alt.Tooltip("section:N", title="Section SH"),
                 alt.Tooltip("partner:N", title="Fournisseur dominant"), alt.Tooltip("cr1:Q", title="Part (%)", format=".1f"),
                 alt.Tooltip("expo:Q", title="Exposition (M$)", format=",.1f")])
    if not labels:
        return base
    L = pd.DataFrame(labels)
    L["x2"] = L.x + L.t.str.len() * 0.95 + 1
    L["y2"] = L.y + 7.2
    bg = alt.Chart(L).mark_rect(color=PAPER, opacity=0.92).encode(x="x:Q", x2="x2:Q", y="y:Q", y2="y2:Q")
    l1 = alt.Chart(L).mark_text(align="left", baseline="top", color=INK, fontSize=11, fontWeight=600, dx=3, dy=2).encode(x="x:Q", y="y:Q", text="t:N")
    l2 = alt.Chart(L).mark_text(align="left", baseline="top", color=MUTED, fontSize=10, dx=3, dy=16).encode(x="x:Q", y="y:Q", text="v:N")
    return base + bg + l1 + l2


def page_tim():
    masthead()
    ptitle("Trade Intelligence", "Pays fournisseurs, produits et concentration",
           "Filtrez le périmètre et sélectionnez un pays sur la carte : le panneau d'analyse, la treemap, le classement et le tableau "
           "portent sur la même sélection.")
    partners = ["Tous"] + sorted(R.dominant_partner_key.unique(), key=lambda k: fr(k))
    if st.session_state.get("goto_country"):
        k = st.session_state.pop("goto_country")
        st.session_state.tim_country = k
        st.session_state.tim_partner = k if k in partners else "Tous"
    f1, f2, f3, f4, f5, f6 = st.columns([1.3, 1.5, 1.4, 1.1, 1.2, 1.1])
    partner = f1.selectbox("Fournisseur dominant", partners, key="tim_partner", format_func=lambda k: "Tous les pays" if k == "Tous" else fr(k))
    secs = sorted(R.section.unique(), key=lambda s: SEC_ORDER.index(s) if s in SEC_ORDER else 99)
    labs = dict(zip(R.section, R.section_lab))
    sel_secs = f2.multiselect("Catégorie (section SH)", secs, format_func=lambda s: f"{s} · {labs[s]}", placeholder="Toutes les sections", key="tim_secs")
    query = f3.text_input("Produit ou code HS", placeholder="ex. 1701, sugar, aircraft", key="tim_q")
    dep_lvl = f4.selectbox("Part du 1er fournisseur", ["Toutes", "≥ 90 %", "75–90 %", "50–75 %", "< 50 %"], key="tim_dep")
    risk = f5.multiselect("Classe de risque", list(CLASS_COL), format_func=lambda c: CLASS_TXT[c], placeholder="Toutes", key="tim_risk")
    vmin = f6.selectbox("Importations min.", [0, 1e7, 5e7, 1e8, 5e8], format_func=lambda v: "Toutes" if v == 0 else f"≥ {money(v)}", key="tim_vmin")
    d = R.copy()
    if partner != "Tous":
        d = d[d.dominant_partner_key.eq(partner)]
    if sel_secs:
        d = d[d.section.isin(sel_secs)]
    if query.strip():
        q = query.strip().lower()
        d = d[d.hs6.str.startswith(q) | d.product_description.str.lower().str.contains(q, regex=False)]
    lo, hi = {"Toutes": (0, 101), "≥ 90 %": (90, 101), "75–90 %": (75, 90), "50–75 %": (50, 75), "< 50 %": (0, 50)}[dep_lvl]
    d = d[(d.cr1_pct >= lo) & (d.cr1_pct < hi)]
    if risk:
        d = d[d.risk_class.isin(risk)]
    d = d[d.total_value_usd >= vmin]

    ledger([(mdusd(IMP.external_trade_usd), "Importations totales du Maroc", "tous produits, tous partenaires", "obs"),
            (mdusd(d.total_value_usd.sum()), f"Valeur des {num(len(d))} produits sélectionnés",
             f"sur {mdusd(IMP.priority_products_value_usd)} pour les {num(IMP.priority_products)} produits surveillés", "obs"),
            (mdusd(d.dominant_exposure_usd.sum()), "Exposition au fournisseur dominant",
             f"{pct(100 * d.dominant_exposure_usd.sum() / max(d.total_value_usd.sum(), 1))} de la valeur sélectionnée", "calc"),
            (num((d.risk_class == "critique").sum()), "Produits critiques dans la sélection",
             f"score médian {num(d.risk_score.median(), 1)}" if len(d) else "aucun produit", "calc")])

    left, right = st.columns([2.2, 1], gap="medium")
    with left:
        mc1, mc2 = st.columns([2.4, 1], vertical_alignment="bottom")
        mode = mc1.segmented_control("Indicateur cartographié", ["Importations totales", "Produits sélectionnés", "Exposition dominante"],
                                     default="Produits sélectionnés", key="tim_mode") or "Produits sélectionnés"
        top_n = mc2.slider("Flux affichés", 0, 30, 10, key="tim_flows", help="Nombre de partenaires reliés au Maroc (les plus importants)")
        sel_country = st.session_state.get("tim_country")
        ps = PSUP[PSUP.hs6.isin(d.hs6)]
        if mode == "Importations totales":
            vals, ramp, lab = dict(zip(PARTNERS.partner_entity_key, PARTNERS.imports_usd)), RAMP_VALUE, "Importations 2024, tous produits (observé)"
        elif mode == "Produits sélectionnés":
            vals, ramp, lab = ps.groupby("partner_key").value_usd.sum().to_dict(), RAMP_VALUE, "Importations des produits sélectionnés (observé)"
        else:
            vals, ramp, lab = d.groupby("dominant_partner_key").dominant_exposure_usd.sum().to_dict(), RAMP_RISK, "Exposition dominante, sélection (calculé)"
        layer, leg = choropleth(vals, ramp, money, lab, selected=sel_country)
        fl = pd.DataFrame({"key": list(vals), "v": list(vals.values())}).merge(CENT, left_on="key", right_index=True)
        fl["tip"] = [f"<b>{H(fr(k))}</b> → Maroc<br>{money(v)}" for k, v in zip(fl.key, fl.v)]
        arcs = flow_layer(fl, "v", "#EDE6D2" if ramp is RAMP_VALUE else "#F3A15A", top_n) if top_n and len(fl) else None
        ev = show_map([layer, arcs, mar_point()], WORLD_VIEW, 540, key="tim_map", select=True)
        md(leg)
        map_caption("Cliquez un pays pour l'analyser dans le panneau de droite.")
        k = picked_country(ev)
        if k and k != st.session_state.get("tim_last_pick"):
            st.session_state.tim_last_pick = k
            st.session_state.tim_country = k
            st.rerun()
    with right:
        opts = sorted(set(PARTNERS.partner_entity_key) | set(PSUP.partner_key), key=lambda x: fr(x))
        cur = st.session_state.get("tim_country") or "ESP"
        idx = opts.index(cur) if cur in opts else 0
        kc = st.selectbox("Pays analysé", opts, index=idx, format_func=fr, key=f"tim_cbox_{cur}")
        if kc != cur:
            st.session_state.tim_country = kc
            st.rerun()
        country_panel(kc, d)

    c1, c2 = st.columns([1.6, 1], gap="large")
    with c1:
        sec("Produits exposés par catégorie", f"surface = exposition au fournisseur dominant · {num(len(d))} produits", "calc")
        if len(d):
            chart(treemap(d).properties(height=430))
        else:
            note("Aucun produit ne correspond aux filtres.")
        source("phases 07 (concentration) et 12 (classe de risque) ; sections du Système harmonisé.")
    with c2:
        sec("Concentration des fournisseurs", "part cumulée des importations totales", "obs")
        pp = PARTNERS[PARTNERS.imports_usd > 0].sort_values("imports_usd", ascending=False).reset_index(drop=True)
        pp["rank"] = pp.index + 1
        pp["cum"] = 100 * pp.imports_usd.cumsum() / pp.imports_usd.sum()
        pp["name"] = pp.partner_entity_key.map(fr)
        p40 = pp.head(40)
        mk = p40[p40["rank"].isin([1, 5, 10, 20])]
        line = alt.Chart(p40).mark_line(color=PETROL2, strokeWidth=2).encode(
            x=alt.X("rank:Q", title="Nombre de partenaires (classés par valeur)"), y=alt.Y("cum:Q", title="Part cumulée (%)", scale=alt.Scale(domain=[0, 100])),
            tooltip=[alt.Tooltip("rank:Q", title="Rang"), alt.Tooltip("name:N", title="Pays"), alt.Tooltip("cum:Q", title="Cumul (%)", format=".1f")])
        pts = alt.Chart(mk).mark_point(filled=True, size=60, color=INK).encode(x="rank:Q", y="cum:Q")
        txt = alt.Chart(mk).mark_text(align="left", dx=6, dy=10, fontSize=11, color=INK).encode(x="rank:Q", y="cum:Q", text=alt.Text("cum:Q", format=".0f"))
        chart(line + pts + txt, 230)
        note(f"{num(len(pp))} partenaires. Les 5 premiers fournissent {pct(pp.cum.iloc[4])} des importations, les 10 premiers {pct(pp.cum.iloc[9])}.")
        sec("Fournisseurs dominants de la sélection", "exposition cumulée", "calc")
        g = d.groupby("dominant_partner_key", as_index=False).agg(expo=("dominant_exposure_usd", "sum"), n=("hs6", "count"),
                                                                    crit=("risk_class", lambda s: int((s == "critique").sum())))
        g = g.nlargest(8, "expo")
        show_rows([(H(fr(r.dominant_partner_key)), money(r.expo), r.expo, f"{r.n} produit(s) · {r.crit} critique(s)") for r in g.itertuples()],
                  g.expo.max() if len(g) else 1, ORANGE)

    sec("Produits à risque", f"{num(len(d))} produit(s) · sélectionnez une ligne pour ouvrir le dossier", "calc")
    view = pd.DataFrame({"Rang": d.risk_rank, "HS6": d.hs6, "Produit": d.product_description.str[:80], "Section": d.section,
                         "Classe": d.risk_class.map(CLASS_TXT), "Score": d.risk_score, "Fournisseur dominant": d.partner_fr,
                         "Part 1er (%)": d.cr1_pct, "HHI": d.hhi, "Importations (M$)": d.total_value_usd / 1e6,
                         "Compensable (%)": d.s5_coverage_pct})
    ev2 = st.dataframe(view, hide_index=True, width="stretch", height=380, on_select="rerun", selection_mode="single-row", key="tim_table",
                       column_config={"Score": st.column_config.ProgressColumn("Score", min_value=0, max_value=100, format="%.1f", width="small"),
                                      "Produit": st.column_config.TextColumn(width="large"),
                                      "Part 1er (%)": st.column_config.NumberColumn(format="%.1f"),
                                      "HHI": st.column_config.NumberColumn(format="%.0f"), "Importations (M$)": st.column_config.NumberColumn(format="%.1f"),
                                      "Compensable (%)": st.column_config.NumberColumn(format="%.1f", help="Part de la perte compensable si le fournisseur dominant fait défaut (simulation, α = 10 %)")})
    rsel = ev2.selection.rows if ev2 is not None else []
    if rsel:
        h = view.iloc[rsel[0]].HS6
        if st.button(f"Ouvrir le dossier du produit {h}", type="primary"):
            go("produit", goto_hs6=h)
    footer()


def country_panel(k, d):
    p = PARTNERS.set_index("partner_entity_key")
    items = []
    if k in p.index:
        r = p.loc[k]
        items += [("Importations marocaines 2024", money(r.imports_usd), 0, "tous produits " + tag("obs")),
                  ("Part des approvisionnements", pct(r.import_share_pct), 0, ""),
                  ("Distance CEPII", f"{num(r.import_distance_cepii_km)} km", 0, "distance entre pays, pas une distance maritime")]
    ps = PSUP[PSUP.partner_key.eq(k)]
    psel = ps[ps.hs6.isin(d.hs6)]
    items += [("Produits surveillés fournis", num(ps.hs6.nunique()), 0, f"{money(ps.value_usd.sum())} · dont {num(psel.hs6.nunique())} dans la sélection")]
    dom = R[R.dominant_partner_key.eq(k)]
    items += [("Produits où il est dominant", num(len(dom)), 0, f"{num((dom.risk_class == 'critique').sum())} critique(s) · exposition {money(dom.dominant_exposure_usd.sum())}")]
    body = rows(items)
    if len(dom):
        body += '<div class="note" style="margin-top:10px;color:#1E2226;font-weight:600">Dépendances les plus fortes</div>'
        body += rows([(f'<span class="risk" style="background:{CLASS_COL[x.risk_class]}"></span>{H(x.hs6)} · {H(x.product_description[:40])}',
                       pct(x.cr1_pct), x.cr1_pct, f"{money(x.total_value_usd)} · compensable {pct(x.s5_coverage_pct)}") for x in dom.head(5).itertuples()], 100, INK)
        sh = SHORT[SHORT.hs6.isin(dom.hs6) & SHORT.review_status.eq("complete_ranked") & SHORT.rank_balanced.le(3)]
        sh = sh[sh.candidate_entity_key.ne(k)]
        alts = sh.groupby("candidate_entity_key").agg(n=("hs6", "nunique"), s=("score_balanced", "mean")).sort_values(["n", "s"], ascending=False).head(5)
        if len(alts):
            body += f'<div class="note" style="margin-top:10px;color:#1E2226;font-weight:600">Alternatives les plus fréquentes{tag("calc")}</div>'
            body += rows([(H(fr(a)), f"{int(r.n)} produit(s)", r.n, f"score moyen {num(r.s, 1)} / 100, top 3 de la phase 08") for a, r in alts.iterrows()],
                         alts.n.max(), GREEN)
    md(f'<div class="panel"><h4>{H(fr(k))}</h4>{body}</div>')
    b1, b2 = st.columns(2)
    sc = next((s for s, c in SCEN_COUNTRY.items() if c == k), None)
    if sc and b1.button("Simuler sa défaillance", key=f"sim_{k}", width="stretch"):
        go("lab", goto_scenario=sc)
    if len(dom) and b2.button("Dossier du 1er produit", key=f"dos_{k}", width="stretch"):
        go("produit", goto_hs6=dom.iloc[0].hs6)


# ================================================================================================= 3. SCENARIO LAB
def page_lab():
    masthead()
    ptitle("Scenario Lab", "Simulation de ruptures d'approvisionnement",
           "Cinq scénarios implémentés en phase 11. Les pertes sont réaffectées aux fournisseurs alternatifs classés en phase 08, dans la "
           "limite d'une capacité de réorientation α appliquée à leurs exportations vers des marchés tiers. Résultats simulés, non prédictifs.")
    sens = load("crisis/crisis_sensitivity.csv")
    if st.session_state.get("goto_scenario"):
        st.session_state.lab_sc = st.session_state.pop("goto_scenario")
    left, right = st.columns([1, 2.6], gap="large")
    with left:
        md('<div class="sec" style="margin-top:0;border-top:2px solid #1E2226"><h3>Paramètres</h3></div>')
        sc = st.radio("Scénario", list(SC), format_func=lambda k: SC[k][0], key="lab_sc")
        alphas = sorted(sens[sens.scenario.eq(sc)].alpha.unique())
        alpha = st.select_slider("Capacité de réorientation α", options=alphas, value=0.1 if 0.1 in alphas else alphas[0],
                                 format_func=lambda a: f"{a:.0%}", key="lab_alpha")
        s = CSUM.loc[sc]
        show_rows([("Périmètre", "", 0, SC[sc][1]),
                   ("Produits touchés", num(s.affected_products), 0, f"sur {num(IMP.priority_products)} produits surveillés"),
                   ("Part des importations surveillées perdue", pct(s.lost_share_of_priority_imports_pct), 0, ""),
                   ("Pays de substitution mobilisés", num(s.distinct_substitutes), 0, "à α = 10 %")])
        note("α est la part des exportations d'un pays alternatif vers des marchés tiers qu'il pourrait réorienter vers le Maroc. "
             "Seules les valeurs pré-calculées en phase 11 sont proposées. La référence est 10 %.")
        with st.expander("Hypothèses et limites du modèle"):
            a = load("crisis/crisis_assumptions.csv")
            show_rows([(f"<b>{H(x.id)}</b> · {H(x.assumption)}", "", 0, H(x.value)) for x in a.itertuples()])
            note("Modèle statique : pas d'effet prix, pas de délais, pas de concurrence entre importateurs, capacités indépendantes par produit. "
                 "Le corridor mer Rouge–Suez est approché par la région des fournisseurs, non par des routes observées.")
    with right:
        row = sens[(sens.scenario == sc) & np.isclose(sens.alpha, alpha)].iloc[0]
        gap = row.lost_usd - row.substituted_usd
        ledger([(money(row.lost_usd), "Importations perdues", SC[sc][1], "sim"),
                (money(row.substituted_usd), "Substitution estimée", f"α = {alpha:.0%}", "sim"),
                (money(gap), "Déficit résiduel", "à couvrir par stocks ou contrats", "sim"),
                (pct(row.coverage_pct), "Taux de couverture", "substitution / perte", "sim")])
        c1, c2 = st.columns([1.5, 1], gap="medium")
        with c1:
            sec("Décomposition de l'impact", f"α = {alpha:.0%}", "sim")
            order = ["Perte initiale", "Substitution estimée", "Déficit résiduel"]
            wf = pd.DataFrame([dict(step=order[0], start=0, end=row.lost_usd / 1e9, kind="Perte"),
                               dict(step=order[1], start=row.lost_usd / 1e9, end=gap / 1e9, kind="Substitution"),
                               dict(step=order[2], start=0, end=gap / 1e9, kind="Déficit")])
            wf["label"] = [mdusd(row.lost_usd), "− " + mdusd(row.substituted_usd), mdusd(gap)]
            wf["top"] = wf[["start", "end"]].max(axis=1)
            bars = alt.Chart(wf).mark_bar(size=54).encode(
                x=alt.X("step:N", sort=order, title=None, axis=alt.Axis(labelAngle=0, labelColor=INK, labelLimit=200)),
                y=alt.Y("start:Q", title="Md$"), y2="end:Q",
                color=alt.Color("kind:N", scale=alt.Scale(domain=["Perte", "Substitution", "Déficit"], range=[INK, GREEN, RED]), legend=None),
                tooltip=[alt.Tooltip("step:N", title="Étape"), alt.Tooltip("label:N", title="Montant")])
            lab = alt.Chart(wf).mark_text(dy=-8, fontSize=12, color=INK, fontWeight=600).encode(x=alt.X("step:N", sort=order), y="top:Q", text="label:N")
            chart((bars + lab).properties(height=270))
        with c2:
            sec("Concentration avant / après", "HHI pondéré par la valeur", "sim")
            hh = pd.DataFrame([dict(t="Avant rupture", v=s.weighted_hhi_before), dict(t=f"Après (α = {alpha:.0%})", v=row.weighted_hhi_after)])
            hh["lab"] = hh.v.map(num)
            dom_ = [0, max(hh.v.max() * 1.25, 3000)]
            b = alt.Chart(hh).mark_bar(size=30).encode(y=alt.Y("t:N", title=None, sort=None, axis=alt.Axis(labelColor=INK, labelLimit=220)),
                                                       x=alt.X("v:Q", title="HHI pondéré", scale=alt.Scale(domain=dom_), axis=alt.Axis(format="~s")),
                                                       color=alt.value(PETROL2), tooltip=[alt.Tooltip("lab:N", title="HHI")])
            rule = alt.Chart(pd.DataFrame({"x": [2500]})).mark_rule(color=ORANGE, strokeDash=[4, 3]).encode(x="x:Q")
            tx = alt.Chart(hh).mark_text(align="left", dx=5, color=INK).encode(y=alt.Y("t:N", sort=None), x="v:Q", text="lab:N")
            tx = tx + rule
            chart((b + tx).properties(height=140))
            note("Un HHI plus bas signifie des achats répartis sur davantage de pays après substitution (forte concentration au-delà de 2 500).")

        subs = load("crisis/crisis_substitute_suppliers.csv")
        sb = subs[subs.scenario.eq(sc)].merge(CENT, left_on="candidate_country_key", right_index=True, how="left")
        lost = load("crisis/crisis_lost_flows.csv")
        lf = lost[lost.scenario.eq(sc)].groupby("country_key", as_index=False).lost_usd.sum().merge(CENT, left_on="country_key", right_index=True)
        sec("Pays potentiellement mobilisables", "réallocation simulée à α = 10 % (référence de la phase 11)", "sim")
        sbi = sb.set_index("candidate_country_key")
        vals = dict(zip(sb.candidate_country_key, sb.allocated_usd))
        layer, leg = choropleth(vals, RAMP_VALUE, money, "Volume réaffecté (simulé, α = 10 %)",
                                tipf=lambda k, v: f"Volume réaffecté : {money(v)}<br>{int(sbi.products.get(k, 0))} produit(s)")
        lf["r"] = 80000 + 650000 * np.sqrt(lf.lost_usd / lf.lost_usd.max())
        lf["tip"] = [f"<b>{H(fr(k))}</b> · fournisseur touché<br>perte {money(v)}" for k, v in zip(lf.country_key, lf.lost_usd)]
        lost_l = pdk.Layer("ScatterplotLayer", lf[["lon", "lat", "r", "tip"]], id="lost", get_position=["lon", "lat"], get_radius="r",
                           get_fill_color=rgb(RED, 90), get_line_color=rgb(RED), stroked=True, line_width_min_pixels=1.5, pickable=True)
        fl = sb.dropna(subset=["lon"]).copy()
        fl["tip"] = [f"<b>{H(fr(k, n))}</b> → Maroc<br>{money(v)} réaffectés" for k, n, v in zip(fl.candidate_country_key, fl.candidate_name, fl.allocated_usd)]
        show_map([layer, lost_l, flow_layer(fl, "allocated_usd", "#BFE3C9", 10), mar_point()],
                 pdk.ViewState(latitude=28, longitude=15, zoom=1.25), 470)
        md(leg + f'<div class="legend"><span class="sw"><i style="background:{RED};opacity:.6;border-radius:50%;width:10px"></i>Fournisseur touché (surface ∝ perte)</span>'
                 '<span class="sw"><i style="background:#BFE3C9;height:3px"></i>10 premiers volumes réaffectés (schématique)</span></div>')
        map_caption()

    c1, c2 = st.columns([1.5, 1], gap="large")
    pr = load("crisis/crisis_product_results.csv")
    w = pr[pr.scenario.eq(sc) & (pr.lost_usd > 0)].sort_values("gap_usd", ascending=False)
    with c1:
        sec("Produits les plus affectés", "déficit résiduel à α = 10 % · sélectionnez une ligne pour ouvrir le dossier", "sim")
        tv = pd.DataFrame({"HS6": w.hs6, "Produit": w.product_description.str[:70], "Perte (M$)": w.lost_usd / 1e6,
                           "Substitué (M$)": w.substituted_usd / 1e6, "Déficit (M$)": w.gap_usd / 1e6, "Couvert. (%)": w.coverage_pct,
                           "Substituts": w.substitutes_used}).head(60)
        cfg = {c: st.column_config.NumberColumn(format="%.1f", width="small") for c in ["Perte (M$)", "Substitué (M$)", "Déficit (M$)", "Couvert. (%)"]}
        cfg["Produit"] = st.column_config.TextColumn(width="medium")
        cfg["Substituts"] = st.column_config.NumberColumn(width="small")
        ev = st.dataframe(tv, hide_index=True, width="stretch", height=330, on_select="rerun", selection_mode="single-row", key="lab_table", column_config=cfg)
        if ev is not None and ev.selection.rows:
            h = tv.iloc[ev.selection.rows[0]].HS6
            if st.button(f"Ouvrir le dossier du produit {h}", type="primary", key="lab_open"):
                go("produit", goto_hs6=h)
        note(f"{num((w.gap_usd > 0.5).sum())} produit(s) gardent un déficit, {num(w.status.eq('covered').sum())} sont entièrement couverts.")
    with c2:
        sec("Fournisseurs alternatifs mobilisés", "volume réaffecté, α = 10 %", "sim")
        t = sb.nlargest(8, "allocated_usd")
        show_rows([(H(fr(r.candidate_country_key, r.candidate_name)), money(r.allocated_usd), r.allocated_usd,
                    f"{int(r.products)} produit(s) · {num(r.cepii_distance_km)} km · {0 if pd.isna(r.assigned_ports) else int(r.assigned_ports)} port(s)")
                   for r in t.itertuples()], t.allocated_usd.max(), GREEN)
        sec("Recommandations associées", "produits du scénario gardant un déficit", "reco")
        gp = set(w[w.gap_usd > 0.5].hs6)
        ra = RECS[RECS.hs6.isin(gp)].groupby("action_code").hs6.nunique().sort_index()
        show_rows([(f"{H(a)} · {H(ACTION_FR.get(a, a))}", f"{n} produit(s)", n, "") for a, n in ra.items()], ra.max() if len(ra) else 1, GREEN)
        note("Règles A1–A7 de la phase 12 appliquées aux produits concernés : elles orientent l'analyse, elles ne remplacent pas une étude d'approvisionnement.")

    with st.expander("Sensibilité du taux de couverture à l'hypothèse α (5 scénarios)"):
        curve = sens[sens.scenario.isin(SC)].assign(Scénario=lambda x: x.scenario.map(lambda k: SC[k][0]))
        cs = alt.Scale(domain=[v[0] for v in SC.values()], range=[v[2] for v in SC.values()])
        ln = alt.Chart(curve).mark_line(point=alt.OverlayMarkDef(size=45, filled=True), strokeWidth=2).encode(
            x=alt.X("alpha:Q", axis=alt.Axis(format="%"), title="α"), y=alt.Y("coverage_pct:Q", title="Couverture (%)", scale=alt.Scale(zero=False)),
            color=alt.Color("Scénario:N", scale=cs),
            tooltip=["Scénario", alt.Tooltip("alpha:Q", format=".0%"), alt.Tooltip("coverage_pct:Q", format=".1f", title="Couverture (%)")])
        chart(ln.properties(height=300))
    footer()


# ================================================================================================= 4. DOSSIER PRODUIT
def page_produit():
    masthead()
    if st.session_state.get("goto_hs6"):
        st.session_state.dossier_hs6 = st.session_state.pop("goto_hs6")
    labels = dict(zip(R.hs6, R.hs6 + " · " + R.product_description.str[:90]))
    c0, c1 = st.columns([3, 1], vertical_alignment="center")
    h = c0.selectbox("Produit", list(R.hs6), format_func=lambda k: labels[k], key="dossier_hs6", label_visibility="collapsed")
    p = R[R.hs6.eq(h)].iloc[0]
    c1.markdown(f'<div class="note" style="text-align:right">Rang {int(p.risk_rank)} / {len(R)} · section {p.section}</div>', unsafe_allow_html=True)
    ptitle(f"Dossier produit · HS {p.hs6} · {p.section_lab}", H(p.product_description))
    nsup = PSUP[PSUP.hs6.eq(h)]
    gap_txt = "aucun déficit" if p.s5_gap_usd <= 0.5 else f"déficit de {money(p.s5_gap_usd)}"
    md(f'<div class="lead">{H(p.partner_fr)} fournit {pct(p.cr1_pct)} des {money(p.total_value_usd)} importés en 2024 '
       f'({num(len(nsup))} pays fournisseurs). Si ce fournisseur faisait défaut, {pct(p.s5_coverage_pct)} de la perte serait compensable '
       f'dans la simulation ({gap_txt}). Classe de risque <b style="color:{CLASS_COL[p.risk_class]}">{CLASS_TXT[p.risk_class].lower()}</b>, '
       f'score {num(p.risk_score, 1)} / 100.</div>')
    ledger([(money(p.total_value_usd), "Importations 2024", f"{num(len(nsup))} pays fournisseurs", "obs"),
            (pct(p.cr1_pct), "Part du fournisseur dominant", H(p.partner_fr), "obs"),
            (num(p.hhi), "Indice HHI", "concentration forte au-delà de 2 500", "calc"),
            (pct(p.s5_coverage_pct), "Couverture si défaillance", f"{gap_txt} · α = 10 %", "sim"),
            (pct(100 * p.corridor_import_share), "Exposition mer Rouge–Suez", "part venant de fournisseurs au-delà du corridor", "calc"),
            (num(p.risk_score, 1), f"Score de risque · {CLASS_TXT[p.risk_class]}", f"rang {int(p.risk_rank)} sur {len(R)}", "calc")])

    c1, c2 = st.columns([1, 1.25], gap="large")
    with c1:
        sec("Fournisseurs actuels", "part des importations marocaines 2024", "obs")
        t = nsup.head(10).copy()
        t["name"] = t.partner_key.map(fr)
        t["lab"] = t.share_pct.map(lambda v: num(v, 1))
        t["role"] = np.where(t["rank"].eq(1), "Fournisseur dominant", "Autres fournisseurs")
        b = alt.Chart(t).mark_bar(size=16).encode(
            y=alt.Y("name:N", sort=None, title=None, axis=alt.Axis(labelColor=INK, labelLimit=180, labelOverlap=False)),
            x=alt.X("share_pct:Q", title="Part (%)", scale=alt.Scale(domain=[0, 100])),
            color=alt.Color("role:N", scale=alt.Scale(domain=["Fournisseur dominant", "Autres fournisseurs"], range=[ORANGE, PETROL3]), title=None),
            tooltip=[alt.Tooltip("name:N", title="Pays"), alt.Tooltip("share_pct:Q", title="Part (%)", format=".1f"),
                     alt.Tooltip("value_usd:Q", title="Valeur (USD)", format=",.0f")])
        tx = alt.Chart(t).mark_text(align="left", dx=4, fontSize=11, color=INK).encode(y=alt.Y("name:N", sort=None), x="share_pct:Q",
                                                                                         text="lab:N")
        chart((b + tx).properties(height=max(140, 34 * len(t))))
        if len(nsup) > 10:
            note(f"{num(len(nsup) - 10)} autres fournisseurs représentent {pct(nsup.iloc[10:].share_pct.sum())} des importations.")
        source("BACI 2024, extrait de fact_trade_2024 par prepare_data.py (contrôlé : totaux et fournisseur dominant identiques à la phase 07).")
    with c2:
        sec("Facteurs du score de risque", "contribution pondérée de chaque indicateur", "calc")
        fd = pd.DataFrame([dict(ind=IND_LBL[k], c=p[f"contrib_{k}"], v=p[f"ind_{k}"]) for k in IND_LBL])
        fd["lab"] = fd.c.map(lambda v: num(v, 1))
        b = alt.Chart(fd).mark_bar(size=16, color=CLASS_COL[p.risk_class]).encode(
            y=alt.Y("ind:N", sort=None, title=None, axis=alt.Axis(labelColor=INK, labelLimit=220)), x=alt.X("c:Q", title="Points de score"),
            tooltip=[alt.Tooltip("ind:N", title="Indicateur"), alt.Tooltip("v:Q", title="Valeur normalisée [0–1]", format=".2f"),
                     alt.Tooltip("c:Q", title="Contribution", format=".1f")])
        tx = alt.Chart(fd).mark_text(align="left", dx=4, fontSize=11, color=INK).encode(y=alt.Y("ind:N", sort=None), x="c:Q", text="lab:N")
        chart((b + tx).properties(height=200))
        cp = load("crisis/crisis_product_results.csv")
        cpp = cp[cp.hs6.eq(h)].set_index("scenario")
        sec("Exposition aux scénarios", "part de la perte compensable, α = 10 %", "sim")
        items = []
        for s_ in SC:
            hit = s_ in cpp.index and cpp.loc[s_].lost_usd > 0
            items.append((H(SC[s_][0]), pct(cpp.loc[s_].coverage_pct) if hit else "non concerné", cpp.loc[s_].coverage_pct if hit else 0,
                          f"perte {money(cpp.loc[s_].lost_usd)} · déficit {money(cpp.loc[s_].gap_usd)}" if hit else ""))
        show_rows(items, 100, PETROL3)

    sec("Matrice des fournisseurs alternatifs", "critères disponibles dans les données intégrées (phase 08)", "calc")
    al = SHORT[SHORT.hs6.eq(h)].sort_values("rank_balanced").copy()
    if len(al):
        mat = pd.DataFrame({
            "Rang": al.rank_balanced, "Pays": [fr(k, n) for k, n in zip(al.candidate_entity_key, al.candidate_name)], "Score": al.score_balanced,
            "Export. marchés tiers (M$)": al.third_market_exports_usd / 1e6,
            "Mobilisable α = 10 % (M$)": 0.1 * al.third_market_exports_usd / 1e6,
            "Ventes au Maroc (M$)": al.current_case_import_usd / 1e6, "Distance CEPII (km)": al.cepii_distance_km,
            "Stabilité (WGI)": al.wgi_pv, "Logistique (LPI)": al.wdi_lpi, "Sites portuaires": al.listed_port_sites,
            "Classement stable": al.stable_top_k.astype(str).eq("True")})
        st.dataframe(mat, hide_index=True, width="stretch", height=min(420, 38 + 35 * len(mat)),
                     column_config={"Score": st.column_config.ProgressColumn("Score équilibré", min_value=0, max_value=100, format="%.1f"),
                                    "Export. marchés tiers (M$)": st.column_config.NumberColumn(format="%.1f", help="Capacité exportatrice observée (BACI 2024), hors Maroc"),
                                    "Mobilisable α = 10 % (M$)": st.column_config.NumberColumn(format="%.1f", help="Hypothèse de la phase 11 : 10 % des exportations vers des marchés tiers. Calculé, non observé."),
                                    "Ventes au Maroc (M$)": st.column_config.NumberColumn(format="%.1f"),
                                    "Distance CEPII (km)": st.column_config.NumberColumn(format="%.0f"),
                                    "Stabilité (WGI)": st.column_config.NumberColumn(format="%.2f", help="WGI Political Stability, de −2,5 à +2,5 environ"),
                                    "Logistique (LPI)": st.column_config.NumberColumn(format="%.2f", help="Logistics Performance Index, de 1 à 5")})
        note("La capacité exportatrice observée n'est pas une capacité supplémentaire disponible. La colonne « mobilisable » applique "
             "l'hypothèse α = 10 % de la simulation : c'est un ordre de grandeur à valider auprès des fournisseurs.")
    else:
        note("Aucun fournisseur alternatif en liste restreinte pour ce produit.")

    sec("Recommandations de diversification", "règles A1–A7 déclenchées pour ce produit", "reco")
    rp = RECS[RECS.hs6.eq(h)]
    show_rows([(f"<b>{H(x.action_code)} · {H(ACTION_FR.get(x.action_code, x.action))}</b>", "", 0,
                f"Déclencheur : {H(x.trigger)}<br>Éléments : {H(str(x.evidence)[:300])}") for x in rp.itertuples()])
    b1, b2, _ = st.columns([1, 1, 2])
    if b1.button("Voir le fournisseur dans Trade Intelligence", width="stretch"):
        go("tim", goto_country=p.dominant_partner_key)
    if b2.button("Interroger l'assistant sur ce produit", width="stretch"):
        go("assistant", pending_q=p.hs6)
    footer()


# ================================================================================================= 5. SPATIAL INTELLIGENCE
def circle(lon, lat, km, n=160):
    d, la1, lo1 = km / 6371.0, math.radians(lat), math.radians(lon)
    out = []
    for i in range(n + 1):
        b = 2 * math.pi * i / n
        la2 = math.asin(math.sin(la1) * math.cos(d) + math.cos(la1) * math.sin(d) * math.cos(b))
        lo2 = lo1 + math.atan2(math.sin(b) * math.sin(d) * math.cos(la1), math.cos(d) - math.sin(la1) * math.sin(la2))
        out.append([math.degrees(lo2), math.degrees(la2)])
    return out


def page_spatial():
    masthead()
    ptitle("Spatial Intelligence", "Infrastructures portuaires et requêtes spatiales Apache Sedona",
           f"{num(SQ.port_sites)} sites portuaires (World Port Index) croisés avec {num(SQ.territories)} territoires (Natural Earth). "
           "Chaque vue correspond à une opération exécutée en phase 09 ; les résultats sont lus dans ses rapports.")
    op = st.segmented_control("Opération", ["Jointure spatiale", "Requête par fenêtre", "Requête de distance", "Plus proches voisins", "Agrégation spatiale"],
                              default="Jointure spatiale", key="sp_op") or "Jointure spatiale"
    left, right = st.columns([2.45, 1], gap="medium")
    P = PORTS.copy()
    P["cat"] = np.where(P.assignment_method.eq("spatial_contains"), "Dans un polygone (ST_Contains)",
                        np.where(P.assignment_method.str.contains("nearest", na=False), "Rattaché à la côte ≤ 10 km", "Non rattaché"))
    catcol = {"Dans un polygone (ST_Contains)": PETROL3, "Rattaché à la côte ≤ 10 km": AMBER, "Non rattaché": RED}
    P["c"] = P.cat.map(lambda c: rgb(catcol[c], 215))
    P["tip"] = ("<b>" + P.port_name.map(H) + "</b> (" + P.harbor_size.fillna("taille inconnue").map(H) + ")<br>" + P.cat + "<br>" +
                P.assigned_territory.fillna("—").map(H))
    BG = pdk.Layer("ScatterplotLayer", P[["lon", "lat"]], get_position=["lon", "lat"], get_radius=300, radius_min_pixels=1.5, radius_max_pixels=3, get_fill_color=[140, 150, 152, 110])
    if op == "Jointure spatiale":
        with right:
            disp = st.radio("Affichage", ["Points individuels", "Densité (agrégation selon le zoom)"], key="sp_disp")
            q = load("spatial_queries/spatial_join_quality.csv")
            qd = dict(zip(q.metric, q.value))
            tot = qd.get("ports_total", 1)
            body = rows([("Ports traités", num(tot), 0, ""),
                         ("ST_Contains (point dans polygone)", num(qd.get("matched_st_contains", 0)), qd.get("matched_st_contains", 0), pct(100 * qd.get("matched_st_contains", 0) / tot)),
                         ("Règle côtière ≤ 10 km", num(qd.get("coastal_assigned_<=10km", 0)), qd.get("coastal_assigned_<=10km", 0), "polygones simplifiés au trait de côte"),
                         ("Non rattachés (conservés)", num(qd.get("unassigned_after_coastal_rule", 0)), qd.get("unassigned_after_coastal_rule", 0), "listés dans le rapport qualité"),
                         ("Territoire ≠ code pays source", num(qd.get("different_territory", 0)), qd.get("different_territory", 0), "incohérences documentées")], tot, PETROL3)
            md(f'<div class="panel"><h4>Couverture de la jointure</h4>{body}</div>')
            un = load("spatial_queries/spatial_join_unmatched_ports.csv")
            st.download_button("Télécharger les ports hors ST_Contains", un.to_csv(index=False).encode("utf-8"),
                               "spatial_join_unmatched_ports.csv", "text/csv", width="stretch")
            note("Les ports non appariés par ST_Contains restent dans le rapport ; ils sont rattachés au polygone le plus proche "
                 "s'il est à moins de 10 km, les autres restent explicitement non rattachés.")
        with left:
            if disp.startswith("Points"):
                lay = pdk.Layer("ScatterplotLayer", P[["lon", "lat", "c", "tip"]], id="ports", get_position=["lon", "lat"], get_radius=14000,
                                radius_min_pixels=1.8, get_fill_color="c", pickable=True)
            else:
                lay = pdk.Layer("ScreenGridLayer", P[["lon", "lat"]], id="grid", get_position=["lon", "lat"], cell_size_pixels=16, opacity=0.85,
                                color_range=[rgb(c)[:3] for c in RAMP_VALUE] + [[245, 242, 235]])
            show_map([lay], pdk.ViewState(latitude=25, longitude=10, zoom=1.2), 600)
            if disp.startswith("Points"):
                md('<div class="legend"><span class="ttl">Résultat du rattachement</span>' + "".join(
                    f'<span class="sw"><i style="background:{c};width:10px;border-radius:50%"></i>{k} ({num((P.cat == k).sum())})</span>' for k, c in catcol.items()) + "</div>")
            else:
                md('<div class="legend"><span class="ttl">Ports par cellule de 16 px</span>' + "".join(f'<span class="sw"><i style="background:{c}"></i></span>' for c in RAMP_VALUE)
                   + '<span>faible → élevé ; les cellules se recalculent à chaque niveau de zoom</span></div>')
            source("World Port Index (NGA) ; Natural Earth 5.1.1 ; phase 09 (ST_Contains, jointure par diffusion indexée).")
    elif op == "Requête par fenêtre":
        zones = load("spatial_queries/strategic_zones_definition.csv")
        zsum = load("spatial_queries/range_query_strategic_zones_summary.csv")
        zp = load("spatial_queries/range_query_strategic_zone_ports.csv")
        zones = zones.merge(zsum[["zone_id", "ports", "territories", "ports_with_container_facility"]], on="zone_id")
        zn = zones.set_index("zone_id").zone_name
        with right:
            zsel = st.selectbox("Détroit ou passage", ["Tous"] + list(zones.zone_id), format_func=lambda z: "Les 8 zones" if z == "Tous" else zn[z], key="sp_zone")
            zz = zsum.sort_values("ports", ascending=False)
            body = rows([(H(z.zone_name[:42]), num(z.ports), z.ports, f"{int(z.territories)} territoire(s) · {int(z.ports_with_container_facility)} avec terminal conteneurs")
                         for z in zz.itertuples()], zz.ports.max(), PETROL3)
            md(f'<div class="panel"><h4>Ports dans les fenêtres</h4>{body}</div>')
            pc = load("spatial_queries/range_query_predicate_comparison.csv")
            note("Contrôle des prédicats sur Gibraltar : " + " ; ".join(f"{H(x.predicate)} = {x.ports}" for x in pc.itertuples())
                 + ". Résultats identiques : aucun port ne se trouve sur une limite de fenêtre.")
        with left:
            z = (zones if zsel == "Tous" else zones[zones.zone_id.eq(zsel)]).copy()
            z["poly"] = [[[a, b], [c, b], [c, d], [a, d]] for a, b, c, d in zip(z.min_lon, z.min_lat, z.max_lon, z.max_lat)]
            z["tip"] = "<b>" + z.zone_name.map(H) + "</b><br>" + z.strategic_role.map(H) + "<br>" + z.ports.astype(str) + " ports"
            pz = (zp if zsel == "Tous" else zp[zp.zone_id.eq(zsel)]).copy()
            pz["tip"] = "<b>" + pz.port_name.map(H) + "</b><br>" + pz.zone_name.map(H)
            extra = []
            if zsel == "Tous":
                view = pdk.ViewState(latitude=25, longitude=30, zoom=1.3)
            else:
                r0 = z.iloc[0]
                span = max(r0.max_lon - r0.min_lon, r0.max_lat - r0.min_lat)
                zoom = 6.2 if span < 3 else 5.2 if span < 6 else 4.4
                view = pdk.ViewState(latitude=(r0.min_lat + r0.max_lat) / 2, longitude=(r0.min_lon + r0.max_lon) / 2, zoom=zoom)
                km = 50 if zoom > 6 else 100 if zoom > 5 else 200
                extra = scale_bar(r0.min_lon, r0.min_lat - 0.08 * span - 0.2, km)
            show_map([BG, pdk.Layer("PolygonLayer", z[["poly", "tip"]], id="zones", get_polygon="poly", get_fill_color=rgb(AMBER, 45), get_line_color=rgb(AMBER),
                                    line_width_min_pixels=1.5, pickable=True),
                      pdk.Layer("ScatterplotLayer", pz[["lon", "lat", "tip"]], id="zp", get_position=["lon", "lat"], get_radius=9000, radius_min_pixels=3.5,
                                get_fill_color=rgb("#F5F2EB"), get_line_color=rgb(PETROL), stroked=True, pickable=True)] + extra, view, 600)
            md(f'<div class="legend"><span class="sw"><i style="background:{AMBER};opacity:.6"></i>Fenêtre de requête (enveloppe lon/lat)</span>'
               f'<span class="sw"><i style="background:#F5F2EB;width:10px;border-radius:50%;border:1px solid {PETROL}"></i>Port retenu par ST_Contains</span>'
               '<span class="sw"><i style="background:#8C9698;width:10px;border-radius:50%"></i>Autres ports</span></div>')
            source("phase 09 : 8 fenêtres rectangulaires définies par l'équipe ; ST_Contains, ST_Within et ST_Intersects comparés.")
    elif op in ("Requête de distance", "Plus proches voisins"):
        near = load("spatial_queries/distance_query_ports_within_max_radius.csv")
        knn = load("spatial_queries/knn_reference_port.csv")
        with right:
            if op == "Requête de distance":
                radius = st.select_slider("Rayon autour de Tanger Med", [500, 1000, 2000], value=1000, format_func=lambda r: f"{num(r)} km", key="sp_r")
                rc = load("spatial_queries/distance_query_radius_counts.csv").set_index("radius_km")
                body = rows([(f"≤ {num(r)} km", f"{num(x.st_dwithin_spheroid)} ports", x.st_dwithin_spheroid, f"{int(x.territories)} territoire(s) · {int(x.large_or_medium)} grands ou moyens")
                             for r, x in rc.iterrows()], rc.st_dwithin_spheroid.max(), PETROL3)
                md(f'<div class="panel"><h4>Résultat de ST_DWithin (sphéroïde)</h4>{body}</div>')
                dc = load("spatial_queries/distance_function_comparison.csv")
                if len(dc):
                    x = dc.iloc[0]
                    note(f"Contrôle des fonctions de distance (Tanger Med → Casablanca) : ST_Distance en degrés {num(x.st_distance_degrees, 2)}°, "
                         f"soit {num(x.naive_degrees_x_111km, 1)} km par conversion naïve (biaisée) ; sphère {num(x.sphere_km, 1)} km ; "
                         f"sphéroïde {num(x.spheroid_km, 1)} km. Le sphéroïde WGS84 est retenu.")
            else:
                body = rows([(f"{int(k.rank)}. {H(k.port_name)}", f"{num(k.distance_km, 1)} km", k.distance_km, H(fr(k.source_country_key, k.source_country_name)))
                             for k in knn.itertuples()], knn.distance_km.max(), PETROL3)
                md(f'<div class="panel"><h4>5 plus proches voisins de Tanger Med</h4>{body}</div>')
                note(f"Méthode : {H(knn.method.iloc[0])} ; résultat confirmé par un calcul exact (rapport knn_reference_port_exact_check).")
                ka = load("spatial_queries/knn_all_case_ports.csv")
                if len(ka):
                    cps = sorted(ka.case_port.unique())
                    cp = st.selectbox("Autre port marocain de référence", cps, key="sp_case")
                    kk = ka[ka.case_port.eq(cp)].sort_values("rank")
                    show_rows([(f"{int(k.rank)}. {H(k.port_name)}", f"{num(k.distance_km, 1)} km", 0, H(fr(k.source_country_key, k.source_country_name))) for k in kk.itertuples()])
            note("Distances géodésiques sur l'ellipsoïde WGS84 : ce ne sont pas des distances maritimes.")
        with left:
            if op == "Requête de distance":
                nn = near[near.distance_km <= radius].copy()
                bands = {"0–500 km": "#DCE6CF", "500–1000 km": "#8DB8AA", "1000–2000 km": "#4F8F8F"}
                nn["c"] = nn.distance_band.map(lambda b: rgb(bands.get(b, "#888888"), 230))
                nn["tip"] = ("<b>" + nn.port_name.map(H) + "</b> · " + nn.source_country_key.map(lambda k: H(fr(k))) + "<br>"
                             + nn.distance_km.map(lambda v: num(v, 1)) + " km (sphéroïde)")
                rings = pd.DataFrame([{"path": circle(TM.lon, TM.lat, k)} for k in (500, 1000, 2000) if k <= radius])
                rl = pd.DataFrame([{"p": circle(TM.lon, TM.lat, k)[0], "t": f"{num(k)} km"} for k in (500, 1000, 2000) if k <= radius])
                zoom = {500: 4.7, 1000: 3.9, 2000: 3.0}[radius]
                km = {500: 200, 1000: 300, 2000: 500}[radius]
                show_map([pdk.Layer("PathLayer", rings, get_path="path", get_color=[237, 234, 226, 200], width_min_pixels=1.2),
                          pdk.Layer("TextLayer", rl, get_position="p", get_text="t", get_color=[237, 234, 226, 255], get_size=12, get_pixel_offset=[0, -10]),
                          pdk.Layer("ScatterplotLayer", nn[["lon", "lat", "c", "tip"]], id="near", get_position=["lon", "lat"], get_radius=7000,
                                    radius_min_pixels=2.5, get_fill_color="c", pickable=True),
                          point(TM.lon, TM.lat, "<b>Tanger Med</b> (MAPTM)", ORANGE, 18000, "tm")] +
                         scale_bar(TM.lon - radius / 95, TM.lat - radius / 125, km),
                         pdk.ViewState(latitude=float(TM.lat), longitude=float(TM.lon), zoom=zoom), 600)
                md('<div class="legend"><span class="ttl">Ports étrangers</span>' + "".join(f'<span class="sw"><i style="background:{c};width:10px;border-radius:50%"></i>{b}</span>' for b, c in bands.items())
                   + f'<span class="sw"><i style="background:{ORANGE};width:10px;border-radius:50%"></i>Tanger Med</span><span>cercles géodésiques ; barre d\'échelle valable à cette latitude</span></div>')
            else:
                knn = knn.copy()
                knn["src"] = [[float(TM.lon), float(TM.lat)]] * len(knn)
                knn["dst"] = knn[["lon", "lat"]].values.tolist()
                knn["tip"] = "n° " + knn["rank"].astype(str) + " <b>" + knn.port_name.map(H) + "</b><br>" + knn.distance_km.map(lambda v: num(v, 1)) + " km"
                knn["lab"] = knn["rank"].astype(str)
                show_map([BG, pdk.Layer("LineLayer", knn[["src", "dst", "tip"]], id="knn", get_source_position="src", get_target_position="dst",
                                        get_color=rgb("#F5F2EB"), get_width=2, pickable=True),
                          pdk.Layer("ScatterplotLayer", knn[["lon", "lat", "tip"]], get_position=["lon", "lat"], get_radius=600, radius_min_pixels=5,
                                    get_fill_color=rgb("#F5F2EB"), pickable=True),
                          pdk.Layer("TextLayer", knn[["lon", "lat", "lab"]], get_position=["lon", "lat"], get_text="lab", get_color=[245, 242, 235, 255],
                                    get_size=13, get_pixel_offset=[12, -10]),
                          point(TM.lon, TM.lat, "<b>Tanger Med</b>", ORANGE, 900, "tm")] + scale_bar(-6.9, 35.45, 25),
                         pdk.ViewState(latitude=36.15, longitude=-5.75, zoom=7.9), 600)
                md(f'<div class="legend"><span class="sw"><i style="background:#F5F2EB;height:3px"></i>Segment vers le k-ième voisin (distance géodésique)</span>'
                   f'<span class="sw"><i style="background:{ORANGE};width:10px;border-radius:50%"></i>Tanger Med</span></div>')
            source("phase 09 : ST_DWithin (sphéroïde) et ST_KNN natifs de Sedona.")
    else:
        agg = load("spatial_queries/aggregation_ports_by_territory.csv")
        reg = load("spatial_queries/aggregation_ports_by_region.csv")
        with right:
            rr = reg.sort_values("ports_inclusive", ascending=False).head(10)
            body = rows([(H(r.subregion), num(r.ports_inclusive), r.ports_inclusive, f"{int(r.territories_with_ports)} territoire(s) avec ports · {pct(r.share_world_ports_pct)}")
                         for r in rr.itertuples()], rr.ports_inclusive.max(), PETROL3)
            md(f'<div class="panel"><h4>Ports par sous-région</h4>{body}</div>')
            note("Agrégation spatiale (regroupement par territoire après la jointure) ; « inclusif » = ST_Contains + règle côtière.")
        with left:
            vals = dict(zip(agg.country_key, agg.ports_inclusive))
            layer, leg = choropleth(vals, RAMP_VALUE, lambda v: num(v), "Ports rattachés par territoire (calculé)",
                                    tipf=lambda k, v: f"{num(v)} port(s) rattaché(s)")
            show_map([layer], pdk.ViewState(latitude=25, longitude=10, zoom=1.2), 600)
            md(leg)
            source("phase 09 : agrégation des résultats de la jointure spatiale.")
    note("Index spatiaux et stratégies de jointure : voir Méthode & performance (phase 10).")
    footer()


# ================================================================================================= 6. MÉTHODE & PERFORMANCE
PERF_LBL = {"nested_loop_no_spatial_opt": "Boucle imbriquée (référence)", "broadcast_auto_planner": "Diffusion, choix du planificateur",
            "broadcast_index_on_polygons": "Diffusion, index sur les polygones", "broadcast_index_on_points": "Diffusion, index sur les points",
            "partitioned_kdbtree_index_on_points": "KDB-tree, index sur les points", "partitioned_kdbtree_index_on_polygons": "KDB-tree, index sur les polygones",
            "partitioned_quadtree_index_on_polygons": "Quadtree, index sur les polygones", "contains_original": "ST_Contains, polygones originaux",
            "intersects_original": "ST_Intersects, polygones originaux", "contains_subdivided": "ST_Contains, polygones subdivisés",
            "intersects_subdivided": "ST_Intersects, polygones subdivisés", "partitioned_kdbtree_index": "KDB-tree + index",
            "partitioned_quadtree_index": "Quadtree + index", "partitioned_kdbtree_noindex": "KDB-tree sans index",
            "no_cache": "Sans cache", "inputs_cached": "Entrées en cache", "result_cached": "Résultat en cache"}


def page_perf():
    masthead()
    ptitle("Méthode & performance", "Pipeline Spark + Apache Sedona et benchmarks mesurés",
           "Architecture du traitement, volumes, stratégies de partitionnement et d'indexation, benchmarks de la phase 10 et contrôles "
           "d'intégrité. Toutes les valeurs sont lues dans les rapports enregistrés.")
    md('<div class="diagram">'
       '<div class="st"><b>00–01 Sources</b><span>BACI 2024, GeoDist, WGI, WDI, World Port Index, Natural Earth</span></div>'
       '<div class="st"><b>02–04 Spark</b><span>profilage, nettoyage, harmonisation des codes pays et produits</span></div>'
       '<div class="st"><b>05 Intégration</b><span>tables de faits et dimensions Parquet</span></div>'
       '<div class="st"><b>06–08 Analyse</b><span>profil commercial, concentration, fournisseurs alternatifs</span></div>'
       '<div class="st"><b>09–10 Sedona</b><span>jointure, fenêtre, distance, KNN, agrégation ; benchmarks</span></div>'
       '<div class="st"><b>11–12 Décision</b><span>scénarios, score de risque, règles, assistant</span></div>'
       '<div class="st"><b>Plateforme</b><span>lecture des rapports, aucun recalcul</span></div></div>')
    tr = trade_rows()
    geo_c = load("performance/performance_geometry_complexity.csv")
    alt_s = load("alternatives/global_alternatives_summary.csv")
    ledger([(num(tr["fact_trade_2024"]) if tr["fact_trade_2024"] else "—", "Flux BACI 2024 intégrés", "lignes exportateur × importateur × produit", "obs"),
            (num(tr["fact_bilateral_2024"]) if tr["fact_bilateral_2024"] else "—", "Paires bilatérales", "agrégées tous produits", "obs"),
            (num(SQ.port_sites), "Sites portuaires", f"{num(SQ.territories)} territoires (polygones)", "obs"),
            (num(geo_c.iloc[0].vertices), "Sommets des polygones", f"subdivisés en {num(geo_c.iloc[1].pieces)} morceaux de {num(geo_c.iloc[1].max_vertices)} sommets au plus", "obs"),
            (num(alt_s.iloc[0].observed_non_dominant_candidates), "Couples fournisseur–produit évalués", f"{num(alt_s.iloc[0].ranked_candidates)} classés avec un score complet", "calc")])

    c1, c2 = st.columns([1, 1], gap="large")
    with c1:
        sec("Rôle des composants")
        show_rows([("<b>Apache Spark 4.0.1</b>", "traitement distribué", 0, "lecture des 10,6 millions de flux, agrégations, jointures tabulaires, écriture Parquet"),
                   ("<b>Apache Sedona 1.9.1</b>", "SQL spatial", 0, "géométries, ST_Contains, ST_DWithin, ST_KNN, index R-tree et Quadtree, partitionnement KDB-tree"),
                   ("<b>pandas</b>", "phases 11–12", 0, "511 produits et environ 68 000 groupes : un volume qui ne justifie pas Spark"),
                   ("<b>Streamlit, PyDeck, Altair</b>", "restitution", 0, "lecture des rapports ; extraction légère et contrôlée par prepare_data.py")])
    with c2:
        sec("Conditions expérimentales")
        env = load("performance/performance_environment.csv")
        show_rows([(H(x.item), str(x.value), 0, "") for x in env.itertuples() if "UI" not in str(x.item)])
        envd = dict(zip(env.item, env.value))
        master, cores = str(envd.get("Spark master", "")), str(envd.get("Cœurs d'exécution", ""))
        if master.startswith("local[1]") and cores not in ("", "1"):
            note(f"Point de vigilance : le rapport indique un master « {H(master)} » et {H(cores)} cœurs d'exécution. Ces deux valeurs ne "
                 "décrivent pas le même parallélisme ; la configuration effective doit être confirmée dans le notebook 10 avant toute "
                 "comparaison externe. Les gains relatifs entre stratégies restent comparables entre eux.")

    sec("E1 · Jointure ports × territoires, polygones originaux", "temps médian des répétitions · échelle logarithmique", "obs")
    e1 = PERF[PERF.experiment.eq("E1")].copy()
    e1["Stratégie"] = e1.config.map(lambda c: PERF_LBL.get(c, c))
    e1["base"] = 0.1
    e1["best"] = np.where(e1.median_s.eq(e1.median_s.min()), "Meilleure stratégie", "Autres stratégies")
    srt = alt.EncodingSortField("median_s", order="ascending")
    b = alt.Chart(e1).mark_bar(size=18).encode(
        y=alt.Y("Stratégie:N", sort=srt, title=None, axis=alt.Axis(labelColor=INK, labelLimit=300)),
        x=alt.X("median_s:Q", scale=alt.Scale(type="log", domain=[0.1, 200]), title="Temps médian (s, log)"), x2="base:Q",
        color=alt.Color("best:N", scale=alt.Scale(domain=["Meilleure stratégie", "Autres stratégies"], range=[PETROL2, "#B9B2A3"]), title=None),
        tooltip=["Stratégie", alt.Tooltip("median_s:Q", format=".2f", title="Médiane (s)"), alt.Tooltip("cold_s:Q", format=".2f", title="1re exécution (s)"),
                 alt.Tooltip("cv_pct:Q", format=".1f", title="CV (%)"), alt.Tooltip("n_warm:Q", title="Répétitions")])
    tx = alt.Chart(e1).mark_text(align="left", dx=5, color=INK, fontSize=11).encode(y=alt.Y("Stratégie:N", sort=srt), x="median_s:Q",
                                                                                      text=alt.Text("median_s:Q", format=".2f"))
    chart((b + tx).properties(height=alt.Step(30)))
    best = e1.loc[e1.median_s.idxmin()]
    ref = e1[e1.config.eq("nested_loop_no_spatial_opt")].iloc[0]
    note(f"Toutes les configurations renvoient {num(int(ref.rows))} paires. L'index construit sur les polygones diffusés ramène la jointure de "
         f"{num(ref.median_s, 1)} s à {num(best.median_s, 2)} s (× {num(ref.median_s / best.median_s, 0)}). Indexer les points, ou laisser le "
         "planificateur choisir, ne procure presque aucun gain : c'est le côté indexé qui détermine la performance.")
    hv = PERF[PERF.cv_pct > 10]
    if len(hv):
        note("Dispersion élevée (coefficient de variation supérieur à 10 %) pour " + ", ".join(
            f"{H(x.experiment)} {H(PERF_LBL.get(x.config, x.config))}{' ×' + str(int(x.scale)) if x.scale != 1 else ''} ({num(x.cv_pct, 1)} %)"
            for x in hv.itertuples()) + ". Ces médianes reposent sur 2 à 4 répétitions : à lire comme des ordres de grandeur.")

    c1, c2 = st.columns(2, gap="large")
    with c1:
        sec("E3 · Montée en charge", "polygones subdivisés · points dupliqués ×1, ×10, ×50", "obs")
        e3 = PERF[PERF.experiment.eq("E3")].copy()
        e3["Stratégie"] = e3.config.map(lambda c: PERF_LBL.get(c, c))
        dom = list(e3.Stratégie.unique())
        ln = alt.Chart(e3).mark_line(point=alt.OverlayMarkDef(size=40, filled=True), strokeWidth=2).encode(
            x=alt.X("scale:Q", title="Facteur d'échelle des points", scale=alt.Scale(type="log"), axis=alt.Axis(values=[1, 10, 50])),
            y=alt.Y("median_s:Q", title="Temps médian (s)"),
            color=alt.Color("Stratégie:N", scale=alt.Scale(domain=dom, range=["#1F5F68", "#4C6A92", "#A8863A", "#3A3F45"][:len(dom)])),
            tooltip=["Stratégie", "scale:Q", alt.Tooltip("median_s:Q", format=".2f")])
        chart(ln.properties(height=250))
        sec("E4 · Partitionnement", "×50", "obs")
        e4 = PERF[PERF.experiment.isin(["E4a", "E4b"])].copy()
        e4["Configuration"] = [f"Diffusion, {c.split('_')[2]} partitions Spark" if c.startswith("broadcast") else f"KDB-tree, {c.split('_')[-1]} partitions spatiales"
                               for c in e4.config]
        b4 = alt.Chart(e4).mark_bar(size=14, color=PETROL3).encode(y=alt.Y("Configuration:N", sort=None, title=None, axis=alt.Axis(labelColor=INK, labelLimit=260, labelOverlap=False)),
                                                                     x=alt.X("median_s:Q", title="Temps médian (s)"),
                                                                     tooltip=["Configuration", alt.Tooltip("median_s:Q", format=".2f"), alt.Tooltip("shuffle_write_mb:Q", format=".1f", title="Shuffle (Mo)")])
        chart(b4.properties(height=alt.Step(24)))
        note("Sur une seule machine, multiplier les partitions ajoute surtout du coût d'ordonnancement ; le nombre de partitions spatiales a peu d'effet.")
    with c2:
        sec("E5 · Effet du cache", "×50 · échelle logarithmique", "obs")
        e5 = PERF[PERF.experiment.eq("E5")].copy()
        e5["Configuration"] = e5.config.map(lambda c: PERF_LBL.get(c, c))
        e5["base"] = 0.01
        b5 = alt.Chart(e5).mark_bar(size=22, color=PETROL2).encode(y=alt.Y("Configuration:N", sort=None, title=None, axis=alt.Axis(labelColor=INK)),
                                                                     x=alt.X("median_s:Q", scale=alt.Scale(type="log", domain=[0.01, 20]), title="Temps médian (s, log)"), x2="base:Q",
                                                                     tooltip=["Configuration", alt.Tooltip("median_s:Q", format=".3f")])
        t5 = alt.Chart(e5).mark_text(align="left", dx=5, color=INK).encode(y=alt.Y("Configuration:N", sort=None), x="median_s:Q", text=alt.Text("median_s:Q", format=".2f"))
        chart((b5 + t5).properties(height=alt.Step(34)))
        sec("E6 · API RDD : décomposition du temps", "×50", "obs")
        e6 = load("performance/performance_rdd_stage_medians.csv")
        if len(e6):
            e6l = e6.melt(id_vars="config", value_vars=["partitioning_s", "index_build_s", "query_s"], var_name="étape", value_name="s")
            e6l["étape"] = e6l["étape"].map({"partitioning_s": "1 Partitionnement", "index_build_s": "2 Construction de l'index", "query_s": "3 Requête"})
            e6l["config"] = e6l.config.map({"rdd_kdbtree_noindex": "KDB-tree sans index", "rdd_kdbtree_rtree": "KDB-tree + R-tree",
                                            "rdd_quadtree_quadtree": "Quadtree + Quadtree"}).fillna(e6l.config)
            b6 = alt.Chart(e6l).mark_bar(size=20, stroke=IVORY, strokeWidth=1.5).encode(
                y=alt.Y("config:N", title=None, axis=alt.Axis(labelColor=INK, labelOverlap=False, labelLimit=200)), x=alt.X("s:Q", title="Secondes", stack="zero"),
                color=alt.Color("étape:N", scale=alt.Scale(domain=["1 Partitionnement", "2 Construction de l'index", "3 Requête"], range=["#B9B2A3", PETROL3, PETROL]), title=None),
                order=alt.Order("étape:N"), tooltip=["config", "étape", alt.Tooltip("s:Q", format=".2f")])
            chart(b6.properties(height=alt.Step(36)))
        sec("E2 · Prédicat et géométrie", "×1, index sur les polygones", "obs")
        e2 = PERF[PERF.experiment.eq("E2")]
        show_rows([(H(PERF_LBL.get(x.config, x.config)), f"{num(x.median_s, 2)} s", x.median_s, "") for x in e2.itertuples()], e2.median_s.max(), PETROL3)

    sec("Contrôles d'intégrité", "tests automatiques enregistrés par phase")
    phases = [("Nettoyage (03)", "cleaning/global_cleaning_checks.csv"), ("Harmonisation (04)", "harmonization/global_harmonization_checks.csv"),
              ("Intégration (05)", "integration/global_integration_checks.csv"), ("Exploration (06)", "exploration/exploration_checks.csv"),
              ("Dépendance (07)", "dependency/dependency_checks.csv"), ("Alternatives (08)", "alternatives/alternatives_checks.csv"),
              ("Requêtes spatiales (09)", "spatial_queries/spatial_queries_checks.csv"), ("Performance (10)", "performance/performance_checks.csv"),
              ("Crises (11)", "crisis/crisis_checks.csv"), ("Recommandations (12)", "recommendations/recommendation_checks.csv")]
    tab = []
    for lab, f in phases:
        c = load(f)
        if len(c) and "passed" in c:
            ok = int(c.passed.astype(str).str.lower().eq("true").sum())
            tab.append(dict(Phase=lab, Réussis=ok, Total=len(c), Statut="conforme" if ok == len(c) else "à examiner"))
        else:
            tab.append(dict(Phase=lab, Réussis=None, Total=None, Statut="rapport introuvable"))
    pc_ = local("prepare_checks.csv")
    if len(pc_):
        ok = int(pc_.passed.astype(str).str.lower().eq("true").sum())
        tab.append(dict(Phase="Extraction plateforme (prepare_data.py)", Réussis=ok, Total=len(pc_), Statut="conforme" if ok == len(pc_) else "à examiner"))
    tdf = pd.DataFrame(tab)
    c1, c2 = st.columns([1.3, 1], gap="large")
    with c1:
        st.dataframe(tdf, hide_index=True, width="stretch", height=38 + 35 * len(tdf))
    with c2:
        note(f"{num(tdf.Réussis.sum())} contrôles réussis sur {num(tdf.Total.sum())}. Ils vérifient notamment la réconciliation des lignes BACI, "
             "l'unicité des clés, la cohérence des agrégats entre phases, l'identité des résultats entre stratégies de jointure (E1) et la "
             "conservation de la valeur dans les simulations (perte = substitution + déficit).")
        with st.expander("Figures du notebook 10"):
            for f in ["01_join_strategies_predicates", "02_scaling_broadcast_vs_partitioned", "03_partitioning_and_cache", "04_rdd_stages_and_shuffle"]:
                p_ = ANA / "performance" / f"{f}.png"
                if p_.exists():
                    st.image(str(p_), width="stretch")
    footer()


# ================================================================================================= 7. RESEARCH WORKSPACE
def show_text(text, lang):
    text = text.replace("$", "\\$")
    if lang in RTL:
        st.markdown(f'<div dir="rtl" style="text-align:right">\n\n{text}\n\n</div>', unsafe_allow_html=True)
    else:
        st.markdown(text)


def run_query(q):
    a = dict(assistant().ask(q))
    a["bad"] = ungrounded_numbers(a)
    st.session_state.setdefault("notes", []).insert(0, a)
    st.session_state.active_note = 0


LINK_LBL = {"produit": "Ouvrir le dossier produit", "crise": "Ouvrir dans le Scenario Lab", "dependances": "Voir dans Trade Intelligence",
            "perf": "Voir Méthode & performance"}


def page_assistant():
    masthead()
    ptitle("Research Workspace", "Interroger les résultats du projet",
           "Réponses construites uniquement à partir des tables du pipeline et structurées en constat, données, interprétation, "
           "recommandations, sources et limites. Questions acceptées en français, anglais, arabe ou darija ; les sujets hors périmètre "
           "sont refusés et aucune prévision n'est produite.")
    if "notes" not in st.session_state:
        st.session_state.notes = []
    pend = st.session_state.pop("pending_q", None)
    if pend:
        run_query(pend)
    elif not st.session_state.notes:  # première visite : une synthèse sert d'exemple de note
        run_query("Quels sont les 10 produits les plus risqués ?")
    rail, main = st.columns([1, 2.7], gap="large")
    with rail:
        md('<div class="sec" style="margin-top:0;border-top:2px solid #1E2226"><h3>Dossiers d\'analyse</h3></div>')
        presets = [("Synthèse", "Quels sont les 10 produits les plus risqués ?"), ("Méthode", "Comment le score de risque est-il calculé ?"),
                   ("Comparer", "Comparer l'Espagne et la Chine"), ("Comparer", "Comparer la France et l'Italie")]
        for i, (k, q) in enumerate(presets):
            if st.button(f"{k} — {q}", key=f"pr{i}", width="stretch"):
                run_query(q)
        pdesc = R.set_index("hs6").product_description
        hsel = st.selectbox("Expliquer le score d'un produit", [None] + list(R.hs6[:150]),
                            format_func=lambda h: "Choisir un produit…" if h is None else f"{h} · {pdesc[h][:40]}", key="ws_h")
        if hsel and st.button("Expliquer ce score", key="ws_hb", width="stretch"):
            run_query(hsel)
        ssel = st.selectbox("Interpréter un scénario", list(SC), format_func=lambda k: SC[k][0], key="ws_s")
        qmap = {"S1_spain": "Scénario de rupture de l'Espagne", "S2_china": "Scénario de rupture de la Chine", "S3_usa": "Scénario de rupture des États-Unis",
                "S4_red_sea": "Crise en mer Rouge", "S5_systemic_dominant": "Scénario systémique"}
        if st.button("Interpréter ce scénario", key="ws_sb", width="stretch"):
            run_query(qmap[ssel])
        note("Autres langues : « What if China stops its deliveries? », « ماذا لو أُغلق ممر البحر الأحمر؟ », « واش السكر فيه خطر؟ »")
        if st.session_state.notes:
            md('<div class="sec"><h3>Historique</h3></div>')
            for i, a in enumerate(st.session_state.notes[:8]):
                if st.button((a.get("title") or a["question"])[:60], key=f"h{i}", width="stretch"):
                    st.session_state.active_note = i
    with main:
        with st.form("ws_q", border=False, clear_on_submit=True):
            c1, c2 = st.columns([5, 1], vertical_alignment="bottom")
            q = c1.text_input("Question", placeholder="Produit (code HS6 ou nom), pays, comparaison de deux pays, scénario, classement, méthode")
            if c2.form_submit_button("Analyser", type="primary", width="stretch") and q.strip():
                run_query(q.strip())
                st.rerun()
        if not st.session_state.notes:
            note("Choisissez un dossier à gauche ou posez une question.")
        else:
            a = st.session_state.notes[min(st.session_state.get("active_note", 0), len(st.session_state.notes) - 1)]
            lang = a["lang"]
            rtl = lang in RTL
            md(f'<div class="note">Question : {H(a["question"])} · langue détectée : {H(LANG_NAME[lang])} · '
               + ("tous les nombres cités figurent dans les tables sources" if not a["bad"] else f"nombres non sourcés : {H(a['bad'])}") + "</div>")
            secs = a.get("sections") or []
            if not secs:
                show_text(a["answer"], lang)
            else:
                if a.get("title"):
                    md(f'<h3 dir="{"rtl" if rtl else "ltr"}" style="text-align:{"right" if rtl else "left"};margin-top:10px">{H(a["title"])}</h3>')
                order = list(HEAD[lang])
                body = {order.index(h): (h, p) for h, p in secs if h in order}
                kinds = {2: "calc", 3: "reco"}

                def block(i):
                    h_, p_ = body[i]
                    md(f'<div class="sec" style="margin-top:0"><h3>{H(h_)}{tag(kinds[i]) if i in kinds else ""}</h3></div>')
                    show_text(p_, lang)
                if 0 in body:
                    md(f'<div class="lead" dir="{"rtl" if rtl else "ltr"}" style="text-align:{"right" if rtl else "left"}{";border-left:none;border-right:3px solid #1F5F68;padding:2px 14px 2px 0" if rtl else ""}">'
                       + H(body[0][1].replace("**", "")).replace("$", "&#36;").replace("\n", "<br>") + "</div>")
                cA, cB = st.columns([1.25, 1], gap="large")
                with cA:
                    if 1 in body:
                        block(1)
                with cB:
                    for i in (2, 3):
                        if i in body:
                            block(i)
                if 4 in body:
                    block(4)
            link = a.get("link")
            if link and link[0] in LINK_LBL:
                page, arg = link
                if st.button(LINK_LBL[page], type="primary", key="ws_link"):
                    if page == "produit":
                        go("produit", goto_hs6=arg)
                    elif page == "crise":
                        go("lab", goto_scenario=arg)
                    elif page == "dependances":
                        go("tim", goto_country=arg)
                    else:
                        go("perf")
    footer()


PAGES = {
    "briefing": st.Page(page_briefing, title="Briefing", default=True),
    "tim": st.Page(page_tim, title="Trade Intelligence", url_path="trade-intelligence"),
    "lab": st.Page(page_lab, title="Scenario Lab", url_path="scenario-lab"),
    "produit": st.Page(page_produit, title="Dossier produit", url_path="dossier-produit"),
    "spatial": st.Page(page_spatial, title="Spatial Intelligence", url_path="spatial-intelligence"),
    "perf": st.Page(page_perf, title="Méthode & performance", url_path="methode-performance"),
    "assistant": st.Page(page_assistant, title="Research Workspace", url_path="research-workspace"),
}
st.navigation(list(PAGES.values()), position="top").run()
