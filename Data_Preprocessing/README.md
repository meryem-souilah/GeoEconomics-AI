# Data_Preprocessing — préparation des données et stockage du projet

Ce dossier remplit deux rôles :
- il contient les **notebooks de préparation** 00 à 05 ;
- il sert de **stockage central** : toutes les données intermédiaires et toutes les sorties des phases 01 à 12 y sont écrites.

| Sous-dossier | Contenu | Versionné (git) |
|---|---|---|
| `notebooks/` | Notebooks 00 à 05 (environnement, extraction, profilage, nettoyage, harmonisation, intégration) | oui |
| `extracted/` | Fichiers bruts décompressés depuis `Data_Collection/` (~8 Go) | non |
| `cleaned/` | Données nettoyées, une source par sous-dossier (Parquet) | non (Parquet) |
| `harmonized/` | Données harmonisées et tables de référence (pays, produits HS92) | non (Parquet) |
| `integrated/` | Modèle en étoile final : `facts/` et `dimensions/` (Parquet / GeoParquet) | non (Parquet) |
| `reports/` | Rapports CSV et contrôles qualité de chaque phase | oui |
| `analysis/` | Figures PNG et cartes HTML de chaque phase | oui |
| `python_packages/` | Dépendances Python installées localement pour le conteneur | non |

Les fichiers Parquet ne sont pas versionnés : on les régénère en exécutant les notebooks 01 à 05 dans l'ordre. Les notebooks d'analyse (06 à 12) sont rangés dans les dossiers thématiques à la racine du dépôt, mais lisent et écrivent ici.
