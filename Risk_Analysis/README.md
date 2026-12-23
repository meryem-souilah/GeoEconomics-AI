# Risque et recommandations — phase 12

`12_ai_recommendation_engine.ipynb` contient trois éléments :
- un score de risque explicable par produit (6 indicateurs, 5 jeux de poids testés) ;
- des règles de recommandation A1 à A7 ;
- un assistant de questions-réponses déterministe, ancré dans les résultats, avec un contrôle anti-invention des nombres.

L'assistant reste disponible dans le notebook. L'application web (`App/`) réutilise le score, les classes et les règles A1 à A7, mais pas l'assistant.

Sorties : `Data_Preprocessing/reports/recommendations` (dont `knowledge_base.json`), `Data_Preprocessing/analysis/recommendations`.
