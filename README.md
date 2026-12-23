# GeoEconomics AI

**Mesurer la dépendance commerciale d'un pays, produit par produit, et simuler ce qui se passe quand un fournisseur ou un corridor maritime fait défaut.**

![Apache Spark](https://img.shields.io/badge/Apache_Spark-4.0.1-E25A1C?logo=apachespark&logoColor=white)
![Apache Sedona](https://img.shields.io/badge/Apache_Sedona-1.9.1-4840A8)
![Données](https://img.shields.io/badge/Donn%C3%A9es-BACI_2024-127B67)
![Contrôles qualité](https://img.shields.io/badge/Contr%C3%B4les_qualit%C3%A9-377%2F377-success)

Cas d'étude : le **Maroc**, à partir des données commerciales BACI 2024. Le projet croise commerce, gouvernance, distances et ports mondiaux avec Apache Spark et Apache Sedona, puis présente les résultats dans un atlas web.

![Vue d'ensemble de l'atlas](App/docs/captures/01_vue_ensemble.png)

## Résultats clés

- **31 % des importations** (29,5 Md$ sur 95,1 Md$) dépendent du fournisseur dominant de 511 produits prioritaires.
- **52 produits critiques** concentrent 7,8 Md$ d'exposition. Le thé vert (SH 090220) arrive en tête du score de risque.
- **Jointure spatiale environ 97 fois plus rapide** avec un broadcast indexé sur les polygones : 0,92 s, contre 89,4 s sans optimisation spatiale.

Un produit est prioritaire s'il pèse au moins 10 M$ d'importations et si son premier fournisseur atteint 50 % de part ou si son indice de concentration (HHI) atteint 2 500.

### Cinq scénarios de crise

| Scénario | Importations perdues | Couverture par substitution | Déficit résiduel |
|---|---:|---:|---:|
| Rupture des livraisons espagnoles | 9,15 Md$ | 98,9 % | 96 M$ |
| Rupture des livraisons chinoises | 5,83 Md$ | 88,5 % | 671 M$ |
| Rupture des livraisons américaines | 6,73 Md$ | 99,7 % | 19 M$ |
| Perturbation mer Rouge–Suez (50 % des livraisons) | 4,91 Md$ | 85,5 % | 712 M$ |
| Perte du fournisseur dominant de chaque produit | 29,48 Md$ | 91,3 % | 2,56 Md$ |

Ce sont des scénarios hypothétiques, pas des prévisions. Ils supposent que chaque substitut peut réorienter vers le Maroc 10 % de ses exportations vers d'autres marchés (α = 10 %). Voir les [hypothèses H1 à H8](Data_Preprocessing/reports/crisis/crisis_assumptions.csv) et la [sensibilité à α](Data_Preprocessing/reports/crisis/crisis_sensitivity.csv).

## Lancer l'atlas

Les données de l'atlas sont incluses dans le dépôt : ni Spark ni Docker ne sont nécessaires, seulement Python 3 et une connexion Internet (carte et polices).

```bash
git clone https://github.com/meryem-souilah/GeoEconomics-AI.git
cd GeoEconomics-AI/App
python3 -m http.server 8085
```

Ouvrir ensuite <http://localhost:8085>.

| Espace | Question |
|---|---|
| **Vue d'ensemble** | Que représente le commerce extérieur du Maroc ? |
| **Explorer** | De quels pays dépend-il, pour quel produit ? |
| **Simuler** | Que se passe-t-il en cas de rupture ? |
| **Analyse spatiale** | Quelle est la géographie des risques et des alternatives ? |

Un assistant GeoAI répond en français, anglais, arabe et darija, uniquement à partir des résultats du projet. Détails dans [App/README.md](App/README.md).

![Simulation d'une perturbation mer Rouge–Suez](App/docs/captures/07_simuler_suez.png)

## Fonctionnement

```mermaid
flowchart LR
    A[6 sources brutes] --> B[00–05<br/>Préparation]
    B --> C[(Modèle en étoile<br/>Parquet / GeoParquet)]
    C --> D[06–08<br/>Dépendance et alternatives]
    C --> E[09–10<br/>Analyse et performance spatiales]
    D --> F[11<br/>Simulation de crises]
    E --> F
    F --> G[12<br/>Risque et recommandations]
    G --> H[Atlas web]
```

| Phase | Notebook | Contenu |
|---|---|---|
| 00–05 | [Data_Preprocessing/notebooks](Data_Preprocessing/notebooks) | Environnement, extraction, profilage, nettoyage, harmonisation, intégration |
| 06 | [Exploration](Economic_Analysis/06_exploratory_spatial_analysis.ipynb) | Commerce mondial et partenaires du Maroc |
| 07 | [Dépendance](Economic_Analysis/07_trade_dependency_analysis.ipynb) | Concentration par produit : HHI, part du premier fournisseur (CR1) |
| 08 | [Fournisseurs alternatifs](Economic_Analysis/08_alternative_supplier_analysis.ipynb) | Classement des candidats par produit |
| 09 | [Requêtes spatiales](Spatial_Analysis/09_advanced_spatial_queries.ipynb) | Range, distance, KNN, jointure et agrégation avec Sedona |
| 10 | [Performance spatiale](Performance_Analysis/10_spatial_performance_analysis.ipynb) | Index, partitionnement, broadcast, cache, plans d'exécution |
| 11 | [Simulation de crises](Crisis_Simulation/11_crisis_simulation.ipynb) | Cinq scénarios et analyse de sensibilité |
| 12 | [Recommandations](Risk_Analysis/12_ai_recommendation_engine.ipynb) | Score de risque, règles A1 à A7, assistant |

Chaque phase écrit ses tableaux dans `Data_Preprocessing/reports/<phase>/` et ses figures dans `Data_Preprocessing/analysis/<phase>/`.

## Sources de données

| Source | Fournisseur | Usage |
|---|---|---|
| BACI (HS92, V202601) | CEPII | Commerce bilatéral par produit |
| GeoDist | CEPII | Distances entre pays |
| WGI | Banque mondiale | Gouvernance et stabilité |
| WDI | Banque mondiale | Indicateurs économiques |
| Natural Earth | Natural Earth | Frontières |
| World Port Index | NGA | Ports |

Liens de téléchargement et description des variables : [Data_Collection/readme.md](Data_Collection/readme.md).

## Reproduire l'analyse

Les données brutes et les fichiers Parquet ne sont pas versionnés. Il faut donc :

1. Télécharger les six sources dans `Data_Collection/`, et prévoir environ 8 Go pour les fichiers décompressés.
2. Disposer d'un conteneur nommé `geoeconomics-sedona` (Spark 4.0.1, Sedona 1.9.1, JupyterLab), avec le dépôt monté sur `/opt/workspace`. Les notebooks 00 à 02 utilisent ce chemin en dur.
3. Exécuter les notebooks dans l'ordre, de 00 à 12, un seul noyau Spark à la fois.

```bash
# Exécuter un notebook (exemple : phase 12)
docker exec geoeconomics-sedona bash -lc "cd /opt/workspace/Risk_Analysis && \
  jupyter nbconvert --to notebook --execute --inplace 12_ai_recommendation_engine.ipynb"

# Régénérer ensuite les données de l'atlas
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_data.py
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_simulations.py
```

## Méthode et limites

- **Aucune donnée inventée.** Les hypothèses sont déclarées, paramétrées et testées en sensibilité.
- **Distances à vol d'oiseau**, calculées sur le sphéroïde WGS84 ou issues du CEPII. Ce ne sont pas des distances maritimes.
- **Une seule année**, 2024.
- **Substitution optimiste.** Le modèle ignore la concurrence des autres importateurs, la qualité et les délais.
- **Performances mesurées en local** (`local[1]`), pas sur un cluster.

## Contact

[Meryem Souilah](https://github.com/meryem-souilah)
