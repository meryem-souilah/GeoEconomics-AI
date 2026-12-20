# 🌍 GeoEconomics AI — Data Collection

![Phase](https://img.shields.io/badge/Phase-Data_Collection-blue)
![Status](https://img.shields.io/badge/Status-Completed-success)
![Datasets](https://img.shields.io/badge/Datasets-6-orange)

## 1. Overview

Dans un contexte marqué par les tensions géopolitiques, les crises économiques et les perturbations des chaînes d'approvisionnement, les entreprises doivent mieux comprendre leurs dépendances commerciales pour anticiper les risques et identifier de nouvelles opportunités.

C'est dans cette perspective que nous développons **GeoEconomics AI**, une plateforme d'intelligence géoéconomique et d'aide à la décision stratégique, basée sur Apache Spark et Apache Sedona.

À travers ce projet, nous cherchons à répondre à plusieurs questions :

- De quels pays dépendons-nous pour un produit donné ?
- Quels marchés peuvent constituer des alternatives ?
- Quels pays offrent le meilleur compromis entre stabilité, proximité et attractivité économique ?
- Quel serait l'impact d'une crise sur les échanges commerciaux ?
- Comment optimiser le traitement de données géospatiales à grande échelle ?

Pour répondre à ces problématiques, nous avons sélectionné six sources de données complémentaires.

## 2. Data sources

| Dataset | Source | Domaine | Format | Statut |
|---|---|---|---|---|
| BACI | CEPII | Commerce international | CSV | ✅ Collecté |
| WGI | World Bank | Gouvernance et risques | XLSX | ✅ Collecté |
| WDI | World Bank | Économie | CSV | ✅ Collecté |
| GeoDist | CEPII | Distances géographiques | XLS | ✅ Collecté |
| Natural Earth | Natural Earth | Géographie | SHP | ✅ Collecté |
| World Port Index | NGA | Logistique portuaire | CSV | ✅ Collecté |

## 3. Understanding our datasets

### 3.1. BACI — Global Trade Intelligence

BACI constitue le cœur de notre projet. Cette base de données développée par le CEPII permet de comprendre les relations commerciales entre les pays à travers les produits échangés, les volumes et les valeurs commerciales.

**Fichier collecté :** `BACI_HS92_V202601.zip`

- Nomenclature : HS92.
- Version : janvier 2026.
- Taille compressée : environ 2,4 Go.
- Format des données : CSV.
- Couverture : internationale.

**Principales variables :**

| Variable | Description |
|---|---|
| `t` | Année |
| `i` | Code du pays exportateur |
| `j` | Code du pays importateur |
| `k` | Code produit HS |
| `v` | Valeur commerciale en milliers de dollars américains |
| `q` | Quantité échangée en tonnes |

Nous utiliserons ces données pour :

- Mesurer les dépendances commerciales entre pays.
- Identifier les principaux pays fournisseurs.
- Détecter les marchés fournisseurs alternatifs.
- Calculer les indices de concentration commerciale, notamment le HHI.
- Cartographier les flux commerciaux internationaux.
- Simuler les conséquences d'une rupture d'approvisionnement.

Le volume de cette base justifie également l'étude des traitements distribués avec Apache Spark et permettra de comparer différentes stratégies d'optimisation.

🔗 [CEPII — BACI Official Database](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37)

🔗 [BACI — Download and Documentation](https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/baci_webpage.html)

### 3.2. WGI — Governance & Country Risk

Un pays peut présenter des opportunités commerciales intéressantes sans pour autant offrir un environnement institutionnel stable.

Nous avons donc retenu les Worldwide Governance Indicators de la Banque mondiale afin d'intégrer cette dimension dans nos recommandations.

**Fichier collecté :** `wgidataset_with_sourcedata-2026.xlsx`

| Code | Indicateur |
|---|---|
| VA | Voice and Accountability |
| PV | Political Stability and Absence of Violence |
| GE | Government Effectiveness |
| RQ | Regulatory Quality |
| RL | Rule of Law |
| CC | Control of Corruption |

Ces six dimensions serviront à construire un indice de risque institutionnel, à comparer la stabilité des marchés et à intégrer les risques dans les stratégies de diversification commerciale.

🔗 [World Bank — Worldwide Governance Indicators](https://www.worldbank.org/en/publication/worldwide-governance-indicators)

### 3.3. WDI — Economic Intelligence

Pour comparer les opportunités offertes par différents marchés, nous avons sélectionné cinq indicateurs économiques de la Banque mondiale.

| Indicateur | Code | Intérêt pour le projet |
|---|---|---|
| PIB | NY.GDP.MKTP.CD | Taille de l'économie |
| Croissance économique | NY.GDP.MKTP.KD.ZG | Dynamisme économique |
| Inflation | FP.CPI.TOTL.ZG | Stabilité des prix |
| Performance logistique | LP.LPI.OVRL.XQ | Efficacité logistique |
| Investissements directs étrangers | BX.KLT.DINV.CD.WD | Attractivité économique |

**Fichiers collectés :**

| Fichier | Téléchargement |
|---|---|
| `API_NY.GDP.MKTP.CD_DS2_EN_csv_v2_145.zip` | [GDP](https://api.worldbank.org/v2/en/indicator/NY.GDP.MKTP.CD?downloadformat=csv) |
| `API_NY.GDP.MKTP.KD.ZG_DS2_en_csv_v2_10984.zip` | [GDP Growth](https://api.worldbank.org/v2/en/indicator/NY.GDP.MKTP.KD.ZG?downloadformat=csv) |
| `API_FP.CPI.TOTL.ZG_DS2_en_csv_v2_9321.zip` | [Inflation](https://api.worldbank.org/v2/en/indicator/FP.CPI.TOTL.ZG?downloadformat=csv) |
| `API_LP.LPI.OVRL.XQ_DS2_en_csv_v2_11445.zip` | [Logistics Performance](https://api.worldbank.org/v2/en/indicator/LP.LPI.OVRL.XQ?downloadformat=csv) |
| `API_BX.KLT.DINV.CD.WD_DS2_en_csv_v2_11570.zip` | [Foreign Direct Investment](https://api.worldbank.org/v2/en/indicator/BX.KLT.DINV.CD.WD?downloadformat=csv) |

La combinaison de ces indicateurs nous permettra de comparer les économies et de construire un score multicritère d'attractivité des marchés.

🔗 [World Bank — World Development Indicators](https://databank.worldbank.org/source/world-development-indicators)

### 3.4. GeoDist — Geographic Proximity

La distance géographique joue un rôle important dans les décisions d'approvisionnement, notamment lorsqu'une entreprise cherche à diversifier ses fournisseurs ou à adopter une stratégie de nearshoring.

**Source :** CEPII.

**Fichier collecté :** `dist_cepii.zip`

GeoDist fournit des informations sur les distances bilatérales entre pays, les frontières communes et les relations linguistiques.

| Variable | Description |
|---|---|
| `iso_o` | Code ISO du pays d'origine |
| `iso_d` | Code ISO du pays de destination |
| `dist` | Distance géographique |
| `distcap` | Distance entre les capitales |
| `distw` | Distance pondérée |
| `contig` | Frontière commune |
| `comlang_off` | Langue officielle commune |

Ces informations nous permettront d'intégrer la proximité géographique dans l'identification et la comparaison des marchés fournisseurs alternatifs.

🔗 [CEPII — GeoDist Database](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=6)

### 3.5. Natural Earth — Spatial Intelligence

Les données Natural Earth apportent la dimension géographique à notre projet. Elles nous permettront de représenter les relations commerciales et les risques directement sur une carte mondiale.

**Fichier collecté :** `ne_10m_admin_0_countries.zip`

- Format : Shapefile.
- Échelle : 1:10 000 000.
- Type de géométrie : Polygon / MultiPolygon.
- Couverture : mondiale.

**Applications dans le projet :**

- Cartographie des flux commerciaux.
- Visualisation des dépendances économiques.
- Cartographie des risques institutionnels.
- Jointures spatiales.
- Agrégations géographiques.
- Requêtes spatiales avec Apache Sedona.

🔗 [Natural Earth — Official Documentation](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/)

🔗 [Direct Download — Shapefile](https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_countries.zip)

### 3.6. World Port Index — Logistics Intelligence

Les infrastructures portuaires occupent une place essentielle dans les chaînes d'approvisionnement internationales.

Le World Port Index, produit par la National Geospatial-Intelligence Agency (NGA), fournit des informations géographiques et techniques sur les ports du monde.

**Fichier collecté :** `nga-world-port-index-2026-10-28.zip`

**Version de l'archive :** 28 octobre 2026.

**Principales informations exploitées :**

- Nom du port.
- Pays.
- Latitude et longitude.
- Code UN/LOCODE.
- Caractéristiques des infrastructures portuaires.

Ce dataset sera particulièrement utile pour explorer les alternatives logistiques et implémenter les opérations spatiales suivantes :

- Spatial Range Queries.
- Spatial Distance Queries.
- Nearest Neighbor (NN).
- K-Nearest Neighbors (KNN).
- Spatial Joins.
- Spatial Aggregation.

🔗 [World Port Index — Downloaded Archive](https://data.spatialworkflow.io/nga-world-port-index-2026-10-28.zip)

🔗 [NGA — Official Website](https://msi.nga.mil/)

## 4. Repository structure

Toutes les données collectées sont centralisées dans le dossier `Data_Collection`.

Nous avons choisi de conserver les fichiers dans leur format d'origine afin de préserver les sources et de garantir la reproductibilité des traitements.

```text
GeoEconomics-AI/
└── Data_Collection/
    ├── API_BX.KLT.DINV.CD.WD_DS2_en_csv_v2_11570.zip
    ├── API_FP.CPI.TOTL.ZG_DS2_en_csv_v2_9321.zip
    ├── API_LP.LPI.OVRL.XQ_DS2_en_csv_v2_11445.zip
    ├── API_NY.GDP.MKTP.CD_DS2_EN_csv_v2_145.zip
    ├── API_NY.GDP.MKTP.KD.ZG_DS2_en_csv_v2_10984.zip
    ├── BACI_HS92_V202601.zip
    ├── dist_cepii.zip
    ├── ne_10m_admin_0_countries.zip
    ├── nga-world-port-index-2026-10-28.zip
    ├── wgidataset_with_sourcedata-2026.xlsx
    └── readme.md
```

Le dossier contient dix fichiers de données originales ainsi que leur documentation.

Aucune transformation n'est réalisée à cette étape. L'extraction, le nettoyage et l'harmonisation seront effectués séparément lors de la phase `Data_Preprocessing`.

## 5. From data to strategic decisions

Chaque dataset apporte une dimension différente à notre analyse. Leur combinaison permettra de transformer des données hétérogènes en informations utiles à la prise de décision.

| Fonctionnalité | Sources mobilisées |
|---|---|
| Dépendance commerciale | BACI |
| Identification des fournisseurs alternatifs | BACI, WGI, WDI, GeoDist |
| Comparaison économique | WDI, WGI |
| Cartographie des échanges | BACI, Natural Earth |
| Simulation d'une crise | BACI, WGI, WDI |
| Analyse des risques | WGI, BACI |
| Analyse logistique | WPI, GeoDist |
| Analyse spatiale | Natural Earth, WPI |
| Analyse des performances | Métriques Spark et Sedona |

```mermaid
flowchart TD
    A[BACI - Global Trade] --> G[Data Integration]
    B[WGI - Country Risk] --> G
    C[WDI - Economic Intelligence] --> G
    D[GeoDist - Geographic Proximity] --> G
    E[Natural Earth - Spatial Data] --> G
    F[WPI - Logistics] --> G

    G --> H[Apache Spark and Sedona]

    H --> I[Trade Dependency Analysis]
    H --> J[Alternative Supplier Identification]
    H --> K[Economic Comparison]
    H --> L[Spatial Analysis]
    H --> M[Crisis Simulation]
    H --> N[Performance Analysis]

    I --> O[Strategic Decision Support]
    J --> O
    K --> O
    L --> O
    M --> O
    N --> O
```

## 6. Data preparation strategy

Les sources collectées utilisent différents formats, identifiants et périodes d'observation. Leur intégration nécessite donc une phase de préparation commune.

La prochaine étape consistera à :

1. Extraire automatiquement les archives ZIP.
2. Examiner la structure et la qualité des données.
3. Sélectionner les variables pertinentes.
4. Identifier les doublons et les valeurs manquantes.
5. Harmoniser les codes pays selon la norme ISO3.
6. Déterminer une période d'analyse commune.
7. Construire les géométries spatiales.
8. Convertir les données traitées au format Parquet.
9. Intégrer les données dans Apache Spark et Apache Sedona.

```mermaid
flowchart LR
    A[Raw Data] --> B[Extraction]
    B --> C[Cleaning]
    C --> D[Harmonization]
    D --> E[Spatial Processing]
    E --> F[Parquet]
    F --> G[Spark and Sedona]
    G --> H[Business Insights]
```

Une attention particulière sera accordée aux performances des traitements, notamment au partitionnement, à l'indexation spatiale, aux plans d'exécution et aux opérations de Shuffle.

## 7. Data quality and limitations

Bien que les sources sélectionnées soient complémentaires, certaines limites doivent être prises en compte dans l'interprétation des résultats.

- Les données commerciales permettent d'identifier des pays fournisseurs, mais pas directement des entreprises individuelles.
- Certains indicateurs économiques et institutionnels présentent des valeurs manquantes.
- Les indicateurs de performance logistique ne sont pas disponibles pour toutes les années.
- Les indicateurs WGI ne couvrent pas l'ensemble des risques géopolitiques.
- Les distances géographiques ne représentent pas nécessairement les distances réelles de transport.
- La présence d'un port ne garantit pas l'existence d'une liaison maritime commerciale.
- Les simulations de crise reposent sur des scénarios hypothétiques et non sur des prédictions certaines.

Notre objectif est donc de proposer un outil d'aide à la décision, et non de remplacer l'expertise humaine dans les décisions stratégiques.

## 8. Large files and reproducibility

L'archive BACI représente à elle seule environ 2,4 Go de données compressées. Elle dépasse donc la limite de taille autorisée pour un fichier dans un dépôt GitHub classique.

Pour éviter de surcharger le repository, cette archive sera conservée localement et exclue du suivi Git.

Configuration recommandée du fichier `.gitignore`, à la racine du projet :

```gitignore
# Large trade datasets
Data_Collection/BACI_*.zip

# Generated datasets
*.parquet

# Python cache
__pycache__/
*.pyc

# Virtual environments
.venv/
venv/

# Jupyter checkpoints
.ipynb_checkpoints/
```

Les liens de téléchargement sont documentés dans ce README afin de permettre à chaque membre du projet de récupérer les données nécessaires.

Les conditions de licence et de redistribution de chaque source devront être respectées avant toute publication des fichiers.

## 9. Collection progress

### Phase 01 — Data Collection

- [x] BACI — International Trade Database.
- [x] WGI — Worldwide Governance Indicators.
- [x] WDI — GDP.
- [x] WDI — GDP Growth.
- [x] WDI — Inflation.
- [x] WDI — Logistics Performance.
- [x] WDI — Foreign Direct Investment.
- [x] GeoDist — Bilateral Distances.
- [x] Natural Earth — Country Boundaries.
- [x] World Port Index — Global Ports.
- [x] Documentation des sources.

**Status: Data Collection Completed.**

### Phase 02 — Data Preprocessing

- [ ] Extraction des données.
- [ ] Analyse exploratoire.
- [ ] Contrôle de la qualité.
- [ ] Nettoyage des données.
- [ ] Harmonisation des identifiants.
- [ ] Préparation des données spatiales.
- [ ] Conversion au format Parquet.
- [ ] Intégration Spark et Sedona.

## 10. Tech stack

![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)
![Apache Spark](https://img.shields.io/badge/Apache_Spark-E25A1C?style=flat&logo=apachespark&logoColor=white)
![Apache Sedona](https://img.shields.io/badge/Apache_Sedona-006699?style=flat)
![Pandas](https://img.shields.io/badge/Pandas-150458?style=flat&logo=pandas)
![GeoPandas](https://img.shields.io/badge/GeoPandas-139C5A?style=flat)
![Parquet](https://img.shields.io/badge/Apache_Parquet-50ABF1?style=flat)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat&logo=github)

## 11. Conclusion

Cette première phase nous a permis de réunir les données nécessaires à la construction de GeoEconomics AI.

La complémentarité des sources commerciales, économiques, institutionnelles et géographiques constitue le point de départ de notre approche. Elle nous permettra de dépasser la simple analyse descriptive pour explorer des problématiques concrètes de diversification commerciale, de gestion des risques et d'aide à la décision stratégique.

La prochaine étape sera consacrée à la préparation et à l'intégration de ces données dans un environnement de traitement distribué.

---

**GeoEconomics AI — Global Trade & Geopolitical Risk Intelligence**

*From global data to smarter strategic decisions.*