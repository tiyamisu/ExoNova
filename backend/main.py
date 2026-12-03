import json
import re
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response


app = FastAPI(title="ExoNova Exoplanet Intelligence API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_FILE = BASE_DIR / "data" / "raw" / "exoplanets.csv"
DATA_FILE = BASE_DIR / "data" / "processed" / "exoplanets_cleaned.csv"
SUMMARY_FILE = BASE_DIR / "data" / "processed" / "preprocessing_summary.json"
SCHEMA_FILE = BASE_DIR / "data" / "processed" / "source_schema.csv"
CLUSTER_FILE = BASE_DIR / "data" / "processed" / "exoplanets_clustered.csv"
EVALUATION_FILE = BASE_DIR / "data" / "processed" / "clustering_evaluation.json"
PROFILE_FILE = BASE_DIR / "data" / "processed" / "cluster_profiles.csv"
PCA_FILE = BASE_DIR / "data" / "processed" / "pca_coordinates.csv"

PLANET_COLUMNS = [
    "pl_name",
    "discoverymethod",
    "disc_year",
    "pl_orbper",
    "pl_rade",
    "pl_bmasse",
    "pl_eqt",
    "pl_orbeccen",
    "st_teff",
    "st_mass",
    "sy_dist",
    "pl_insol",
    "pl_controv_flag",
]
PLANET_TABLE_COLUMNS = [
    "pl_name",
    "discoverymethod",
    "disc_year",
    "pl_orbper",
    "pl_rade",
    "pl_bmasse",
    "pl_eqt",
    "pl_insol",
    "pl_controv_flag",
]
PLANET_DETAIL_COLUMNS = PLANET_COLUMNS
NUMERIC_FILTERS = {
    "disc_year": "Discovery year",
    "pl_orbper": "Orbital period (days)",
    "pl_rade": "Planet radius (Earth radii)",
    "pl_bmasse": "Planet mass parameter (Earth masses)",
    "pl_eqt": "Equilibrium temperature (K)",
    "pl_orbeccen": "Orbital eccentricity",
    "st_teff": "Host-star effective temperature (K)",
    "st_mass": "Host-star mass (solar masses)",
    "sy_dist": "System distance (parsecs)",
    "pl_insol": "Insolation flux (Earth flux)",
    "pl_controv_flag": "Confirmation questioned flag",
}
CLUSTER_COLUMNS = ["cluster", "pl_name", "pl_rade", "pl_bmasse", "pl_eqt"]
PROFILE_COLUMNS = [
    "cluster",
    "planet_count",
    "pl_rade_observed_count",
    "pl_rade_mean",
    "pl_rade_median",
    "pl_rade_std",
    "pl_bmasse_observed_count",
    "pl_bmasse_mean",
    "pl_bmasse_median",
    "pl_bmasse_std",
    "pl_eqt_observed_count",
    "pl_eqt_mean",
    "pl_eqt_median",
    "pl_eqt_std",
]
PCA_COLUMNS = ["pl_name", "cluster", "component_1", "component_2"]

FIELD_METADATA = {
    "pl_name": ("Planet name", "Name most commonly used for the planet in the literature.", "—"),
    "discoverymethod": ("Discovery method", "Method by which the planet was first identified.", "Category"),
    "disc_year": ("Discovery year", "Year the planet was discovered.", "Year"),
    "pl_orbper": ("Orbital period", "Time the planet takes to complete one orbit around its host star or system.", "days"),
    "pl_rade": ("Planet radius", "Planetary radius relative to Earth's radius.", "Earth radii"),
    "pl_bmasse": ("Planet mass parameter", "Planetary mass or mass parameter as recorded in the source catalog.", "Earth masses"),
    "pl_eqt": ("Equilibrium temperature", "Estimated equilibrium temperature; not a measured surface temperature.", "K"),
    "pl_orbeccen": ("Orbital eccentricity", "Amount by which the orbit deviates from a perfect circle.", "Dimensionless"),
    "st_teff": ("Host-star effective temperature", "Effective temperature of the host star.", "K"),
    "st_mass": ("Host-star mass", "Mass of the host star relative to the Sun.", "Solar masses"),
    "sy_dist": ("System distance", "Distance to the planetary system.", "parsecs"),
    "pl_insol": ("Insolation flux", "Incident stellar flux relative to the flux received by Earth.", "Earth flux"),
    "pl_controv_flag": ("Confirmation questioned flag", "Flag indicating that the planet's confirmation status has been questioned in published literature.", "0/1 flag"),
}


@lru_cache(maxsize=1)
def load_raw_source() -> pd.DataFrame:
    if not RAW_FILE.is_file():
        raise HTTPException(status_code=503, detail="The supplied raw snapshot is not available.")
    return pd.read_csv(RAW_FILE, low_memory=False)


def normalize_planet_name(value: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value).casefold())


def load_data(
    file_path: Path | None = None,
    required_columns: list[str] | None = None,
) -> pd.DataFrame:
    file_path = Path(file_path or DATA_FILE)
    if not file_path.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"Required dataset is missing: {file_path.name}. Run the data pipeline first.",
        )

    if file_path.stat().st_size == 0:
        return pd.DataFrame(columns=required_columns or [])
    try:
        frame = pd.read_csv(file_path)
    except pd.errors.EmptyDataError:
        return pd.DataFrame(columns=required_columns or [])

    missing_columns = [
        column for column in (required_columns or []) if column not in frame
    ]
    if missing_columns:
        raise HTTPException(
            status_code=503,
            detail=f"Dataset {file_path.name} is missing required columns: {missing_columns}",
        )
    return frame


def _numeric(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors="coerce").replace(
        [float("inf"), float("-inf")],
        float("nan"),
    )


def _mean_or_none(series: pd.Series) -> float | None:
    values = _numeric(series).dropna()
    return round(float(values.mean()), 2) if not values.empty else None


def _read_json(file_path: Path) -> dict[str, Any]:
    if not file_path.is_file():
        raise HTTPException(
            status_code=503,
            detail="Clustering results are not available. Run the analysis pipeline first.",
        )
    with file_path.open(encoding="utf-8") as file:
        return json.load(file)


@app.get("/")
def home() -> dict[str, str]:
    return {"message": "ExoNova Exoplanet Intelligence API is running."}


@app.get("/api/summary")
def summary() -> dict[str, int | float | None]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    return {
        "total_planets": int(len(frame)),
        "discovery_methods": int(frame["discoverymethod"].nunique()),
        "average_radius": _mean_or_none(frame["pl_rade"]),
        "average_mass": _mean_or_none(frame["pl_bmasse"]),
        "average_temperature": _mean_or_none(frame["pl_eqt"]),
        "records_flagged_confirmation_questioned": int(
            (_numeric(frame["pl_controv_flag"]) == 1).sum()
        ),
    }


@app.get("/api/dataset")
def dataset_audit() -> dict[str, Any]:
    """Expose the preprocessing record and selected-field schema to the UI."""
    if not SUMMARY_FILE.is_file() or not SCHEMA_FILE.is_file():
        raise HTTPException(
            status_code=503,
            detail="Dataset audit files are missing. Run the preprocessing pipeline first.",
        )
    with SUMMARY_FILE.open(encoding="utf-8") as file:
        audit = json.load(file)
    schema = pd.read_csv(SCHEMA_FILE)
    selected = set(audit.get("selected_columns", []))
    fields = schema[schema["column"].isin(selected)].copy()
    fields = fields.astype(object).where(pd.notna(fields), None)
    return {
        "raw_rows": audit.get("raw_rows"),
        "raw_file_sha256": audit.get("raw_file_sha256"),
        "preprocessing_completed_utc": audit.get("preprocessing_completed_utc"),
        "raw_columns": audit.get("raw_columns"),
        "raw_missing_cells": int(sum(audit.get("raw_missing_values_by_column", {}).values())),
        "raw_fully_duplicate_rows": audit.get("raw_fully_duplicate_rows"),
        "selected_columns": audit.get("selected_columns", []),
        "selected_rows": audit.get("selected_rows_before_cleaning"),
        "processed_rows": audit.get("processed_rows"),
        "missing_values_before": audit.get("missing_values_before", {}),
        "missing_values_after": audit.get("missing_values_after", {}),
        "coercions": audit.get("numeric_values_coerced_to_missing", {}),
        "infinities_replaced": audit.get("infinite_values_replaced_with_missing", {}),
        "invalid_values_replaced": audit.get("physically_invalid_values_replaced_with_missing", {}),
        "missing_names_removed": audit.get("missing_planet_names_removed"),
        "duplicate_names_removed": audit.get("duplicate_planet_names_removed"),
        "outlier_flags": audit.get("possible_iqr_outliers_retained", {}),
        "fields": fields.to_dict(orient="records"),
        "confirmation_questioned_count": int(
            (_numeric(load_data(required_columns=PLANET_COLUMNS)["pl_controv_flag"]) == 1).sum()
        ),
        "model_features": ["pl_rade", "pl_bmasse", "pl_eqt"],
        "model_rows_excluded_all_features_missing": _read_json(EVALUATION_FILE).get(
            "rows_excluded_all_features_missing"
        ) if EVALUATION_FILE.is_file() else None,
        "model_imputed_feature_values": _read_json(EVALUATION_FILE).get(
            "imputed_feature_values"
        ) if EVALUATION_FILE.is_file() else None,
    }


@app.get("/api/data-dictionary")
def data_dictionary() -> dict[str, Any]:
    """Return data-backed metadata for every source attribute in the supplied CSV."""
    if not SCHEMA_FILE.is_file():
        raise HTTPException(status_code=503, detail="The source schema is missing. Run preprocessing first.")
    schema = pd.read_csv(SCHEMA_FILE).fillna({"column": "", "pandas_dtype": "unknown"})
    source = load_raw_source()
    if len(source.columns) != len(schema):
        raise HTTPException(status_code=503, detail="The raw snapshot and saved source schema do not match.")
    analyzed = set(PLANET_COLUMNS)
    model_features = {"pl_rade", "pl_bmasse", "pl_eqt"}
    attributes = []
    for item in schema.to_dict(orient="records"):
        name = str(item["column"])
        if name not in source.columns:
            continue
        values = source[name]
        observed = values.dropna()
        example: Any = None if observed.empty else observed.iloc[0]
        if example is not None and hasattr(example, "item"):
            example = example.item()
        if pd.isna(example) if example is not None else False:
            example = None
        label, description, unit = FIELD_METADATA.get(
            name,
            (name.replace("_", " ").strip().title(), "Definition and unit are not included in the supplied project metadata.", "Not documented"),
        )
        missing = int(item["missing_count"])
        attributes.append({
            "column": name,
            "label": label,
            "description": description,
            "unit": unit,
            "dtype": str(item["pandas_dtype"]),
            "example": example,
            "missing_count": missing,
            "missing_percent": round(missing / len(source) * 100, 2) if len(source) else None,
            "in_analysis": name in analyzed,
            "in_clustering": name in model_features,
            "metadata_source": "NASA Exoplanet Archive field definition matched by column name" if name in FIELD_METADATA else "Not documented in supplied project metadata",
        })
    return {"records": int(len(source)), "attribute_count": len(attributes), "attributes": attributes}


@app.get("/api/dataset-preview")
def dataset_preview(
    search: str = "",
    sort_by: str = "pl_name",
    sort_order: str = Query(default="asc", pattern="^(asc|desc)$"),
    limit: int = Query(default=10, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    query = search.strip()
    if query:
        normalized = normalize_planet_name(query)
        names = frame["pl_name"].astype("string")
        mask = names.str.contains(query, case=False, na=False, regex=False)
        if normalized:
            mask |= names.map(normalize_planet_name) .eq(normalized)
        frame = frame[mask]
    if sort_by not in PLANET_COLUMNS:
        raise HTTPException(status_code=422, detail=f"Unsupported sort field: {sort_by}")
    frame = frame.sort_values(sort_by, ascending=sort_order == "asc", na_position="last", kind="mergesort")
    total = len(frame)
    rows = frame.iloc[offset:offset + limit].astype(object).where(pd.notna(frame.iloc[offset:offset + limit]), None)
    return {"total": int(total), "fields": PLANET_COLUMNS, "records": rows.to_dict(orient="records")}


@app.get("/api/dataset-preview.csv")
def dataset_preview_csv(search: str = "", sort_by: str = "pl_name", sort_order: str = "asc") -> Response:
    frame = load_data(required_columns=PLANET_COLUMNS)
    query = search.strip()
    if query:
        names = frame["pl_name"].astype("string")
        mask = names.str.contains(query, case=False, na=False, regex=False)
        normalized = normalize_planet_name(query)
        if normalized:
            mask |= names.map(normalize_planet_name).eq(normalized)
        frame = frame[mask]
    if sort_by not in PLANET_COLUMNS or sort_order not in {"asc", "desc"}:
        raise HTTPException(status_code=422, detail="Unsupported preview sort selection.")
    frame = frame.sort_values(sort_by, ascending=sort_order == "asc", na_position="last", kind="mergesort")
    return Response(frame.to_csv(index=False), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=exonova-filtered-dataset.csv"})


@app.get("/api/correlations.csv")
def correlation_csv() -> Response:
    result = correlations()
    table = pd.DataFrame(result["correlation"], index=result["fields"], columns=result["fields"])
    return Response(table.to_csv(index_label="attribute"), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=exonova-correlation-matrix.csv"})


@app.get("/api/discovery-methods")
def discovery_methods() -> dict[str, list[Any]]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    counts = frame["discoverymethod"].dropna().value_counts().head(10)
    return {
        "labels": counts.index.tolist(),
        "values": counts.astype(int).tolist(),
    }


@app.get("/api/planet-sizes")
def planet_sizes() -> dict[str, list[Any]]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    radius = _numeric(frame["pl_rade"]).dropna()
    if radius.empty:
        return {"labels": [], "values": []}

    radius = radius[radius <= radius.quantile(0.99)]
    if radius.empty:
        return {"labels": [], "values": []}
    counts, edges = pd.cut(radius, bins=30, retbins=True, include_lowest=True)
    histogram = counts.value_counts(sort=False)
    return {
        "labels": [
            f"{edges[index]:.1f}–{edges[index + 1]:.1f}"
            for index in range(len(edges) - 1)
        ],
        "values": histogram.astype(int).tolist(),
    }


@app.get("/api/planets")
def get_planets(
    search: str = "",
    method: str = "",
    min_radius: float | None = None,
    max_radius: float | None = None,
    min_mass: float | None = None,
    max_mass: float | None = None,
    min_period: float | None = None,
    max_period: float | None = None,
    min_temperature: float | None = None,
    max_temperature: float | None = None,
    min_insolation: float | None = None,
    max_insolation: float | None = None,
    min_stellar_temperature: float | None = None,
    max_stellar_temperature: float | None = None,
    min_stellar_mass: float | None = None,
    max_stellar_mass: float | None = None,
    sort_by: str = "pl_name",
    sort_order: str = Query(default="asc", pattern="^(asc|desc)$"),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    frame = load_data(required_columns=PLANET_TABLE_COLUMNS)
    filters = [
        ("pl_rade", min_radius, max_radius),
        ("pl_bmasse", min_mass, max_mass),
        ("pl_orbper", min_period, max_period),
        ("pl_eqt", min_temperature, max_temperature),
        ("pl_insol", min_insolation, max_insolation),
        ("st_teff", min_stellar_temperature, max_stellar_temperature),
        ("st_mass", min_stellar_mass, max_stellar_mass),
    ]
    for column, lower, upper in filters:
        if lower is not None and upper is not None and lower > upper:
            raise HTTPException(status_code=422, detail=f"Minimum {column} cannot exceed maximum.")
    if search:
        query = search.strip()
        names = frame["pl_name"].astype("string")
        mask = names.str.contains(query, case=False, na=False, regex=False)
        normalized = normalize_planet_name(query)
        if normalized:
            mask |= names.map(normalize_planet_name).eq(normalized)
        frame = frame[mask]
    if method:
        frame = frame[frame["discoverymethod"] == method]

    for column, lower, upper in filters:
        values = _numeric(frame[column])
        if lower is not None:
            frame = frame[values >= lower]
            values = _numeric(frame[column])
        if upper is not None:
            frame = frame[values <= upper]

    if sort_by not in PLANET_DETAIL_COLUMNS:
        raise HTTPException(status_code=422, detail=f"Unsupported sort field: {sort_by}")
    frame = frame.sort_values(
        sort_by,
        ascending=sort_order == "asc",
        na_position="last",
        kind="mergesort",
    )

    total = len(frame)
    selected = frame[PLANET_TABLE_COLUMNS].iloc[offset : offset + limit]
    selected = selected.astype(object).where(pd.notna(selected), None)
    return {"total": int(total), "planets": selected.to_dict(orient="records")}


@app.get("/api/planets/{planet_name}")
def get_planet(planet_name: str) -> dict[str, Any]:
    frame = load_data(required_columns=PLANET_DETAIL_COLUMNS)
    matches = frame[frame["pl_name"].astype("string").str.casefold() == planet_name.casefold()]
    if matches.empty:
        raise HTTPException(status_code=404, detail="Planet record was not found.")
    record = matches.iloc[0].astype(object).where(pd.notna(matches.iloc[0]), None)
    return {"planet": record.to_dict(), "measurement_note": "Missing catalog measurements are returned as null; equilibrium temperature is not surface temperature."}


@app.get("/api/planets/{planet_name}/profile")
def get_full_planet_profile(planet_name: str) -> dict[str, Any]:
    """Return all available raw snapshot fields for a catalogue record."""
    frame = load_raw_source()
    if "pl_name" not in frame.columns:
        raise HTTPException(status_code=503, detail="The raw source does not contain a planet-name field.")
    target = normalize_planet_name(planet_name)
    names = frame["pl_name"].astype("string")
    match = names.map(normalize_planet_name).eq(target)
    if not bool(match.any()):
        raise HTTPException(status_code=404, detail="No exoplanet with that name exists in this supplied catalogue snapshot.")
    row = frame.loc[match].iloc[0]
    attributes = []
    for column, value in row.items():
        if pd.isna(value):
            value = None
        elif hasattr(value, "item"):
            value = value.item()
        metadata = FIELD_METADATA.get(str(column))
        attributes.append({
            "column": str(column),
            "label": metadata[0] if metadata else str(column).replace("_", " ").title(),
            "description": metadata[1] if metadata else "Definition is not included in the supplied project metadata.",
            "unit": metadata[2] if metadata else "Not documented",
            "value": value,
        })
    return {
        "name": str(row["pl_name"]),
        "attribute_count": len(attributes),
        "reported_count": sum(item["value"] is not None for item in attributes),
        "attributes": attributes,
        "measurement_note": "This profile is read from the original snapshot. Null values were not reported; definitions and units are shown only when included in project metadata. Equilibrium temperature is not a surface-temperature measurement.",
    }


@app.get("/api/compare")
def compare_planets(names: str = Query(min_length=1)) -> dict[str, Any]:
    requested = list(dict.fromkeys(name.strip() for name in names.split(",") if name.strip()))
    if not 2 <= len(requested) <= 4:
        raise HTTPException(status_code=422, detail="Select between two and four planet names.")
    frame = load_data(required_columns=PLANET_DETAIL_COLUMNS)
    lookup = {str(name).casefold(): row for name, (_, row) in zip(
        frame["pl_name"], frame.iterrows()
    )}
    found = []
    missing = []
    for name in requested:
        row = lookup.get(name.casefold())
        if row is None:
            missing.append(name)
        else:
            found.append(row.astype(object).where(pd.notna(row), None).to_dict())
    return {"planets": found, "not_found": missing, "fields": PLANET_DETAIL_COLUMNS}


@app.get("/api/correlations")
def correlations() -> dict[str, Any]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    columns = ["pl_orbper", "pl_rade", "pl_bmasse", "pl_eqt", "pl_insol", "pl_orbeccen", "st_teff", "st_mass", "sy_dist"]
    values = frame[columns].apply(_numeric)
    corr = values.corr(method="pearson", min_periods=3)
    counts = pd.DataFrame(index=columns, columns=columns, dtype="int64")
    for left in columns:
        for right in columns:
            counts.loc[left, right] = int(values[[left, right]].dropna().shape[0])
    relationships = []
    for row_index, left in enumerate(columns):
        for column_index in range(row_index + 1, len(columns)):
            right = columns[column_index]
            coefficient = corr.loc[left, right]
            if pd.notna(coefficient):
                relationships.append({
                    "left": left,
                    "right": right,
                    "pearson_r": float(coefficient),
                    "pair_count": int(counts.loc[left, right]),
                })
    relationships.sort(key=lambda item: abs(item["pearson_r"]), reverse=True)
    return {
        "fields": columns,
        "correlation": corr.astype(object).where(pd.notna(corr), None).values.tolist(),
        "pair_counts": counts.astype(int).values.tolist(),
        "method": "Pearson correlation using pairwise complete observed values; no imputation.",
        "largest_absolute_correlations": relationships[:3],
    }


@app.get("/api/methods")
def get_methods() -> dict[str, list[str]]:
    frame = load_data(required_columns=PLANET_COLUMNS)
    methods = sorted(frame["discoverymethod"].dropna().astype(str).unique().tolist())
    return {"methods": methods}


@app.get("/api/habitability-context")
def habitability_context() -> dict[str, Any]:
    """Summarize recorded irradiation without classifying habitability."""
    frame = load_data(required_columns=PLANET_COLUMNS)
    flux = _numeric(frame["pl_insol"]).dropna()
    return {
        "attribute": "pl_insol",
        "unit": "Earth flux",
        "record_count": int(len(frame)),
        "reported_count": int(len(flux)),
        "missing_count": int(frame["pl_insol"].isna().sum()),
        "median": None if flux.empty else float(flux.median()),
        "q25": None if flux.empty else float(flux.quantile(0.25)),
        "q75": None if flux.empty else float(flux.quantile(0.75)),
        "min": None if flux.empty else float(flux.min()),
        "max": None if flux.empty else float(flux.max()),
        "confirmation_questioned_count": int((_numeric(frame["pl_controv_flag"]) == 1).sum()),
        "interpretation": (
            "Recorded stellar irradiation is context for further study, not a habitable-zone, "
            "habitability, or life classification. Atmospheric composition, climate, and other "
            "planetary conditions are not established by this dataset."
        ),
    }


@app.get("/api/clusters")
def get_clusters() -> dict[str, list[Any]]:
    frame = load_data(CLUSTER_FILE, CLUSTER_COLUMNS)
    if frame.empty:
        return {
            "labels": [],
            "counts": [],
            "average_radius": [],
            "average_mass": [],
            "average_temperature": [],
        }

    summary_frame = frame.groupby("cluster", sort=True).agg(
        planet_count=("pl_name", "count"),
        average_radius=("pl_rade", "mean"),
        average_mass=("pl_bmasse", "mean"),
        average_temperature=("pl_eqt", "mean"),
    ).reset_index()
    return {
        "labels": [f"Cluster {int(cluster)}" for cluster in summary_frame["cluster"]],
        "counts": summary_frame["planet_count"].astype(int).tolist(),
        "average_radius": [
            None if pd.isna(value) else round(float(value), 2)
            for value in summary_frame["average_radius"]
        ],
        "average_mass": [
            None if pd.isna(value) else round(float(value), 2)
            for value in summary_frame["average_mass"]
        ],
        "average_temperature": [
            None if pd.isna(value) else round(float(value), 2)
            for value in summary_frame["average_temperature"]
        ],
    }


@app.get("/api/clustering-evaluation")
def clustering_evaluation() -> dict[str, Any]:
    return _read_json(EVALUATION_FILE)


@app.get("/api/cluster-profiles")
def cluster_profiles() -> dict[str, list[dict[str, Any]]]:
    frame = load_data(PROFILE_FILE, PROFILE_COLUMNS)
    profiles = frame.astype(object).where(pd.notna(frame), None)
    return {"profiles": profiles.to_dict(orient="records")}


@app.get("/api/pca")
def pca_coordinates() -> dict[str, list[dict[str, Any]]]:
    frame = load_data(PCA_FILE, PCA_COLUMNS)
    points = frame.astype(object).where(pd.notna(frame), None)
    return {"points": points.to_dict(orient="records")}


@app.post("/api/clustering/run")
def rerun_clustering(n_clusters: int = Query(default=4, ge=2, le=8)) -> dict[str, Any]:
    """Fit a requested exploratory K-Means solution without overwriting saved defaults."""
    from models.exoplanet_clustering import run_clustering

    with tempfile.TemporaryDirectory(prefix="exonova-analysis-") as temp_dir:
        temp = Path(temp_dir)
        summary = run_clustering(
            input_file=DATA_FILE,
            output_file=temp / "clustered.csv",
            model_file=temp / "model.joblib",
            evaluation_file=temp / "evaluation.json",
            profile_file=temp / "profiles.csv",
            pca_file=temp / "pca.csv",
            figures_dir=temp / "figures",
            candidate_ks=[n_clusters],
        )
        profile_frame = pd.read_csv(temp / "profiles.csv")
        profiles = profile_frame.astype(object).where(pd.notna(profile_frame), None)
        pca = pd.read_csv(temp / "pca.csv")
        sampled = pca.sample(min(1500, len(pca)), random_state=42) if not pca.empty else pca
        sampled = sampled.astype(object).where(pd.notna(sampled), None)
        return {
            "summary": summary,
            "profiles": profiles.to_dict(orient="records"),
            "pca_points": sampled.to_dict(orient="records"),
        }
