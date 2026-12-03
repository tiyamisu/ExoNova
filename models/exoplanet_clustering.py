import json
from pathlib import Path
from typing import Any, Iterable

import joblib
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.impute import SimpleImputer
from sklearn.metrics import silhouette_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler


BASE_DIR = Path(__file__).resolve().parent.parent
INPUT_FILE = BASE_DIR / "data" / "processed" / "exoplanets_cleaned.csv"
OUTPUT_FILE = BASE_DIR / "data" / "processed" / "exoplanets_clustered.csv"
MODEL_FILE = BASE_DIR / "models" / "kmeans_pipeline.joblib"
EVALUATION_FILE = BASE_DIR / "data" / "processed" / "clustering_evaluation.json"
PROFILE_FILE = BASE_DIR / "data" / "processed" / "cluster_profiles.csv"
PCA_FILE = BASE_DIR / "data" / "processed" / "pca_coordinates.csv"
FIGURES_DIR = BASE_DIR / "reports" / "figures"

FEATURES = ["pl_rade", "pl_bmasse", "pl_eqt"]
DEFAULT_CANDIDATE_KS = tuple(range(2, 9))
RANDOM_STATE = 42
SILHOUETTE_SAMPLE_SIZE = 2000


def _pipeline(n_clusters: int) -> Pipeline:
    return Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median", keep_empty_features=True)),
            ("scaler", StandardScaler()),
            (
                "kmeans",
                KMeans(
                    n_clusters=n_clusters,
                    random_state=RANDOM_STATE,
                    n_init=20,
                ),
            ),
        ]
    )


def _cluster_profiles(frame: pd.DataFrame) -> pd.DataFrame:
    rows: list[dict[str, Any]] = []
    for cluster, group in frame.groupby("cluster", sort=True):
        row: dict[str, Any] = {
            "cluster": int(cluster),
            "planet_count": int(len(group)),
        }
        for feature in FEATURES:
            values = pd.to_numeric(group[feature], errors="coerce").dropna()
            row[f"{feature}_observed_count"] = int(values.count())
            row[f"{feature}_mean"] = (
                float(values.mean()) if not values.empty else np.nan
            )
            row[f"{feature}_median"] = (
                float(values.median()) if not values.empty else np.nan
            )
            row[f"{feature}_std"] = (
                float(values.std()) if len(values) > 1 else np.nan
            )
        rows.append(row)
    return pd.DataFrame(rows)


def _save_evaluation_plot(
    candidate_results: list[dict[str, Any]],
    selected_k: int,
    output_file: Path,
) -> None:
    ks = [int(item["k"]) for item in candidate_results]
    inertia = [float(item["inertia"]) for item in candidate_results]
    silhouette = [
        np.nan if item["silhouette_score"] is None
        else float(item["silhouette_score"])
        for item in candidate_results
    ]

    figure, axes = plt.subplots(1, 2, figsize=(11, 4.5))
    axes[0].plot(ks, inertia, marker="o", color="#6555ed")
    axes[0].axvline(selected_k, color="#dd7a35", linestyle="--", label=f"Selected K={selected_k}")
    axes[0].set(title="Elbow method", xlabel="Number of clusters (K)", ylabel="Inertia")
    axes[0].set_xticks(ks)
    axes[0].grid(alpha=0.25)
    axes[0].legend()

    axes[1].plot(ks, silhouette, marker="o", color="#119d9a")
    axes[1].axvline(selected_k, color="#dd7a35", linestyle="--", label=f"Selected K={selected_k}")
    axes[1].set(title="Silhouette analysis", xlabel="Number of clusters (K)", ylabel="Silhouette score")
    axes[1].set_xticks(ks)
    axes[1].grid(alpha=0.25)
    axes[1].legend()

    figure.suptitle("K-Means candidate evaluation (higher silhouette is better)")
    figure.tight_layout()
    figure.savefig(output_file, dpi=160, bbox_inches="tight")
    plt.close(figure)


def _save_pca_plot(frame: pd.DataFrame, explained_variance: list[float], output_file: Path) -> None:
    figure, axis = plt.subplots(figsize=(8, 6))
    clusters = sorted(int(value) for value in frame["cluster"].unique())
    colors = plt.get_cmap("tab10")
    for index, cluster in enumerate(clusters):
        selected = frame["cluster"] == cluster
        axis.scatter(
            frame.loc[selected, "component_1"],
            frame.loc[selected, "component_2"],
            s=13,
            alpha=0.65,
            color=colors(index % 10),
            label=f"Cluster {cluster}",
            edgecolors="none",
        )
    axis.set_xlabel(f"PC1 ({explained_variance[0]:.1%} variance)")
    axis.set_ylabel(f"PC2 ({explained_variance[1]:.1%} variance)")
    axis.set_title("Exoplanet K-Means groups projected onto two PCA components")
    axis.legend(title="Exploratory groups")
    axis.grid(alpha=0.2)
    figure.tight_layout()
    figure.savefig(output_file, dpi=160, bbox_inches="tight")
    plt.close(figure)


def run_clustering(
    input_file: Path = INPUT_FILE,
    output_file: Path = OUTPUT_FILE,
    model_file: Path = MODEL_FILE,
    evaluation_file: Path = EVALUATION_FILE,
    profile_file: Path = PROFILE_FILE,
    pca_file: Path = PCA_FILE,
    figures_dir: Path = FIGURES_DIR,
    candidate_ks: Iterable[int] = DEFAULT_CANDIDATE_KS,
    silhouette_sample_size: int = SILHOUETTE_SAMPLE_SIZE,
) -> dict[str, Any]:
    input_file = Path(input_file)
    if not input_file.is_file():
        raise FileNotFoundError(f"Cleaned dataset was not found: {input_file}")

    frame = pd.read_csv(input_file, low_memory=False)
    missing_columns = [column for column in FEATURES if column not in frame]
    if missing_columns:
        raise ValueError(f"Cleaned dataset is missing model features: {missing_columns}")

    feature_frame = frame[FEATURES].apply(pd.to_numeric, errors="coerce")
    feature_frame = feature_frame.replace([np.inf, -np.inf], np.nan)
    usable_rows = feature_frame.notna().any(axis=1)
    modeled = frame.loc[usable_rows].copy().reset_index(drop=True)
    feature_frame = feature_frame.loc[usable_rows].reset_index(drop=True)
    if len(modeled) < 3:
        raise ValueError("At least three records with one usable feature are required.")

    requested_ks = sorted(set(int(value) for value in candidate_ks))
    if any(value < 2 for value in requested_ks):
        raise ValueError("Candidate K values must be at least 2.")
    valid_ks = [value for value in requested_ks if value < len(modeled)]
    if not valid_ks:
        raise ValueError("No candidate K values are valid for the usable row count.")
    if silhouette_sample_size < 2:
        raise ValueError("Silhouette sample size must be at least 2.")

    candidate_results: list[dict[str, Any]] = []
    fitted_models: dict[int, Pipeline] = {}
    sample_size = min(int(silhouette_sample_size), len(modeled))
    for k in valid_ks:
        candidate = _pipeline(k)
        labels = candidate.fit_predict(feature_frame)
        fitted_models[k] = candidate
        distinct_labels = np.unique(labels)
        score = None
        if 2 <= len(distinct_labels) < len(modeled):
            score = float(
                silhouette_score(
                    candidate[:-1].transform(feature_frame),
                    labels,
                    sample_size=sample_size,
                    random_state=RANDOM_STATE,
                )
            )
        candidate_results.append(
            {
                "k": k,
                "inertia": float(candidate.named_steps["kmeans"].inertia_),
                "silhouette_score": score,
                "actual_cluster_count": int(len(distinct_labels)),
            }
        )

    scoreable = [
        result for result in candidate_results
        if result["silhouette_score"] is not None
    ]
    if not scoreable:
        raise ValueError(
            "No candidate K produced at least two non-empty clusters for silhouette evaluation."
        )
    selected = max(
        scoreable,
        key=lambda result: (float(result["silhouette_score"]), -int(result["k"])),
    )
    selected_k = int(selected["k"])
    pipeline = fitted_models[selected_k]
    labels = pipeline.named_steps["kmeans"].labels_
    modeled["cluster"] = labels.astype(int)

    transformed = pipeline[:-1].transform(feature_frame)
    pca = PCA(n_components=2)
    coordinates = pca.fit_transform(transformed)
    pca_frame = pd.DataFrame(
        {
            "pl_name": modeled["pl_name"].astype(str)
            if "pl_name" in modeled
            else modeled.index.astype(str),
            "cluster": labels.astype(int),
            "component_1": coordinates[:, 0],
            "component_2": coordinates[:, 1],
        }
    )
    profiles = _cluster_profiles(modeled)

    paths = [
        Path(output_file),
        Path(model_file),
        Path(evaluation_file),
        Path(profile_file),
        Path(pca_file),
        Path(figures_dir),
    ]
    for path in paths:
        path.parent.mkdir(parents=True, exist_ok=True)
    Path(figures_dir).mkdir(parents=True, exist_ok=True)

    modeled.to_csv(output_file, index=False)
    profiles.to_csv(profile_file, index=False)
    pca_frame.to_csv(pca_file, index=False)
    joblib.dump(pipeline, model_file)

    summary: dict[str, Any] = {
        "features": FEATURES,
        "algorithm": "K-Means",
        "random_state": RANDOM_STATE,
        "n_init": 20,
        "rows_read": int(len(frame)),
        "rows_clustered": int(len(modeled)),
        "rows_excluded_all_features_missing": int(len(frame) - len(modeled)),
        "feature_missing_values_before_imputation": {
            column: int(count)
            for column, count in feature_frame.isna().sum().items()
        },
        "imputed_feature_values": int(feature_frame.isna().sum().sum()),
        "silhouette_sample_size": sample_size,
        "candidate_results": candidate_results,
        "selected_k": selected_k,
        "selected_inertia": float(selected["inertia"]),
        "selected_silhouette_score": float(selected["silhouette_score"]),
        "pca_explained_variance_ratio": [
            float(value) for value in pca.explained_variance_ratio_
        ],
        "selection_rule": "Highest silhouette score among evaluated candidate K values; inertia/elbow is also reported for interpretation.",
        "scientific_interpretation_limit": (
            "Clusters are exploratory groups in the selected recorded features; "
            "they do not establish planet types, habitability, or life."
        ),
    }
    Path(evaluation_file).write_text(
        json.dumps(summary, indent=2, allow_nan=False),
        encoding="utf-8",
    )
    figures_dir = Path(figures_dir)
    _save_evaluation_plot(
        candidate_results,
        selected_k,
        figures_dir / "clustering_evaluation.png",
    )
    _save_pca_plot(
        pca_frame,
        summary["pca_explained_variance_ratio"],
        figures_dir / "clusters_pca.png",
    )
    return summary


def main() -> None:
    summary = run_clustering()
    print(json.dumps(summary, indent=2))
    print(f"\nCluster profiles: {PROFILE_FILE}")
    print(f"PCA coordinates: {PCA_FILE}")
    print(f"Figures: {FIGURES_DIR}")


if __name__ == "__main__":
    main()
