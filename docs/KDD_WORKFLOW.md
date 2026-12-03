# ExoNova KDD workflow

```mermaid
flowchart LR
    A["Selection<br/>Local archive-attributed CSV<br/>6,451 rows × 703 fields"]
    B["Cleaning<br/>Select 13 fields; coerce numeric values;<br/>validate binary confirmation-questioned flag;<br/>retain potential outliers"]
    C["Transformation<br/>Median imputation → standardization<br/>for radius, mass, equilibrium temperature"]
    D["Data mining<br/>K-Means candidates K=2…8<br/>fixed random seed"]
    E["Evaluation<br/>Inertia elbow + sampled silhouette<br/>compare candidates"]
    F["Interpretation<br/>Cluster profiles + 2D PCA<br/>exploratory patterns only"]
    G["Decision support<br/>Prioritize records for follow-up review;<br/>not a habitability or life classifier"]
    H["Deployment<br/>Persist model and computed outputs;<br/>FastAPI → ExoNova dashboard"]

    A --> B --> C --> D --> E --> F --> G
    D --> H
    E --> H
    F --> H
```

## Stage notes

1. **Selection:** use the project-provided `data\raw\exoplanets.csv` snapshot.
   The project attributes it to the NASA Exoplanet Archive, but its original
   download URL, table/query, and retrieval date are not embedded in the file.
2. **Cleaning:** preserve the raw file, retain one row per non-empty planet
   name, coerce numeric fields, validate the 0/1 confirmation-questioned
   flag, make non-finite and selected physically invalid values missing, and
   report IQR outliers without deleting them. The flag does not mean
   confirmed-versus-candidate disposition.
3. **Transformation:** for clustering only, discard records missing all three
   selected features; median-impute the remaining missing feature values and
   standardize all three inputs in a scikit-learn pipeline.
4. **Data mining:** fit deterministic K-Means models over candidate cluster
   counts K=2 through K=8.
5. **Evaluation:** compare full-data inertia and silhouette score computed on
   a fixed-size, reproducible sample. These are internal, in-sample measures.
6. **Interpretation:** inspect raw-scale medians and means by cluster and
   visualize the standardized feature space in two principal components.
7. **Decision support:** use groups to organize further review of measured
   properties. A researcher must consult source papers and additional
   astrophysical evidence before drawing scientific conclusions.
8. **Context exploration:** inspect recorded `pl_insol` values in Earth-flux
   units (5,855 reported in this snapshot). This is irradiation context, not
   a habitable-zone or habitability classification.
