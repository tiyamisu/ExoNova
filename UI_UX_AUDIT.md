# ExoNova UI/UX and Functionality Audit

## Scope inspected

Inspected the vanilla HTML/CSS/JavaScript frontend (`frontend/index.html`, `frontend/style.css`, `frontend/app.js`), FastAPI service (`backend/main.py`), preprocessing (`backend/preprocess.py`), clustering pipeline (`models/exoplanet_clustering.py`), processed schema, raw dataset, API/UI tests, documentation and launcher. The attached prompt contains visual references to screenshots, but no screenshot image files were attached in this turn; current UI was inspected in the running browser.

## Architecture and data flow

The project is a static single-document frontend with hand-authored CSS and JavaScript. It calls a separate FastAPI process at port 8000 and the Python static server serves the frontend at port 5500. The frontend uses Chart.js from a CDN. There is no frontend framework or router. The six navigation links point to in-page section IDs, so the current experience is one long scrolling page rather than independent views.

The raw CSV contains 6,451 rows and 703 source attributes. The preprocessing pipeline selects 13 fields for the cleaned analytical extract. Its saved schema records source column names, dtypes and missing counts; the current UI displays only the selected 13 fields. K-Means uses radius (`pl_rade`), mass parameter (`pl_bmasse`) and equilibrium temperature (`pl_eqt`), with median imputation and standardization. The API exposes summary, dataset audit, chart data, planet table/detail, comparison, pairwise correlations, irradiation context, clustering, cluster profiles, evaluation and PCA.

## Current pages and functionality

| Navigation item | Current implementation | Main limitation found |
| --- | --- | --- |
| Overview | Hero, dataset summary and shared chart section | Not a separate page; no page-level route/history state |
| KDD Path | Seven-stage strip with short measured summaries | Stages are not interactive and do not explain inputs, operations and outputs |
| Dataset Lab | Audit KPIs, selected-field missingness and raw-file fingerprint | No all-source-field dictionary, data types visualization, or record preview |
| Discovery | Distribution charts, clustering, PCA, candidate evaluation, correlations | Analytics mixed into a long page; clustering is static; heatmap fixed to 760px minimum and scrolls |
| Context | Irradiation and confirmation-flag summary with limitations | Too brief to explain scientific motivation, project contribution and research limits |
| Explorer | Search, numeric/method filters, sorting, paging, details and comparison | Search covers only substring matches in `pl_name`; Solar System names return an unhelpful empty table; detail shows only the selected 13 fields |

## Search root cause

`GET /api/planets` filters only the cleaned catalogue `pl_name` field using case-insensitive literal substring matching. That is correct for catalogue exoplanets but the local dataset is an exoplanet catalogue and does not contain Solar System planets such as Jupiter. The current UI simply renders an empty table, so it does not explain that distinction. Whitespace is also not trimmed server-side. There is no suggestion list and no alternative separator normalization. The detail endpoint and modal expose only the 13-field cleaned extract, although the raw snapshot contains 703 fields.

## Heatmap root cause

The heatmap lives inside a two-column `.chart-grid`; `.heatmap-wrap` forces horizontal scrolling and `.heatmap-table` declares a 760px minimum width with 74px minimum cells. The parent card therefore does not make full use of the content width and the matrix is clipped/scrollable despite only nine measured attributes.

## Reusable components

- Existing ExoNova hero, planet illustration, topbar, color system and responsive CSS.
- Existing FastAPI API and processed outputs; no need to replace the scientific pipeline.
- Existing explorer filters, pagination, CSV export, comparison dialog, Chart.js renderers and data-backed summaries.
- Existing preprocessing provenance, 703-field schema, missing counts, K-Means profile/evaluation/PCA artifacts.

## Proposed implementation

1. Keep the current brand and convert the six top-level links into hash-routed page views with direct refresh and browser history support.
2. Add an interactive KDD stage explainer and project-specific data dictionary/preview, computed from the actual source schema and raw records.
3. Separate Discovery and Context content into purposeful pages, improve algorithm explanations and add a user-rerunnable K-Means K control without changing the reproducible default artifacts.
4. Make the correlation card and matrix full-width on desktop, with responsive compact behavior on small screens.
5. Improve search normalization, suggestions, Solar System planet guidance, and complete raw-record profiles while preserving missing values and source field identifiers.
6. Enlarge the existing CSS planet and introduce restrained page-level space-science accents, then test routes, endpoints, search, dataset metadata, clustering controls, chart layout, and mobile behavior.

## Scientific boundary

The exact snapshot query and retrieval date are not available in the supplied project. Any added field labels/units will be limited to source definitions that can be matched to actual column names; unknown or unmatched metadata will be shown as undocumented rather than guessed. The application will continue to distinguish recorded attributes and exploratory clustering from habitability or life claims.
