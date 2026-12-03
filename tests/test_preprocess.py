import json
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from backend.preprocess import DATA_COLUMNS, preprocess_data


class PreprocessingTests(unittest.TestCase):
    def test_preprocessing_reports_changes_and_preserves_raw_file(self) -> None:
        rows = [
            {
                "pl_name": "Planet A",
                "discoverymethod": "Transit",
                "disc_year": 2010,
                "pl_orbper": 3.2,
                "pl_rade": "1.1",
                "pl_bmasse": 1.5,
                "pl_eqt": 320,
                "pl_orbeccen": 0.1,
                "st_teff": 5800,
                "st_mass": 1.0,
                "sy_dist": 20,
            },
            {
                "pl_name": "Planet A",
                "discoverymethod": "Transit",
                "disc_year": 2010,
                "pl_orbper": 3.2,
                "pl_rade": "1.1",
                "pl_bmasse": 1.5,
                "pl_eqt": 320,
                "pl_orbeccen": 0.1,
                "st_teff": 5800,
                "st_mass": 1.0,
                "sy_dist": 20,
            },
            {
                "pl_name": "Planet B",
                "discoverymethod": "Radial Velocity",
                "disc_year": 2018,
                "pl_orbper": 12,
                "pl_rade": "not-a-number",
                "pl_bmasse": -3,
                "pl_eqt": float("inf"),
                "pl_orbeccen": 1.2,
                "st_teff": 5000,
                "st_mass": 0.8,
                "sy_dist": 10,
            },
            {
                "pl_name": " ",
                "discoverymethod": "Transit",
                "disc_year": 2020,
                "pl_orbper": 1,
                "pl_rade": 1,
                "pl_bmasse": 1,
                "pl_eqt": 300,
                "pl_orbeccen": 0,
                "st_teff": 5000,
                "st_mass": 1,
                "sy_dist": 10,
            },
        ]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            raw_file = root / "raw.csv"
            cleaned_file = root / "processed" / "clean.csv"
            summary_file = root / "processed" / "summary.json"
            schema_file = root / "processed" / "schema.csv"
            pd.DataFrame(rows, columns=DATA_COLUMNS).to_csv(raw_file, index=False)
            original_bytes = raw_file.read_bytes()

            summary = preprocess_data(
                raw_file,
                cleaned_file,
                summary_file,
                schema_file,
            )
            cleaned = pd.read_csv(cleaned_file)
            saved_summary = json.loads(summary_file.read_text(encoding="utf-8"))

            self.assertEqual(raw_file.read_bytes(), original_bytes)
            self.assertEqual(summary["raw_rows"], 4)
            self.assertEqual(summary["duplicate_planet_names_removed"], 1)
            self.assertEqual(summary["missing_planet_names_removed"], 1)
            self.assertEqual(summary["processed_rows"], 2)
            self.assertEqual(summary["numeric_values_coerced_to_missing"]["pl_rade"], 1)
            self.assertEqual(summary["infinite_values_replaced_with_missing"]["pl_eqt"], 1)
            self.assertEqual(
                summary["physically_invalid_values_replaced_with_missing"]["pl_bmasse"],
                1,
            )
            self.assertTrue(pd.isna(cleaned.loc[1, "pl_rade"]))
            self.assertTrue(pd.isna(cleaned.loc[1, "pl_bmasse"]))
            self.assertTrue(pd.isna(cleaned.loc[1, "pl_eqt"]))
            self.assertEqual(saved_summary["processed_rows"], 2)
            self.assertEqual(len(pd.read_csv(schema_file)), len(DATA_COLUMNS))

    def test_insolation_zero_is_preserved_and_question_flag_is_validated(self) -> None:
        row = {column: None for column in DATA_COLUMNS}
        row.update({
            "pl_name": "Context Example b",
            "discoverymethod": "Transit",
            "disc_year": 2020,
            "pl_insol": 0,
            "pl_controv_flag": 2,
        })
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            raw_file = root / "raw.csv"
            cleaned_file = root / "processed" / "clean.csv"
            summary_file = root / "processed" / "summary.json"
            schema_file = root / "processed" / "schema.csv"
            pd.DataFrame([row], columns=DATA_COLUMNS).to_csv(raw_file, index=False)
            summary = preprocess_data(raw_file, cleaned_file, summary_file, schema_file)
            cleaned = pd.read_csv(cleaned_file)

            self.assertEqual(cleaned.loc[0, "pl_insol"], 0)
            self.assertTrue(pd.isna(cleaned.loc[0, "pl_controv_flag"]))
            self.assertEqual(summary["physically_invalid_values_replaced_with_missing"]["pl_controv_flag"], 1)
            self.assertNotIn("pl_controv_flag", summary["possible_iqr_outliers_retained"])


if __name__ == "__main__":
    unittest.main()
