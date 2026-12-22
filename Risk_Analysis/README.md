# Risque et recommandations — phase 12

`12_ai_recommendation_engine.ipynb` contient trois éléments :
- un score de risque explicable par produit (6 indicateurs, 5 jeux de poids testés) ;
- des règles de recommandation A1 à A7 ;
- un assistant de questions-réponses déterministe, ancré dans les résultats, avec un contrôle anti-invention des nombres.

L'assistant est réutilisé par le tableau de bord (`Dashboard/assistant.py`).

Sorties : `Data_Preprocessing/reports/recommendations` (dont `knowledge_base.json`), `Data_Preprocessing/analysis/recommendations`.
