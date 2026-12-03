# ExoNova — Exoplanet Knowledge Discovery

ExoNova is a local scientific data exploration application built around the supplied exoplanet catalog snapshot. It demonstrates a KDD workflow from field selection and data-quality inspection to exploratory clustering, pattern evaluation, and presentation through a FastAPI-backed web interface.

## Problem and objective

Astronomical catalog records combine heterogeneous measurements, missing values, and very different numerical scales. ExoNova makes a supplied snapshot easier to inspect and compares exploratory groups based on planetary radius, mass parameter, and equilibrium temperature. The output is intended to help organize further research review. It is not a supervised predictor, planet taxonomy, habitability verdict, or evidence of life.

The local files attribute the snapshot to the NASA Exoplanet Archive. Its exact source table, query/download URL, and retrieval date were not included. The preprocessing report records a SHA-256 fingerprint so this specific file can be identified reproducibly.

## Features

- Multi-page, directly linkable hash routes: Overview, KDD Path, Dataset Lab, Discovery, Context, Explorer, and full source-record profiles.
- Dataset Lab includes a searchable, sortable, paginated dictionary for all 703 source fields, calculated missingness/type summaries, a filterable 13-field extract preview, and CSV downloads.
- Discovery exposes an interactive, reproducible K-Means rerun control (K=2–8) that computes a temporary run without overwriting the saved default artifacts.
- Dedicated source-record profile pages show all attributes actually present in the original row, distinguishing reported values from missing values.
- Explorer offers host-star temperature and mass filters in addition to planet/orbital ranges, accurate name matching, and an explanatory zero-result message for Solar System names such as Jupiter.
- Correlation matrix CSV export and responsive correlation visualization.

- Overview metrics and distributions calculated from the processed snapshot.
- Dataset laboratory with source/processed row counts, missingness, transformation counts, selected-field schema, outlier flags, and model exclusions/imputations.
- K-Means analysis with a saved imputer/scaler/model pipeline, candidate-K evaluation, cluster profiles, and a PCA view.
- Pairwise Pearson correlation matrix with the number of observed pairs for each coefficient and computed strongest relationships.
- Planet explorer with name search, discovery-method selection, compact radius/mass/orbital-period/equilibrium-temperature bounds, sorting, pagination, details, comparison of two to four records, and CSV export of the displayed page. Additional stellar and irradiation attributes remain available in full source profiles.
- Irradiation context using `pl_insol` where present. The app does not translate irradiation into a habitability classification.
- A confirmation-questioned caution flag (`pl_controv_flag`) where present. This field does not distinguish candidate records from confirmed records.

All KPI values, profiles, correlations, missingness, and model results come from the supplied snapshot and generated pipeline outputs. Missing values remain visibly missing.

## Dataset and selected attributes

The raw file is `data/raw/exoplanets.csv`: 6,451 records × 703 fields. The preprocessing extract retains 13 fields:

- Identifier and discovery context: `pl_name`, `discoverymethod`, `disc_year`.
- Planet/orbit: `pl_orbper`, `pl_rade`, `pl_bmasse`, `pl_eqt`, `pl_orbeccen`, `pl_insol`.
- Host/system: `st_teff`, `st_mass`, `sy_dist`.
- Catalog caution flag: `pl_controv_flag`.

The current snapshot has 596 missing `pl_insol` measurements and 58 records where `pl_controv_flag=1`. NASA defines `pl_insol` as insolation flux in Earth-flux units and `pl_controv_flag` as a flag for a planet whose confirmation status has been questioned in published literature ([NASA Exoplanet Archive column definitions](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html)). Because the local source-table identity is unknown, verify exact field definitions against the original download record if available.

`pl_eqt` is an equilibrium-temperature estimate, not surface temperature. `pl_bmasse` is a catalog mass parameter. Observation and publication selection effects, nonuniform missingness, and measurement uncertainty limit interpretation.

## KDD workflow

1. **Selection:** read the provided 703-field raw snapshot and retain 13 documented fields.
2. **Cleaning:** coerce numeric fields, normalize blank planet names, remove missing-name/duplicate-name records under explicit rules, flag invalid values, and preserve potential IQR outliers.
3. **Integration:** no second dataset is joined in the current project.
4. **Transformation:** for clustering, exclude records missing all three model inputs, median-impute remaining feature gaps, then standardize the three features. Source values are preserved in the cleaned extract.
5. **Data mining:** K-Means is fit for K=2 through K=8 with a fixed seed and 20 initializations.
6. **Evaluation:** compare full-usable-set inertia and reproducible 2,000-record sampled silhouette. The saved run selects K=4 with silhouette 0.5328.
7. **Knowledge presentation:** profile observed values by group, visualize the transformed data with two PCA components, and show source/processing evidence in the dashboard.

The saved run clusters 6,447 records; four have no observed values across all three clustering features. It median-imputes 608 feature cells. Cluster IDs are arbitrary exploratory group labels. The silhouette is an in-sample internal measure, not test accuracy or performance on unseen planets. PCA is for visualization and explains 81.87% of standardized feature variance in two components for this run.

The application also computes Pearson correlations from pairwise complete observed values, without imputation. Each pair reports its own sample count. Correlation is descriptive and does not establish causation.

## Architecture and files

- `frontend/` — static HTML/CSS/JavaScript interface with Chart.js.
- `backend/main.py` — FastAPI data, audit, explorer, comparison, correlation, and analysis endpoints.
- `backend/preprocess.py` — source-preserving cleaning, schema audit, missingness/invalid/outlier summary, source hash.
- `models/exoplanet_clustering.py` — reusable imputation, scaling, candidate-K evaluation, profiles, PCA, and figure generation.
- `data/raw/` — supplied input; do not overwrite.
- `data/processed/` — cleaned table, schema, lineage summary, and computed model outputs.
- `models/kmeans_pipeline.joblib` — persisted selected scikit-learn pipeline.
- `reports/figures/` — generated evaluation and PCA figures.
- `tests/` — preprocessing, analysis, and API tests.
- `PROJECT_AUDIT.md` — Phase 1 audit.
- `SYSTEM_ARCHITECTURE.md` — architecture and scientific scope.
- `docs/TECHNICAL_REPORT.md` — measured data and algorithm report.
- `docs/KDD_WORKFLOW.md` — KDD stage notes.
- `PROJECT_EXPLANATION.md`, `DEMO_SCRIPT.md`, `KDD_MAPPING.md` — presentation materials.

## Generated analysis figures

These figures are regenerated from the supplied dataset by the analysis pipeline:

![K-Means candidate evaluation using inertia and silhouette](reports/figures/clustering_evaluation.png)

![K-Means clusters projected into two PCA components](reports/figures/clusters_pca.png)

## Installation and launch

Requirements: Windows and Python 3.10 or later. If the launch script needs to create a dedicated environment, it selects an installed Python 3.10–3.13 and installs the pinned dependencies; first setup then needs package-index access. Double-click `RUN_EXONOVA.bat` to start both services and open the dashboard in your default browser. Or, from the project folder in PowerShell, run:

```powershell
.\start_exonova.ps1
```

The script uses an installed Python that already has project dependencies. Otherwise, it creates `.exonova-env` with an installed Python 3.10–3.13 and installs `requirements.txt`. It generates missing data/model artifacts, starts the API and static frontend in the background, and opens the dashboard. The dashboard is at `http://127.0.0.1:5500`; API docs are at `http://127.0.0.1:8000/docs`.

Stop background processes started by the script with:

```powershell
.\start_exonova.ps1 -Stop
```

To regenerate results manually from the unchanged raw snapshot:

```powershell
python -m backend.preprocess
python -m models.exoplanet_clustering
```

## API endpoints

- `GET /api/summary`, `/api/methods`, `/api/discovery-methods`, `/api/planet-sizes`
- `GET /api/dataset` — preprocessing audit and selected-field schema.
- `GET /api/planets` — search, discovery method, numeric range filters, sort, limit, and offset.
- `GET /api/planets/{planet_name}` — record detail.
- `GET /api/compare?names=Planet%20A,Planet%20B` — compare two to four names.
- `GET /api/correlations` — pairwise observed-value correlation matrix and sample counts.
- `GET /api/habitability-context` — recorded irradiation distribution and caution-flag count, without classification.
- `GET /api/clusters`, `/api/clustering-evaluation`, `/api/cluster-profiles`, `/api/pca`
- `GET /api/data-dictionary` — all original source attributes, inferred source types, and measured missingness.
- `GET /api/dataset-preview` and `GET /api/dataset-preview.csv` — paginated and filtered processed extract and CSV export.
- `GET /api/planets/{planet_name}/profile` — full source record for a matching normalized planet name.
- `POST /api/clustering/run?n_clusters=3` — reproducible exploratory K-Means run for K from 2 to 8; does not replace saved artifacts.
- `GET /api/correlations.csv` — correlation matrix CSV export.

## Verification

Run the repository test suite with:

```powershell
python -m unittest discover -s tests -v
```

The tested suite covers preprocessing and raw-file preservation, deterministic clustering outputs, API data shapes, missing artifacts, numeric filtering, sorting, details, comparison, correlation edge cases, and irradiation context.

## Limitations and future scope

- Exact NASA archive table, query, and retrieval date are not preserved.
- The current selected fields do not provide a confirmed/candidate disposition; `pl_controv_flag` only indicates questioned confirmation status.
- No multi-source integration, supervised target label, validated classifier, or habitability score is implemented.
- K-Means is sensitive to skew, outliers, distance geometry, and feature choices. Candidate K was compared only from 2 through 8.
- Archive measurement uncertainties and catalog selection effects are not modeled by this baseline.
- NASA column definitions and remote Chart.js/web-font assets require network access for external reference/loading.
- The supplied KDD-AAT1 report template was not found in the project files, so exact institutional CO/PO/PSO/SDG mapping remains marked as pending template verification in `KDD_MAPPING.md`.

## Demonstration path

Start at Overview, inspect the Dataset Lab, open the correlation and K-Means results, review the irradiation context and confirmation caution flag, then filter the Explorer, open one record, compare two records, and export the displayed rows. See `DEMO_SCRIPT.md` for presenter wording and transitions.
