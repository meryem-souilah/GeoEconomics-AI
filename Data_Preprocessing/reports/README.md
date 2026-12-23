# reports — rapports CSV et contrôles qualité

Un sous-dossier par phase. Chacun contient un fichier `*_checks.csv` qui recense les contrôles automatiques de la phase et leur résultat.

| Sous-dossier | Phase | Fichiers principaux |
|---|---|---|
| `profiling/` | 01–02 | Inventaires, profils et valeurs manquantes par source |
| `cleaning/` | 03 | `global_cleaning_summary.csv`, lignes rejetées, réparations |
| `harmonization/` | 04 | `global_harmonization_summary.csv`, `country_master.csv`, non-correspondances |
| `integration/` | 05 | `global_integration_summary.csv`, `global_integration_checks.csv` |
| `exploration/` | 06 | Partenaires du Maroc, commerce mondial |
| `dependency/` | 07 | `priority_import_products.csv` (511 produits), expositions |
| `alternatives/` | 08 | `alternative_supplier_shortlist.csv`, sensibilité du classement |
| `spatial_queries/` | 09 | Requêtes de fenêtre, de distance, KNN, jointure spatiale, agrégations, plans |
| `performance/` | 10 | Mesures brutes, résumés statistiques, `plans/` (plans d'exécution Spark) |
| `crisis/` | 11 | Hypothèses, résultats par scénario et par produit, sensibilité |
| `recommendations/` | 12 | Scores de risque, recommandations, `knowledge_base.json` |

L'application web (`App/`, via `App/build/build_data.py`) et le rapport (`Report/`) lisent ces fichiers.
