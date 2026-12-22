# harmonized — données harmonisées (phase 04)

Chaque source est rattachée à une clé pays commune.

| Sous-dossier | Contenu |
|---|---|
| `reference/` | `country_master.parquet` (table maîtresse des pays), `baci_country_mapping.parquet`, `hs92_products.parquet` |
| `baci/`, `wgi/`, `wdi/`, `geodist/`, `countries/`, `ports/` | Sources harmonisées |

Produit par `notebooks/04_data_harmonization.ipynb`. Les rapports correspondants, dont les taux de correspondance, sont dans `reports/harmonization/`.
