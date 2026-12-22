# Report — rapport technique

| Fichier | Contenu |
|---|---|
| `GeoEconomics_AI_Rapport_Technique.md` | Source du rapport, en 9 sections : Introduction, Problem Definition, Datasets, Methodology, Implementation, Results, Performance Analysis, Discussion, Conclusion |
| `GeoEconomics_AI_Rapport_Technique.docx` | Version Word, générée depuis la source |

Régénérer la version Word depuis ce dossier, pour que les images relatives soient trouvées :

```bash
cd Report
pandoc GeoEconomics_AI_Rapport_Technique.md -o GeoEconomics_AI_Rapport_Technique.docx --toc --toc-depth=2 --resource-path=.
```

Tous les chiffres du rapport proviennent des fichiers de `Data_Preprocessing/reports/`.
