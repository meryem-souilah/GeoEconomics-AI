# GeoEconomics AI : atlas web

**Spatial Intelligence for Trade Resilience.** Un atlas interactif permettant de comprendre les dépendances commerciales du Maroc, d'analyser leurs dimensions géographiques et d'explorer les possibilités de diversification (BACI 2024, Apache Spark 4.0.1, Apache Sedona 1.9.1).

L'atlas affiche les sorties validées des notebooks 06 à 12. Il ne refait aucun calcul métier dans le navigateur.

## Lancer

```bash
# serveur statique dans le conteneur, port publié 8085
docker exec -d -w /opt/workspace/App geoeconomics-sedona python3 -m http.server 8085 --bind 0.0.0.0
# puis ouvrir http://localhost:8085/
```

Il faut une connexion Internet pour deux ressources externes :
- MapLibre GL JS 4.7.1 (unpkg) ;
- les polices IBM Plex Sans et IBM Plex Mono (Google Fonts).

Si la carte ne se charge pas, un message s'affiche et les tableaux restent utilisables.

## Régénérer les données

```bash
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_data.py          # ~1 min
docker exec -w /opt/workspace/App/build geoeconomics-sedona python3 build_simulations.py   # ~4 min
```

| Script | Sorties | Opérations |
|---|---|---|
| `build/build_data.py` | `assets/data/data.js` (`window.D`), `geo.js` (`window.GEO`), `flows.js` (`window.FL`) | Sélections, jointures et sommes. Lit `reports/`, `analysis/`, `harmonized/` et `integrated/`. |
| `build/build_simulations.py` | `assets/data/sim.js` (`window.SIM`), chargé seulement dans « Simuler » | Exécute en mémoire les cellules du notebook 11, sans le modifier et sans rien écrire dans `reports/`. |

Contenu des sorties de `build_data.py` :
- `data.js` : indicateurs, produits, partenaires, résultats spatiaux et performances ;
- `geo.js` : frontières Natural Earth simplifiées et 3 806 ports WPI avec leur identifiant ;
- `flows.js` : flux Maroc × partenaire × SH6 complets, tirés de `partner_product_shares`.

Contrôle de `build_simulations.py` : le script s'arrête si les cinq scénarios de référence ne reproduisent pas exactement les 2 555 lignes de `crisis_product_results.csv`.

La grille compte 340 simulations, croisant :
- 17 perturbations :
  - fournisseurs dominants ;
  - corridor mer Rouge–Suez ;
  - 15 pays fournisseurs ;
- 4 intensités d ;
- 5 valeurs de α.

## Espaces

| Espace | Question | Contenu |
|---|---|---|
| Vue d'ensemble | Que représente le commerce extérieur du Maroc ? | <ul><li>Recherche</li><li>Trois indicateurs vérifiés : importations 95,1 Md$ ; exposition aux fournisseurs dominants 29,5 Md$ ; 31,0 % des importations</li><li>Treemap catégorie → famille → produit</li><li>Carte des partenaires</li><li>Produits les plus critiques</li></ul> |
| Explorer | De quels pays dépendons-nous ? | <ul><li>Filtres : produit ou code SH, catégorie, partenaire, importations ou exportations, 2024</li><li>Trois modes synchronisés : carte, composition, comparaison</li><li>Panneau de contexte : fournisseur dominant, répartition, interprétation</li><li>Détails : HHI, criticité, recommandations</li></ul> |
| Simuler | Que se passe-t-il en cas de rupture ? | <ul><li>Paramétrer : produit ou portefeuille, perturbation, d, α</li><li>Évaluer : cascade perte → substitution → déficit, sensibilité à α</li><li>Comparer les alternatives : carte et tableau</li></ul> |
| Analyse spatiale | Quelle géographie des risques et des alternatives ? | Six analyses Sedona du notebook 09, chacune avec sa requête, son plan physique et son temps d'exécution :<ul><li>Spatial Join</li><li>agrégation par territoire</li><li>Range Query sur 8 détroits</li><li>Distance Query autour de Tanger Med</li><li>KNN pour 12 ports marocains</li><li>contexte spatial des fournisseurs</li></ul> |

La navigation se limite à ces quatre espaces. La méthodologie détaillée (chaîne 00–12, 377 contrôles, benchmarks E1–E6) reste dans les notebooks, `Data_Preprocessing/reports/` et le rapport technique. Les sources et hypothèses utiles à la lecture restent affichées près des visualisations concernées :
- sources en pied de la Vue d'ensemble ;
- hypothèses du modèle dans Simuler ;
- requête, opérateurs et temps Sedona sous chaque analyse spatiale ;
- notes sous les cartes (liens schématiques, distances à vol d'oiseau).

## GeoAI Assistant

Widget flottant en bas à droite, présent sur toutes les pages.

- **Ouverture.** Un clic sur l'icône ouvre un panneau de conversation à droite ; il occupe tout l'écran sur mobile. Échap ou × le ferme.
- **Accueil.** Une bulle discrète s'affiche une fois par session : « Bonjour ! Je suis votre assistant GeoAI. Comment puis-je vous aider ? ». Elle est refermable et disparaît seule après 10 s.
- **Session.** L'historique est conservé pendant la session (`sessionStorage`). Le panneau propose des suggestions, affiche un indicateur de traitement et un lien vers la vue concernée.
- **Contexte.** L'assistant lit la sélection courante dans l'URL : produit, pays ou scénario de Simuler (règle, d, α). « Ce produit », « this product », « هذا المنتج » ou « had lmontouj » y renvoient.
- **Langues.** Il comprend et répond en français, en anglais, en arabe standard et en darija, écrite en lettres arabes ou latines (arabizi, chiffres 3/7/9). La langue est détectée automatiquement et la réponse est donnée dans la même langue. Les messages arabes et darija s'affichent de droite à gauche.
- **Fonctionnement.** Il est déterministe : normalisation du texte, lexiques multilingues (environ 45 familles de produits rattachées à des préfixes SH, environ 70 pays, détroits) et règles d'intention. Il n'utilise aucun modèle de langage.
- **Chiffres.** Tous proviennent des tables du projet :
  - `flows.js` pour les fournisseurs et clients ;
  - `crisis_*` et `sim.js` pour les scénarios ;
  - `alternative_supplier_shortlist` pour les alternatives ;
  - `product_risk_scores` pour la criticité ;
  - les sorties du notebook 09 pour les ports.
- **Limites explicites.** Une question hors périmètre reçoit une réponse de refus poli, dans la langue de la question. Les données absentes sont signalées : autre année que 2024, prix, quantités, services, prévisions. Un produit introuvable l'est aussi.

Exemple de cohérence : les cinq formulations de « D'où le Maroc importe-t-il son thé ? » (français, anglais, arabe, darija en lettres arabes, darija en arabizi) renvoient toutes 241 M$, 43 fournisseurs, dont la Chine pour 225 M$ (93,1 %).

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Coquille unique : en-tête et quatre espaces |
| `assets/css/atlas.css` | Système graphique : fond #FFFFFF, texte #18181B, identité #4840A8, surfaces #F5F6FA, bordures #E0E3E8, alternatives #127B67, vulnérabilités #B33545, IBM Plex. Comprend les styles du widget GeoAI. |
| `assets/js/core.js` | Formats, index, recherche, routage par ancre (`#/explorer?hs=090220`), infobulles |
| `assets/js/map.js` | Carte MapLibre à fond clair : choroplèthes à classes logarithmiques, hachures « donnée non disponible », liens schématiques, ports, zones, cercles géodésiques, couches, légendes dynamiques, cadrage sans animation |
| `assets/js/charts.js` | Treemap carré, barres, répartition, cascade, courbe de sensibilité |
| `assets/js/v-*.js` | Les quatre espaces |
| `assets/js/assistant.js` | GeoAI Assistant : widget flottant et compréhension multilingue déterministe |
| `docs/captures/` | Captures 1440 × 900 (01–18, dont l'assistant dans les 4 langues) et 390 px (mobile_01–06) |

## Conventions

- **Couleurs.**
  - Indigo #4840A8 : identité et échanges (rampes séquentielles).
  - Rouge #B33545 : vulnérabilités (concentration, fournisseur touché).
  - Vert #127B67 : alternatives.
  - Treemaps : palette catégorielle distincte de 7 secteurs, plus un gris pour « Autres ». Elle est validée pour le contraste et le daltonisme, et chaque cellule porte son nom. Aux niveaux famille et produit des importations, la couleur reprend la part du premier fournisseur.
- **Statut des chiffres.** Chaque chiffre porte une étiquette de statut :
  - « Observé » : BACI ou source externe ;
  - « Calculé » : résultat d'un notebook ;
  - « Hypothèse » : scénario simulé ;
  - « Recommandation » : règle A1–A7.
- **Liens sur la carte.** Ce sont des relations commerciales schématiques, pas des routes maritimes. Il n'y a ni AIS ni port de transit.
- **Distances.** Elles sont à vol d'oiseau (CEPII ou ellipsoïde Sedona), pas des distances de navigation.
- **Valeurs manquantes.** Elles sont affichées « n.d. » ou hachurées, et ne sont jamais confondues avec zéro.
- **Exportations observées vers d'autres marchés.** Elles ne garantissent pas une capacité supplémentaire.

## Limites

- **Année.** Seule l'année 2024 est intégrée.
- **Libellés.** Les libellés SH6 sont les libellés officiels anglais (HS92) ; les chapitres et catégories sont traduits.
- **Requête de distance.** Elle a été exécutée autour de Tanger Med jusqu'à 2 000 km. Le curseur filtre ces distances calculées par Sedona ; un autre port ou un rayon plus grand exige de relancer le notebook 09.
- **Apport par pays.** L'apport simulé par pays candidat n'est conservé que pour α = 10 %. Les totaux suivent toutes les valeurs de α.
- **Photographie.** Tanger Med (Gottseidank, Wikimedia Commons, CC BY-SA 4.0). Vérifier l'URL exacte du fichier source avant publication.
