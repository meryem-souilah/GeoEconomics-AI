# GeoEconomics AI — Geospatial Trade Dependency and Supply Chain Risk Analysis

Mini-projet *Spatial Big Data* (Apache Spark 4.0.1, Apache Sedona, PySpark, GeoPandas, Docker) — **Meryem Souilah · [Nom du binôme]**.

Le projet mesure la dépendance commerciale d'une économie, produit par produit, puis :
- identifie des fournisseurs alternatifs ;
- relie ces résultats à la géographie réelle des ports, des territoires et des détroits avec Apache Sedona ;
- évalue les stratégies de jointure spatiale ;
- simule des crises d'approvisionnement ;
- produit des recommandations explicables.

Le cas d'étude est le **Maroc**, sur la base des données commerciales BACI 2024.

## Structure du dépôt

```
GeoEconomics-AI/
├── Data_Collection/          Sources brutes téléchargées (BACI, WGI, WDI, GeoDist, Natural Earth, WPI) + readme
├── Data_Preprocessing/       Préparation des données et « data lake » du projet
│   ├── notebooks/            00 environnement · 01 extraction · 02 profilage · 03 nettoyage · 04 harmonisation · 05 intégration
│   ├── extracted/            fichiers décompressés (ignorés par git, ~8 Go)
│   ├── cleaned/ harmonized/  données nettoyées puis harmonisées (Parquet)
│   ├── integrated/           modèle en étoile final : facts/ et dimensions/ (Parquet / GeoParquet)
│   ├── reports/<phase>/      rapports CSV et contrôles qualité de TOUTES les phases (profiling … recommendations)
│   └── analysis/<phase>/     figures PNG, cartes HTML (PyDeck, Kepler) de TOUTES les phases
├── Economic_Analysis/        06 exploration · 07 dépendance (HHI, CR1) · 08 fournisseurs alternatifs
├── Spatial_Analysis/         09 requêtes spatiales Sedona (range, distance, KNN, spatial join, agrégation, cartes)
├── Performance_Analysis/     10 performance spatiale (index, partitionnement, broadcast, cache, plans, shuffle)
├── Crisis_Simulation/        11 simulation de crises (5 scénarios, hypothèses H1–H8, sensibilité)
├── Risk_Analysis/            12 score de risque, moteur de recommandation et assistant ancré
├── App/                      Atlas web GeoEconomics AI (Vue d'ensemble, Explorer, Simuler, Analyse spatiale, Méthodologie ; MapLibre)
└── Report/                   Rapport technique (Markdown source + Word)
```

Chaque notebook écrit ses sorties dans `Data_Preprocessing/reports/<phase>/` et `Data_Preprocessing/analysis/<phase>/`. Les chemins sont absolus et construits à partir de `GEOECONOMICS_ROOT` (par défaut `/opt/workspace`). Un notebook fonctionne donc quel que soit le dossier où il est rangé.

| Phase | Notebook | Sorties |
|---|---|---|
| 00–05 | `Data_Preprocessing/notebooks/` | `reports/profiling`, `cleaning`, `harmonization`, `integration` |
| 06 | `Economic_Analysis/06_exploratory_spatial_analysis.ipynb` | `reports/exploration`, `analysis/exploration` |
| 07 | `Economic_Analysis/07_trade_dependency_analysis.ipynb` | `reports/dependency`, `analysis/dependency` |
| 08 | `Economic_Analysis/08_alternative_supplier_analysis.ipynb` | `reports/alternatives`, `analysis/alternatives` |
| 09 | `Spatial_Analysis/09_advanced_spatial_queries.ipynb` | `reports/spatial_queries`, `analysis/spatial_queries` (+ `maps/`) |
| 10 | `Performance_Analysis/10_spatial_performance_analysis.ipynb` | `reports/performance` (+ `plans/`), `analysis/performance` |
| 11 | `Crisis_Simulation/11_crisis_simulation.ipynb` | `reports/crisis`, `analysis/crisis` |
| 12 | `Risk_Analysis/12_ai_recommendation_engine.ipynb` | `reports/recommendations`, `analysis/recommendations` |

## Exécution

L'environnement est un conteneur Docker `geoeconomics-sedona` (Spark 4.0.1, Sedona, JupyterLab sur le port 8888), avec le dépôt monté sur `/opt/workspace`.

```bash
# exécuter un notebook (exemple : phase 12)
docker exec geoeconomics-sedona bash -lc "cd /opt/workspace/Risk_Analysis && \
  jupyter nbconvert --to notebook --execute --inplace 12_ai_recommendation_engine.ipynb"

# atlas web (port 8085), voir App/README.md
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_data.py          # après une ré-exécution des notebooks
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_simulations.py   # grille de simulations (moteur du notebook 11)
docker exec -d -w /opt/workspace/App geoeconomics-sedona python3 -m http.server 8085 --bind 0.0.0.0
```

Exécuter les notebooks dans l'ordre (00 → 12), un seul noyau Spark à la fois : la mémoire est limitée et Spark tourne en `local[1]`.

## Principes

- **Aucune donnée inventée.** Toutes les hypothèses sont déclarées, paramétrées et testées en sensibilité.
- **Distances métriques sur le sphéroïde WGS84.** Elles sont calculées avec `ST_DistanceSpheroid` et `ST_DWithin(..., true)`, jamais à partir de degrés. Ce sont des distances géodésiques, pas des distances maritimes.
- **Contrôles qualité automatiques dans chaque notebook.** Le fichier `*_checks.csv` de chaque phase les recense ; tous sont validés.
