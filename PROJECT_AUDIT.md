# ExoNova Project Audit — Phase 1

**Audit scope:** Read-only inspection of project-owned source, documentation, notebooks, test definitions, generated analysis artifacts, and local CSV schemas. No application code, datasets, or generated results were modified while conducting the audit. This document is the Phase 1 deliverable.

## 1. Project overview

The repository is an existing ExoNova exoplanet exploration and KDD application, not an empty starter project. It combines a local exoplanet archive-attributed CSV snapshot, a Python preprocessing step, a scikit-learn unsupervised clustering pipeline, generated reports/figures, a FastAPI service, and a static HTML/CSS/JavaScript dashboard. The strongest existing story is reproducible exploratory grouping and interpretation of catalog records.

The local files attribute the snapshot to the NASA Exoplanet Archive, but do not establish the exact archive table, query, download URL, retrieval date, or revision. The repository's `docs/TECHNICAL_REPORT.md` is the available detailed project report. No separate uploaded report PDF/DOCX and no KDD-AAT1 template are present in the inspected project tree. Academic outcome mapping to the template's COs, POs, PSOs, and SDGs therefore cannot yet be verified against that template.

## 2. Original project objective

The documented objective is to apply a KDD workflow to the supplied exoplanet snapshot: select and clean a useful subset of catalog attributes, audit missingness and potential outliers, transform three physical attributes, fit and compare K-Means candidate groupings, profile and visualize the groups, and expose evidence through a dashboard. It is explicitly exploratory, not supervised prediction or a validated scientific taxonomy.

## 3. Real-world application

The intended decision-support use is to help a researcher organize records for further source-paper review or observation planning by revealing similarity patterns in planetary radius, mass, and equilibrium temperature. Group membership is not itself a telescope-priority score, habitability assessment, or evidence of life. A useful final application should preserve this bounded claim and make the measurements, missingness, model choices, and limitations easy to inspect.

## 4. Dataset inventory and observed quality

### 4.1 Files

| Dataset / artifact | Observed shape or content | Role |
|---|---:|---|
| `data/raw/exoplanets.csv` | 6,451 rows × 703 fields; 82,923,300 bytes (~82.9 MB) | Supplied source snapshot. Preserve unchanged. |
| `data/processed/exoplanets_cleaned.csv` | 6,451 × 11 | Selected, cleaned analysis extract. Missing source values remain missing. |
| `data/processed/exoplanets_clustered.csv` | 6,447 × 12 | Four rows with all three clustering features missing excluded; selected K-Means cluster added. |
| `data/processed/source_schema.csv` | 703 rows × 4 schema columns | Per-source-field name, pandas-inferred dtype, nonmissing count, and missing count. |
| `data/processed/preprocessing_summary.json` | JSON audit | Raw and selected missingness, cleaning counts, IQR flags and pipeline metadata. |
| `data/processed/clustering_evaluation.json` | JSON evaluation | Feature list, candidate metrics, selected K, sampling and PCA variance metadata. |
| `data/processed/cluster_profiles.csv` | 4 × 14 | Per-cluster counts and observed-value mean/median/std summaries. |
| `data/processed/pca_coordinates.csv` | 6,447 × 4 | Planet ID, cluster, and two PCA coordinates. |
| `models/kmeans_pipeline.joblib` | Serialized scikit-learn pipeline | Median imputer, standard scaler, fitted K-Means model for selected K. |
| `reports/figures/clustering_evaluation.png` | Image | Candidate-K inertia and silhouette plots. |
| `reports/figures/clusters_pca.png` | Image | Two-component projection colored by cluster. |

The raw schema contains 510 `float64`, 32 `int64`, and 161 `object` columns as inferred by pandas. `source_schema.csv` is the exhaustive inventory of all 703 names, inferred types, and per-column missing counts; it should remain the detailed field-level reference rather than duplicating hundreds of rows into this report. These are CSV-inferred types, not a verified scientific data dictionary. Field units and meanings should be confirmed against the exact archive table once its provenance is known.

### 4.2 Selected attributes

All 11 selected fields exist in the raw file. Types and missing counts below are observed in the supplied snapshot. Conventional meanings/units are those recorded in the existing technical report; archive metadata is still needed to confirm the exact product definitions.

| Attribute | pandas type | Missing / 6,451 | Meaning and relevance |
|---|---|---:|---|
| `pl_name` | object | 0 | Planet record name / identifier. |
| `discoverymethod` | object | 0 | Reported discovery method; categorical exploration. |
| `disc_year` | int64 | 0 | Discovery year; temporal exploration. |
| `pl_orbper` | float64 | 354 | Orbital period, conventionally days; orbital context. |
| `pl_rade` | float64 | 50 | Planet radius, Earth radii; one clustering input. |
| `pl_bmasse` | float64 | 30 | Planet mass parameter, Earth masses; one clustering input. The field is a mass parameter and should retain its catalog qualification. |
| `pl_eqt` | float64 | 540 | Equilibrium temperature, conventionally K; one clustering input. Not a measured surface temperature. |
| `pl_orbeccen` | float64 | 1,068 | Orbital eccentricity, dimensionless; orbital context. |
| `st_teff` | float64 | 307 | Host-star effective temperature, conventionally K; possible stellar context. |
| `st_mass` | float64 | 9 | Host-star mass, conventionally solar masses; possible stellar context. |
| `sy_dist` | float64 | 28 | System distance, conventionally parsecs; proximity context. |

### 4.3 Cleaning and missingness findings

The supplied preprocessing summary reports 1,881,788 missing cells out of 4,535,053 raw cells. In the selected extract there are 2,386 missing values across the 11 fields (the sum of the observed per-column counts). All 6,451 rows have names; there were no duplicate planet names or fully duplicated raw rows reported. Selected numeric values produced zero coercion failures, infinities, or values caught by the implemented physical-validity rules. The cleaner flags IQR outliers without deleting them. Statistical IQR flags are not error labels and are especially difficult to interpret for skewed astrophysical distributions.

For clustering, four rows with all three model features absent are excluded. The other 6,447 rows have 608 missing feature cells (46 radius, 26 mass, and 536 equilibrium temperature) median-imputed within the model pipeline; the cleaned extract is not imputed. No multi-file or multi-table scientific data join currently occurs. The raw snapshot is reduced to a selected-column analysis table.

Potential concerns for future review: IQR flags are calculated for all nine numeric selected columns, including year and distance, but there is no tailored outlier investigation; invalid-value handling is a narrow set of positivity and eccentricity checks; and the row identifier is planet name rather than a separately validated archive key. The implementation's checks found no issues in this snapshot, which is different from proving all catalog values scientifically valid.

## 5. Existing architecture and data flow

- **Frontend:** static `frontend/index.html`, `frontend/style.css`, and `frontend/app.js`; Chart.js is loaded by the HTML (external CDN). The page is a single long-form dashboard with a branded hero, summary KPIs, charts, cluster profiles, and a searchable/filterable paginated table.
- **Backend/API:** `backend/main.py`, FastAPI, reads processed CSV/JSON artifacts from disk when endpoints are called. CORS allows all origins. Missing required artifacts result in a 503 response.
- **Preprocessing:** `backend/preprocess.py` reads the raw CSV, creates the 11-column extract and source-schema audit, and writes `preprocessing_summary.json` without modifying the raw input.
- **Mining:** `models/exoplanet_clustering.py` constructs a `SimpleImputer(median) → StandardScaler → KMeans` pipeline, evaluates K=2…8 with `random_state=42`, `n_init=20`, inertia on the usable set, and silhouette on a reproducible sample up to 2,000. It persists the selected model, assignments, profiles, PCA coordinates, evaluation JSON, and two figures.
- **Notebook:** `notebooks/kdd_pipeline.ipynb` contains six code-only exploratory cells for reading the cleaned extract, describing missingness/statistics, method counts, radius histogram, correlation matrix, and summary statistics. It overlaps with pipeline/dashboard analysis and references the processed dataset; it is not the canonical end-to-end processing implementation.
- **Tests:** standard-library `unittest` definitions exist for preprocessing, clustering, and API behavior in `tests/`.
- **Dependencies:** pinned FastAPI, httpx, joblib, matplotlib, NumPy, pandas, scikit-learn, and uvicorn. Chart.js and web fonts are remote frontend dependencies.
- **Environment:** a repository `venv/` is present. It is generated tooling/runtime content and should not be treated as project source or included in normal source audits.

### Existing API surface

`/` health-style message; `/api/summary`; `/api/discovery-methods`; `/api/planet-sizes`; `/api/planets` (name search, discovery-method filter, bounded limit and offset); `/api/methods`; `/api/clusters`; `/api/clustering-evaluation`; `/api/cluster-profiles`; `/api/pca`.

The static client calls these endpoints directly at `http://127.0.0.1:8000`. The API reads data files on each endpoint call rather than loading/caching a unified dataset at startup. The app is served separately from the API, so the README requires two terminals/processes.

## 6. Existing features and algorithms

- Column selection and type coercion; blank-name removal; duplicate-name removal; non-finite and selected invalid-value treatment; missingness audit; IQR outlier reporting without row deletion.
- K-Means unsupervised clustering on `pl_rade`, `pl_bmasse`, and `pl_eqt`, with median imputation and standardization.
- Candidate K evaluation using inertia and sampled silhouette; selected K is chosen by maximum silhouette among valid evaluated candidates. Persisted run metadata includes fixed seed and parameters.
- PCA to two components for visualization only; the report states 48.02% and 33.85% variance explained (81.87% combined). It is not the clustering feature space.
- Per-cluster raw-unit observed-value summaries; dashboard summaries and charts; explorer text search, discovery-method filter, paging, and displayed-page CSV download.
- Current saved result reports 6,447 clustered rows and selected K=4, with sampled silhouette 0.532783 (rounded 0.5328). This is an internal score on fitted data, not holdout accuracy. K=4 is only highest among K=2…8 in this run.
- The report and UI appropriately state that cluster labels are not planet classes and do not establish composition, habitability, or life.

No supervised model, validated class label, association-rule analysis, habitability model, candidate probability, candidate ranking, database, external live archive ingestion, or cross-dataset integration is implemented. The report mentions hierarchical clustering and DBSCAN as conceptual alternatives only; they are not fitted or benchmarked.

## 7. Missing, incomplete, or risky areas

- **Source/academic materials:** exact archive provenance is missing. The requested uploaded report and KDD-AAT1 template are not present; only project-authored Markdown reports are available. Team contribution document remains a fill-in template.
- **KDD transparency:** backend writes a preprocessing audit, but no current API or user-facing UI exposes raw-vs-processed counts, missingness, transformation steps, or the full per-column schema. KDD stages are documented in Markdown but not navigable/visible as a workflow in the application.
- **Explorer:** current controls support name and method filters, pagination, and CSV download. Mass/radius/period/stellar filters, sorting, record detail, comparison, and selection workflow are absent. The displayed row has no click-through detail.
- **Analytics:** useful existing charts show discovery-method counts, radius distribution, cluster counts, inertia/silhouette, and PCA. There is no correlation chart in the live dashboard (only in the notebook), no configurable analysis, and no chart-level filter coordination. The radius histogram excludes the largest 1% for display; that truncation needs clear labeling in a scientific product.
- **Insights/decision support:** cluster cards currently show group counts and averages. No detailed contribution/explanation for an individual record, prioritization criteria, uncertainty display, or habitability analysis exists. Do not imply these capabilities are already available.
- **Frontend polish/operation:** the single page has substantial bespoke styling in both inline HTML CSS and `style.css`, which makes style ownership harder to maintain. It relies on remote fonts and Chart.js CDN. UI connection failures are handled, but summary/chart initialization failures rely mainly on console/status paths; review graceful partial failure and accessibility during redesign. The separate-server setup is less convenient for a live demonstration.
- **Backend/performance:** API endpoints reread CSV files and there is no caching or unified data service. CORS is permissive for local development. Current 6.4k-record scale is modest, but loading PCA coordinates for every point creates a large response and client chart workload. There is no API versioning or endpoint to inspect preprocessing lineage.
- **Scientific integrity:** archive field semantics and units beyond current dashboard labels are not independently documented from the exact table. `pl_eqt` is not surface temperature. No habitable-zone inputs/criteria are currently implemented, and the available three-feature K-Means result is not a habitability basis. Snapshot selection/publication bias and measurement uncertainties are not modeled.
- **Claims vs artifacts:** technical report contains measured snapshot metrics and cautious limitations. They should be regenerated from pipeline outputs when data/model changes; the UI should continue reading computed artifacts rather than duplicating hardcoded findings.

No functional test suite was executed during this read-only audit. This document reports code presence and saved artifact contents, not an assertion that tests currently pass or that the application was run end-to-end.

## 8. Reusable components

1. Raw CSV and the separated raw/processed layout.
2. `preprocess_data()` and its summary/schema audit outputs.
3. Parameterized `run_clustering()` and the persisted preprocessing/model pipeline.
4. Candidate evaluation, observed cluster profiles, PCA output, and figures.
5. FastAPI endpoints and explicit missing-artifact responses.
6. Static frontend shell, chart components, search/method filter, paging, and CSV export.
7. Existing unit-test modules, README setup, technical report, KDD workflow, and presentation/viva notes.
8. The existing scientific cautions about exploratory groups, sampled silhouette, and habitability/life claims.

## 9. Recommended improvements after Phase 1 approval

Prioritize the actual KDD story and data lineage before adding algorithm count or visual effects:

1. Confirm the dataset's archive product/table, retrieval date, query, and exact column metadata from the original download record (if available). If unavailable, mark provenance as unknown in every relevant surface.
2. Keep raw data immutable; make the preprocessing summary, selected fields, missingness, duplicate handling, outlier policy, and transformation log visible in a Dataset Laboratory view driven from generated artifacts.
3. Extend the API coherently for dataset metadata and the existing analysis artifacts; cache loaded files or load a validated snapshot once where practical. Add numeric filters/sorting/detail only for actual fields and validate parameters.
4. Build around the existing K-Means + correlation/statistical exploration. Add another mining technique only if exploratory evidence and project goals justify it. No supervised accuracy without real labels.
5. Make discovery results understandable: show feature definitions/units, group profiles, K selection rule, measured score scope, missing-value treatment, and limitations next to visualizations.
6. Add explorer filtering, sorting, record details, and comparison using actual available attributes; preserve pagination and CSV export.
7. Treat habitability as an explicit future scope decision. With current implementation/features, do not produce an arbitrary habitability label or life score. Only add a bounded indicator if scientifically justified fields and documented criteria are available.
8. Consolidate styling, ensure chart axes/units and radius truncation are explicit, improve responsive states/accessibility, and make presentation startup a single dependable command if technically suitable.
9. Reconcile technical report, README, demo, and KDD-AAT1 mapping against executed features and the actual template when provided. Keep test claims tied to test runs.

## 10. Proposed final architecture (direction only; not implemented)

Retain the existing Python/scikit-learn/FastAPI and static JavaScript stack unless the approved scope reveals a concrete need to change it.

```text
Raw archive-attributed CSV (immutable)
        │
        ▼
Preprocessing module ──► processed extract + schema + lineage summary
        │
        ▼
Analysis module ──────► model + cluster/evaluation/profile/PCA artifacts
        │
        ▼
FastAPI data/API layer (validated data access, metadata, search/filter, analysis)
        │
        ▼
Responsive research UI (overview, explorer, dataset/KDD lab, analysis, comparison)
```

Responsibilities: `data/raw` remains supplied input; `backend/preprocess.py` owns cleaning and lineage; `models` or a focused analysis package owns reproducible mining and derived artifacts; FastAPI validates requests and serves computed results; the frontend presents actual API results and their interpretation. Keep generated outputs under processed/artifact paths, never silently update raw data, and document snapshot provenance and analytical limitations.

## 11. Recommended development roadmap

1. **Close audit inputs:** obtain/confirm the missing KDD-AAT1 template and any original archive download metadata; approve the scientific scope and improvements.
2. **Data contract and KDD visibility:** define field semantics from source metadata, validate outputs, expose preprocessing/missingness lineage.
3. **Analysis/API integration:** preserve and improve clustering/correlation summaries; shape efficient endpoints and parameter validation.
4. **Explorer and research workflows:** add useful filtering, sorting, record inspection, and evidence-grounded comparisons.
5. **Premium UI pass:** unify visual styles and navigation, improve chart explanations, loading/error/empty states, responsiveness, and demonstration flow.
6. **Documentation and presentation readiness:** align README, project explanation, demo script, and template-based KDD mapping with implemented behavior.
7. **Integration/QA after implementation:** run the explicitly requested relevant tests and end-to-end checks, fix critical issues, then produce the final handover audit. No QA result is claimed by this Phase 1 document.

## 12. What I understand about the project

ExoNova already turns a real, large local archive-attributed snapshot into an auditable 11-field dataset and an exploratory K-Means result. It evaluates cluster counts reproducibly, profiles the four groups chosen in the existing saved run, projects them with PCA, serves these artifacts through FastAPI, and presents a subset of the findings in a static dashboard. Its evidence supports exploratory grouping and record review, not supervised prediction, validated planet categories, habitability, or life. The best next direction is to make the existing data-to-knowledge path visible and easier to inspect, improve the explorer and API/UI integration, and preserve scientific qualifications. The specific academic mapping and exact data provenance remain constrained by source files not present in the folder.

## Source files inspected

Project-owned files inspected include `README.md`, `requirements.txt`, the backend modules, clustering module, frontend HTML/CSS/JS, notebook source, test definitions, `docs/TECHNICAL_REPORT.md`, `docs/KDD_WORKFLOW.md`, `docs/PRESENTATION_AND_VIVA.md`, `docs/TEAM_CONTRIBUTIONS.md`, raw and processed dataset schemas/artifacts, and saved figures/model presence. The bundled `venv/` was excluded from source interpretation. No standalone project report PDF/DOCX or KDD-AAT1 template was found in the project tree.
