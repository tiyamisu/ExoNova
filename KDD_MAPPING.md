# KDD-AAT1 Mapping — ExoNova

## Evidence basis and mapping limits

This mapping reflects the implementation and saved data artifacts in this project, not claims copied from a report. The requested KDD-AAT1 template was not present in the uploaded project folder during the audit. Since CO, PO, and PSO identifiers and wording vary by institution/course version, exact outcome-number mapping cannot be responsibly completed without that document. The tables below separate implemented KDD evidence from outcome items that still require the official template.

## KDD process mapping

| KDD-AAT1 stage | Implemented evidence | How to demonstrate it | Status |
|---|---|---|---|
| Data collection / source identification | `data/raw/exoplanets.csv`; README and technical report record archive attribution and provenance limitations; source SHA-256 is computed during preprocessing. | Show Dataset Lab provenance note and snapshot fingerprint in processing report. | Implemented for the supplied snapshot; exact table, query and retrieval date are unknown. |
| Data selection | `DATA_COLUMNS` in `backend/preprocess.py` selects 13 fields from 703. | Show field table and selection counts in Dataset Lab. | Implemented. |
| Data cleaning | Numeric conversion, blank-name normalization, missing-name and duplicate-name handling, non-finite/selected invalid-value treatment. | Show the generated preprocessing summary and test for raw preservation. | Implemented. |
| Data preprocessing / transformation | Missingness audit, IQR flags without deletion, median imputation and StandardScaler inside the K-Means pipeline. | Show missing-value counts, flags, and the 608 imputed feature cells. | Implemented; imputation applies only to model inputs. |
| Data integration | One supplied file is used; no source joins. | Explain why multi-source integration is not applicable in the current data contract. | Not applicable to this version. |
| Data mining | Deterministic K-Means evaluates K=2…8 on radius, mass parameter, equilibrium temperature. | Show candidate-K chart and `clustering_evaluation.json`. | Implemented. |
| Pattern evaluation | Full-usable-set inertia, reproducible sampled silhouette, observed profiles, PCA variance. | Explain K=4 leads only within tested range; silhouette is internal, not accuracy. | Implemented with limitations stated. |
| Knowledge presentation | FastAPI and frontend overview, Dataset Lab, charts, heatmap, profiles, explorer, details and comparisons. | Follow `DEMO_SCRIPT.md`. | Implemented. |
| Decision support | Exploratory groups and measurements organize further record review. Irradiation context is displayed without habitability scoring. | Demonstrate Context and point to evidence/limitation copy. | Bounded exploratory support; no validated priority score. |

## Course outcomes CO1, CO2, CO3

| Template item | Evidence available in this project | Mapping status |
|---|---|---|
| CO1 | Data selection, quality audit, cleaning and preprocessing artifacts/tests. | Insert the official CO1 wording and verify this evidence against it. |
| CO2 | K-Means implementation, candidate evaluation, correlation calculation, pattern interpretation. | Insert the official CO2 wording and verify this evidence against it. |
| CO3 | FastAPI application, interactive visualization, explanation of results and scientific limitations. | Insert the official CO3 wording and verify this evidence against it. |

These are evidence groupings only; they do not assert official course-outcome attainment before the template is checked.

## Program outcomes and program-specific outcomes

The actual PO/PSO identifiers and definitions are template-dependent and unavailable. Use the official template to select only outcomes that directly match evidence such as data engineering, analytical method selection, software integration, communication, and ethical/scientific interpretation. Do not assign PO/PSO numbers or contribution levels from memory. Record the specific implemented feature and demonstration for each selected outcome.

## Sustainable Development Goals

| Potential relationship | Justification and boundary |
|---|---|
| SDG 4 — Quality Education (indirect educational contribution) | The project provides a teaching/demo artifact for reproducible data cleaning, data mining, evaluation, visualization, and scientific communication. It is not itself an SDG 4 intervention or measured educational-outcome study. |
| Other SDGs | No direct contribution is claimed. Exoplanet catalog exploration does not by itself establish a contribution to an SDG target. Add another SDG only if the course template and a defensible direct relationship support it. |

## Report-completion checklist

- Replace CO/PO/PSO placeholders with the exact wording and identifiers from the official KDD-AAT1 template.
- Follow the template's required mapping symbols, attainment criteria, and evidence format.
- Keep the archive table and retrieval date marked unknown unless the original acquisition record is found.
- Do not report accuracy for the unsupervised model.
- Do not state that any planet is habitable or that cluster IDs are confirmed planet classes.
- Tie every final claimed outcome to an implemented feature and executed evidence.
