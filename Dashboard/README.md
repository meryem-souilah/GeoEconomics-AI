# GeoEconomics AI — Plateforme d'aide à la décision

Plateforme Streamlit d'aide à la décision qui répond à trois questions sur les importations du Maroc en 2024 :

1. **Où sommes-nous dépendants** d'un seul pays fournisseur ?
2. **Que se passerait-il** si ce fournisseur cessait de livrer ?
3. **Vers qui se tourner** et que faire ?

Elle **ne recalcule rien** : elle lit les fichiers déjà produits dans `Data_Preprocessing/reports/` et `Data_Preprocessing/analysis/`, ainsi que deux tables légères extraites par `prepare_data.py` (voir plus bas).

**Direction visuelle.** Registre éditorial : fond ivoire, encre graphite, bleu pétrole pour la structure, titres en serif (Source Serif 4) et interface en IBM Plex Sans à chiffres tabulaires. Les couleurs portent du sens : rouge et orange pour le risque économique, vert pour les recommandations et les capacités de diversification. Les cartes sont posées sur un fond sombre CARTO sans étiquettes. Chaque visuel porte une étiquette de provenance : **Observé** (BACI, WPI…), **Calculé** (indicateurs du pipeline), **Simulé** (phase 11, sous hypothèses) ou **Recommandation** (règles A1–A7).

| Page | Contenu |
|---|---|
| Briefing | Synthèse en trois niveaux : importations totales (95,10 Md$), valeur des 511 produits surveillés (47,64 Md$), exposition aux fournisseurs dominants (29,48 Md$). Grande carte des importations ou de l'exposition, concentrations à surveiller, produits les plus exposés, scénarios, décisions A1–A7, question vers le Research Workspace |
| Trade Intelligence | Filtres : fournisseur dominant, section SH, produit ou code HS, part du premier fournisseur, classe de risque, valeur minimale. Carte choroplèthe (trois indicateurs) avec flux schématiques réglables ; un clic sur un pays met à jour le panneau d'analyse (importations, part, produits, dépendances, alternatives). Treemap des produits exposés par section SH, courbe de concentration des partenaires, classement des fournisseurs dominants, tableau filtrable relié au dossier produit |
| Scenario Lab | Paramètres (scénario, α parmi les valeurs pré-calculées, hypothèses H1–H8 et limites) à gauche, impacts à droite : décomposition perte → substitution → déficit, HHI avant/après, carte des pays mobilisables et des fournisseurs touchés, produits affectés, fournisseurs alternatifs, recommandations, sensibilité à α |
| Dossier produit | Synthèse en une phrase, indicateurs, fournisseurs actuels (BACI 2024), contribution de chaque facteur au score, exposition aux 5 scénarios, matrice des alternatives (capacité observée **et** volume mobilisable sous α = 10 %, distance, WGI, LPI, ports, stabilité du classement), recommandations avec déclencheur et éléments |
| Spatial Intelligence | Une vue par opération Sedona : jointure spatiale (points ou densité par grille dynamique, couverture, ports non rattachés téléchargeables), fenêtres sur 8 détroits, ST_DWithin autour de Tanger Med (cercles géodésiques, barre d'échelle), KNN, agrégation par territoire |
| Méthode & performance | Chaîne de traitement, volumes, rôle de Spark et de Sedona, conditions expérimentales, benchmarks E1 à E6, contrôles d'intégrité par phase, points de vigilance |
| Research Workspace | Assistant en français, anglais, arabe ou darija, limité au sujet. Réponses structurées : constat, données justificatives, interprétation, recommandations, sources et limites. Dossiers d'analyse prédéfinis, historique, lien vers la page concernée, contrôle anti-invention des nombres |

Fichiers : `app.py` (interface), `assistant.py` (assistant ancré), `prepare_data.py` (extraction), `data/` (tables extraites), `.streamlit/config.toml` (thème), `requirements.txt`.

## Données extraites (`prepare_data.py`)

Le script lit les sorties validées et écrit dans `data/` :

- `mar_priority_suppliers.csv` : tous les fournisseurs du Maroc pour les 511 produits surveillés (valeur, tonnage, part, rang), filtrés depuis `fact_trade_2024` ;
- `country_names_fr.csv` : noms de pays en français, issus du champ NAME_FR de Natural Earth (déjà collecté) ;
- `prepare_checks.csv` : 7 contrôles de cohérence avec la phase 07 (totaux, fournisseur dominant, CR1, nombre de partenaires).

```bash
docker exec -w /opt/workspace/Dashboard geoeconomics-sedona python3 prepare_data.py
```

## Points de vigilance signalés dans l'application

- `performance_environment.csv` indique un master `local[1]` et 2 cœurs d'exécution. Ces deux valeurs ne décrivent pas le même parallélisme : la configuration effective est à confirmer dans le notebook 10.
- Plusieurs configurations de benchmark ont un coefficient de variation supérieur à 10 % sur 2 à 4 répétitions. Leurs médianes sont à lire comme des ordres de grandeur.
- Les libellés de produits restent ceux de la nomenclature BACI (en anglais) : aucune traduction officielle HS6 en français n'est présente dans les données collectées.
- Les arcs des cartes schématisent des échanges bilatéraux et les distances sont géodésiques : ni routes maritimes, ni données AIS.

## Lancement dans le conteneur

Le port 8085 du conteneur `geoeconomics-sedona` est publié sur l'hôte. Le Python système du conteneur est protégé (PEP 668) : Streamlit s'installe donc dans un environnement virtuel qui réutilise les paquets déjà présents (pandas, pydeck, geopandas…). Installation, à faire une seule fois :

```bash
docker exec geoeconomics-sedona bash -lc "python3 -m venv --without-pip --system-site-packages /opt/dashboard-venv && \
  python3 -m pip --python /opt/dashboard-venv/bin/python install streamlit"
```

Lancement :

```bash
docker exec -d -w /opt/workspace/Dashboard geoeconomics-sedona \
  /opt/dashboard-venv/bin/streamlit run app.py --server.port 8085 --server.address 0.0.0.0
```

Ouvrir ensuite <http://localhost:8085>. L'environnement `/opt/dashboard-venv` est perdu si le conteneur est recréé : il suffit alors de refaire l'installation.

## Lancement local

Nécessite Python ≥ 3.10.

```bash
pip install -r Dashboard/requirements.txt
streamlit run Dashboard/app.py
```

Pour changer l'emplacement des données, définir la variable d'environnement `GEOECONOMICS_ROOT` (racine du dépôt).
