# AAT presentation outline and viva preparation

## Suggested presentation (10–12 minutes)

1. **Title and problem (45 sec)** — KDD-8: ExoNova; why searchable, measured
   exoplanet data is useful.
2. **Objectives and decision question (45 sec)** — discover exploratory
   groupings from recorded radius, mass, and equilibrium temperature; explain
   how they can organize follow-up review, not classify habitability.
3. **Dataset and provenance (1 min)** — show the 6,451 × 703 local CSV and
   selected 13 fields. State that the project attributes it to NASA
   Exoplanet Archive but the exact source table, download query, and
   retrieval date are absent from the file. Mention Earth-flux insolation
   and the confirmation-questioned caution flag.
4. **Cleaning evidence (1 min)** — 6,451 rows before and after; no missing
   names or duplicate names; 596 missing insolation values retained; 608
   clustering-feature cells imputed; four rows missing all three features
   excluded; outliers retained.
5. **KDD pipeline and architecture (1 min)** — use the diagram in
   `KDD_WORKFLOW.md`; briefly show preprocessing/model scripts, persisted
   artifacts, FastAPI, and the dashboard.
6. **Method choice and alternatives (1 min)** — K-Means strengths and
   limitations; contrast hierarchical clustering and DBSCAN using the report
   table. Make clear the alternatives are compared conceptually, not
   benchmarked in this project run.
7. **Evaluation (1 min)** — show the computed inertia and silhouette chart
   for K=2…8. K=4 had the highest measured silhouette (0.5328) in this run.
   Explain that this is sampled internal evaluation, not validation on unseen
   data.
8. **Interpretation (1 min)** — show the PCA plot and profile table. Discuss
   the measured differences with mean and median, and do not assign
   established planet-type labels.
9. **Research context (1 min)** — show recorded insolation and explain why
   it is context rather than a habitability verdict. State that the
   confirmation-questioned flag is not candidate status. Note provenance,
   observation bias, missingness, and skew.
10. **Demo and conclusion (1 min)** — run API/dashboard, search a planet,
    explain endpoints, show generated artifacts, summarize one evidence-based
    conclusion.
11. **Team contribution (30 sec)** — complete the template in
    `TEAM_CONTRIBUTIONS.md` with actual names and work only.

## Viva questions and accurate answers

### Dataset and preprocessing

**Q: What is the source and how was the data collected?**  
A: Existing project files attribute the local CSV to the NASA Exoplanet
Archive, and the dashboard links to the Archive. The supplied CSV does not
record its exact table, API query/download URL, or retrieval date. The
current pipeline reproducibly reads that local snapshot with pandas; I
cannot claim the earlier collection method.

**Q: How many records and fields were in the input?**  
A: The supplied snapshot contains 6,451 rows and 703 columns. The analysis
extract keeps 13 fields; clustering uses three.

**Q: Did cleaning remove records or values?**  
A: It retained all 6,451 named, unique planet records in this snapshot.
There were no duplicate names, invalid numeric strings, infinities, or
physically invalid values in the selected columns. The cleaner records these
checks and retains IQR outliers. In the clustering step only, four rows with
all three model features missing cannot be assigned and are excluded.

**Q: How are missing values handled?**  
A: The cleaned dataset preserves missing values. For K-Means, missing model
features among the other 6,447 records are replaced with a median learned by
`SimpleImputer` inside the persisted pipeline. That affects 608 cells in
this snapshot. Missing values are not silently replaced in the source or
cleaned output.

### Data mining and evaluation

**Q: Why use K-Means?**  
A: The chosen inputs are three continuous numerical properties, and there
are thousands of usable records. K-Means is efficient, provides centroids,
and produces useful inertia and assignments for profile comparison. Median
imputation and standardization are included. Its assumptions and
outlier-sensitivity make the results exploratory.

**Q: Why standardize the features?**  
A: Radius, mass, and temperature use different scales. Standardization puts
them on comparable centered/unit-variance scales for Euclidean distances.
It does not remove skew or make outliers harmless.

**Q: Why is K=4 used?**  
A: It was not assumed. The pipeline evaluated K=2 through K=8. K=4 had the
largest sampled silhouette score, 0.5328, in this run. The result is only
the top candidate in this tested range and is not a scientific taxonomy.

**Q: What do inertia and silhouette measure?**  
A: Inertia is within-cluster sum of squared distances and falls as K grows,
so I inspect its elbow rather than minimizing it blindly. Silhouette
compares within-cluster cohesion and nearest-other-cluster separation; it
ranges from -1 to 1, with larger usually indicating better separation. The
reported score uses a fixed 2,000-record sample of the fitted dataset, so it
is an internal score, not a holdout result.

**Q: Why also mention hierarchical clustering and DBSCAN?**  
A: Hierarchical clustering can reveal nested group structure but can be
costly at this row count and needs a cut level. DBSCAN can identify
non-spherical dense groups and noise without specifying K, but depends on
density parameters and may struggle with varying density. They are
methodological alternatives; this run did not claim to fit or benchmark
them.

**Q: Are these four scientifically accepted types of planets?**  
A: No. Cluster IDs are arbitrary, exploratory group labels derived from
three selected recorded features. They do not prove composition,
habitability, or life.

### Interpretation and decision support

**Q: What pattern did you observe?**  
A: In this run cluster 0 has a lower median radius (2.26 Earth radii) and
mass (5.99 Earth masses) than the other groups; cluster 2 has the highest
median equilibrium temperature (1,598 K); cluster 3 has the highest median
mass (4,865.48 Earth masses). These are computed summary observations, not
causal claims or confirmed physical classes.

**Q: What is PCA doing in the dashboard?**  
A: PCA projects the three standardized features into two dimensions for
display. The two components explain about 48.02% and 33.85% of variance
(81.87% combined). The original K-Means model still uses all three
standardized features.

**Q: How can researchers use the groups?**  
A: They can use the groups to organize records for source-paper review or
additional observation planning, then apply independent astrophysical
criteria. Cluster membership alone is not a target-priority or habitability
score.

### Implementation and limitations

**Q: How does the dashboard obtain its data?**  
A: The static JavaScript frontend sends HTTP requests to FastAPI. The API
reads generated CSV/JSON outputs and returns summary statistics, filtered
planet records, evaluation values, profiles, and PCA coordinates. A missing
required output is reported as a service-unavailable API response instead
of being presented as valid results.

**Q: How do you reproduce it?**  
A: From the project root, run `python -m backend.preprocess`, then
`python -m models.exoplanet_clustering`, run
`python -m unittest discover -s tests -v`, start
`python -m uvicorn backend.main:app --reload`, and serve the frontend with
`python -m http.server 5500 --directory frontend`.

**Q: What are the main limitations?**  
A: Source-query provenance is missing; exoplanet observations are subject to
selection/publication bias; some features are missing and imputed; mass and
other values are skewed; K-Means is sensitive to outliers and feature
choice; K was compared only from 2 to 8; and the silhouette is a sample-based
in-sample measure. Unsupervised results do not prove habitability or life.
