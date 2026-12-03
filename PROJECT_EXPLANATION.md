# ExoNova — Project Explanation

## Current application pages

The application is organized into direct-link pages: Overview (`#/overview`), KDD Path (`#/kdd-path`), Dataset Lab (`#/dataset-lab`), Discovery (`#/discovery`), Context (`#/context`), and Explorer (`#/explorer`). Selecting a catalogue record opens a dedicated `#/planet/<name>` profile. The Dataset Lab documents all 703 source attributes, shows measured missingness, and previews the 13 fields selected for the current analysis. Discovery allows a new K-Means run for K=2–8; each run is calculated from the current data and leaves the saved baseline artifacts untouched.

## The idea in one minute

ExoNova takes the exoplanet catalog file supplied with this project and lets someone explore its measured values and look for patterns. The analysis keeps the raw file untouched, creates a smaller working table, describes missing data, and groups records by three measurements. A web interface makes those steps visible, so the user can trace how the data became the displayed patterns.

The app helps organize further scientific review. It does not tell us that a planet is Earth-like, habitable, or inhabited.

## Why the project exists

A catalog can contain thousands of records and hundreds of fields. The records have missing values, different units, and very different numerical ranges. It can be hard to see where records came from, which fields were used, what was changed, and whether a pattern really supports a conclusion. A KDD workflow makes those decisions explicit and turns the records into evidence people can inspect.

## What data it uses

The supplied raw file contains 6,451 records and 703 columns. The project files attribute it to the NASA Exoplanet Archive, but the original table, query, and retrieval date were not saved. The preprocessing stage keeps 13 useful columns, including the planet name, discovery method/year, orbital period, radius, mass parameter, equilibrium temperature, eccentricity, host-star values, distance, insolation, and a confirmation-questioned caution flag.

A measurement may be blank. The application shows that as not reported; it does not silently replace it with zero. In the current snapshot, 596 records have no `pl_insol` measurement. There are 58 records with `pl_controv_flag` set. NASA defines this flag as confirmation status questioned in published literature, so it is not a candidate-versus-confirmed label.

## How the KDD process works

### 1. Selection

`backend/preprocess.py` reads `data/raw/exoplanets.csv`, checks that the required columns exist, and selects 13 fields for the project. It also records the raw file's SHA-256 fingerprint so a later run can be tied to this exact snapshot.

### 2. Cleaning

Numeric fields are converted to numbers. Blank names and duplicate planet names are removed under explicit rules. Non-finite or selected physically invalid values are set to missing. Statistical outliers are reported, not deleted, because an unusual astronomical measurement is not automatically an error.

The summary JSON records input/output size, missing values, invalid values, duplicates, IQR flags, and the raw-file fingerprint. The schema CSV records all 703 source-field names, pandas-inferred types, and missing/nonmissing counts.

### 3. Integration

There is only one data snapshot. The project does not combine it with a second catalog, so cross-source data integration is not applicable in this version.

### 4. Transformation

K-Means uses `pl_rade`, `pl_bmasse`, and `pl_eqt`. Four records have all three values missing, so those records cannot be placed using observed input information. For the other records, a median imputer fills 608 missing feature cells inside the model pipeline. A standard scaler puts the three features on comparable centered scales. The processed source extract itself keeps missing cells missing.

### 5. Data mining

K-Means assigns each usable record to one of K groups based on Euclidean distance after imputation and scaling. The project tries K=2 through K=8 with fixed random seed 42 and 20 starts per fit.

K-Means is useful here because it works efficiently with thousands of numerical records and gives group assignments and centroids. Its limits matter: clusters are sensitive to outliers, skew, feature choice, and the shape of the data. Group numbers have no scientific ranking or name.

### 6. Pattern evaluation

The pipeline compares inertia and silhouette. Inertia measures within-group squared distance and naturally tends to fall as K increases. Silhouette compares how close a record is to its assigned group versus another group. In this saved run, K=4 has the highest silhouette (0.5328) among the tested values. The score is calculated on a repeatable sample from the same fitted dataset; it is not accuracy or a test score on unseen planets.

### 7. Knowledge presentation

The app shows distributions, per-cluster observed-value summaries, a PCA view, correlations, a preprocessing audit, and a filterable explorer. The PCA graph compresses three standardized model features into two display dimensions; the two components explain 81.87% of their variance in the saved run. The visualization does not replace the original three-dimensional feature space used by K-Means.

Correlation coefficients use pairwise observed records, with a separate sample count for each pair and no imputation. A correlation is an association, not proof that one property causes another.

## The irradiation and habitability distinction

The archive provides `pl_insol`, an estimate of stellar insolation relative to Earth flux. ExoNova displays its actual coverage and observed distribution and lets users filter records by it. Insolation is useful context for follow-up research, but by itself it cannot establish atmospheric composition, climate, surface water, habitability, or life. The project therefore does not produce a habitability score or a habitable/not-habitable label.

## How the web application works

The static HTML, CSS, and JavaScript form the interface. The JavaScript requests data from a FastAPI service. The API reads the cleaned table and generated JSON/CSV artifacts and returns values for the charts, audit, search, filtering, comparison, and clustering views. pandas and NumPy handle tabular calculations; scikit-learn handles imputation, scaling, K-Means, silhouette, and PCA.

The user can search by planet name, filter by discovery method and numerical ranges, change sorting, move through pages, open a record, compare two to four records, and download the displayed page as CSV.

## How the outputs are reproduced

Run `python -m backend.preprocess`, followed by `python -m models.exoplanet_clustering`. The first command writes the processed dataset and audit; the second writes the cluster labels, fitted pipeline, evaluation, profiles, PCA coordinates, and figures. The original CSV remains the input.

For ordinary use on Windows, `start_exonova.ps1` checks the environment, creates missing analysis artifacts if needed, starts the API and web server, and opens the dashboard. Run it with `-Stop` to stop server processes it started.

## Real-world use and limits

A researcher or student can use similar groups and measured values to organize records for paper review or ask which sources warrant closer inspection. This is triage for human review, not telescope-allocation advice by itself. Any follow-up decision would need scientific criteria, measurement uncertainties, source publications, and selection effects beyond this app.

The project does not use a verified supervised target, so it cannot claim classification accuracy. It does not establish confirmed/candidate status from the available selected fields. The archive snapshot lacks exact retrieval provenance, and the data are affected by observational and publication selection. These limits are displayed in the app and documented in the technical report.
