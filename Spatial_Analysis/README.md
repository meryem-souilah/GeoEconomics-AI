# Analyse spatiale — phase 09

`09_advanced_spatial_queries.ipynb` regroupe les requêtes spatiales Apache Sedona :
- requêtes de fenêtre (`ST_Contains`, `ST_Within`, `ST_Intersects`) sur 8 détroits stratégiques ;
- requêtes de distance géodésique autour de Tanger Med (500, 1 000 et 2 000 km, `ST_DWithin` sur le sphéroïde) ;
- plus proches voisins (`ST_KNN`) ;
- jointure spatiale des 3 806 ports WPI avec les 258 polygones Natural Earth, avec contrôle des cas non appariés, côtiers, multiples et incohérents ;
- agrégations spatiales ;
- cartes SedonaPyDeck et SedonaKepler.

Sorties : `Data_Preprocessing/reports/spatial_queries`, `Data_Preprocessing/analysis/spatial_queries` (cartes HTML dans `maps/`).
