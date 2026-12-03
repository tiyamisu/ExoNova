# ExoNova — Demonstration Script

**Target length:** 8–10 minutes. Start the application with ` .\start_exonova.ps1` before presenting. Keep the dashboard open at `http://127.0.0.1:5500`.

## 1. Introduce the problem (45 seconds)

**Action:** Show the landing headline and Overview.

**Say:** “Astronomical catalogs contain thousands of records and many measurements, but values are missing and measured on different scales. ExoNova demonstrates a KDD workflow that makes the data preparation and exploratory patterns visible. It is designed to organize further research review, not to decide whether life exists.”

## 2. State the project objective and provenance (45 seconds)

**Action:** Point to the overview record count and data-source note.

**Say:** “We use the project-provided snapshot, which has 6,451 records and 703 source columns. The existing materials attribute it to the NASA Exoplanet Archive. The downloaded table, query, and retrieval date are missing, so we preserve that provenance limitation instead of guessing.”

## 3. Demonstrate preprocessing (1 minute)

**Action:** Select **Dataset lab**. Point to raw records, missing cells, selected fields, processed records, excluded model rows, and imputed feature cells. Scroll to the selected-field table.

**Say:** “The application reports what the preprocessing code actually did. It retains 13 fields in a separate processed extract, records missingness and outlier flags, and keeps the raw CSV unchanged. For clustering only, four rows have no values in any model feature and 608 missing feature cells in the remaining rows are median-imputed inside the pipeline. Potential statistical outliers are reported, not automatically removed.”

## 4. Show how relationships are explored (1 minute)

**Action:** Select **Overview** or scroll to the visual analytics section. Show discovery-method and radius charts, then the correlation heatmap.

**Say:** “These charts come from the snapshot. The heatmap uses pairwise observed values without imputation; hover over a cell to see the pair count. The short list above the heatmap is calculated from the strongest absolute Pearson coefficients in this run. Correlation does not establish causation.”

## 5. Explain the clustering method (1 minute)

**Action:** Select **Discovery**. Show the candidate K chart and the evaluation summary.

**Say:** “K-Means groups records using planetary radius, mass parameter, and equilibrium temperature. We median-impute remaining values and standardize the features so their original units do not directly dominate Euclidean distance. The run tests K from 2 through 8. K=4 has the highest sampled silhouette in this tested range. This is an internal score on the fitted dataset, not model accuracy on new planets.”

## 6. Explain one pattern (1 minute)

**Action:** Show cluster cards, profile table, and PCA view.

**Say:** “Each cluster is a data-driven group, not a scientific planet type. The profile table gives means, medians, and the count of observed measurements. PCA compresses the three standardized inputs to two display dimensions; it is a visualization, not the clustering input.”

Use a measured example: “In the saved run, Cluster 0 has a median radius of 2.26 Earth radii and median mass parameter of 5.99 Earth masses. Cluster 2 has the highest median equilibrium temperature in the profile table. These summaries describe this snapshot and do not explain how a planet formed.”

## 7. Handle habitability accurately (45 seconds)

**Action:** Select **Context**.

**Say:** “This snapshot reports insolation flux for 5,855 records. Insolation is relative to Earth’s received flux, and it is one piece of context. It does not include all the evidence needed to determine atmospheric or surface conditions. The app intentionally shows the measurement and its limitations instead of assigning a habitability score. A separate flag identifies records whose confirmation status has been questioned; it does not classify the rest as candidates or confirmed.”

## 8. Explore and compare records (1.5 minutes)

**Action:** Select **Explorer**. Search a visible planet name or use a radius/mass range. Change the discovery method or sort order. Click a planet name to open details. Check two records and choose **Compare selected**.

**Say:** “The controls filter the actual cleaned table. Missing attributes remain ‘not reported.’ Detail and comparison show the catalog values with their field names and units. The comparison is descriptive, so it does not choose a better or more habitable planet.”

## 9. Close with KDD value (30 seconds)

**Action:** Return to Overview.

**Say:** “The contribution is the reproducible path from source selection and cleaning to transformed analysis, evaluated clustering, and interpretable presentation. The results can help people decide what to inspect next, while keeping the evidence and limitations in view.”

## If asked during viva

- **Why K-Means?** It is a practical unsupervised baseline for thousands of numerical records and produces interpretable centroids/profiles. It is sensitive to skew, outliers, and feature selection.
- **Is 0.5328 accuracy?** No. It is sampled silhouette on the fitted dataset.
- **Why K=4?** It is the highest silhouette among the evaluated K=2…8 values in this saved run, not a universal optimum.
- **Did cleaning remove outliers?** No. It records IQR flags and leaves them for review.
- **Did you build a habitability classifier?** No. The available irradiation field is context, not enough to infer habitability.
- **Does the data distinguish candidates?** The selected fields do not contain a verified candidate/confirmed disposition. A separate confirmation-questioned flag is shown only as a caution indicator.
- **What is the main provenance limit?** The exact archive table/query and retrieval date were not retained with the supplied CSV.
