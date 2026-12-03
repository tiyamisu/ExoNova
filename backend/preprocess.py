import json
import hashlib
from pathlib import Path
from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd


BASE_DIR = Path(__file__).resolve().parent.parent
RAW_FILE = BASE_DIR / "data" / "raw" / "exoplanets.csv"
PROCESSED_FILE = BASE_DIR / "data" / "processed" / "exoplanets_cleaned.csv"
SUMMARY_FILE = BASE_DIR / "data" / "processed" / "preprocessing_summary.json"
SCHEMA_FILE = BASE_DIR / "data" / "processed" / "source_schema.csv"

DATA_COLUMNS = [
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

NUMERIC_COLUMNS = [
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

POSITIVE_COLUMNS = [
    "pl_orbper",
    "pl_rade",
    "pl_bmasse",
    "pl_eqt",
    "st_teff",
    "st_mass",
    "sy_dist",
]


def _outlier_summary(series: pd.Series) -> dict[str, Any]:
    values = series.dropna()
    if values.empty:
        return {"lower_bound": None, "upper_bound": None, "count": 0}

    q1 = float(values.quantile(0.25))
    q3 = float(values.quantile(0.75))
    spread = q3 - q1
    lower_bound = q1 - 1.5 * spread
    upper_bound = q3 + 1.5 * spread
    return {
        "lower_bound": lower_bound,
        "upper_bound": upper_bound,
        "count": int(((values < lower_bound) | (values > upper_bound)).sum()),
    }


def preprocess_data(
    raw_file: Path = RAW_FILE,
    processed_file: Path = PROCESSED_FILE,
    summary_file: Path = SUMMARY_FILE,
    schema_file: Path = SCHEMA_FILE,
) -> dict[str, Any]:
    raw_file = Path(raw_file)
    processed_file = Path(processed_file)
    summary_file = Path(summary_file)
    schema_file = Path(schema_file)

    if not raw_file.is_file():
        raise FileNotFoundError(f"Raw dataset was not found: {raw_file}")

    raw = pd.read_csv(raw_file, low_memory=False)
    source_hash = hashlib.sha256()
    with raw_file.open("rb") as source_stream:
        for chunk in iter(lambda: source_stream.read(1024 * 1024), b""):
            source_hash.update(chunk)
    raw_missing_counts = raw.isna().sum()
    schema = pd.DataFrame(
        {
            "column": raw.columns,
            "pandas_dtype": [str(dtype) for dtype in raw.dtypes],
            "non_missing_count": (len(raw) - raw_missing_counts).astype(int).to_numpy(),
            "missing_count": raw_missing_counts.astype(int).to_numpy(),
        }
    )
    missing_columns = [column for column in DATA_COLUMNS if column not in raw]
    if missing_columns:
        raise ValueError(f"Raw dataset is missing required columns: {missing_columns}")

    result = raw[DATA_COLUMNS].copy()
    rows_selected = len(result)
    missing_before = {
        column: int(count)
        for column, count in result.isna().sum().items()
    }
    result["pl_name"] = result["pl_name"].astype("string").str.strip()
    result["pl_name"] = result["pl_name"].replace("", pd.NA)

    coercion_counts: dict[str, int] = {}
    infinite_counts: dict[str, int] = {}
    physical_invalid_counts: dict[str, int] = {}
    for column in NUMERIC_COLUMNS:
        original = result[column]
        numeric = pd.to_numeric(original, errors="coerce")
        coercion_counts[column] = int((original.notna() & numeric.isna()).sum())

        infinite = pd.Series(
            np.isinf(numeric.to_numpy(dtype=float, na_value=np.nan)),
            index=numeric.index,
        )
        infinite_counts[column] = int(infinite.sum())
        numeric = numeric.mask(infinite)

        invalid = numeric <= 0 if column in POSITIVE_COLUMNS else pd.Series(
            False, index=numeric.index
        )
        if column == "disc_year":
            invalid = numeric <= 0
        elif column == "pl_orbeccen":
            invalid = (numeric < 0) | (numeric > 1)
        elif column == "pl_controv_flag":
            invalid = ~numeric.isin([0, 1])

        physical_invalid_counts[column] = int(invalid.sum())
        result[column] = numeric.mask(invalid)

    missing_names = int(result["pl_name"].isna().sum())
    result = result.dropna(subset=["pl_name"])
    duplicate_names = int(result["pl_name"].duplicated(keep="first").sum())
    result = result.drop_duplicates(subset=["pl_name"], keep="first").reset_index(drop=True)

    missing_after = {
        column: int(count)
        for column, count in result.isna().sum().items()
    }
    outliers = {
        column: _outlier_summary(result[column])
        for column in NUMERIC_COLUMNS
        if column != "pl_controv_flag"
    }

    processed_file.parent.mkdir(parents=True, exist_ok=True)
    summary_file.parent.mkdir(parents=True, exist_ok=True)
    schema_file.parent.mkdir(parents=True, exist_ok=True)
    result.to_csv(processed_file, index=False)
    schema.to_csv(schema_file, index=False)

    summary: dict[str, Any] = {
        "raw_file": str(raw_file),
        "raw_file_sha256": source_hash.hexdigest(),
        "preprocessing_completed_utc": datetime.now(timezone.utc).isoformat(),
        "processed_file": str(processed_file),
        "schema_file": str(schema_file),
        "raw_rows": int(len(raw)),
        "raw_columns": int(len(raw.columns)),
        "raw_fully_duplicate_rows": int(raw.duplicated().sum()),
        "raw_data_types": {
            column: str(dtype) for column, dtype in raw.dtypes.items()
        },
        "raw_missing_values_by_column": {
            column: int(count)
            for column, count in raw_missing_counts.items()
        },
        "selected_columns": DATA_COLUMNS,
        "selected_rows_before_cleaning": int(rows_selected),
        "missing_values_before": missing_before,
        "numeric_values_coerced_to_missing": coercion_counts,
        "infinite_values_replaced_with_missing": infinite_counts,
        "physically_invalid_values_replaced_with_missing": physical_invalid_counts,
        "missing_planet_names_removed": missing_names,
        "duplicate_planet_names_removed": duplicate_names,
        "processed_rows": int(len(result)),
        "missing_values_after": missing_after,
        "possible_iqr_outliers_retained": outliers,
        "raw_file_modified": False,
    }
    summary_file.write_text(
        json.dumps(summary, indent=2, allow_nan=False),
        encoding="utf-8",
    )
    return summary


def main() -> None:
    summary = preprocess_data()
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
