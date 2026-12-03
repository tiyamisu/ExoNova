# ExoNova: Exoplanet Intelligence Platform

## 1. Problem statement

Exoplanet catalog records contain heterogeneous measurements, missing
values, and a wide range of physical scales. This project applies a complete
Knowledge Discovery in Databases (KDD) workflow to a provided archive
snapshot, then exposes reproducible exploratory groups and summary evidence
through a dashboard. The task is exploratory pattern discovery, not
supervised prediction or scientific classification.

## 2. Objectives

- Identify and inspect the supplied exoplanet dataset without changing the
  raw file.
- Audit and document cleaning, missingness, invalid values, duplicates, and
  statistical outliers.
- Use a reproducible scikit-learn pipeline to evaluate K-Means cluster counts.
- Compare K-Means conceptually with hierarchical clustering and DBSCAN.
- Interpret measured profiles and a two-dimensional PCA view cautiously.
- Serve computed results from FastAPI and display them in ExoNova.

## 3. Dataset, source, and collection

| Item | Observed evidence |
|---|---|
| Local source file | `data\raw\exoplanets.csv` |
| Source attribution | The existing notebook, preprocessing code, and frontend attribute the data to NASA / the NASA Exoplanet Archive. The dashboard links to the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/). |
| Original product or table | **Not identifiable from the supplied file.** The CSV has no embedded source table, download URL, or query. Do not infer a specific archive table from its column count. |
| Acquisition method and date | **Not recorded.** The current code reads the local file using pandas `read_csv`; the prior download/collection method and date are unknown. |
| Raw size | 6,451 records × 703 columns (about 82.9 MB on disk). |
| Analysis extract | 6,451 records × 13 selected columns. |
| Missing cells across the full raw table | 1,881,788 of 4,535,053 cells; per-field counts and inferred types are in `data\processed\source_schema.csv`. |
| Row identity | `pl_name` is the record name; no duplicate names or fully duplicated records were found in this snapshot. |
| Reproducibility | Run `python -m backend.preprocess` against the supplied snapshot, then `python -m models.exoplanet_clustering`. A refreshed archive extract may change as NASA data is updated. |
| Snapshot fingerprint | SHA-256 `17862c7b7df4a9de1813367071b312523f7f42ed1a2284ce879cd8ee2a707386` (recorded by the preprocessing run). |

The project files support the NASA Archive attribution but not the exact
catalog/table, API endpoint, query, revision, or retrieval date. These
provenance details should be added from the original download record if the
team has it; they are intentionally not invented here.

### Selected attributes and observed data types

Types below are those read from the supplied raw CSV by pandas. Units are
documented where the existing dashboard labels support them; conventional
archive-field units for other fields should be checked against the exact
NASA table once the original product is confirmed.

| Field | Type | Meaning and unit |
|---|---|---|
| `pl_name` | string | Planet name; record identifier used for duplicate checks. |
| `discoverymethod` | string | Reported discovery method. |
| `disc_year` | integer | Year of discovery. |
| `pl_orbper` | float | Planet orbital period; days. |
| `pl_rade` | float | Planet radius; Earth radii. |
| `pl_bmasse` | float | Planet mass parameter; Earth masses. |
| `pl_eqt` | float | Planet equilibrium temperature; kelvin, not surface temperature. |
| `pl_orbeccen` | float | Orbital eccentricity; dimensionless. |
| `st_teff` | float | Host-star effective temperature; conventionally kelvin. |
| `st_mass` | float | Host-star mass; conventionally solar masses. |
| `sy_dist` | float | Distance to the planetary system; conventionally parsecs. |
| `pl_insol` | float | Insolation flux relative to Earth flux; irradiation context, not a habitability classification. |
| `pl_controv_flag` | integer | Flag that confirmation status has been questioned in published literature; not a candidate/confirmed label. |

The clustering uses only `pl_rade`, `pl_bmasse`, and `pl_eqt`. These
continuous numerical attributes represent complementary size, mass, and
thermal properties and match the current dashboard labels. Discovery method
and year, recorded insolation, and the confirmation-questioned flag are
retained for exploration, not used as clustering features. The exact source
table is unavailable, so field definitions should be reconfirmed against the
original download metadata. NASA defines `pl_insol` as Insolation Flux [Earth
Flux] and `pl_controv_flag` as a flag for confirmation status questioned in
published literature ([NASA Exoplanet Archive column definitions](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html)).

## 4. Cleaning and preprocessing

The raw file is read-only input. The preprocessing script selects the 13
attributes above, trims planet names, converts numerical fields with
`pandas.to_numeric(errors="coerce")`, and writes the cleaned extract and
`preprocessing_summary.json` separately.

| Check or transformation | Before | Effect / after |
|---|---:|---:|
| Raw rows | 6,451 | 6,451 selected rows |
| Selected columns | 703 in source | 13 retained |
| Missing planet names | 0 | 0 rows removed |
| Duplicate planet names | 0 | 0 rows removed |
| Fully duplicate raw rows | 0 | No duplicated source records found |
| Numeric strings that failed conversion | 0 in selected numeric fields | 0 additional missing values |
| Infinite values | 0 in selected numeric fields | 0 replaced |
| Non-positive values in fields expected to be positive, or eccentricities outside [0,1] | 0 in selected numeric fields | 0 replaced |
| Processed rows | 6,451 | 6,451 |

Selected-field missingness in the actual supplied snapshot:

| Attribute | Missing values |
|---|---:|
| `pl_name` | 0 |
| `discoverymethod` | 0 |
| `disc_year` | 0 |
| `pl_orbper` | 354 |
| `pl_rade` | 50 |
| `pl_bmasse` | 30 |
| `pl_eqt` | 540 |
| `pl_orbeccen` | 1,068 |
| `st_teff` | 307 |
| `st_mass` | 9 |
| `sy_dist` | 28 |
| `pl_insol` | 596 |
| `pl_controv_flag` | 0 |

The cleaner does not delete statistical outliers. IQR flags retained for the
three clustering attributes were 5 radii, 1,060 masses, and 132 equilibrium
temperatures. These are statistical flags, not proof of data errors; skewed
astrophysical distributions make automatic outlier deletion especially
inappropriate. Exact bounds and per-column counts are in
`data\processed\preprocessing_summary.json`. The generated
`data\processed\source_schema.csv` records inferred pandas types and missing
and non-missing counts for all 703 source fields; the JSON summary also
includes the raw schema and missing-value counts.

The binary `pl_controv_flag` is excluded from IQR outlier reporting because
it is a categorical caution indicator. This snapshot contains 58 records
with the flag set to 1. The app calls these “confirmation questioned”; the
field does not distinguish candidates from confirmed records. `pl_insol` is
reported for 5,855 records and missing for 596. The app shows its observed
distribution and supports filtering and comparison, but does not apply an
arbitrary Earth-flux threshold to declare planets habitable.

For clustering, 4 records have all three model features missing and are
excluded because they cannot contribute observed feature information.
Among the remaining 6,447 rows, 608 missing feature cells are median-imputed:
46 radius values, 26 mass values, and 536 equilibrium-temperature values.
The imputer and standard scaler are inside the persisted scikit-learn
pipeline. No imputed values are written back into the cleaned file. This is
an unsupervised, descriptive analysis over the full snapshot, so no
supervised train/test claim is made; scores are explicitly reported as
in-sample internal evaluation.

## 5. KDD workflow

The stages are shown in [KDD_WORKFLOW.md](./KDD_WORKFLOW.md): selection,
cleaning, transformation, data mining, evaluation, interpretation, and
decision support. The output files are generated by the same pipeline used
by the API and dashboard.

## 6. Technique selection and alternatives

### K-Means

K-Means is practical for this dataset's three standardized numerical
features and 6,447 usable records. It is computationally efficient, gives
every usable record a group, and provides centroids and inertia that support
cluster profiling and candidate-K comparison. Median imputation handles
remaining missing values consistently, while standardization prevents the
raw numerical scales from directly dominating Euclidean distance.

Limitations include sensitivity to outliers and skew, preference for
compact/roughly spherical groups, and the need to choose K. Standardization
does not make the heavily skewed mass distribution symmetric. Cluster labels
are arbitrary IDs, not scientific taxonomies.

### Alternatives

| Method | Advantages | Limitations and fit for this project |
|---|---|---|
| Hierarchical agglomerative clustering | Reveals nested relationships; a dendrogram can help explore group structure without committing to one K at the beginning. | Common linkage implementations require substantial pairwise computation/memory at this sample size; a cut level still must be selected. Missing values and extreme scale/skew still require preprocessing. |
| DBSCAN | Can find non-spherical dense regions and mark sparse observations as noise; does not require a fixed K. | Sensitive to `eps` and `min_samples`, and density varies across astrophysical measurements. Standardized Euclidean distances may not represent density consistently; many records could be labelled noise. |
| K-Means (selected) | Scales well to thousands of rows; direct centroids, assignments, inertia, and straightforward API profiles. | Requires K and is affected by outliers, skew, feature selection, and centroid geometry. It is an exploratory baseline rather than a claim of natural planet classes. |

Alternatives are discussed methodologically; this report does not claim
that hierarchical clustering or DBSCAN were fitted or benchmarked.

## 7. Candidate-K evaluation and measured results

Candidate K values from 2 through 8 were fit using K-Means with
`random_state=42` and `n_init=20`. Each inertia value uses the complete
usable set. Silhouette uses the same fixed 2,000-row sample (random state 42)
for each candidate. The selected K is the candidate with the highest
measured silhouette score; the elbow curve is also supplied for inspection.

| K | Inertia (lower is better) | Silhouette (higher is better) |
|---:|---:|---:|
| 2 | 12,309.78 | 0.5158 |
| 3 | 8,781.17 | 0.5243 |
| 4 | 6,494.57 | **0.5328** |
| 5 | 5,018.42 | 0.4733 |
| 6 | 4,304.74 | 0.4761 |
| 7 | 3,793.83 | 0.4276 |
| 8 | 3,410.41 | 0.4178 |

For this run, K=4 is supported by the highest sampled silhouette among
tested candidates; it was not assumed in advance. Inertia decreases as K
increases, as expected, and therefore is not a standalone optimum. The
computed chart is
[`clustering_evaluation.png`](../reports/figures/clustering_evaluation.png);
the raw metrics are in
[`clustering_evaluation.json`](../data/processed/clustering_evaluation.json).

The silhouette value is a sample-based, internal score calculated on the
same fitted data. It is not a holdout score, is sensitive to feature
selection and distance geometry, and does not validate scientific meaning.
The finite K range also means K=4 is the best of these candidates, not a
global or scientifically definitive optimum.

## 8. Cluster profiles and interpretation

Profiles below are raw-unit observed-value summaries; `n` beside each
feature is the count of non-missing observations for that feature within
that cluster. K-Means imputed values for fitting, but profile statistics do
not replace missing source measurements with imputed values.

| Cluster | Planets | Radius mean / median (n) | Mass mean / median (n) | Equilibrium temperature mean / median K (n) |
|---:|---:|---:|---:|---:|
| 0 | 4,261 | 2.47 / 2.26 (4,225) | 26.02 / 5.99 (4,258) | 769.49 / 738.00 (3,969) |
| 1 | 1,147 | 12.57 / 13.00 (1,147) | 778.71 / 484.53 (1,138) | 447.03 / 380.81 (946) |
| 2 | 801 | 12.04 / 13.40 (800) | 408.91 / 238.37 (787) | 1,643.26 / 1,598.00 (801) |
| 3 | 238 | 12.72 / 12.20 (229) | 5,323.06 / 4,865.48 (238) | 772.12 / 407.87 (195) |

The groups show different combinations in the selected recorded properties.
For example, cluster 0 has much smaller median radius and mass than clusters
1–3; cluster 2 has the highest median equilibrium temperature; and cluster
3 has the largest mass median and mean. The large gap between cluster 0's
mass mean (26.02 Earth masses) and median (5.99) demonstrates why both
statistics are reported and why skew/outliers matter. These observations
describe this snapshot and feature space only; they do not prove composition,
formation history, habitability, or life.

The two-component PCA projection explains 48.02% and 33.85% of standardized
feature variance respectively (81.87% combined). It is a visualization
projection, not the space in which the cluster count was chosen. The chart
is [`clusters_pca.png`](../reports/figures/clusters_pca.png), coordinates are
in [`pca_coordinates.csv`](../data/processed/pca_coordinates.csv), and the
complete computed profile table is
[`cluster_profiles.csv`](../data/processed/cluster_profiles.csv).

## 9. Implementation and decision support

The local pipeline saves the cleaned extract, preprocessing audit, assigned
clusters, fitted imputer/scaler/K-Means pipeline, candidate metrics, observed
profiles, PCA coordinates, and two charts. FastAPI exposes the computed data
through `/api/summary`, `/api/discovery-methods`, `/api/planet-sizes`,
`/api/planets`, `/api/methods`, `/api/clusters`,
`/api/clustering-evaluation`, `/api/cluster-profiles`, and `/api/pca`.
The existing JavaScript dashboard presents discovery distributions,
candidate metrics, PCA groups, dynamic profile cards, and a profile table.

Researchers could use these groups to organize a queue for reviewing source
papers and prioritizing additional observations—for example, cluster 2's
higher median equilibrium temperature could motivate a targeted follow-up
question when combined with orbital/stellar context. Cluster assignment
alone is not a suitability score. Additional uncertainties, selection
effects, measurement provenance, stellar/atmospheric data, and scientific
criteria must be considered before allocating telescope time.

## 10. Limitations

- The supplied CSV lacks a verifiable source-table name, query, retrieval
  date, and revision history.
- NASA archive measurements and missingness reflect observation and
  publication selection; the sample is not a complete or unbiased census.
- Missing feature values require imputation; 4 all-feature-missing rows are
  not clustered.
- Mass and other physical distributions are skewed; K-Means is
  outlier-sensitive even after standardization.
- Candidate comparison is limited to K=2…8 and silhouette is estimated on a
  reproducible 2,000-record sample of fitted data.
- PCA reduces three features to two for display and loses 18.13% of their
  standardized variance.
- Neither cluster membership nor equilibrium temperature establishes
  habitability or life.

## 11. Conclusion

The pipeline turns the supplied local archive-attributed snapshot into
auditable analysis outputs and a functioning API/dashboard. In this measured
run, K=4 ranked highest by silhouette across K=2…8, and cluster profiles
show contrasting radius, mass, and temperature distributions. This supports
K=4 as an exploratory grouping choice for this run, not as a universal
planet taxonomy. Improved provenance, robust sensitivity analyses, and
domain-informed validation are appropriate next steps.

## 12. References

1. NASA Exoplanet Archive, California Institute of Technology,
   [https://exoplanetarchive.ipac.caltech.edu/](https://exoplanetarchive.ipac.caltech.edu/).
   The project links to this archive, but the original CSV acquisition
   details are not preserved.
2. scikit-learn, [K-Means clustering](https://scikit-learn.org/stable/modules/clustering.html#k-means).
3. scikit-learn, [`silhouette_score`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.silhouette_score.html).
4. scikit-learn, [`SimpleImputer`](https://scikit-learn.org/stable/modules/generated/sklearn.impute.SimpleImputer.html),
   [`StandardScaler`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html),
   and [`PCA`](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.PCA.html).
5. pandas, [`read_csv`](https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html)
   and [`to_numeric`](https://pandas.pydata.org/docs/reference/api/pandas.to_numeric.html).
   The project uses the package versions pinned in `requirements.txt`.

## Appendix: reproducibility commands

See the Windows setup, pipeline, test, API, and static frontend commands in
the project [README](../README.md).
