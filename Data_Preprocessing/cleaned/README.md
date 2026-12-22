# cleaned — données nettoyées (phase 03)

Un sous-dossier par source, au format Parquet ou GeoParquet :

| Sous-dossier | Contenu |
|---|---|
| `baci/` | `trade_2024.parquet` (10 580 049 flux), lignes rejetées, clés en conflit |
| `wgi/` | Indicateurs de gouvernance 2024 |
| `wdi/` | Indicateurs économiques de référence (LPI 2022) |
| `geodist/` | Distances bilatérales CEPII |
| `countries/` | Polygones Natural Earth réparés (258 entités) |
| `ports/` | Enregistrements WPI (3 807) et sites représentatifs (3 806) |

Produit par `notebooks/03_data_cleaning.ipynb`. Les rapports correspondants sont dans `reports/cleaning/`. Les fichiers Parquet ne sont pas versionnés.
