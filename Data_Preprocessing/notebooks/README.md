# Notebooks de préparation (phases 00 à 05)

| Notebook | Rôle | Sorties |
|---|---|---|
| `00_environment_setup.ipynb` | Vérification de l'environnement : Spark 4.0.1, Apache Sedona, bibliothèques Python | — |
| `01_data_extraction.ipynb` | Décompression contrôlée des archives de `Data_Collection/` et inventaire | `extracted/`, `reports/profiling/raw_data_inventory.csv` |
| `02_data_profiling.ipynb` | Profilage : schémas, valeurs manquantes, doublons, géométries, coordonnées | `reports/profiling/` |
| `03_data_cleaning.ipynb` | Nettoyage : BACI 2024, WGI, WDI, GeoDist, Natural Earth (réparation des géométries), WPI | `cleaned/`, `reports/cleaning/` |
| `04_data_harmonization.ipynb` | Table maîtresse des pays et correspondances entre les sources | `harmonized/`, `reports/harmonization/` |
| `05_data_integration_optimized.ipynb` | Modèle en étoile (faits et dimensions) ; 61 contrôles | `integrated/`, `reports/integration/` |

Ordre d'exécution : 00 → 05, puis les notebooks d'analyse des dossiers `Economic_Analysis/`, `Spatial_Analysis/`, `Performance_Analysis/`, `Crisis_Simulation/` et `Risk_Analysis/`.
