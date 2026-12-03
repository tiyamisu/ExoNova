/* =========================================================
   EXONOVA — EXOPLANET INTELLIGENCE PLATFORM
   Connects the premium frontend to the existing FastAPI API.
   ========================================================= */

"use strict";

const API_HOST = window.location.hostname === "localhost" ? "127.0.0.1" : (window.location.hostname || "127.0.0.1");
const API_BASE = `http://${API_HOST}:8000`;
const PAGE_SIZE = 20;
let currentPage = 0;
let totalPlanetsFound = 0;
let displayedPlanets = [];
let planetRequestId = 0;
const selectedPlanets = new Set();

let discoveryChart = null;
let radiusChart = null;
let clusterChart = null;
let evaluationChart = null;
let pcaChart = null;

const CLUSTER_COLORS = [
    "#8b7cff",
    "#4de2ed",
    "#5ee0b0",
    "#f6bd60",
    "#f28ca5",
    "#6ca6ff",
    "#c5a3ff",
    "#45c4a8"
];

/* ---------- HELPERS ---------- */

const byId = (id) => document.getElementById(id);

function formatNumber(value, decimals = 0) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
        return "N/A";
    }

    return Number(value).toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function showStatus(message, isError = false) {
    const element = byId("dashboardStatus");

    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#fb7185" : "#8b9bb8";
}

async function apiGet(endpoint) {
    const response = await fetch(`${API_BASE}${endpoint}`);

    if (!response.ok) {
        throw new Error(
            `API request failed: ${endpoint} (${response.status})`
        );
    }

    return response.json();
}

function chartDefaults() {
    return {
        responsive: true,
        maintainAspectRatio: true,
        animation: {
            duration: 850,
            easing: "easeOutQuart"
        },
        plugins: {
            legend: {
                labels: {
                    color: "#b8c5dd",
                    usePointStyle: true,
                    pointStyle: "circle",
                    padding: 17,
                    font: {
                        family: "DM Sans",
                        size: 11
                    }
                }
            },
            tooltip: {
                backgroundColor: "#10182a",
                titleColor: "#f1f5ff",
                bodyColor: "#c5d0e5",
                borderColor: "rgba(139,124,255,.45)",
                borderWidth: 1,
                padding: 12,
                displayColors: true,
                titleFont: {
                    family: "DM Sans",
                    weight: "bold"
                },
                bodyFont: {
                    family: "DM Sans"
                }
            }
        },
        scales: {
            x: {
                ticks: {
                    color: "#93a3bf",
                    font: {
                        family: "DM Sans",
                        size: 10
                    }
                },
                grid: {
                    color: "rgba(148,163,184,.08)"
                },
                border: {
                    color: "rgba(148,163,184,.12)"
                }
            },
            y: {
                beginAtZero: true,
                ticks: {
                    color: "#93a3bf",
                    precision: 0,
                    font: {
                        family: "DM Sans",
                        size: 10
                    }
                },
                grid: {
                    color: "rgba(148,163,184,.09)"
                },
                border: {
                    display: false
                }
            }
        }
    };
}


/* ---------- 1. DASHBOARD STATISTICS ---------- */

async function loadSummary() {
    const data = await apiGet("/api/summary");

    byId("totalPlanets").textContent =
        formatNumber(data.total_planets);

    byId("discoveryMethods").textContent =
        formatNumber(data.discovery_methods);

    byId("averageRadius").textContent =
        formatNumber(data.average_radius, 2);

    byId("averageMass").textContent =
        formatNumber(data.average_mass, 2);

    byId("averageTemperature").textContent =
        formatNumber(data.average_temperature, 2);
}

function auditCard(title, value, note) {
    const card = document.createElement("article");
    card.className = "card audit-card";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const number = document.createElement("div");
    number.className = "value";
    number.textContent = typeof value === "number" ? formatNumber(value) : String(value ?? "N/A");
    const detail = document.createElement("span");
    detail.textContent = note;
    card.append(heading, number, detail);
    return card;
}

async function loadDatasetAudit() {
    const audit = await apiGet("/api/dataset");
    byId("datasetFingerprint").textContent = audit.raw_file_sha256 || "Unavailable";
    byId("kddSelection").textContent = `${formatNumber(audit.selected_columns.length)} fields selected from ${formatNumber(audit.raw_columns)} source fields.`;
    byId("kddCleaning").textContent = `${formatNumber(audit.missing_names_removed)} blank names and ${formatNumber(audit.duplicate_names_removed)} duplicate names removed; invalid-value and missingness checks recorded.`;
    byId("kddTransform").textContent = `${formatNumber(audit.model_imputed_feature_values)} feature cells median-imputed; ${formatNumber(audit.model_rows_excluded_all_features_missing)} rows without any model feature excluded.`;
    const cards = byId("datasetSummary");
    cards.replaceChildren(
        auditCard("Raw records", audit.raw_rows, `${formatNumber(audit.raw_columns)} source fields`),
        auditCard("Source missing cells", audit.raw_missing_cells, "Across the complete source table"),
        auditCard("Selected fields", audit.selected_columns.length, "Retained for the analysis extract"),
        auditCard("Processed records", audit.processed_rows, `${formatNumber(audit.duplicate_names_removed)} duplicate names removed`),
        auditCard("Model rows excluded", audit.model_rows_excluded_all_features_missing, "All three clustering features missing"),
        auditCard("Model values imputed", audit.model_imputed_feature_values, "Median imputation inside the K-Means pipeline")
    );

    const roles = {
        pl_name: "Record identifier", discoverymethod: "Categorical", disc_year: "Time context",
        pl_orbper: "Orbit", pl_rade: "K-Means feature", pl_bmasse: "K-Means feature",
        pl_eqt: "K-Means feature; equilibrium estimate", pl_orbeccen: "Orbit",
        st_teff: "Host star", st_mass: "Host star", sy_dist: "System distance",
        pl_insol: "Insolation context; not a habitability label",
        pl_controv_flag: "Confirmation status questioned flag"
    };
    const rows = byId("datasetFieldRows");
    rows.replaceChildren();
    audit.fields.forEach(field => {
        const row = document.createElement("tr");
        [field.column, field.pandas_dtype, audit.missing_values_after[field.column] ?? "—", roles[field.column] ?? "Selected field"].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = String(value);
            row.appendChild(cell);
        });
        rows.appendChild(row);
    });
    byId("datasetStatus").textContent =
        `Selection ${formatNumber(audit.selected_rows)} → ${formatNumber(audit.processed_rows)} records. ` +
        `${formatNumber(audit.missing_names_removed)} blank-name rows, ${formatNumber(audit.duplicate_names_removed)} duplicate names, ` +
        `${formatNumber(Object.values(audit.coercions).reduce((a, b) => a + b, 0))} numeric conversion failures, and ` +
        `${formatNumber(Object.values(audit.invalid_values_replaced).reduce((a, b) => a + b, 0))} invalid selected values were recorded.`;
}

async function loadCorrelations() {
    const result = await apiGet("/api/correlations");
    const table = document.createElement("table");
    table.className = "heatmap-table";
    const short = {
        pl_orbper: "Period", pl_rade: "Radius", pl_bmasse: "Mass",
        pl_eqt: "Eq. temp", pl_insol: "Insolation", pl_orbeccen: "Eccentricity", st_teff: "Star temp",
        st_mass: "Star mass", sy_dist: "Distance"
    };
    const header = document.createElement("thead");
    const headerRow = document.createElement("tr");
    ["Attribute", ...result.fields.map(field => short[field] || field)].forEach((label, index) => {
        const cell = document.createElement(index ? "th" : "th");
        cell.textContent = label;
        if (index) cell.title = result.fields[index - 1];
        headerRow.appendChild(cell);
    });
    header.appendChild(headerRow);
    table.appendChild(header);
    const body = document.createElement("tbody");
    result.fields.forEach((field, rowIndex) => {
        const row = document.createElement("tr");
        const name = document.createElement("th");
        name.scope = "row";
        name.textContent = short[field] || field;
        name.title = field;
        row.appendChild(name);
        result.fields.forEach((other, columnIndex) => {
            const cell = document.createElement("td");
            const value = result.correlation[rowIndex][columnIndex];
            const count = result.pair_counts[rowIndex][columnIndex];
            cell.textContent = value === null ? "—" : Number(value).toFixed(2);
            cell.title = `${field} × ${other}: ${value === null ? "not available" : Number(value).toFixed(3)}; n=${count}`;
            cell.style.backgroundColor = value === null
                ? "rgba(148,163,184,.08)"
                : `rgba(${value < 0 ? "100,150,255" : "77,226,237"},${0.12 + 0.5 * Math.abs(value)})`;
            row.appendChild(cell);
        });
        body.appendChild(row);
    });
    table.appendChild(body);
    byId("correlationHeatmap").replaceChildren(table);
    byId("correlationStatus").textContent = result.method;
    const fieldNames = {
        pl_orbper:"Orbital period", pl_rade:"Radius", pl_bmasse:"Mass parameter",
        pl_eqt:"Equilibrium temperature", pl_insol:"Insolation flux", pl_orbeccen:"Eccentricity",
        st_teff:"Host-star temperature", st_mass:"Host-star mass", sy_dist:"System distance"
    };
    const findings = byId("correlationFindings");
    findings.replaceChildren();
    const findingTitle = document.createElement("h3");
    findingTitle.textContent = "Largest observed pairwise coefficients";
    findings.appendChild(findingTitle);
    if (result.largest_absolute_correlations.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "Not enough paired observations to calculate a relationship.";
        findings.appendChild(empty);
    } else {
        result.largest_absolute_correlations.forEach(item => {
            const line = document.createElement("p");
            line.textContent = `${fieldNames[item.left] || item.left} × ${fieldNames[item.right] || item.right}: r = ${Number(item.pearson_r).toFixed(3)} (n = ${formatNumber(item.pair_count)})`;
            findings.appendChild(line);
        });
    }
}

async function loadHabitabilityContext() {
    const data = await apiGet("/api/habitability-context");
    byId("contextSummary").replaceChildren(
        auditCard("Records with reported insolation", data.reported_count, `of ${formatNumber(data.record_count)} catalog records`),
        auditCard("Median insolation", data.median, "Earth flux; recorded catalog value"),
        auditCard("Middle half of reported values", `${formatNumber(data.q25, 2)}–${formatNumber(data.q75, 2)}`, "25th–75th percentile; Earth flux"),
        auditCard("Confirmation questioned", data.confirmation_questioned_count, "Archive caution flag; not candidate status")
    );
    byId("contextStatus").textContent = `${formatNumber(data.missing_count)} records have no reported insolation. Flux alone does not classify habitable-zone membership, habitability, or life.`;
}


/* ---------- 2. DISCOVERY METHODS CHART ---------- */

async function loadDiscoveryChart() {
    const data = await apiGet("/api/discovery-methods");

    const canvas = byId("discoveryChart");

    if (!canvas) return;

    if (discoveryChart) {
        discoveryChart.destroy();
    }

    const options = chartDefaults();

    options.indexAxis = "y";

    options.plugins.legend.display = false;

    options.scales.x.title = {
        display: true,
        text: "Number of planets",
        color: "#93a3bf",
        font: {
            family: "DM Sans",
            size: 11
        }
    };

    discoveryChart = new Chart(canvas, {
        type: "bar",

        data: {
            labels: data.labels,

            datasets: [{
                label: "Planets discovered",

                data: data.values,

                backgroundColor: data.labels.map(
                    (_, index) => {
                        const colors = [
                            "#8b7cff",
                            "#4de2ed",
                            "#5ee0b0",
                            "#f6bd60",
                            "#f28ca5",
                            "#6ca6ff",
                            "#c5a3ff",
                            "#45c4a8",
                            "#ff9b71",
                            "#a5b4fc"
                        ];

                        return colors[index % colors.length];
                    }
                ),

                borderRadius: 5,
                borderSkipped: false,

                maxBarThickness: 24
            }]
        },

        options
    });
}


/* ---------- 3. PLANET RADIUS DISTRIBUTION ---------- */

async function loadRadiusChart() {
    const data = await apiGet("/api/planet-sizes");

    const canvas = byId("radiusChart");

    if (!canvas) return;

    if (radiusChart) {
        radiusChart.destroy();
    }

    const options = chartDefaults();

    options.plugins.legend.display = false;

    options.scales.x.title = {
        display: true,
        text: "Planet radius (Earth radii)",
        color: "#93a3bf",
        font: {
            family: "DM Sans",
            size: 11
        }
    };

    options.scales.y.title = {
        display: true,
        text: "Number of planets",
        color: "#93a3bf",
        font: {
            family: "DM Sans",
            size: 11
        }
    };

    radiusChart = new Chart(canvas, {
        type: "bar",

        data: {
            labels: data.labels,

            datasets: [{
                label: "Planets",

                data: data.values,

                backgroundColor: "rgba(77,226,237,.65)",
                hoverBackgroundColor: "#4de2ed",

                borderColor: "#4de2ed",
                borderWidth: 1,

                borderRadius: 3,
                borderSkipped: false
            }]
        },

        options
    });
}


/* ---------- 4. K-MEANS CLUSTER CHART ---------- */

async function loadClusterChart() {
    const data = await apiGet("/api/clusters");

    const canvas = byId("clusterChart");

    if (!canvas) return;

    if (clusterChart) {
        clusterChart.destroy();
    }

    const options = chartDefaults();

    options.plugins.legend.display = false;

    options.plugins.tooltip.callbacks = {
        afterLabel(context) {
            return `Planets: ${formatNumber(context.raw)}`;
        }
    };

    options.scales.x.title = {
        display: true,
        text: "K-Means cluster",
        color: "#93a3bf",
        font: {
            family: "DM Sans",
            size: 11
        }
    };

    options.scales.y.title = {
        display: true,
        text: "Number of planets",
        color: "#93a3bf",
        font: {
            family: "DM Sans",
            size: 11
        }
    };

    clusterChart = new Chart(canvas, {
        type: "bar",

        data: {
            labels: data.labels,

            datasets: [{
                label: "Number of planets",

                data: data.counts,

                backgroundColor: CLUSTER_COLORS.map(
                    color => `${color}bb`
                ),

                hoverBackgroundColor: CLUSTER_COLORS,

                borderColor: CLUSTER_COLORS,
                borderWidth: 1,

                borderRadius: 7,
                borderSkipped: false,

                maxBarThickness: 90
            }]
        },

        options
    });

    renderClusterInsights(data);
}


/* ---------- 5. CLUSTER INSIGHT CARDS ---------- */

function renderClusterInsights(data) {
    const container = byId("clusterInsights");

    if (!container) return;

    container.replaceChildren();

    if (data.labels.length === 0) {
        const message = document.createElement("p");
        message.className = "evaluation-summary";
        message.textContent = "No cluster profiles are available yet. Run the analysis pipeline.";
        container.appendChild(message);
        return;
    }

    const totalClustered = data.counts.reduce((sum, value) => sum + Number(value || 0), 0);
    const maxima = {
        radius: Math.max(...data.average_radius.filter(Number.isFinite).map(Number)),
        mass: Math.max(...data.average_mass.filter(Number.isFinite).map(Number)),
        temperature: Math.max(...data.average_temperature.filter(Number.isFinite).map(Number))
    };
    data.labels.forEach((label, index) => {
        const card = document.createElement("article");
        card.className = "insight-card";

        const number = document.createElement("span");
        number.className = "insight-number";
        number.textContent = String(index).padStart(2, "0");

        const heading = document.createElement("h3");
        heading.textContent = label;

        const description = document.createElement("p");

        description.textContent =
            `${formatNumber(data.counts[index])} records (${formatNumber(totalClustered ? 100 * data.counts[index] / totalClustered : 0, 1)}% of modeled records) are assigned to this group. Its measured means are summarized below.`;

        const statistics = document.createElement("span");
        statistics.className = "insight-stat";

        const radius = formatNumber(data.average_radius[index], 2);
        const mass = formatNumber(data.average_mass[index], 2);
        const temperature = formatNumber(
            data.average_temperature[index],
            2
        );

        statistics.textContent =
            `R ${radius} Earth · M ${mass} Earth · ${temperature} K`;

        const distinctions = [];
        if (Number(data.average_radius[index]) === maxima.radius) distinctions.push("highest mean radius");
        if (Number(data.average_mass[index]) === maxima.mass) distinctions.push("highest mean mass parameter");
        if (Number(data.average_temperature[index]) === maxima.temperature) distinctions.push("highest mean equilibrium temperature");
        const distinction = document.createElement("span");
        distinction.className = "cluster-distinction";
        distinction.textContent = distinctions.length ? `Among these groups: ${distinctions.join(", ")}.` : "Means are descriptive comparisons across the current groups.";

        card.append(number, heading, description, statistics, distinction);
        container.appendChild(card);
    });
}


/* ---------- 6. EVALUATION, PCA, AND CLUSTER PROFILES ---------- */

async function loadEvaluationChart() {
    const data = await apiGet("/api/clustering-evaluation");
    const summary = byId("clusterEvaluationMetrics");
    summary.textContent =
        `Selected K=${data.selected_k} by the highest evaluated silhouette score ` +
        `(${formatNumber(data.selected_silhouette_score, 3)}); ` +
        `inertia ${formatNumber(data.selected_inertia, 2)}. ` +
        `Silhouette uses a reproducible sample of ${formatNumber(data.silhouette_sample_size)} ` +
        "records and describes this fitted dataset, not generalization to new planets.";
    const pcaTotal = (data.pca_explained_variance_ratio || []).slice(0, 2).reduce((a, b) => a + Number(b), 0);
    byId("pcaExplanation").textContent = `The first two principal components retain ${formatNumber(pcaTotal * 100, 2)}% of the variance in the standardized three-feature model input (${(Number(data.pca_explained_variance_ratio?.[0] || 0) * 100).toFixed(2)}% on PC1 and ${(Number(data.pca_explained_variance_ratio?.[1] || 0) * 100).toFixed(2)}% on PC2). PCA axes are combinations of model features, not physical measurements; the remaining variance is not visible in this 2D view.`;

    const canvas = byId("evaluationChart");
    if (!canvas) return;
    if (evaluationChart) evaluationChart.destroy();

    const candidates = data.candidate_results;
    byId("kddEvaluation").textContent = `K=${data.selected_k} selected by highest tested silhouette (${formatNumber(data.selected_silhouette_score, 3)}); internal sample, not test accuracy.`;
    const options = chartDefaults();
    options.scales.x.title = {
        display: true,
        text: "Candidate cluster count (K)",
        color: "#93a3bf"
    };
    options.scales.y.title = {
        display: true,
        text: "Inertia",
        color: "#93a3bf"
    };
    options.scales.y1 = {
        position: "right",
        min: -1,
        max: 1,
        grid: { drawOnChartArea: false },
        ticks: { color: "#93a3bf" },
        title: {
            display: true,
            text: "Silhouette score",
            color: "#93a3bf"
        }
    };

    evaluationChart = new Chart(canvas, {
        type: "line",
        data: {
            labels: candidates.map(item => item.k),
            datasets: [
                {
                    label: "Inertia (lower is better)",
                    data: candidates.map(item => item.inertia),
                    yAxisID: "y",
                    borderColor: "#8b7cff",
                    backgroundColor: "rgba(139,124,255,.15)",
                    pointBackgroundColor: candidates.map(
                        item => item.k === data.selected_k ? "#f6bd60" : "#8b7cff"
                    ),
                    tension: 0.2
                },
                {
                    label: "Silhouette (higher is better)",
                    data: candidates.map(item => item.silhouette_score),
                    yAxisID: "y1",
                    borderColor: "#4de2ed",
                    backgroundColor: "rgba(77,226,237,.12)",
                    pointBackgroundColor: candidates.map(
                        item => item.k === data.selected_k ? "#f6bd60" : "#4de2ed"
                    ),
                    tension: 0.2
                }
            ]
        },
        options
    });
}

async function loadPcaChart() {
    const data = await apiGet("/api/pca");
    const canvas = byId("pcaChart");
    if (!canvas) return;
    if (pcaChart) pcaChart.destroy();

    const clusters = [...new Set(data.points.map(point => Number(point.cluster)))].sort(
        (left, right) => left - right
    );
    const options = chartDefaults();
    options.scales.x.beginAtZero = false;
    options.scales.y.beginAtZero = false;
    options.scales.x.title = {
        display: true,
        text: "Principal component 1",
        color: "#93a3bf"
    };
    options.scales.y.title = {
        display: true,
        text: "Principal component 2",
        color: "#93a3bf"
    };
    options.plugins.tooltip.callbacks = {
        title(context) {
            return context[0]?.raw?.planetName ?? "";
        }
    };

    pcaChart = new Chart(canvas, {
        type: "scatter",
        data: {
            datasets: clusters.map((cluster, index) => ({
                label: `Cluster ${cluster}`,
                data: data.points
                    .filter(point => Number(point.cluster) === cluster)
                    .map(point => ({
                        x: Number(point.component_1),
                        y: Number(point.component_2),
                        planetName: point.pl_name
                    })),
                backgroundColor: `${CLUSTER_COLORS[index % CLUSTER_COLORS.length]}bb`,
                pointRadius: 2.5,
                pointHoverRadius: 5
            }))
        },
        options
    });
}

async function loadClusterProfiles() {
    const data = await apiGet("/api/cluster-profiles");
    const container = byId("clusterProfileTable");
    if (!container) return;
    container.replaceChildren();

    if (data.profiles.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No cluster profiles are available yet. Run the analysis pipeline.";
        container.appendChild(message);
        return;
    }

    const table = document.createElement("table");
    table.className = "profile-table";
    const totalPlanets = data.profiles.reduce((sum, profile) => sum + Number(profile.planet_count || 0), 0);
    const headers = [
        "Cluster", "Planets", "Share of modeled records",
        "Radius mean", "Radius median", "Radius observed",
        "Mass mean", "Mass median", "Mass observed",
        "Temperature mean (K)", "Temperature median (K)", "Temperature observed"
    ];
    const head = document.createElement("thead");
    const headerRow = document.createElement("tr");
    headers.forEach(label => {
        const cell = document.createElement("th");
        cell.textContent = label;
        headerRow.appendChild(cell);
    });
    head.appendChild(headerRow);
    table.appendChild(head);

    const body = document.createElement("tbody");
    data.profiles.forEach(profile => {
        const row = document.createElement("tr");
        const values = [
            `Cluster ${profile.cluster}`,
            profile.planet_count,
            totalPlanets ? `${(100 * Number(profile.planet_count) / totalPlanets).toFixed(1)}%` : "—",
            profile.pl_rade_mean,
            profile.pl_rade_median,
            profile.pl_rade_observed_count,
            profile.pl_bmasse_mean,
            profile.pl_bmasse_median,
            profile.pl_bmasse_observed_count,
            profile.pl_eqt_mean,
            profile.pl_eqt_median,
            profile.pl_eqt_observed_count
        ];
        values.forEach((value, index) => {
            const cell = document.createElement("td");
            cell.textContent = index === 0 || index === 2
                ? String(value)
                : formatNumber(value, index >= 2 && index !== 4 && index !== 7 && index !== 10 ? 2 : 0);
            row.appendChild(cell);
        });
        body.appendChild(row);
    });
    table.appendChild(body);
    container.appendChild(table);
}


/* ---------- 7. DISCOVERY METHOD FILTER ---------- */

async function loadDiscoveryMethods() {
    const data = await apiGet("/api/methods");

    const select = byId("methodFilter");

    if (!select) return;

    const currentValue = select.value;

    select.replaceChildren();

    const allOption = document.createElement("option");
    allOption.value = "";
    allOption.textContent = "All discovery methods";

    select.appendChild(allOption);

    data.methods.forEach(method => {
        const option = document.createElement("option");

        option.value = method;
        option.textContent = method;

        select.appendChild(option);
    });

    if (data.methods.includes(currentValue)) {
        select.value = currentValue;
    }
}


/* ---------- 7. PLANET EXPLORER ---------- */

async function loadPlanets() {
    const requestId = ++planetRequestId;
    const status = byId("tableStatus");
    const tbody = byId("planetTableBody");

    status.textContent = "Searching the exoplanet database...";
    tbody.replaceChildren();

    try {
        const search = byId("planetSearch").value.trim();
        const method = byId("methodFilter").value;

        const params = new URLSearchParams({
            search,
            method,
            sort_by: byId("sortBy").value,
            sort_order: byId("sortOrder").value,
            limit: String(PAGE_SIZE),
            offset: String(currentPage * PAGE_SIZE)
        });
        ["minRadius", "maxRadius", "minMass", "maxMass", "minPeriod", "maxPeriod", "minTemperature", "maxTemperature"].forEach(id => {
            const value = byId(id).value.trim();
            if (value !== "") params.set(({minRadius:"min_radius",maxRadius:"max_radius",minMass:"min_mass",maxMass:"max_mass",minPeriod:"min_period",maxPeriod:"max_period",minTemperature:"min_temperature",maxTemperature:"max_temperature"})[id], value);
        });

        const data = await apiGet(`/api/planets?${params.toString()}`);
        if (requestId !== planetRequestId) return;

        displayedPlanets = data.planets;
        totalPlanetsFound = data.total;

        if (displayedPlanets.length === 0) {
            status.textContent = "No planets match your search.";
            const searchFeedback = byId("searchFeedback");
            searchFeedback.replaceChildren();
            const query = search.trim();
            if (["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"].includes(query.toLocaleLowerCase())) {
                searchFeedback.className = "search-feedback search-note";
                searchFeedback.append(document.createTextNode(`${query[0].toUpperCase()}${query.slice(1)} is a Solar System planet, not an exoplanet, so it is not a record in this exoplanet catalogue snapshot. `));
                const source = document.createElement("a"); source.href = "https://science.nasa.gov/solar-system/planets/"; source.target = "_blank"; source.rel = "noopener noreferrer"; source.textContent = "NASA Solar System planet guide"; searchFeedback.appendChild(source);
            } else {
                searchFeedback.className = "search-feedback";
                searchFeedback.textContent = "Try a partial planet name or reset the filters.";
            }

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 10;
            cell.textContent =
                "No matching planets found. Try another search or reset the filters.";

            row.appendChild(cell);
            tbody.appendChild(row);
        } else {
            byId("searchFeedback").replaceChildren();
            const firstResult = currentPage * PAGE_SIZE + 1;
            const lastResult = firstResult + displayedPlanets.length - 1;

            status.textContent =
                `Showing ${formatNumber(firstResult)}–` +
                `${formatNumber(lastResult)} of ` +
                `${formatNumber(totalPlanetsFound)} matching planets`;

            displayedPlanets.forEach(planet => {
                const row = document.createElement("tr");

                const checkboxCell = document.createElement("td");
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.checked = selectedPlanets.has(planet.pl_name);
                checkbox.setAttribute("aria-label", `Select ${planet.pl_name} for comparison`);
                checkbox.addEventListener("change", () => {
                    if (checkbox.checked && selectedPlanets.size >= 4) {
                        checkbox.checked = false;
                        byId("tableStatus").textContent = "Compare up to four records at a time.";
                        return;
                    }
                    if (checkbox.checked) selectedPlanets.add(planet.pl_name);
                    else selectedPlanets.delete(planet.pl_name);
                    updateCompareButton();
                });
                checkboxCell.appendChild(checkbox);
                row.appendChild(checkboxCell);
                const values = [
                    planet.pl_name,
                    planet.discoverymethod,
                    planet.disc_year,
                    planet.pl_orbper,
                    planet.pl_rade,
                    planet.pl_bmasse,
                    planet.pl_eqt,
                    planet.pl_insol,
                    Number(planet.pl_controv_flag) === 1 ? "Review flag" : "No flag"
                ];

                values.forEach((value, valueIndex) => {
                    const cell = document.createElement("td");

                    if (
                        value === null ||
                        value === undefined ||
                        value === ""
                    ) {
                        cell.textContent = "—";
                    } else if (typeof value === "number") {
                        cell.textContent = formatNumber(value, 3);
                    } else if (valueIndex === 0) {
                        const detailButton = document.createElement("button");
                        detailButton.type = "button";
                        detailButton.className = "text-button";
                        detailButton.textContent = String(value);
                        detailButton.addEventListener("click", () => loadPlanetDetail(String(value)));
                        cell.appendChild(detailButton);
                    } else {
                        cell.textContent = String(value);
                    }

                    row.appendChild(cell);
                });

                tbody.appendChild(row);
            });
        }

        const totalPages = Math.ceil(
            totalPlanetsFound / PAGE_SIZE
        );

        byId("pageInfo").textContent =
            totalPages === 0
                ? "Page 0 of 0"
                : `Page ${currentPage + 1} of ${totalPages}`;

        byId("previousPage").disabled = currentPage <= 0;

        byId("nextPage").disabled =
            (currentPage + 1) * PAGE_SIZE >= totalPlanetsFound;

    } catch (error) {
        if (requestId !== planetRequestId) return;
        console.error("Planet explorer error:", error);

        status.textContent =
            "Could not load planet records. Check that the backend is running.";

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 10;
        cell.textContent =
            "The API could not return planetary data. Please try again.";

        row.appendChild(cell);
        tbody.appendChild(row);
    }
}

function updateCompareButton() {
    const button = byId("compareButton");
    button.disabled = selectedPlanets.size < 2 || selectedPlanets.size > 4;
    button.textContent = `Compare selected (${selectedPlanets.size})`;
}

function renderPlanetDialog(title, note, fields) {
    const container = byId("planetDialogContent");
    container.replaceChildren();
    const heading = document.createElement("h2");
    heading.id = "planetDialogTitle";
    heading.textContent = title;
    const explanation = document.createElement("p");
    explanation.className = "dialog-note";
    explanation.textContent = note;
    const list = document.createElement("dl");
    fields.forEach(([label, value]) => {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = value === null || value === undefined || value === "" ? "Not reported in this record" : String(value);
        list.append(term, description);
    });
    container.append(heading, explanation, list);
    byId("planetDialog").showModal();
}

async function loadPlanetDetail(name) {
    const route = `#/planet/${encodeURIComponent(name)}`;
    if (location.hash === route) loadExonovaProfile(name);
    else location.hash = route;
}

async function compareSelectedPlanets() {
    if (selectedPlanets.size < 2 || selectedPlanets.size > 4) return;
    try {
        const params = new URLSearchParams({names: [...selectedPlanets].join(",")});
        const result = await apiGet(`/api/compare?${params.toString()}`);
        const compareLabels = {
            pl_name:"Planet name", discoverymethod:"Discovery method", disc_year:"Discovery year",
            pl_orbper:"Orbital period (days)", pl_rade:"Radius (Earth radii)",
            pl_bmasse:"Mass parameter (Earth masses)", pl_eqt:"Equilibrium temperature (K)",
            pl_orbeccen:"Orbital eccentricity", pl_insol:"Insolation flux (Earth flux)", pl_controv_flag:"Confirmation questioned flag", st_teff:"Host-star effective temperature (K)",
            st_mass:"Host-star mass (solar masses)", sy_dist:"System distance (parsecs)"
        };
        renderPlanetDialog("Planet comparison", "Side-by-side catalog values. Missing measurements are shown as not reported.", result.fields.map(field => [compareLabels[field] || field, result.planets.map(planet => `${planet.pl_name}: ${field === "pl_controv_flag" ? (Number(planet[field]) === 1 ? "confirmation status questioned" : "no question flag recorded") : (planet[field] ?? "Not reported")}`).join("  ·  ") ]));
    } catch (error) {
        byId("tableStatus").textContent = `Comparison could not be loaded: ${error.message}`;
    }
}


/* ---------- 8. SEARCH EVENTS ---------- */

function searchPlanets() {
    currentPage = 0;
    loadPlanets();
}

byId("searchButton").addEventListener(
    "click",
    searchPlanets
);

byId("planetSearch").addEventListener(
    "keydown",
    event => {
        if (event.key === "Enter") {
            searchPlanets();
        }
    }
);
byId("planetSearch").addEventListener("input", () => {
    clearTimeout(exonovaSuggestionTimer);
    const query = byId("planetSearch").value.trim();
    const suggestions = byId("planetSuggestions");
    if (query.length < 2) { suggestions.replaceChildren(); return; }
    exonovaSuggestionTimer = setTimeout(async () => {
        try {
            const data = await apiGet(`/api/planets?${new URLSearchParams({search: query, limit: "8", sort_by: "pl_name"})}`);
            suggestions.replaceChildren();
            data.planets.forEach(planet => { const option = document.createElement("option"); option.value = planet.pl_name; suggestions.appendChild(option); });
        } catch { /* The explicit Search action remains available if suggestions fail. */ }
    }, 220);
});

byId("methodFilter").addEventListener(
    "change",
    searchPlanets
);

["minRadius", "maxRadius", "minMass", "maxMass", "minPeriod", "maxPeriod", "minTemperature", "maxTemperature", "sortBy", "sortOrder"].forEach(id => {
    byId(id).addEventListener("change", searchPlanets);
});

byId("resetButton").addEventListener(
    "click",
    () => {
        byId("planetSearch").value = "";
        byId("methodFilter").value = "";
        ["minRadius", "maxRadius", "minMass", "maxMass", "minPeriod", "maxPeriod", "minTemperature", "maxTemperature"].forEach(id => { byId(id).value = ""; });
        byId("sortBy").value = "pl_name";
        byId("sortOrder").value = "asc";

        currentPage = 0;
        loadPlanets();
    }
);


/* ---------- 9. PAGINATION ---------- */

byId("previousPage").addEventListener(
    "click",
    () => {
        if (currentPage > 0) {
            currentPage--;
            loadPlanets();
        }
    }
);

byId("nextPage").addEventListener(
    "click",
    () => {
        if ((currentPage + 1) * PAGE_SIZE < totalPlanetsFound) {
            currentPage++;
            loadPlanets();
        }
    }
);


/* ---------- 10. CSV EXPORT ---------- */

byId("downloadButton").addEventListener(
    "click",
    () => {
        if (displayedPlanets.length === 0) {
            alert("There are no planets on this page to download.");
            return;
        }

        const columns = [
            ["pl_name", "Planet Name"],
            ["discoverymethod", "Discovery Method"],
            ["disc_year", "Discovery Year"],
            ["pl_orbper", "Orbital Period (days)"],
            ["pl_rade", "Radius (Earth radii)"],
            ["pl_bmasse", "Mass (Earth masses)"],
            ["pl_eqt", "Equilibrium Temperature (K)"],
            ["pl_insol", "Insolation (Earth flux)"],
            ["pl_controv_flag", "Confirmation questioned flag"]
        ];

        function escapeCSV(value) {
            if (value === null || value === undefined) {
                return '""';
            }

            return `"${String(value).replace(/"/g, '""')}"`;
        }

        const rows = [
            columns.map(([, heading]) => escapeCSV(heading)).join(","),

            ...displayedPlanets.map(planet =>
                columns
                    .map(([key]) => escapeCSV(planet[key]))
                    .join(",")
            )
        ];

        const blob = new Blob(
            ["\uFEFF" + rows.join("\r\n")],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;

        link.download =
            `exoplanets_page_${currentPage + 1}.csv`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }
);

byId("compareButton").addEventListener("click", compareSelectedPlanets);
byId("closePlanetDialog").addEventListener("click", () => byId("planetDialog").close());
byId("planetDialog").addEventListener("click", event => {
    if (event.target === byId("planetDialog")) byId("planetDialog").close();
});


/* ---------- 11. STARTUP ---------- */

mountPageRoutes();
setupKddStages();
setupExonovaPageControls();

async function initializeDashboard() {
    showStatus("Connecting to the exoplanet data API...");

    const results = await Promise.allSettled([
        loadSummary(),
        loadDiscoveryChart(),
        loadRadiusChart(),
        loadClusterChart(),
        loadEvaluationChart(),
        loadPcaChart(),
        loadClusterProfiles(),
        loadDiscoveryMethods(),
        loadPlanets(),
        loadDatasetAudit(),
        loadCorrelations(),
        loadHabitabilityContext()
    ]);

    const failures = results.filter(
        result => result.status === "rejected"
    );

    failures.forEach(result => {
        console.error("Dashboard component failed:", result.reason);
    });

    if (failures.length === 0) {
        showStatus(
            "SYSTEM ONLINE  •  LOCAL SNAPSHOT LOADED  •  ANALYSIS AVAILABLE"
        );
    } else {
        showStatus(
            `${failures.length} component(s) could not load. ` +
            "Check the browser console and make sure the backend is running.",
            true
        );
    }
}

initializeDashboard();
