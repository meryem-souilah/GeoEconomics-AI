"""Préparation des tables légères utilisées par la plateforme GeoEconomics AI.

Ce script ne recalcule aucun résultat d'analyse. Il extrait, par simple filtrage, des données déjà
intégrées (phase 05) et validées (phases 07 à 12), afin que l'application reste fluide :

1. `data/mar_priority_suppliers.csv` : fournisseurs actuels (BACI 2024) des 511 produits prioritaires,
   filtrés dans `integrated/facts/fact_trade_2024.parquet` (importateur = Maroc).
2. `data/country_names_fr.csv` : noms français des pays (champ NAME_FR de Natural Earth 5.1.1, déjà collecté),
   complétés à la main pour les entités BACI sans géométrie.
3. `data/prepare_checks.csv` : contrôles de cohérence avec les rapports validés
   (somme par produit = valeur de la phase 07, premier fournisseur = fournisseur dominant, CR1 identique).

Exécution (dans le conteneur) :
    cd /opt/workspace/Dashboard && /opt/dashboard-venv/bin/python prepare_data.py
"""
from __future__ import annotations

import glob
import os
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.dataset as ds
import pyogrio

ROOT = Path(os.environ.get("GEOECONOMICS_ROOT", Path(__file__).resolve().parents[1]))
BASE = ROOT / "Data_Preprocessing"
OUT = Path(__file__).resolve().parent / "data"
OUT.mkdir(exist_ok=True)
CASE = "MAR"

# Entités BACI sans polygone Natural Earth : libellés français explicites (pas de géométrie inventée).
SHORT_FR = {"CHN": "Chine"}  # forme courte usuelle dans les rapports économiques
MANUAL_FR = {"BACI_490": "Autres pays d'Asie, n.d.a. (BACI 490)", "OAS": "Autres pays d'Asie, n.d.a. (BACI 490)"}


def hs(s):
    return s.astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(6)


checks = []


def check(name, ok, detail):
    checks.append(dict(check=name, passed=bool(ok), detail=detail))
    print(("OK " if ok else "KO ") + name + " — " + detail)


# ------------------------------------------------------------------ 1. fournisseurs actuels des produits prioritaires
prio = pd.read_csv(BASE / "reports/dependency/priority_import_products.csv", dtype={"dominant_partner_key": str})
prio["hs6"] = hs(prio.hs6)
codes = sorted(prio.hs6.unique())
trade = ds.dataset(BASE / "integrated/facts/fact_trade_2024.parquet", format="parquet")
flt = (ds.field("importer_entity_key") == CASE) & ds.field("hs6").isin(codes)
t = trade.to_table(filter=flt, columns=["hs6", "exporter_entity_key", "trade_value_usd", "quantity_tonnes"]).to_pandas()
t["hs6"] = hs(t.hs6)
t = t[t.exporter_entity_key.ne(CASE)]
sup = (t.groupby(["hs6", "exporter_entity_key"], as_index=False)
         .agg(value_usd=("trade_value_usd", "sum"), quantity_tonnes=("quantity_tonnes", "sum")))
sup["share_pct"] = 100 * sup.value_usd / sup.groupby("hs6").value_usd.transform("sum")
sup = sup.sort_values(["hs6", "value_usd"], ascending=[True, False])
sup["rank"] = sup.groupby("hs6").cumcount() + 1
sup = sup.rename(columns={"exporter_entity_key": "partner_key"})
sup.to_csv(OUT / "mar_priority_suppliers.csv", index=False)

tot = sup.groupby("hs6").value_usd.sum()
cmp_ = prio.set_index("hs6")[["total_value_usd", "dominant_partner_key", "cr1_pct", "partner_count"]].join(tot.rename("sum_usd"))
top1 = sup[sup["rank"].eq(1)].set_index("hs6")
cmp_ = cmp_.join(top1[["partner_key", "share_pct"]])
check("produits_couverts", cmp_.sum_usd.notna().all(), f"{cmp_.sum_usd.notna().sum()} / {len(cmp_)} produits prioritaires ont des fournisseurs extraits")
rel = (cmp_.sum_usd / cmp_.total_value_usd - 1).abs()
check("valeur_par_produit", (rel < 1e-6).all(), f"écart relatif max {rel.max():.2e} entre la somme extraite et total_value_usd (phase 07)")
check("fournisseur_dominant", cmp_.partner_key.eq(cmp_.dominant_partner_key).all(),
      f"{cmp_.partner_key.eq(cmp_.dominant_partner_key).sum()} / {len(cmp_)} produits : 1er fournisseur extrait = fournisseur dominant (phase 07)")
dcr1 = (cmp_.share_pct - cmp_.cr1_pct).abs()
check("cr1", (dcr1 < 1e-6).all(), f"écart max {dcr1.max():.2e} point entre la part extraite et cr1_pct (phase 07)")
npart = sup.groupby("hs6").size()
check("nombre_fournisseurs", npart.reindex(cmp_.index).eq(cmp_.partner_count).all(),
      f"{npart.reindex(cmp_.index).eq(cmp_.partner_count).sum()} / {len(cmp_)} produits : même nombre de fournisseurs que la phase 07")
check("total_produits_prioritaires", abs(sup.value_usd.sum() - prio.total_value_usd.sum()) < 1,
      f"{sup.value_usd.sum():,.0f} USD extraits pour {prio.total_value_usd.sum():,.0f} USD en phase 07")

# ------------------------------------------------------------------ 2. noms français
shp = glob.glob(str(BASE / "extracted/countries/*.shp"))[0]
ne = pyogrio.read_dataframe(shp, columns=["NE_ID", "NAME_FR"], read_geometry=False)
import geopandas as gpd  # noqa: E402

geo = gpd.read_parquet(BASE / "integrated/dimensions/dim_geography.parquet")[["country_key", "ne_id", "country_name"]]
geo = geo.merge(ne, left_on="ne_id", right_on="NE_ID", how="left")
names = geo.dropna(subset=["country_key"]).drop_duplicates("country_key")[["country_key", "NAME_FR", "country_name"]]
ent = pd.read_parquet(BASE / "integrated/dimensions/dim_entity.parquet")[["entity_key", "entity_name"]]
fr = ent.merge(names, left_on="entity_key", right_on="country_key", how="left")
fr["name_fr"] = fr.NAME_FR.fillna(fr.entity_key.map(MANUAL_FR))
missing = fr[fr.name_fr.isna()]
fr["name_fr"] = fr.name_fr.fillna(fr.entity_name)
fr["name_fr"] = fr.entity_key.map(SHORT_FR).fillna(fr.name_fr)
fr["name_fr"] = fr.name_fr.str[:1].str.upper() + fr.name_fr.str[1:]
fr[["entity_key", "name_fr", "entity_name"]].rename(columns={"entity_key": "key", "entity_name": "name_en"}).to_csv(OUT / "country_names_fr.csv", index=False)
used = set(sup.partner_key) | set(prio.dominant_partner_key)
miss_used = sorted(set(missing.entity_key) & used)
check("noms_francais", True, f"{len(fr) - len(missing)} / {len(fr)} entités avec un nom NAME_FR ; sans nom français (nom BACI conservé) : "
      + (", ".join(miss_used) if miss_used else "aucune parmi les fournisseurs du Maroc"))

pd.DataFrame(checks).to_csv(OUT / "prepare_checks.csv", index=False)
print(f"{sum(c['passed'] for c in checks)} / {len(checks)} contrôles réussis")
