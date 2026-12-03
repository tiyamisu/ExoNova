# ExoNova System Architecture — Phase 2 Proposal

**Status:** Approved direction; implementation completed against this design. The stack retains the repository's Python, FastAPI, scikit-learn, and static JavaScript foundation. The approved continuation included all project phases.

## 1. Problem statement

Astronomical catalog snapshots combine many kinds of measurements, uneven data coverage, and attributes on different scales. A user needs a reproducible way to inspect the data, see how records were selected and cleaned, explore distributions and relationships, and understand exploratory groups without confusing those patterns with validated planet classes or habitability conclusions.

ExoNova will turn the supplied local exoplanet snapshot into an inspectable KDD workflow and a research-oriented exploration interface. The current data support catalog exploration and unsupervised grouping over radius, mass parameter, and equilibrium temperature. They do not currently support a validated supervised classifier, a probability of habitability, or evidence for life.

## 2. Objectives and scope

### Objectives

1. Preserve the supplied source dataset and identify its provenance limits.
2. Make data selection, cleaning, missingness, invalid-value policy, and transformations traceable.
3. Explore measured catalog properties with descriptive statistics and appropriate visualizations.
4. Reuse and explain the existing reproducible K-Means analysis, including feature choice, imputation, scaling, candidate-K evaluation, profiles, and limitations.
5. Let users search and filter the records and inspect available attributes without implying that missing values are zero or that derived values are direct measurements.
6. Present computed patterns as evidence for further review, with methods and qualifications visible alongside the results.
7. Keep the project runnable locally with a clear setup and launch path.

### In scope for the proposed product

- Overview of the supplied snapshot, its fields, coverage, and computed descriptive statistics.
- Planet explorer using only fields present in the selected data contract.
- Dataset laboratory showing preprocessing lineage and before/after data-quality summaries.
- Knowledge Discovery view for K-Means evaluation and cluster profiles, with parameters and interpretation.
- Correlation/statistical exploration where the available pairwise observations and field semantics make the result interpretable.
- Planet detail and comparison for available, nonmissing attributes if approved after reviewing UI and data complexity.
- Reports and a faculty-friendly demonstration journey grounded in computed outputs.

### Out of scope unless the data and evidence change

- Supervised prediction or accuracy claims without a verified target label and valid evaluation design.
- Claims of confirmed planet classes from arbitrary cluster identifiers.
- A habitability or life classifier, probability, or score based only on current fields.
- Candidate ranking presented as a validated scientific priority. A transparent configurable review queue could be considered later, but only with explicit criteria and no probability-of-life language.
- Live NASA data refresh, multi-catalog joins, or user-managed database unless separately justified and provenance can be retained.
- Claims that the data represent a complete or unbiased census of exoplanets.

The expanded selected 13-field extract includes `pl_controv_flag`, but this flag only marks records whose confirmation status has been questioned; it does not distinguish confirmed planets from candidates. The UI shows this as a caution indicator and avoids candidate/confirmed labels.

## 3. Scientific and data-integrity rules

- Treat `data/raw/exoplanets.csv` as immutable input. Generated and transformed outputs go to separate locations.
- Preserve source values and missing values in the cleaned analytical extract. Impute only inside analyses that require it and report how many values were imputed.
- Show observed and derived attributes distinctly. `pl_eqt` is an equilibrium-temperature estimate, not surface temperature. A mass parameter must retain its catalog qualification. Confirm definitions and units from the exact archive table or download metadata before presenting them as authoritative.
- Do not silently remove statistical outliers. Record flags and use domain review to decide whether an observation is erroneous.
- Treat K-Means as exploratory and sensitive to feature choice, skew, outliers, and distance geometry. Cluster IDs are nominal identifiers, not ranks or physical classes.
- Report inertia and sampled silhouette with the evaluated K range and sample method. The silhouette is internal to the fitted snapshot, not test accuracy or validation on new planets.
- PCA is a visualization projection. It does not replace the model feature space.
- Any future habitability-related content must distinguish orbital-zone estimates from actual habitability and life evidence, cite criteria, describe missing variables, and display uncertainty/limitations.
- Derive statistics and insights from pipeline/API data at runtime or generated artifacts; do not copy model results into UI constants.
- Keep the archive table/query/retrieval date unknown until supported by a source record; do not infer it from the number or names of columns.

## 4. Technology stack

| Layer | Proposed technology | Rationale / current status |
|---|---|---|
| User interface | HTML, CSS, vanilla JavaScript | Existing static frontend; retain unless a concrete complexity need justifies a framework. |
| Charts | Chart.js | Already used by the live dashboard and loaded from a CDN. |
| API | FastAPI + Uvicorn | Existing API and local run path. Add organized/versioned routes only where they solve a concrete need. |
| Data processing | pandas + NumPy | Existing CSV selection, cleaning, schema and summary outputs. |
| Data mining | scikit-learn | Existing imputation, standardization, K-Means, silhouette, PCA pipeline. |
| Model/artifact persistence | CSV + JSON + joblib + PNG under repository data/model/report paths | Existing reproducible local artifacts; no separate database is necessary at the current scale. |
| Validation | Existing `unittest` suite | Test definitions exist for preprocessing, clustering, and API; execution belongs to the later integration/QA phase. |
| Source dataset | Supplied CSV snapshot | Exact archive product and retrieval provenance remain unverified in local materials. |

Avoid adding a database, frontend framework, or new mining dependency until approved functionality requires it. The existing `requirements.txt` pins Python dependencies; frontend CDN assets are an operational dependency to account for in the demo environment.

## 5. Architecture overview

```mermaid
flowchart TD
    RAW[Immutable raw CSV snapshot] --> PRE[Preprocessing and data-quality module]
    PRE --> CLEAN[Processed selected-field extract]
    PRE --> META[Schema and preprocessing lineage JSON/CSV]
    CLEAN --> ANALYSIS[Reusable analysis functions]
    ANALYSIS --> KMEANS[Median imputation → scaling → K-Means]
    ANALYSIS --> STATS[Descriptive and correlation summaries]
    KMEANS --> ART[Model and computed artifacts]
    STATS --> ART
    ART --> SERVICE[FastAPI data and analysis API]
    META --> SERVICE
    CLEAN --> SERVICE
    SERVICE --> UI[Responsive ExoNova research interface]
    UI --> USER[Explore, inspect, compare, interpret]
```

### Component responsibilities

1. **Raw data layer (`data/raw/`)** — stores the supplied source snapshot as received. Read-only to application workflows.
2. **Preprocessing module (`backend/preprocess.py` or a later focused package)** — validates required columns; selects approved attributes; applies documented conversion and validity rules; removes only records justified by explicit rules; calculates missingness, duplicate, invalid-value and outlier summaries; writes clean extract and schema/lineage outputs.
3. **Analysis layer (`models/` or a focused analysis package)** — exposes callable, parameterized functions rather than frontend-specific logic. It fits the existing reproducible clustering workflow; computes evaluation/profile/PCA artifacts; supports only additional descriptive methods approved as scientifically useful.
4. **Artifact layer (`data/processed/`, `models/`, `reports/figures/`)** — stores derived artifacts, run parameters, schema and generated figures. Each model output should be traceable to source snapshot, feature set, parameters and run configuration where the available provenance allows it.
5. **API layer (`backend/main.py`, organized routers if warranted)** — validates query parameters, serves data and computed outputs, gives clear missing-artifact/empty-result errors, and avoids embedding analytical constants. Reuse a validated in-memory data snapshot or cached repository layer if it improves repeated CSV reads without hiding stale artifacts.
6. **Visualization layer (`frontend/`)** — presents API data, labels axes and units, gives concise interpretation and limitations, and provides useful loading, empty, and error states. It must not calculate or invent scientific results that the backend does not provide.
7. **Presentation/documentation layer (`README.md`, project docs)** — explains reproducibility, provenance, KDD stages, scientific interpretation, and the demo path. Academic mapping must be completed against the actual KDD-AAT1 template when available.

## 6. Data flow

1. **Selection:** read the local raw snapshot; validate the columns required by the approved project data contract.
2. **Cleaning:** create a separate extract, standardize types, handle invalid values under documented field-specific rules, and record row/value changes.
3. **Transformation:** retain missing source values in the clean extract. For K-Means only, exclude rows with no usable values across the selected three model features, median-impute remaining missing model features, then standardize them.
4. **Mining:** fit K-Means for candidate K values 2 through 8 using the current fixed random seed and initialization policy, with parameterization kept reproducible. Keep PCA as a separate display transformation.
5. **Evaluation:** store candidate metrics and selection rule; report silhouette sample size and scope; profile groups using observed source values and include observed counts.
6. **Knowledge presentation:** API reads validated results and UI pairs each chart/insight with the computed evidence and its limitations.
7. **Rerun:** documented pipeline commands regenerate outputs from the unchanged raw snapshot. A later launch script may orchestrate data readiness and app services after implementation is approved.

There is no current multi-dataset integration. The architecture should not add joins or imply additional data sources unless a documented dataset and defensible join key are introduced later.

## 7. Proposed API structure

The current `/api/...` endpoints already serve useful data. The following is a logical organization proposal, not a commitment to rename every route or break the current frontend. Existing paths can be retained while new needs are added consistently.

| Resource group | Proposed capability | Current support |
|---|---|---|
| Health | Service status and artifact readiness | `/` currently returns a service message. |
| Overview | Record count, available methods, descriptive summary | `/api/summary`, `/api/methods`, `/api/discovery-methods`, `/api/planet-sizes`. |
| Planets | Search, filter, paging; later sorting and allowed numeric ranges; individual detail | `/api/planets` supports name search, method and paging; details/numeric filters/sort are absent. |
| Dataset/KDD metadata | Schema, selected attributes, missingness and processing log | Generated JSON/CSV exist; no UI/API surface currently exposes them. |
| Analysis | Clusters, candidate-K evaluation, profiles, PCA | `/api/clusters`, `/api/clustering-evaluation`, `/api/cluster-profiles`, `/api/pca`. |
| Comparison | Retrieve records/attributes for selected identifiers | Not currently implemented; only after approved product scope. |

API constraints: validate numeric ranges and categorical filters against available fields; bound pagination and response sizes; return null for missing measurements; use clear 4xx responses for invalid user input and 503 for required unavailable artifacts. Keep cross-origin policy appropriate for the actual local deployment. If route versioning is introduced, migrate the frontend and document it together.

## 8. KDD workflow mapping

| KDD stage | Proposed implementation evidence |
|---|---|
| Selection | Source snapshot identification, approved analysis fields and selection rationale. |
| Cleaning | Type conversion, blank/duplicate handling, invalid-value rules, missingness audit and outlier flag policy. |
| Integration | No cross-dataset integration in the current project; explicitly document as not applicable unless justified data is added. |
| Transformation | K-Means-specific median imputation and standardization; PCA only for display; record all inputs and parameters. |
| Data mining | Reproducible K-Means candidate runs on three selected features; descriptive/correlation analysis where interpretable. |
| Pattern evaluation | Inertia, fixed-sample silhouette, profiles, sensitivity and stated in-sample limitations. |
| Knowledge presentation | Interactive explorer, analytical charts, attribute explanations, preprocessing transparency, and cautious interpretation. |

## 9. Algorithm integration and limits

### Existing core method: K-Means

- **Objective:** group records with similar values in selected continuous feature space.
- **Inputs:** `pl_rade`, `pl_bmasse`, and `pl_eqt` (catalog meanings/units to confirm against exact source metadata).
- **Preparation:** median imputation and standardization inside the persisted pipeline. Four records with all three features missing are currently left unassigned/excluded from model fitting.
- **Parameters:** current candidate K=2…8, `random_state=42`, `n_init=20`; silhouette sampled reproducibly up to 2,000 usable records. Parameter controls can be considered only if execution time, reproducibility, and user benefit are addressed.
- **Evaluation:** inertia and silhouette are internal descriptive diagnostics. Highest tested silhouette selects K in the saved run; this does not establish a scientific optimum.
- **Interpretation:** raw-unit observed profiles by cluster; do not profile imputed values as measurements.
- **Limitations:** outlier sensitivity, skew, spherical-distance assumptions, arbitrary labels, feature dependence, catalog selection effects, and incomplete measurements.

### Descriptive and correlation analysis

Correlation can help users inspect pairwise linear association among recorded numerical fields, but availability differs by pair and association is not causation. A future interface should expose the pairwise sample size and missing-data rule. Do not present a heatmap as a causal discovery result or silently impute values for correlation.

### Algorithms not selected for the baseline

No classification, association rules, DBSCAN, hierarchical clustering, or habitability ranking is proposed as a default feature. The current selected extract has no approved supervised label. Additional methods should be proposed only with a data-driven rationale, validation design, and a clear explanation of how the result adds knowledge.

## 10. Storage and reproducibility design

Keep the current file-based architecture at this dataset scale:

- Raw input: `data/raw/`.
- Cleaned selection and data-quality artifacts: `data/processed/`.
- Fitted pipeline: `models/`.
- Evaluation/profile/PCA outputs: `data/processed/`.
- Generated visual report images: `reports/figures/`.

Do not overwrite raw input. Generated outputs may be recreated by documented pipeline commands. Record the source file identity (for example, filename and checksum), run timestamp, selected attributes, preprocessing summary, algorithm parameters, random state, software versions, and output references in run metadata where this is implementable. A checksum establishes file identity, not scientific provenance. No relational database is needed unless concurrent editing, user-authored annotations, or substantially larger/live data introduces a concrete requirement.

## 11. Application navigation proposal

A focused presentation layout can organize the existing and proposed capabilities as:

1. **Overview** — snapshot scope, data coverage and key computed distributions.
2. **Explorer** — searchable/filterable records, then detail/comparison if approved.
3. **Dataset laboratory** — selected fields, missingness and preprocessing lineage.
4. **Knowledge discovery** — candidate-K evaluation, profiles, PCA and grounded interpretation.
5. **Method and limitations** — KDD stage explanation and scientific scope, possibly integrated contextually rather than as an empty standalone page.

The current selected 13 fields still do not provide a confirmed/candidate disposition. A context section presents recorded `pl_insol` and the confirmation-questioned flag without assigning habitability or candidate labels. Navigation should expose only implemented, data-backed capabilities.

## 12. Delivery notes and remaining source dependencies

Implementation proceeded with the user's authorization to complete all phases. Two inputs remain unavailable in this workspace: (1) the KDD-AAT1 report template needed for exact CO/PO/PSO/SDG mapping, and (2) original download metadata needed to establish the archive table/query/retrieval date. These limitations are documented; neither is inferred from local outputs.

## 13. Implemented UI routes and API additions

The shipped static frontend uses hash routes for `#/overview`, `#/kdd-path`, `#/dataset-lab`, `#/discovery`, `#/context`, `#/explorer`, and `#/planet/<name>`. This keeps the existing no-build frontend architecture and supports direct navigation and browser history. `frontend/pages.js` owns route rendering and route-specific page controls; `frontend/app.js` continues to own the existing data-backed charts and explorer behavior.

The API now also serves the full source-column dictionary (`GET /api/data-dictionary`), a searchable and paginated processed-table preview (`GET /api/dataset-preview`), processed and correlation CSV downloads, a complete matching source row (`GET /api/planets/{planet_name}/profile`), and an on-demand K-Means run (`POST /api/clustering/run?n_clusters=...`). The run computes into a temporary output directory, preserving the saved baseline artifacts. The source-column type is inferred from the loaded CSV; undocumented definitions and units are left unspecified.
