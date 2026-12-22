# analysis — figures et cartes

Un sous-dossier par phase d'analyse. Les noms reprennent ceux de `reports/`.

| Sous-dossier | Phase | Contenu |
|---|---|---|
| `exploration/` | 06 | Classements du commerce mondial, partenaires du Maroc, carte des ports |
| `dependency/` | 07 | Matrices de concentration, expositions prioritaires |
| `alternatives/` | 08 | Scores des fournisseurs alternatifs, carte |
| `spatial_queries/` | 09 | Figures des requêtes spatiales ; `maps/` contient les cartes interactives PyDeck et Kepler (HTML) |
| `performance/` | 10 | Stratégies de jointure, passage à l'échelle, partitionnement et cache, étapes RDD |
| `crisis/` | 11 | Couverture par scénario, sensibilité, produits vulnérables, cartes de substitution |
| `recommendations/` | 12 | Décomposition du score de risque, exposition × couverture, actions, carte |

Les fichiers `_*.parquet` sont des caches intermédiaires, non versionnés.
