import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

from models.exoplanet_clustering import run_clustering


class ClusteringTests(unittest.TestCase):
    def test_candidate_evaluation_and_artifacts_are_generated(self) -> None:
        random = np.random.default_rng(42)
        first = pd.DataFrame(
            {
                "pl_name": [f"Planet-{index}" for index in range(30)],
                "pl_rade": random.normal(1.0, 0.12, 30),
                "pl_bmasse": random.normal(1.2, 0.18, 30),
                "pl_eqt": random.normal(300, 15, 30),
            }
        )
        second = pd.DataFrame(
            {
                "pl_name": [f"Planet-{index}" for index in range(30, 60)],
                "pl_rade": random.normal(5.0, 0.35, 30),
                "pl_bmasse": random.normal(40, 4, 30),
                "pl_eqt": random.normal(800, 35, 30),
            }
        )
        frame = pd.concat([first, second], ignore_index=True)
        frame.loc[0, "pl_rade"] = np.nan
        frame.loc[1, ["pl_rade", "pl_bmasse", "pl_eqt"]] = np.nan

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            input_file = root / "clean.csv"
            frame.to_csv(input_file, index=False)
            summary = run_clustering(
                input_file=input_file,
                output_file=root / "clustered.csv",
                model_file=root / "model.joblib",
                evaluation_file=root / "evaluation.json",
                profile_file=root / "profiles.csv",
                pca_file=root / "pca.csv",
                figures_dir=root / "figures",
                candidate_ks=[2, 3],
                silhouette_sample_size=50,
            )

            clustered = pd.read_csv(root / "clustered.csv")
            profiles = pd.read_csv(root / "profiles.csv")
            pca = pd.read_csv(root / "pca.csv")

            self.assertEqual(summary["rows_read"], 60)
            self.assertEqual(summary["rows_clustered"], 59)
            self.assertEqual(summary["rows_excluded_all_features_missing"], 1)
            self.assertEqual(summary["imputed_feature_values"], 1)
            self.assertEqual([item["k"] for item in summary["candidate_results"]], [2, 3])
            self.assertTrue(all(
                item["silhouette_score"] is not None
                for item in summary["candidate_results"]
            ))
            self.assertIn(summary["selected_k"], [2, 3])
            self.assertEqual(int(profiles["planet_count"].sum()), 59)
            self.assertEqual(len(pca), 59)
            self.assertTrue((root / "model.joblib").is_file())
            self.assertTrue((root / "figures" / "clustering_evaluation.png").is_file())
            self.assertTrue((root / "figures" / "clusters_pca.png").is_file())
            self.assertIn("cluster", clustered.columns)


if __name__ == "__main__":
    unittest.main()
