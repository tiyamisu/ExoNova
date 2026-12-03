# ExoNova UI/UX and Functionality Changelog

## Redesign implementation

- Reorganized the experience into direct-link, browser-history-aware pages for Overview, KDD Path, Dataset Lab, Discovery, Context, and Explorer, with dedicated catalogue-record profiles.
- Preserved the existing scientific dark-space visual language while adding page-level hierarchy, responsive layouts, clearer KDD-stage explanations, stronger interaction states, and dedicated navigation states.
- Reworked the Dataset Lab around source transparency: searchable/paginated metadata for all 703 original attributes; source missingness and inferred types; selected-field coverage; filtered processed-record preview; and CSV exports.
- Added attribute-level source profiles with reported-value counts, missing-value handling, search, and per-record CSV download.
- Added a user-triggered K-Means rerun (K=2–8) with computed cluster summaries, profiles, PCA visualization, and evaluation output. Temporary runs do not overwrite the saved baseline model artifacts.
- Expanded Explorer range filtering to available host-star temperature and mass fields, improved normalized name matching, and added a clear Solar System explanation for a zero-result Jupiter query.
- Added CSV export for the pairwise correlation result and made the heatmap layout adapt to narrow viewports.
- Added contextual descriptions of the KDD path and the dataset’s scientific limits. Unknown source-column definitions remain explicitly undocumented rather than guessed.

## Root-cause fixes

- Removed duplicate route initialization in the frontend, which shadowed page setup and called an undefined dataset-dictionary loader.
- Kept route-specific controls in the page module and initialized them after DOM availability.
- Added backend endpoints for data dictionary, processed preview, complete source record profile, CSV exports, and parameterized clustering reruns.
- Improved planet search normalization so whitespace and punctuation differences do not silently prevent matching.

## Verification performed

- `python -m unittest discover -s tests -v` — 10 tests passed.
- `node --check frontend\pages.js` and `node --check frontend\app.js` — passed.
- `python -m py_compile backend\main.py backend\preprocess.py models\exoplanet_clustering.py` — passed.
- Live API checks confirmed 703 source fields, 6,451 processed records, no Jupiter catalogue hit, one `11 Com b` match, and 703 source attributes in that record profile.
- Browser session confirmed Dataset Lab dictionary and preview loading, Explorer’s Jupiter explanation, and direct navigation to the `11 Com b` full profile (387 values reported in this source record).

## Known presentation notes

- Browser error history can retain entries from an earlier page load; the observed error entries were timestamped before the current reload. Recheck a newly opened browser session when diagnosing runtime errors.
- The original KDD-AAT1 template and original NASA query/retrieval metadata are unavailable in the project bundle; academic mapping and source provenance limitations are documented in the project materials.

## Screenshot-driven refinement (December 4, 2026)

- Replaced the narrow seven-column KDD strip with a responsive four/three/two/one-column card grid. Stage cards now keep numbers, headings, and full explanations within their own clickable area; the selected explanation panel and all seven stages remain intact.
- Balanced the Discovery cluster distribution card with a self-contained CSS orbital illustration. Its labels explicitly say it is illustrative and not derived from the dataset. CSS animation respects reduced-motion preferences and adds no 3D dependency.
- Simplified Research Context around the original data-backed four metrics, a compact insolation → habitable-zone context → habitability → life distinction, and four concise visual sections. The missing-flux count and scientific caveat remain data-backed.
- Refocused Explorer on an empty generic search field, four compact optional numerical ranges (radius, mass, orbital period, equilibrium temperature), and discovery method. Other attributes remain in source profiles; sorting is secondary and collapsible.
- Browser checks at desktop, laptop, tablet and mobile viewport sizes found no horizontal overflow in the affected views. Verified all seven KDD cards, stage selection, accurate four context metrics, combined Explorer filters, and Reset restoring all 6,451 records.
