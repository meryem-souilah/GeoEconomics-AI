---
title: "GeoEconomics AI — Geospatial Trade Dependency and Supply Chain Risk Analysis"
subtitle: "Rapport technique — Mini-projet Spatial Big Data (Spark, Apache Sedona)"
author:

  - "Meryem Souilah"
  - "[Nom du binôme]"
date: "École Hassania des Travaux Publics — Décembre 2026"
lang: fr-FR
toc-title: "Table des matières"
---

# 1. Introduction

Les tensions géopolitiques, les crises sanitaires et les perturbations des routes maritimes (mer Rouge, canal de Suez, détroits) ont montré qu'un pays peut dépendre très fortement d'un seul fournisseur pour des produits essentiels. Mesurer ces dépendances exige de croiser trois types d'information :

- les flux commerciaux détaillés, par produit et par partenaire ;
- des indicateurs pays (gouvernance, logistique, distance) ;
- la géographie réelle des ports, des territoires et des corridors.

**GeoEconomics AI** est une chaîne de traitement *Spatial Big Data* construite sur **Apache Spark 4.0.1** et **Apache Sedona**. À partir de six sources ouvertes, elle :

1. mesure la dépendance commerciale d'une économie, produit par produit ;
2. identifie et classe des fournisseurs alternatifs ;
3. exécute des requêtes géospatiales avancées (fenêtres, distances, plus proches voisins, jointures spatiales) ;
4. évalue les performances des stratégies de jointure spatiale de Sedona ;
5. simule des crises d'approvisionnement sous hypothèses explicites ;
6. produit des recommandations explicables via un moteur de règles et un assistant de questions-réponses ancré dans les résultats.

Le **Maroc** (importations 2024) sert de cas d'étude. La chaîne est cependant paramétrée : il suffit de modifier la clé `CASE_ENTITY` / `CASE_KEY` pour étudier une autre économie.

Le projet est organisé en treize notebooks reproductibles, rangés par thème :

| Dossier | Notebooks |
|---------------------------------------------------|---------------------|
| `Data_Preprocessing/notebooks/` | 00 à 05 |
| `Economic_Analysis/` | 06 à 08 |
| `Spatial_Analysis/` | 09 |
| `Performance_Analysis/` | 10 |
| `Crisis_Simulation/` | 11 |
| `Risk_Analysis/` | 12 |

Chaque notebook écrit ses rapports CSV et ses contrôles qualité, et produit ses figures dans `Data_Preprocessing/reports/` et `Data_Preprocessing/analysis/`. Un tableau de bord Streamlit (`Dashboard/`) rassemble ces sorties.

# 2. Problem Definition

## 2.1 Questions traitées

| # | Question | Phase |
|--------------|---------------------------------------------|--------------|
| Q1 | De quels pays le Maroc dépend-il pour chaque produit importé, et avec quelle concentration ? | 07 |
| Q2 | Quels pays peuvent constituer des alternatives crédibles ? Avec quel compromis entre capacité, proximité, stabilité et logistique ? | 08 |
| Q3 | Quel est le contexte géographique et portuaire de ces fournisseurs ? Quels ports et territoires se trouvent près des ports marocains et des détroits stratégiques ? | 09 |
| Q4 | Quelles stratégies de jointure spatiale sont efficaces, et pourquoi ? | 10 |
| Q5 | Quel serait l'impact d'une rupture : fournisseur majeur, corridor mer Rouge–Suez, perte de chaque fournisseur dominant ? | 11 |
| Q6 | Quelles actions prioriser, et comment les justifier sans inventer de données ? | 12 |

## 2.2 Contraintes et exigences méthodologiques

- **Pas de données inventées.** Toute valeur provient des sources ou d'un calcul documenté. Les hypothèses non observées (capacité de substitution, routage) sont déclarées, paramétrables et testées en sensibilité.
- **Rigueur géodésique.** Les coordonnées sont en EPSG:4326. Aucune distance métrique n'est obtenue en multipliant des degrés : les calculs utilisent `ST_DistanceSpheroid`, `ST_DWithin(..., true)` et `ST_Buffer(..., true)`. Ces distances sont **géodésiques**, ce ne sont pas des distances maritimes.
- **Jointure spatiale réelle.** Les ports sont rattachés aux territoires par leur position géométrique, pas par le code pays de la source. Les cas particuliers (points hors polygone, côtiers, frontaliers, multiples, incohérences de code) sont contrôlés.
- **Mesures de performance honnêtes.** Les mesures sont répétées, l'équivalence des résultats est vérifiée, et les temps d'initialisation, de construction d'index, de requête et de cache sont séparés. Les limites sont explicites : une seule machine, `local[1]`.
- **Contraintes matérielles.** Docker Desktop sous Windows 11 dispose d'environ 7,7 Go de RAM. Spark tourne en `local[1]`, avec une mémoire du driver limitée (1,5 Go par défaut). Les agrégats volumineux restent dans Spark, et seuls des résultats de taille réduite sont collectés.

# 3. Datasets

## 3.1 Sources

| Jeu de données | Source | Contenu utilisé | Volume brut |
|-------------------|--------|----------------------|----------------------|
| **BACI** HS92 V202601 | CEPII | Flux bilatéraux par produit HS6 (valeur, quantité), année 2024 | 33 fichiers, 2,3 Go compressés, 8,4 Go décompressés |
| **WGI** 2026 | Banque mondiale | Stabilité politique (PV) et cinq autres dimensions de gouvernance | 1 281 enregistrements 2024 |
| **WDI** | Banque mondiale | PIB, croissance, inflation, IDE, indice de performance logistique (LPI 2022) | 5 indicateurs |
| **GeoDist** | CEPII | Distances bilatérales (simples et pondérées par la population) | 50 176 paires |
| **Natural Earth** 1:10m admin-0, v5.1.1 | Natural Earth | Polygones des pays et territoires | 258 entités |
| **World Port Index** (édition 2026) | NGA | Localisation et caractéristiques des ports | 3 807 enregistrements |

## 3.2 Préparation (phases 00 à 05)

| Phase | Traitement principal | Résultat clé |
|-------------|-----------------------------|-----------------------------|
| 00 Environnement | Docker, JupyterLab, Spark 4.0.1, Sedona (JAR `sedona-spark-shaded-4.0_2.13`, `geotools-wrapper 1.8.1`), Python `apache-sedona 1.9.1` | Environnement reproductible |
| 01 Extraction | Décompression contrôlée, inventaire | 10 archives inventoriées |
| 02 Profilage | Schémas, valeurs manquantes, doublons, géométries invalides, coordonnées | Rapports de qualité par source |
| 03 Nettoyage | BACI 2024 uniquement, codes HS6 en texte ; réparation des géométries ; validation des coordonnées WPI | BACI : 10 580 049 lignes ; WPI : 3 806 sites représentatifs |
| 04 Harmonisation | Table maîtresse des pays (`country_master`) ; correspondances BACI, WDI, WGI, GeoDist, Natural Earth, WPI | Taux de correspondance : BACI 97,6 %, WGI 100 %, WDI 99,5 %, GeoDist 97,3 %, WPI 99,8 % |
| 05 Intégration | Modèle en étoile en Parquet : `fact_trade_2024`, `dim_entity`, `dim_product`, `dim_distance`, `dim_geography`, `dim_ports` | 10 580 049 flux, 22 833 Md\$, 29 875 paires, 5 021 produits ; 61/61 contrôles |

Les 2,4 % de flux BACI non appariés correspondent surtout à des entités statistiques sans équivalent géographique, par exemple « Other Asia, nes ». Ils sont conservés et signalés, jamais supprimés silencieusement.

# 4. Methodology

## 4.1 Architecture

```
Sources brutes (ZIP, XLSX, SHP)
   │  01 extraction → 02 profilage → 03 nettoyage → 04 harmonisation
   ▼
Modèle intégré Parquet / GeoParquet (05)
   │
   ├─► 06 exploration → 07 dépendance (HHI, CR1) → 08 alternatives
   ├─► 09 requêtes spatiales Sedona (range, distance, KNN, join)
   ├─► 10 performance (index, partitionnement, broadcast, cache)
   │
   └─► 11 simulation de crises → 12 recommandations + assistant
                                        │
                                        ▼
                              Tableau de bord Streamlit
```

## 4.2 Mesure de la dépendance (phase 07)

Pour chaque produit HS6 *p* importé par le Maroc, de partenaires *j* avec des parts $s_{pj}$ (en %) :

- **HHI** : $\mathrm{HHI}_p=\sum_j s_{pj}^2$, compris entre 0 et 10 000 ;
- **CR1, CR3, CR5** : part cumulée des 1, 3 ou 5 premiers fournisseurs ;
- **nombre effectif de partenaires** : $10\,000/\mathrm{HHI}_p$.

Un produit est **prioritaire** s'il cumule un signal de forte concentration (HHI ≥ 2 500 **ou** CR1 ≥ 50 %) et un flux significatif (valeur ≥ 10 M USD). Ces seuils sont des conventions de travail, pas des seuils réglementaires.

## 4.3 Fournisseurs alternatifs (phase 08)

Les candidats sont les exportateurs mondiaux du même produit HS6 dont les exportations vers les marchés tiers atteignent au moins 1 M USD, hors fournisseur dominant. Quatre critères sont normalisés dans [0, 1] :

| Critère | Mesure |
|--------------------|----------------------------------------------------|
| Échelle | exportations du candidat vers les marchés tiers, rapportées à l'exposition à remplacer |
| Proximité | $\exp(-d/5\,000)$, avec *d* la distance CEPII en km |
| Stabilité | WGI *Political Stability*, normalisé |
| Logistique | WDI LPI, normalisé |

Trois pondérations sont comparées :

| Pondération | Échelle | Proximité | Stabilité | Logistique |
|----------------|------------|--------------|--------------|---------------|
| Équilibrée | 0,45 | 0,25 | 0,15 | 0,15 |
| Proximité | 0,30 | 0,45 | 0,10 | 0,15 |
| Échelle | 0,65 | 0,15 | 0,10 | 0,10 |

Un candidat est **stable** s'il reste dans le top 5 avec les trois pondérations. Les candidats auxquels il manque un critère sont conservés avec un statut « incomplet » plutôt que de recevoir une valeur imputée.

## 4.4 Requêtes spatiales (phase 09)

| Requête | Fonctions Sedona | Application |
|---------------|-----------------------------|-----------------------------|
| Fenêtre (*range query*) | `ST_PolygonFromEnvelope`, `ST_Contains`, `ST_Within`, `ST_Intersects` | Ports dans 8 zones stratégiques (Gibraltar, Manche, Bosphore, Suez, Bab el-Mandeb, Ormuz, Malacca, Panama) ; territoires intersectés ou entièrement contenus |
| Distance | `ST_DWithin(a, b, m, true)`, `ST_DistanceSpheroid`, `ST_Buffer(g, m, true)` | Ports étrangers à moins de 500, 1 000 et 2 000 km de Tanger Med |
| Plus proches voisins | `ST_KNN(q, o, k, true)` (jointure KNN native), contrôle exhaustif | 5 ports étrangers les plus proches de Tanger Med et de chaque port marocain |
| Jointure spatiale | `ST_Contains(polygone, point)`, `ST_Intersects`, `ST_ClosestPoint` | Rattachement des 3 806 ports aux 258 territoires, avec contrôle des cas limites |
| Agrégation | jointure + `GROUP BY` | Ports par territoire et par région ; contexte portuaire des partenaires et des alternatives |

## 4.5 Analyse de performance (phase 10)

Six expériences sont menées, avec 5 répétitions (3 pour les configurations lentes) :

- **E1** stratégie de jointure : boucle imbriquée, diffusion indexée côté polygones ou côté points, jointure partitionnée KDB-tree ou Quadtree avec index local ;
- **E2** prédicat et complexité des géométries ;
- **E3** passage à l'échelle (×1, ×10, ×50 points) ;
- **E4** partitionnement Spark et nombre de partitions spatiales ;
- **E5** cache ;
- **E6** API RDD : temps de partitionnement, de construction d'index et de requête mesurés séparément, avec le volume de shuffle.

Pour chaque mesure, l'équivalence des résultats est vérifiée (nombre de paires et somme de contrôle `xxhash64`), et le plan physique est enregistré. Les statistiques portent sur les répétitions « chaudes » : médiane et intervalle de confiance de Student.

## 4.6 Simulation de crises (phase 11)

| # | Hypothèse | Valeur de base |
|-----------|-------------------------------------|-----------------------|
| H1 | Flux de référence : importations 2024 des 511 produits prioritaires | BACI 2024 |
| H2 | Fraction perdue des livraisons d'un fournisseur touché | *d* = 1 ; mer Rouge *d* = 0,5 |
| H3 | Capacité de substitution = α × exportations du candidat vers les marchés tiers | α = 10 % |
| H4 | Réallocation dans l'ordre du classement équilibré de la phase 08 | candidats à score complet |
| H5 | Fournisseur touché exclu comme substitut | — |
| H6 | Capacités indépendantes par produit, pas de concurrence entre importateurs | — |
| H7 | Distance CEPII comme proxy logistique ; contexte portuaire de la phase 09 | — |
| H8 | Corridor mer Rouge–Suez : fournisseurs d'Asie, d'Océanie, d'Afrique de l'Est et du Golfe | liste explicite |

Cinq scénarios sont simulés :

- **S1** rupture espagnole ;
- **S2** rupture chinoise ;
- **S3** rupture américaine ;
- **S4** perturbation mer Rouge–Suez ;
- **S5** perte du fournisseur dominant de chaque produit (test produit par produit).

La sensibilité est étudiée sur α (de 2 à 30 %) et sur *d*.

## 4.7 Moteur de recommandation (phase 12)

Le score de risque par produit est une somme pondérée de six indicateurs dans [0, 1] :

| Indicateur | Poids |
|-------------------------------------------------------|-----------------|
| Concentration (CR1) | 0,25 |
| HHI | 0,10 |
| Poids économique (rang centile de l'exposition) | 0,20 |
| Écart de substitution en S5 | 0,25 |
| Part du corridor mer Rouge–Suez | 0,10 |
| Fragilité des alternatives | 0,10 |

Quatre autres jeux de poids servent à tester la sensibilité. Sept règles (A1 à A7) déclenchent des actions dont les valeurs sont citées dans le texte. L'assistant est **déterministe** : il reconnaît l'intention, puis construit la réponse par gabarit à partir des tables. Il refuse explicitement les questions hors périmètre. Un contrôle « anti-invention » vérifie que chaque nombre d'une réponse figure dans les faits sources.

# 5. Implementation

## 5.1 Environnement

- Conteneur Docker `geoeconomics-sedona` : Spark 4.0.1, Scala 2.13, Java 17, Python 3.12, JupyterLab.
- Bibliothèques : Sedona (JAR shaded 4.0_2.13 et Python 1.9.1), pandas 2.3, GeoPandas 1.2, Shapely 2.2, PyDeck 0.9, KeplerGL 0.3.
- Configuration Spark : `local[1]`, 8 partitions de shuffle, coalescence adaptative désactivée pour des plans comparables.
- Les géométries sont stockées en **GeoParquet** et lues avec le lecteur `geoparquet` de Sedona.

```python
from sedona.spark import SedonaContext
spark = SedonaContext.create(SedonaContext.builder()
    .appName("GeoEconomics-AI-Spatial-Queries")
    .master("local[1]")
    .config("spark.driver.memory", DRIVER_MEMORY)          # 1536m par défaut
    .config("spark.default.parallelism", "2")
    .config("spark.sql.shuffle.partitions", "8")
    .config("spark.sql.adaptive.coalescePartitions.enabled", "false")
    .getOrCreate())
ports = spark.read.format("geoparquet").load(".../dim_ports.parquet")
```

## 5.2 Requête de fenêtre et jointure zones × ports

```sql
SELECT z.zone_id, p.port_site_id, p.port_name
FROM zones z JOIN ports p
  ON ST_Contains(z.geometry, p.geometry)
-- zones : ST_SetSRID(ST_PolygonFromEnvelope(min_lon, min_lat, max_lon, max_lat), 4326)
```

Un contrôle vérifie que la jointure retrouve exactement, zone par zone, le résultat du filtre fenêtre isolé.

## 5.3 Requête de distance géodésique

```sql
SELECT f.port_site_id, f.port_name,
       ST_DistanceSpheroid(r.ref_geom, f.geometry)/1000.0 AS distance_km
FROM ref r JOIN foreign_ports f
  ON ST_DWithin(r.ref_geom, f.geometry, 2000000.0, true)   -- true = sphéroïde WGS84
```

Le résultat est comparé à un calcul exhaustif sur les 3 800 ports étrangers, pour confirmer qu'aucun port n'est perdu ni ajouté. L'erreur d'une conversion naïve des degrés est quantifiée sur une paire réelle : Tanger Med → Casablanca vaut 3,11° ; ×111,32 donne 346,7 km, contre 319,5 km sur le sphéroïde, soit +8,5 %.

## 5.4 Plus proches voisins

```sql
SELECT q.case_port, f.port_name,
       ST_DistanceSpheroid(q.case_geom, f.geometry)/1000.0 AS distance_km
FROM case_ports q JOIN foreign_ports f
  ON ST_KNN(q.case_geom, f.geometry, 5, true)
```

Le plan physique utilise `BroadcastQuerySideKNNJoin`. Le résultat est comparé à un tri exhaustif des distances. Un comportement a été relevé lors des essais : `ST_KNN` échoue quand le côté requête est une constante littérale. Le notebook utilise donc une vraie table de requêtes et prévoit un repli exact.

## 5.5 Jointure spatiale ports × territoires

```sql
SELECT p.port_site_id, g.geo_id, g.country_key, g.territory_name
FROM ports p JOIN geography g
  ON ST_Contains(g.geometry, p.geometry)
```

Les ports situés hors de tout polygone, souvent sur la côte ou sur des îlots absents de l'échelle 1:10m, reçoivent le polygone le plus proche, à moins de 10 km. Cette distance est mesurée au point du contour le plus proche :

```sql
ST_DistanceSpheroid(u.geometry, ST_ClosestPoint(g.geometry, u.geometry))/1000.0
-- candidats présélectionnés par ST_DWithin(g.geometry, u.geometry, 0.5)
```

## 5.6 Mesure de performance

```python
def result_action(df):     # action identique pour toutes les stratégies
    return df.agg(F.count("*").alias("n"),
                  F.sum(F.xxhash64("port_site_id", "rep", "geo_id")).cast("decimal(38,0)").alias("checksum")).first()

with spark_conf({"sedona.join.optimizationmode": "none"}):       # boucle imbriquée
    ...
spark.sql("SELECT /*+ BROADCAST(g) */ ... ON ST_Contains(g.geometry, p.geometry)")  # index sur les polygones
spark.sql("SELECT /*+ BROADCAST(p) */ ...")                                         # index sur les points
with spark_conf({"spark.sql.autoBroadcastJoinThreshold": "-1", "sedona.join.autoBroadcastJoinThreshold": "-1",
                 "sedona.join.gridtype": "kdbtree", "sedona.global.index": "true",
                 "sedona.join.indexbuildside": "right"}):                           # RangeJoin partitionné
    ...
```

Le côté indexé d'une jointure diffusée est lu dans le plan physique, sous le nœud `SpatialIndex`. Les volumes de shuffle proviennent de l'API REST de Spark, groupe de jobs par groupe de jobs.

## 5.7 Simulation et recommandations

Les phases 11 et 12 s'appuient sur pandas, car elles n'agrègent que 511 produits et environ 68 000 groupes exportateur–produit. Elles ne traitent pas les 10,6 millions de flux. Leur logique, détaillée dans les notebooks, est volontairement transparente : réallocation gloutonne dans l'ordre du classement, règles à seuils explicites, réponses par gabarit.

## 5.8 Tableau de bord

La plateforme Streamlit (`Dashboard/app.py`) restitue les résultats sous forme d'outil d'aide à la décision. Elle ne recalcule rien : elle lit les rapports produits par les notebooks 06 à 12 et deux tables extraites par `Dashboard/prepare_data.py`. La première liste les fournisseurs du Maroc pour les 511 produits surveillés ; la seconde donne les noms de pays en français, issus de Natural Earth. Sept contrôles vérifient que cette extraction reproduit les totaux et les fournisseurs dominants de la phase 07.

Trois agrégats sont toujours distingués : les importations totales (95,10 Md\$), la valeur des produits surveillés (47,64 Md\$) et l'exposition aux fournisseurs dominants (29,48 Md\$). Chaque visuel indique la nature de l'information présentée : observée, calculée, simulée ou recommandation. Les cartes combinent une choroplèthe par quantiles avec légende dynamique et des flux schématiques, c'est-à-dire des arcs entre centroïdes de pays et non des routes maritimes. Les distances affichées sont géodésiques.

| Page | Contenu |
|-------------------------|-----------------------------------------------|
| Briefing | Synthèse en trois niveaux d'agrégat, carte des importations ou de l'exposition, concentrations à surveiller, produits les plus exposés, scénarios, décisions A1–A7 |
| Trade Intelligence | Filtres (fournisseur, section SH, produit, part du premier fournisseur, classe de risque, valeur) ; carte synchronisée avec un panneau pays (un clic sur la carte sélectionne le pays) ; treemap par section SH ; courbe de concentration ; tableau relié au dossier produit |
| Scenario Lab | Paramètres (scénario, α pré-calculé, hypothèses H1–H8) séparés des impacts : décomposition perte → substitution → déficit, HHI avant/après, carte des pays mobilisables, produits affectés, substituts, recommandations, sensibilité à α |
| Dossier produit | Fournisseurs actuels, facteurs du score, exposition aux scénarios, matrice des alternatives distinguant capacité exportatrice observée et volume mobilisable sous α = 10 %, recommandations avec déclencheur |
| Spatial Intelligence | Une vue par opération Sedona (jointure, fenêtre, distance, KNN, agrégation), avec la couverture de la jointure et les ports non rattachés |
| Méthode & performance | Chaîne de traitement, volumes, conditions expérimentales, benchmarks E1 à E6, contrôles d'intégrité, points de vigilance |
| Research Workspace | Assistant de la phase 12 en quatre langues (français, anglais, arabe, darija), limité au sujet ; réponses structurées en constat, données, interprétation, recommandations, sources et limites, avec lien vers la page concernée |

Deux points sont signalés dans l'application plutôt que corrigés. D'abord, le rapport d'environnement de la phase 10 indique à la fois un master `local[1]` et deux cœurs d'exécution. Ensuite, plusieurs benchmarks ont un coefficient de variation supérieur à 10 %.

# 6. Results

## 6.1 Profil commercial du Maroc (phase 06)

- **Importations 2024** : 95,10 Md USD, auprès de 196 fournisseurs.
- **Exportations 2024** : 59,85 Md USD, vers 184 clients.
- **Solde** : −35,25 Md USD.
- **Principal partenaire** : l'Espagne, avec 16,7 % des importations et 19,2 % des exportations. La Chine suit à l'importation (11,0 %).

![Principaux partenaires commerciaux du Maroc](../Data_Preprocessing/analysis/exploration/03_case_trade_partners.png)

## 6.2 Dépendance (phase 07)

- **Produits prioritaires.** Sur 4 351 produits HS6 importés, **511** sont prioritaires. Ils représentent 47,64 Md USD, soit 50,1 % des importations.
- **Exposition.** L'exposition aux fournisseurs dominants de ces produits atteint **29,48 Md USD**, soit 31,0 % des importations totales.
- **Concentration agrégée.** Elle reste modérée (HHI 720) : la dépendance se joue produit par produit, pas au niveau global.
- **Principaux fournisseurs dominants :**
  - l'Espagne : 93 produits, 7,44 Md USD ;
  - les États-Unis : 27 produits, 6,28 Md USD ;
  - la Chine : 142 produits, 4,88 Md USD.

![Expositions prioritaires](../Data_Preprocessing/analysis/dependency/02_import_priority_exposures.png)

## 6.3 Fournisseurs alternatifs (phase 08)

- **Contrôles** : 33/33 validés.
- **Candidats** : 67 544 observés ; 25 829 éligibles ; 23 583 classés avec un score complet ; 2 246 incomplets.
- **Couverture** : les 511 produits disposent d'au moins une alternative classée.
- **Liste restreinte** : 2 549 positions (top 5 par produit), dont 1 828 (72 %) sont stables sous les trois pondérations. Elle est dominée par l'Italie (389 positions), les Pays-Bas (367) et l'Espagne (311).

Les Pays-Bas et la Belgique peuvent apparaître comme exportateurs de produits qu'ils réexportent : ce biais connu de BACI est signalé.

## 6.4 Requêtes spatiales (phase 09)

37/37 contrôles validés.

| Requête | Résultat |
|------------------------------|------------------------------------------|
| Fenêtre Gibraltar | 16 ports, identiques avec `ST_Contains`, `ST_Within` et `ST_Intersects` (aucun point sur la frontière) ; 5 territoires intersectés, 1 seul entièrement contenu (Gibraltar) |
| 8 zones stratégiques | 196 ports : Manche 71, Malacca 40, Suez 23, Ormuz 20, Gibraltar 16, Bosphore 16, Bab el-Mandeb 5, Panama 5 |
| Distance depuis Tanger Med | 500 km : 30 ports étrangers, 4 territoires ; 1 000 km : 69 ports, 5 territoires ; 2 000 km : 410 ports, 18 territoires. Le modèle sphérique donne 411 ports à 2 000 km : un port est à la limite |
| Écart sphère/sphéroïde | médiane 0,107 %, maximum 0,228 % |
| KNN (`ST_KNN`) | Ceuta (Espagne) 18,1 km ; Algésiras 27,0 km ; Europa Point (Gibraltar) 29,9 km ; Cadix 99,5 km ; Rota 108,2 km |
| Jointure ports × territoires | 2 076 ports (54,5 %) contenus dans un polygone ; 0 correspondance multiple ; 1 730 hors polygone (médiane 0,76 km de la côte), dont 1 627 rattachés à ≤ 10 km et 103 non rattachés |
| Cohérence avec le code source | 3 642 ports cohérents (95,7 %) ; 49 dans un autre territoire (par exemple Port Nador, situé dans le polygone de Melilla) |
| Agrégation | 192 territoires sur 258 ont au moins un port. Premiers territoires : États-Unis 661, Canada 284, Royaume-Uni 185, Japon 163, Norvège 144 |
| Partenaires du Maroc | 159 partenaires sur 203 ont un port, ce qui couvre 95,3 % des importations |
| Alternatives de la phase 08 | 59 fournisseurs sur 69 ont un port. Les 10 sans port sont surtout la Suisse, l'Autriche, le Luxembourg, la Tchéquie et la Hongrie. Seuls 12 ont un port à moins de 2 000 km de Tanger Med |

![Requête de distance autour de Tanger Med](../Data_Preprocessing/analysis/spatial_queries/03_distance_query_radii.png)

![Qualité de la jointure spatiale](../Data_Preprocessing/analysis/spatial_queries/05_spatial_join_quality.png)

## 6.5 Simulation de crises (phase 11)

11/11 contrôles validés. Résultats à α = 10 % :

| Scénario | Produits | Perte | Substitué | Écart | Couverture | HHI pondéré avant → après |
|-------------|--------|--------|---------|--------|---------|------------------|
| S1 Espagne | 490 | 9,15 Md\$ | 9,06 Md\$ | 0,10 Md\$ | 98,9 % | 4 266 → 2 958 |
| S2 Chine | 422 | 5,83 Md\$ | 5,15 Md\$ | 0,67 Md\$ | 88,5 % | 5 039 → 2 713 |
| S3 États-Unis | 358 | 6,73 Md\$ | 6,71 Md\$ | 0,02 Md\$ | 99,7 % | 6 039 → 2 763 |
| S4 mer Rouge–Suez | 468 | 4,91 Md\$ | 4,20 Md\$ | 0,71 Md\$ | 85,5 % | 4 530 → 2 921 |
| S5 perte du dominant | 511 | 29,48 Md\$ | 26,92 Md\$ | 2,56 Md\$ | 91,3 % | 5 240 → 2 568 |

- **Ruptures asiatiques.** Ce sont les moins substituables. Pour la Chine et la mer Rouge, la substitution rapproche l'approvisionnement : la distance moyenne passe de 9 951 km à 2 235 km pour la Chine, et de 9 100 km à 1 735 km pour la mer Rouge.
- **Rupture espagnole.** Elle est bien couverte, mais déplace l'approvisionnement plus loin (763 km → 2 589 km).
- **Écarts en S5.** Les plus grands concernent :
  - le sucre brut (Brésil) : 601,9 M\$ ;
  - le soufre brut (Kazakhstan) : 534,6 M\$ ;
  - les carrosseries de véhicules (France) : 300,9 M\$.
- **Sensibilité à α.** La couverture en S5 passe de 73,7 % (α = 2 %) à 98,4 % (α = 30 %).

![Couverture par scénario](../Data_Preprocessing/analysis/crisis/01_scenario_coverage.png)

![Sensibilité à α et d](../Data_Preprocessing/analysis/crisis/02_sensitivity.png)

## 6.6 Moteur de recommandation (phase 12)

21/21 contrôles validés, et aucun nombre non sourcé dans les 511 fiches ni dans les réponses de l'assistant.

- **Produits critiques.** 52 produits sont classés critiques, soit 26,5 % de l'exposition. En tête :
  - le thé vert (Chine, score 89,6) ;
  - les tissus à poils (Chine, 88,2) ;
  - les motocycles (Chine, 87,9) ;
  - le soufre sublimé (Arabie saoudite, 87,2) ;
  - les minerais de cobalt (RD Congo, 75,5) ;
  - le sucre brut (Brésil, 73,7).
- **Robustesse du classement.** La corrélation de Spearman avec les quatre jeux de poids alternatifs varie de 0,81 à 0,96. 28 produits restent dans le top 50 quel que soit le jeu de poids.
- **Recommandations.** 1 581 recommandations au total :
  - A1 diversifier : 511 produits ;
  - A2 réduire la concentration : 363 ;
  - A3 sécuriser (stock ou contrats) : 30 ;
  - A4 surveiller le corridor mer Rouge–Suez : 163 ;
  - A5 vérifier une réexportation : 294 ;
  - A6 prévoir une logistique non maritime : 216 ;
  - A7 valider un candidat instable : 4.

![Décomposition du score de risque](../Data_Preprocessing/analysis/recommendations/01_risk_score_decomposition.png)

![Exposition et couverture en crise](../Data_Preprocessing/analysis/recommendations/02_exposure_vs_crisis_coverage.png)

Exemple de réponse de l'assistant à la question « Que se passe-t-il en cas de crise en mer Rouge ? » :

> **S4_red_sea — Perturbation mer Rouge–Suez (d=0.5)** — 468 produits touchés ; perte 4.91 Md\$, substitution 4.20 Md\$, écart 0.71 Md\$ (couverture 85.5 %, α = 10 %). HHI pondéré 4 530 → 2 921. Principaux substituts : Spain 1 278.5 M\$, Netherlands 939.2 M\$, Portugal 544.0 M\$. Plus grands écarts : 250310 321.9 M\$, 090220 106.0 M\$, 871110 65.0 M\$. *Simulation sous hypothèses H1–H8 (phase 11), pas une prévision.*

À la question « Quel sera le prix du phosphate en 2030 ? », l'assistant répond : « Je ne dispose pas de cette information dans les résultats du projet. »

# 7. Performance Analysis

Toutes les mesures portent sur la jointure spatiale de la phase 09 : rattacher les 3 806 ports WPI aux 258 territoires Natural Earth avec `ST_Contains`. Les résultats complets sont dans `Data_Preprocessing/reports/performance/`, et les plans d'exécution Spark dans le sous-dossier `plans/`.

**Contrôles.** 84/84 contrôles sont validés, sur 164 mesures et 36 configurations.

- **Équivalence.** Toutes les stratégies renvoient exactement le même résultat : 2 076 paires et la même somme de contrôle `xxhash64`. Les comparaisons de temps portent donc bien sur le même calcul.
- **Plans.** Chaque plan physique contient l'opérateur attendu (`BroadcastNestedLoopJoin`, `BroadcastIndexJoin` + `SpatialIndex`, `RangeJoin`).
- **Côté indexé.** Pour les jointures diffusées, le côté réellement indexé a été lu dans le plan, sous le nœud `SpatialIndex`.

**Coûts fixes.** Mesurés à part, ils ne sont pas inclus dans les temps de requête :

| Étape | Durée |
|-------------------------------------------------------|-----------------|
| Initialisation de Spark et Sedona | 7,54 s |
| Lecture et mise en cache des polygones | 2,35 s |
| Lecture et mise en cache des points | 0,77 s |
| Subdivision des polygones (`ST_SubDivideExplode`, ≤ 256 sommets) | 4,65 s |

Les polygones originaux comptent 548 472 sommets, dont jusqu'à 68 193 pour un seul territoire. Une fois subdivisés, ils forment 8 215 morceaux d'au plus 256 sommets.

**E1 — Le côté indexé décide de tout.** Jointure `ST_Contains` des 3 806 ports avec les 258 polygones originaux ; médiane des répétitions chaudes :

| Stratégie | Côté indexé | Temps médian | Gain vs boucle imbriquée |
|---------------------------|----------|----------------|-------------------|
| Boucle imbriquée (`optimizationmode=none`) | — | 89,4 s | 1,0× |
| Diffusion, choix automatique de Sedona | points | 83,7 s | 1,1× |
| Diffusion, indice `BROADCAST(p)` | points | 77,1 s | 1,2× |
| `RangeJoin` KDB-tree, index local sur les points | points | 76,6 s | 1,2× |
| `RangeJoin` KDB-tree, index local sur les polygones | polygones | 77,1 s | 1,2× |
| `RangeJoin` Quadtree, index local sur les polygones | polygones | 82,5 s | 1,1× |
| **Diffusion, indice `BROADCAST(g)`** | polygones | **0,92 s** (froide : 2,00 s) | **97×** |

Sans indice, le planificateur diffuse et indexe le côté le plus petit en octets, c'est-à-dire les points. Ce choix coûte presque autant que la boucle imbriquée. Diffuser et indexer les **polygones** divise le temps par 97.

Le partitionnement spatial (`RangeJoin`) n'apporte rien sur ces polygones originaux, quel que soit le côté de l'index local. Il ajoute en plus 12,1 Mo de shuffle.

Le nombre de paires candidates après filtrage par rectangle englobant est le même dans tous les cas, puisque ce test est symétrique. L'écart vient donc de l'étape de raffinement, `ST_Contains` sur des polygones de plusieurs dizaines de milliers de sommets. L'explication la plus cohérente avec les mesures est que Sedona prépare (`PreparedGeometry`) les géométries du côté diffusé et indexé, et réutilise cette préparation pour chaque point. Dans les autres stratégies, le test complet serait recalculé pour chaque paire. Trois observations vont dans ce sens :

1. en phase 09, avec les points indexés, `ST_Intersects` prenait 0,64 s contre 70,3 s pour `ST_Contains` ;
2. avec les polygones indexés, le prédicat et la subdivision ne changent presque plus rien (E2) ;
3. sur des polygones subdivisés, toutes les stratégies passent sous la seconde (E3).

Cette explication est déduite des mesures : elle n'a pas été vérifiée dans le code source de Sedona.

Deux remarques sur la précision :

- Ces configurations lentes n'ont que 3 exécutions (2 chaudes), d'où des intervalles de confiance larges.
- La 2e exécution de `broadcast_auto_planner` (90,2 s, contre 66,8 s et 77,2 s pour les deux autres) s'est déroulée pendant l'exécution simultanée d'autres notebooks dans le conteneur, et a pu être ralentie. Cela ne change pas la conclusion : un facteur d'environ 90 sépare les deux groupes.

**E2 — Prédicat et complexité, une fois les polygones indexés.**

| Variante | Temps médian |
|-------------------------------------------------|-----------------------|
| `ST_Contains`, polygones originaux | 0,80 s |
| `ST_Intersects`, polygones originaux | 0,66 s |
| `ST_Contains`, polygones subdivisés | 0,61 s |
| `ST_Intersects`, polygones subdivisés | 0,64 s |

Les écarts sont faibles (gain d'au plus 1,3×) et les intervalles de confiance se recouvrent en partie. Avec la bonne stratégie, la complexité des géométries n'est plus le facteur dominant.

**E3 — Passage à l'échelle** (polygones subdivisés ; ×1 = 3 806 points, ×10 = 38 060, ×50 = 190 300) :

| Stratégie | ×1 | ×10 | ×50 |
|-----------------------------------|------------|------------|------------|
| Diffusion + index sur les polygones | 0,61 s | 0,64 s | **0,91 s** |
| `RangeJoin` KDB-tree + index | **0,38 s** | 1,03 s | 4,05 s |
| `RangeJoin` Quadtree + index | 0,36 s | 1,11 s | 5,65 s |
| `RangeJoin` KDB-tree sans index | 0,74 s | 4,19 s | 20,13 s |

- **À petite échelle,** le partitionnement est légèrement plus rapide (0,36–0,38 s contre 0,61 s).
- **À partir de ×10,** la diffusion de 8 215 polygones indexés l'emporte, car elle n'a ni shuffle ni duplication.
- **À ×50,** l'écart atteint un facteur 4,4. Le partitionnement écrit 7,4 à 9,0 Mo de shuffle par exécution, la diffusion aucun.
- **Sans index local,** le partitionnement est 5 fois plus lent que le même partitionnement avec index (20,1 s contre 4,05 s à ×50).

**E4 — Nombre de partitions.**

- **Partitions Spark des points (E4a, diffusion, ×50).** 1, 4, 16 et 64 partitions donnent 0,77, 1,41, 1,61 et 2,66 s. Avec un seul cœur (`local[1]`), plus de partitions signifie plus de tâches à ordonnancer sans aucun parallélisme en contrepartie.
- **Partitions spatiales (E4b, `sedona.join.numpartition`, KDB-tree, ×50).** 4, 16 et 64 donnent 4,14, 3,54 et 4,18 s. L'optimum est intermédiaire (16), et le shuffle augmente avec le nombre de partitions (9,2, 9,6 puis 10,5 Mo).

**E5 — Cache (diffusion, ×50).**

| Variante | Temps médian | Gain |
|------------------------------------------|-----------------|-------------|
| Sans cache, relecture et préparation à chaque fois | 6,25 s | — |
| Entrées en cache | 0,87 s | 7,2× |
| Résultat en cache | 0,078 s | 80× |

Le cache du résultat suppose qu'on réutilise exactement la même requête.

**E6 — Décomposition des étapes avec l'API RDD** (×50, polygones subdivisés, médianes) :

| Configuration | Partitionnement spatial | Construction de l'index | Requête | Total |
|--------------|--------------------|--------------------|---------|---------|
| KDB-tree + R-tree | 0,85 s | 0,23 s | 3,66 s | 4,86 s |
| Quadtree + Quadtree | 1,00 s | 0,27 s | 4,40 s | 5,81 s |
| KDB-tree sans index | 0,78 s | — | 4,11 s | 5,00 s |

Construire l'index coûte 0,23 s et fait gagner 0,45 s sur la requête : il est rentable, mais de peu, à cette taille. Le shuffle est d'environ 8,2 Mo dans les trois cas.

**Conclusions pratiques.**

1. Vérifier dans le plan physique quel côté est indexé. Pour une jointure points × polygones complexes, diffuser et indexer les polygones avec l'indice `/*+ BROADCAST(g) */`.
2. Si les polygones sont trop gros pour être diffusés, les subdiviser (`ST_SubDivideExplode`) avant une jointure partitionnée, et garder l'index local, qui donne un gain de 5× à ×50.
3. Choisir le nombre de partitions en fonction du nombre de cœurs réellement disponibles, et mettre en cache les entrées réutilisées.

**Limites.**

- Une seule machine : conteneur Docker, Spark `local[1]` (1 cœur), environ 7,7 Go de RAM.
- Le partitionnement spatial est conçu pour répartir le travail entre plusieurs nœuds, ce qu'aucune de ces expériences ne peut montrer. Ses résultats défavorables ici ne se transposent pas à un cluster.
- Les volumes restent modestes (au plus 190 300 points).
- Les gains mesurés sont propres à ces données et à cette configuration.

![E1–E2 — stratégies de jointure, prédicat et géométrie (échelle logarithmique)](../Data_Preprocessing/analysis/performance/01_join_strategies_predicates.png)

![E3 — passage à l'échelle : diffusion indexée contre partitionnement spatial](../Data_Preprocessing/analysis/performance/02_scaling_broadcast_vs_partitioned.png)

![E4–E5 — partitions et cache](../Data_Preprocessing/analysis/performance/03_partitioning_and_cache.png)

![E6 — étapes RDD et volume de shuffle](../Data_Preprocessing/analysis/performance/04_rdd_stages_and_shuffle.png)


# 8. Discussion

## 8.1 Apports

- **Une chaîne complète et contrôlée.** La chaîne va de 10,6 millions de flux bruts jusqu'à des recommandations par produit. Chaque étape est accompagnée de contrôles automatiques, 377 au total sur les phases 03 à 12, tous validés.
- **L'apport de la géographie.** La jointure spatiale ne se contente pas de « décorer » les résultats : elle les modifie.
  - Elle révèle des incohérences de code. Par exemple, Port Nador se trouve dans le polygone de Melilla.
  - Elle identifie les alternatives sans façade maritime (Suisse, Autriche…).
  - Elle quantifie la proximité réelle des ports partenaires.
  - Les règles A5 et A6 de la phase 12 n'existent que grâce à ce croisement.
- **Un enseignement de performance non trivial.** Le principal facteur de coût n'est pas le choix entre diffusion et partitionnement, mais le côté indexé et la complexité des polygones (section 7).

## 8.2 Limites

- **Données.**
  - BACI est réconcilié et retardé d'environ un an.
  - Les réexportations (Pays-Bas, Belgique) ne sont pas corrigées.
  - Le LPI date de 2022.
  - Natural Earth 1:10m simplifie les côtes : 45 % des ports tombent hors polygone et sont rattachés par la distance à la côte.
- **Distances.** Les distances calculées sont géodésiques, ou celles du CEPII entre capitales et centres de population. Ce ne sont ni des routes maritimes ni des coûts de fret.
- **Simulation.** Elle est statique. La capacité de substitution α n'est pas observée, et les autres importateurs ne réagissent pas. Il ne s'agit pas d'une prévision.
- **Performance.**
  - Une seule machine, Spark en `local[1]`, environ 7,7 Go de RAM.
  - Les jeux de données sont petits pour Spark (3 806 points, 258 polygones, jusqu'à 190 300 points après réplication).
  - Les conclusions sur le partitionnement ne se transposent pas directement à un cluster.
- **Recommandations.** Les pondérations et les classes sont des conventions d'analyste, même si elles sont documentées et testées. L'assistant ne comprend que les formulations prévues : il refuse plutôt que d'inventer.

## 8.3 Pistes d'amélioration

- Utiliser des routes maritimes réelles (graphe de navigation, données AIS) à la place des distances géodésiques.
- Utiliser des séries BACI pluriannuelles pour mesurer la stabilité des fournisseurs.
- Corriger les réexportations avec les données miroir.
- Déployer sur un cluster multi-nœuds pour évaluer le partitionnement spatial à grande échelle.
- Ajouter une couche de reformulation par LLM, contrainte aux faits renvoyés par l'assistant et vérifiée par le même contrôle anti-invention.

# 9. Conclusion

GeoEconomics AI montre comment Spark et Apache Sedona permettent de relier les flux commerciaux mondiaux à la géographie physique des territoires et des ports, pour répondre à une question de décision : où se trouvent les dépendances critiques d'une économie, et comment les réduire ?

Pour le Maroc, la dépendance est d'abord une question de produits :

- 511 produits concentrent 29,5 Md USD d'exposition à un fournisseur dominant ;
- la plupart sont substituables à court terme si les fournisseurs alternatifs peuvent réorienter 10 % de leurs exportations ;
- 30 produits restent partiellement non substituables, et 52 sont classés critiques, surtout des approvisionnements asiatiques (thé, textiles, motocycles), du soufre, du cobalt et du sucre brut ;
- les ruptures asiatiques et la perturbation de la mer Rouge sont les chocs les moins absorbables ;
- la diversification la plus efficace passe par l'Europe du Sud et de l'Ouest, avec une attention particulière aux réexportations et aux pays sans port.

Sur le plan technique, les requêtes de fenêtre, de distance, de plus proches voisins, la jointure spatiale et l'agrégation ont été implémentées avec Sedona et validées par des calculs exhaustifs. L'analyse de performance montre que, pour des géométries complexes, la stratégie de jointure doit être choisie en fonction du côté indexé et de la complexité des polygones, et que ce choix doit être vérifié dans le plan physique.

Le moteur de recommandation, enfin, montre qu'un assistant d'aide à la décision peut rester strictement fidèle aux données : chaque chiffre affiché est traçable jusqu'à sa source.

# Annexe — Reproductibilité

| Élément | Emplacement |
|---------------------------|---------------------------------------------|
| Notebooks | `Data_Preprocessing/notebooks/` (00–05), `Economic_Analysis/` (06–08), `Spatial_Analysis/` (09), `Performance_Analysis/` (10), `Crisis_Simulation/` (11), `Risk_Analysis/` (12) |
| Rapports CSV et contrôles qualité | `Data_Preprocessing/reports/<phase>/` |
| Figures | `Data_Preprocessing/analysis/<phase>/` |
| Cartes interactives | `Data_Preprocessing/analysis/spatial_queries/maps/` (PyDeck, Kepler) |
| Plans d'exécution | `Data_Preprocessing/reports/performance/plans/` |
| Tableau de bord | `Dashboard/app.py` : salle de crise interactive (globe des dépendances, radar produit, simulateur de crise, détroits et ports, moteur Spark, oracle) |

Exécution d'un notebook dans le conteneur :

```bash
docker exec geoeconomics-sedona bash -lc "cd /opt/workspace/Risk_Analysis && \
  jupyter nbconvert --to notebook --execute --inplace 12_ai_recommendation_engine.ipynb"
```
