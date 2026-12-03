# ExoNova — Final Project Handover

## 1. What existed originally

The project began as a partially integrated exoplanet analysis application: a 6,451-record, 703-field CSV snapshot; preprocessing and K-Means artifacts; a FastAPI service; a static JavaScript dashboard; notebooks, figures, and tests. Its initial presentation did not make data provenance, missing-data handling, scientific boundaries, or the KDD stages sufficiently clear. The exact source archive table/query/retrieval date and the institution's KDD-AAT1 template were not present in the supplied project files.

See [PROJECT_AUDIT.md](PROJECT_AUDIT.md) for the Phase 1 source-grounded audit.

## 2. What changed and what was added

- Expanded the reproducible preprocessing and clustering input to 13 scientifically relevant fields, preserving the raw CSV. Added input hashing, explicit invalid-flag treatment, and clearer audit outputs.
- Added API support for dataset audit/provenance, numeric range filters and sorting, planet details, multi-planet comparison, pairwise-complete Pearson correlations, and recorded-insolation context.
- Reworked the frontend into ExoNova, with a responsive scientific product interface, an explicit seven-stage KDD narrative, measured data-quality reporting, charts, clustering interpretation, correlation heatmap and findings, irradiation context, searchable/filterable paginated exploration, details, comparison, and CSV export.
- Added and expanded automated tests for preprocessing and API behavior.
- Added architecture, KDD mapping, project explanation, demonstration script, updated README and technical/presentation documentation, and a single Windows launch/stop script.
- Generated analytical artifacts from the supplied raw snapshot, not fabricated records.

## 3. Functional features

- Dataset summary, field coverage/missingness, preprocessing audit, and source SHA-256.
- Discovery-method, radius-distribution, cluster-count, model-evaluation, PCA, and correlation visualizations.
- K-Means clustering with reproducible settings, silhouette-based selection across tested K values, and interpretable group profiles.
- Search, discovery-method and numeric filtering, sorting, pagination, planet detail, selection/comparison, and CSV download.
- Recorded irradiation summary and confirmation-questioned archive flag context, presented without habitability or candidate-status claims.
- Seven-step KDD workflow explanation and methodological limitations.

## 4. Datasets and preprocessing

The application uses `data/raw/exoplanets.csv` (6,451 rows × 703 fields) as its supplied snapshot. The selected analysis extract retains 13 fields: planet name, discovery method/year, orbital period, radius, mass parameter, equilibrium temperature, eccentricity, stellar effective temperature/mass, system distance, insolation, and the archive confirmation-questioned flag. Missing values remain visible in the exploration extract. For K-Means, rows missing all three model features are excluded; remaining feature gaps are median-imputed inside a standardized modeling pipeline. The pipeline records the changes and does not modify the original CSV.

Raw-file SHA-256 at handover: `17862c7b7df4a9de1813367071b312523f7f42ed1a2284ce879cd8ee2a707386`.

## 5. Algorithms and knowledge discovery

- **K-Means:** groups records using planetary radius, mass parameter, and equilibrium temperature. The supplied pipeline evaluates K=2–8, uses a fixed seed and initialization count, and selects the highest evaluated silhouette score. The selected run uses K=4; silhouette was evaluated on a reproducible 2,000-row sample. Clusters are exploratory groups, not scientific taxonomic labels.
- **PCA:** provides a two-dimensional projection of standardized clustering features for visualization.
- **Pearson correlation:** computed pairwise on observed values with pair-specific sample counts; missing values are not imputed for this analysis. Correlation is descriptive and does not imply causation.
- Distribution and descriptive summaries support visual pattern evaluation. No supervised classifier, association-rule model, validated habitability score, or life-detection system is claimed.

## 6. Decision support and real-world motivation

ExoNova helps users inspect a large astronomical catalog, identify data-quality constraints, compare measured planetary and stellar characteristics, and find exploratory statistical patterns that may help focus further review. It does not rank planets by probability of life. Recorded insolation and equilibrium temperature do not establish surface conditions or habitability. The archive confirmation-questioned flag is a literature caution and is not a confirmed/candidate classification. The supplied snapshot's exact archive query and retrieval date are unknown.

## 7. Verification performed

- `python -m py_compile backend/main.py backend/preprocess.py models/exoplanet_clustering.py` — passed.
- `node --check frontend/app.js` — passed.
- `python -m unittest discover -s tests -v` — 9 tests passed in the latest recorded run.
- `.\start_exonova.ps1 -NoOpen` — started/detected the API and static frontend successfully.
- Browser verification — dataset audit and analytical sections rendered; filter/detail/comparison interactions had been exercised; updated KDD steps, correlation findings, and fingerprint were confirmed after refresh; no browser console errors and no page-level horizontal overflow at the tested viewport.
- Raw CSV SHA-256 was recalculated and matches the recorded handover hash.

The pinned requirements were not validated by a clean installation in a fresh virtual environment. Browser checks cover the available local browser and tested viewport, not every device/browser combination.

## 8. Known limitations

- Source snapshot provenance is incomplete: the project does not include its exact NASA Exoplanet Archive table/query or retrieval timestamp.
- The supplied dataset is a snapshot and may be stale; the application does not fetch live archive data.
- Clustering is sensitive to feature selection, imputation, scaling, and the snapshot. It is an exploratory summary, not a validated population model.
- Pairwise correlations can reflect selection effects and differing observation counts.
- Available attributes do not support a comprehensive habitability assessment; no habitability or life claim is made.
- The KDD-AAT1 template was not supplied, so CO/PO/PSO/SDG mappings are explicitly cautious and should be reconciled with the instructor's official template before submission.

## 9. Run instructions

On Windows, double-click `RUN_EXONOVA.bat` to start both services and open the dashboard in your default browser. Or from the project root in Windows PowerShell:

```powershell
.\start_exonova.ps1
```

The script checks the Python environment and required artifacts, starts the API and frontend, and opens the local application. To start without opening a browser, use `-NoOpen`. To stop the processes started by the script, run:

```powershell
.\start_exonova.ps1 -Stop
```

API documentation is available at `http://127.0.0.1:8000/docs`; the frontend is served at `http://127.0.0.1:5500/`. Python dependencies are listed in `requirements.txt`.

## 10. Recommended demonstration sequence

1. Open the overview and explain the catalog snapshot and discovery objective.
2. Follow the seven-stage KDD strip from selection through presentation.
3. Show source dimensions, selected fields, missingness, duplicates, imputation, exclusions, and the source fingerprint.
4. Walk through the visual analytics and explain pairwise correlation sample counts.
5. Explain the K-Means inputs, evaluation, PCA view, and why clusters are exploratory.
6. Show irradiation context and its scientific limits.
7. Filter/search the planet explorer, open a detail record, and compare two to four records.
8. Download the displayed records as CSV and close with the project limitations and real-world use as a research triage aid.

## 11. Project structure

```text
ExoPlanet/
├── backend/                 # FastAPI endpoints and preprocessing pipeline
├── data/
│   ├── raw/                 # Preserved input snapshot
│   └── processed/           # Selected, cleaned, clustered, and audit outputs
├── docs/                    # Technical, workflow, and presentation material
├── frontend/                # Static application, interactions, charts, styles
├── models/                  # Reproducible clustering implementation/artifact
├── notebooks/               # Exploratory KDD pipeline notebook
├── reports/figures/         # Generated analytical plots
├── tests/                   # Preprocessing, clustering, and API tests
├── DEMO_SCRIPT.md
├── FINAL_HANDOVER.md
├── KDD_MAPPING.md
├── PROJECT_AUDIT.md
├── PROJECT_EXPLANATION.md
├── README.md
├── RUN_EXONOVA.bat          # One-click Windows start and browser open
├── SYSTEM_ARCHITECTURE.md
├── requirements.txt
└── start_exonova.ps1
```
