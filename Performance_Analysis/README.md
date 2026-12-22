# Analyse de performance — phase 10

`10_spatial_performance_analysis.ipynb` compare les stratégies de jointure spatiale de Sedona sur la jointure ports × territoires. Six expériences :

| Expérience | Ce qui est comparé |
|---|---|
| E1 | Stratégies : boucle imbriquée, diffusion indexée côté polygones ou côté points, jointure partitionnée KDB-tree ou Quadtree |
| E2 | Prédicat et complexité des géométries (polygones subdivisés) |
| E3 | Passage à l'échelle ×1, ×10, ×50 |
| E4 | Partitionnement Spark et partitions spatiales |
| E5 | Cache |
| E6 | Étapes RDD, index et shuffle |

Méthode de mesure : répétitions, équivalence des résultats vérifiée par somme de contrôle, plans physiques enregistrés, statistiques avec intervalle de confiance. Tout est mesuré sur une seule machine (Spark `local[1]`).

Sorties : `Data_Preprocessing/reports/performance` (dont `plans/`), `Data_Preprocessing/analysis/performance`.
