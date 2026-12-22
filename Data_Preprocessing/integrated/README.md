# integrated — modèle en étoile final (phase 05)

Toutes les analyses (phases 06 à 12) lisent ce modèle.

| Table | Lignes | Contenu |
|---|---|---|
| `facts/fact_trade_2024.parquet` | 10 580 049 | Flux exportateur × importateur × produit HS6, 2024 |
| `facts/fact_bilateral_2024.parquet` | 29 875 | Flux agrégés par paire de pays |
| `facts/fact_country_trade_2024.parquet` | 226 | Commerce total par pays |
| `dimensions/dim_entity.parquet` | 249 | Entités commerciales et indicateurs (WGI, WDI) |
| `dimensions/dim_product.parquet` | 5 021 | Produits HS6 |
| `dimensions/dim_distance.parquet` | 48 841 | Distances CEPII harmonisées |
| `dimensions/dim_geography.parquet` | 258 | Polygones des territoires (GeoParquet, EPSG:4326) |
| `dimensions/dim_ports.parquet` | 3 806 | Sites portuaires WPI (GeoParquet, EPSG:4326) |

Le dossier `_staging/` contient une table de travail intermédiaire. Produit par `notebooks/05_data_integration_optimized.ipynb` (61/61 contrôles validés). Les fichiers Parquet ne sont pas versionnés.
