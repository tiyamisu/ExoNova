import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
import pandas as pd

from backend import main


class ApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary_directory.name)
        self.data_file = self.root / "planets.csv"
        self.cluster_file = self.root / "clustered.csv"
        self.profile_file = self.root / "profiles.csv"
        self.pca_file = self.root / "pca.csv"
        self.evaluation_file = self.root / "evaluation.json"
        self.summary_file = self.root / "preprocessing_summary.json"
        self.schema_file = self.root / "schema.csv"

        pd.DataFrame(
            [
                {
                    "pl_name": "Kepler-1b",
                    "discoverymethod": "Transit",
                    "disc_year": 2020,
                    "pl_orbper": 3.2,
                    "pl_rade": 1.5,
                    "pl_bmasse": 2.0,
                    "pl_eqt": 300.0,
                    "pl_orbeccen": 0.1,
                    "st_teff": 5800.0,
                    "st_mass": 1.0,
                    "sy_dist": 20.0,
                    "pl_insol": 1.2,
                    "pl_controv_flag": 0,
                },
                {
                    "pl_name": "Example-2b",
                    "discoverymethod": "Radial Velocity",
                    "disc_year": 2000,
                    "pl_orbper": 12.0,
                    "pl_rade": float("nan"),
                    "pl_bmasse": 4.0,
                    "pl_eqt": 500.0,
                    "pl_orbeccen": 0.0,
                    "st_teff": 5000.0,
                    "st_mass": 0.8,
                    "sy_dist": 10.0,
                    "pl_insol": 0.4,
                    "pl_controv_flag": 1,
                },
            ]
        ).to_csv(self.data_file, index=False)
        pd.DataFrame(
            [
                {
                    "cluster": 0,
                    "pl_name": "Kepler-1b",
                    "pl_rade": 1.5,
                    "pl_bmasse": 2.0,
                    "pl_eqt": 300.0,
                },
                {
                    "cluster": 1,
                    "pl_name": "Example-2b",
                    "pl_rade": float("nan"),
                    "pl_bmasse": 4.0,
                    "pl_eqt": 500.0,
                },
            ]
        ).to_csv(self.cluster_file, index=False)
        pd.DataFrame(
            [
                {
                    "cluster": 0,
                    "planet_count": 1,
                    "pl_rade_observed_count": 1,
                    "pl_rade_mean": 1.5,
                    "pl_rade_median": 1.5,
                    "pl_rade_std": float("nan"),
                    "pl_bmasse_observed_count": 1,
                    "pl_bmasse_mean": 2.0,
                    "pl_bmasse_median": 2.0,
                    "pl_bmasse_std": float("nan"),
                    "pl_eqt_observed_count": 1,
                    "pl_eqt_mean": 300.0,
                    "pl_eqt_median": 300.0,
                    "pl_eqt_std": float("nan"),
                }
            ]
        ).to_csv(self.profile_file, index=False)
        pd.DataFrame(
            [
                {
                    "pl_name": "Kepler-1b",
                    "cluster": 0,
                    "component_1": -1.0,
                    "component_2": 0.5,
                }
            ]
        ).to_csv(self.pca_file, index=False)
        self.evaluation_file.write_text(
            json.dumps(
                {
                    "selected_k": 2,
                    "selected_inertia": 1.25,
                    "selected_silhouette_score": 0.72,
                    "silhouette_sample_size": 2,
                    "candidate_results": [],
                }
            ),
            encoding="utf-8",
        )
        self.summary_file.write_text(json.dumps({
            "raw_rows": 2,
            "raw_columns": 11,
            "raw_missing_values_by_column": {"pl_rade": 1},
            "raw_fully_duplicate_rows": 0,
            "selected_columns": main.PLANET_COLUMNS,
            "selected_rows_before_cleaning": 2,
            "processed_rows": 2,
            "missing_values_before": {"pl_rade": 1},
            "missing_values_after": {"pl_rade": 1},
            "numeric_values_coerced_to_missing": {},
            "infinite_values_replaced_with_missing": {},
            "physically_invalid_values_replaced_with_missing": {},
            "missing_planet_names_removed": 0,
            "duplicate_planet_names_removed": 0,
            "possible_iqr_outliers_retained": {},
        }), encoding="utf-8")
        pd.DataFrame({
            "column": main.PLANET_COLUMNS,
            "pandas_dtype": ["object"] + ["float64"] * 11 + ["int64"],
            "non_missing_count": [2] * 13,
            "missing_count": [0] * 12 + [1],
        }).to_csv(self.schema_file, index=False)
        self.patches = [
            patch.object(main, "DATA_FILE", self.data_file),
            patch.object(main, "CLUSTER_FILE", self.cluster_file),
            patch.object(main, "PROFILE_FILE", self.profile_file),
            patch.object(main, "PCA_FILE", self.pca_file),
            patch.object(main, "EVALUATION_FILE", self.evaluation_file),
            patch.object(main, "SUMMARY_FILE", self.summary_file),
            patch.object(main, "SCHEMA_FILE", self.schema_file),
        ]
        for item in self.patches:
            item.start()

    def tearDown(self) -> None:
        for item in reversed(self.patches):
            item.stop()
        self.temporary_directory.cleanup()

    def get(self, path: str, params: dict[str, str] | None = None) -> httpx.Response:
        async def send_request() -> httpx.Response:
            transport = httpx.ASGITransport(app=main.app)
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://testserver",
            ) as client:
                return await client.get(path, params=params)

        return asyncio.run(send_request())

    def test_dashboard_endpoints_return_expected_shapes(self) -> None:
        summary = self.get("/api/summary")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.json()["total_planets"], 2)
        self.assertEqual(summary.json()["average_radius"], 1.5)

        methods = self.get("/api/methods").json()
        self.assertEqual(methods["methods"], ["Radial Velocity", "Transit"])

        search = self.get("/api/planets", params={"search": "Kepler"}).json()
        self.assertEqual(search["total"], 1)
        self.assertEqual(search["planets"][0]["pl_name"], "Kepler-1b")
        normalized_search = self.get("/api/planets", params={"search": "  kepler 1 B  "}).json()
        self.assertEqual(normalized_search["total"], 1)
        self.assertEqual(
            self.get("/api/planets", params={"search": "."}).json()["total"],
            0,
        )

        clusters = self.get("/api/clusters").json()
        self.assertEqual(clusters["labels"], ["Cluster 0", "Cluster 1"])
        self.assertEqual(clusters["counts"], [1, 1])
        self.assertIsNone(clusters["average_radius"][1])

        profiles = self.get("/api/cluster-profiles").json()
        self.assertEqual(profiles["profiles"][0]["cluster"], 0)
        self.assertIsNone(profiles["profiles"][0]["pl_rade_std"])
        self.assertEqual(self.get("/api/pca").json()["points"][0]["pl_name"], "Kepler-1b")
        self.assertEqual(
            self.get("/api/clustering-evaluation").json()["selected_k"],
            2,
        )

    def test_empty_dataset_returns_empty_values(self) -> None:
        pd.DataFrame(columns=main.PLANET_COLUMNS).to_csv(self.data_file, index=False)
        self.assertEqual(self.get("/api/summary").json()["total_planets"], 0)
        self.assertEqual(self.get("/api/methods").json()["methods"], [])
        self.assertEqual(self.get("/api/planet-sizes").json()["values"], [])
        self.assertEqual(
            self.get("/api/planets").json(),
            {"total": 0, "planets": []},
        )

    def test_missing_dataset_returns_actionable_service_error(self) -> None:
        with patch.object(main, "DATA_FILE", self.root / "missing.csv"):
            response = self.get("/api/summary")
        self.assertEqual(response.status_code, 503)
        self.assertIn("Run the data pipeline", response.json()["detail"])

    def test_missing_clustering_artifacts_return_service_errors(self) -> None:
        with patch.object(main, "CLUSTER_FILE", self.root / "missing-clusters.csv"):
            cluster_response = self.get("/api/clusters")
        with patch.object(main, "EVALUATION_FILE", self.root / "missing-evaluation.json"):
            evaluation_response = self.get("/api/clustering-evaluation")

        self.assertEqual(cluster_response.status_code, 503)
        self.assertEqual(evaluation_response.status_code, 503)

    def test_dataset_audit_and_correlation_are_data_backed(self) -> None:
        audit = self.get("/api/dataset").json()
        self.assertEqual(audit["raw_rows"], 2)
        self.assertEqual(audit["raw_missing_cells"], 1)
        self.assertEqual(len(audit["fields"]), 13)
        self.assertEqual(audit["fields"][0]["column"], "pl_name")

        correlation = self.get("/api/correlations").json()
        self.assertEqual(len(correlation["fields"]), 9)
        self.assertEqual(correlation["pair_counts"][1][1], 1)
        self.assertIsNone(correlation["correlation"][1][1])
        context = self.get("/api/habitability-context").json()
        self.assertEqual(context["reported_count"], 2)
        self.assertEqual(context["confirmation_questioned_count"], 1)
        self.assertIn("not a habitable-zone", context["interpretation"])

    def test_numeric_filter_sort_detail_and_comparison(self) -> None:
        filtered = self.get("/api/planets", params={"min_radius": "1.4", "max_stellar_mass": "1.1", "sort_by": "disc_year", "sort_order": "desc"})
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(filtered.json()["total"], 1)
        self.assertEqual(filtered.json()["planets"][0]["pl_name"], "Kepler-1b")

        invalid_range = self.get("/api/planets", params={"min_radius": "4", "max_radius": "1"})
        self.assertEqual(invalid_range.status_code, 422)

        detail = self.get("/api/planets/kepler-1B")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["planet"]["pl_name"], "Kepler-1b")

        comparison = self.get("/api/compare", params={"names": "Kepler-1b,Example-2b"})
        self.assertEqual(comparison.status_code, 200)
        self.assertEqual(len(comparison.json()["planets"]), 2)
        self.assertIsNone(comparison.json()["planets"][1]["pl_rade"])

    def test_dictionary_preview_and_complete_source_profile(self) -> None:
        source = pd.read_csv(self.data_file)
        with patch.object(main, "load_raw_source", return_value=source):
            dictionary = self.get("/api/data-dictionary")
            self.assertEqual(dictionary.status_code, 200)
            self.assertEqual(dictionary.json()["attribute_count"], 13)
            self.assertEqual(dictionary.json()["attributes"][0]["column"], "pl_name")
            profile = self.get("/api/planets/kepler%201b/profile")
            self.assertEqual(profile.status_code, 200)
            self.assertEqual(profile.json()["name"], "Kepler-1b")
            self.assertEqual(profile.json()["attribute_count"], 13)

        preview = self.get("/api/dataset-preview", params={"search": "kepler 1 b", "limit": "5"})
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.json()["total"], 1)
        self.assertEqual(preview.json()["records"][0]["pl_name"], "Kepler-1b")

        bad_comparison = self.get("/api/compare", params={"names": "Kepler-1b"})
        self.assertEqual(bad_comparison.status_code, 422)


if __name__ == "__main__":
    unittest.main()
