"use strict";

const EXONOVA_ROUTES = {
    overview: { title: "Overview", sections: ["overview"] },
    "kdd-path": { title: "KDD Path", sections: ["kddJourney"] },
    "dataset-lab": { title: "Dataset Lab", sections: ["dataset"] },
    discovery: { title: "Discovery", sections: ["analytics", "knowledge"] },
    context: { title: "Research Context", sections: ["context"] },
    explorer: { title: "Exoplanet Explorer", sections: ["explorer"] },
    "planet-profile": { title: "Planet Profile", sections: [] }
};
const EXONOVA_ROUTE_ALIASES = {
    overview: "overview", kddJourney: "kdd-path", dataset: "dataset-lab",
    analytics: "discovery", knowledge: "discovery", context: "context", explorer: "explorer"
};
const EXONOVA_DICTIONARY_PAGE_SIZE = 30;
const EXONOVA_PREVIEW_PAGE_SIZE = 10;
let exonovaDictionary = [];
let exonovaDictionaryRequest = null;
let exonovaDictionaryPage = 0;
let exonovaDictionarySort = { field: "column", direction: 1 };
let exonovaPreviewPage = 0;
let exonovaPreviewRows = [];
let exonovaProfile = null;
let exonovaSuggestionTimer = null;
let exonovaMissingChart = null;

function mountPageRoutes() {
    const main = document.querySelector("main");
    if (!main || main.dataset.routesMounted) return;
    const hero = document.querySelector(".hero");
    const originalSections = new Map([...main.querySelectorAll(":scope > section")].map(section => [section.id, section]));
    const views = new Map();
    Object.keys(EXONOVA_ROUTES).forEach(route => {
        const view = document.createElement("div");
        view.className = "page-view";
        view.id = `page-${route}`;
        view.dataset.route = route;
        view.hidden = true;
        main.appendChild(view);
        views.set(route, view);
    });
    views.get("planet-profile").innerHTML = `<section class="profile-page-section"><a class="profile-back" href="#/explorer">← Back to explorer</a><div class="section-heading"><div><div class="section-kicker">CATALOGUE RECORD / FULL SOURCE PROFILE</div><h1 id="profileName">Loading profile…</h1><p id="profileNote">Loading original snapshot attributes…</p></div><button id="profileExport" type="button">Download record CSV</button></div><div id="profileSummary" class="profile-summary"></div><div class="profile-controls"><label>Find an attribute<input id="profileSearch" type="search" placeholder="Search field name or meaning"></label><label class="show-missing-control"><input id="showMissingAttributes" type="checkbox"> Include unreported attributes</label></div><p id="profileStatus" class="status" role="status" aria-live="polite"></p><div class="table-container profile-attribute-wrap"><table class="dictionary-table"><thead><tr><th>Original source field</th><th>Attribute</th><th>Value</th><th>Unit</th><th>Meaning / note</th></tr></thead><tbody id="profileRows"></tbody></table></div></section>`;
    if (hero) views.get("overview").appendChild(hero);
    Object.entries(EXONOVA_ROUTES).forEach(([route, definition]) => definition.sections.forEach(id => {
        const section = originalSections.get(id);
        if (section) views.get(route).appendChild(section);
    }));

    const overviewSection = originalSections.get("overview");
    const overviewBrief = document.createElement("div");
    overviewBrief.className = "overview-brief";
    overviewBrief.innerHTML = `<div><span class="section-kicker">A RESEARCH WORKSPACE</span><h2>From archive records to inspectable patterns.</h2><p>ExoNova connects data quality, exploratory statistics, clustering and planet-by-planet inspection so each discovery can be traced to its measurements.</p></div><div class="route-shortcuts"><a href="#/dataset-lab">Inspect the dataset <span>↗</span></a><a href="#/discovery">Explore computed patterns <span>↗</span></a><a href="#/kdd-path">Follow the KDD path <span>↗</span></a></div>`;
    overviewSection?.appendChild(overviewBrief);
    const overviewCharts = document.createElement("div");
    overviewCharts.className = "chart-grid overview-chart-grid";
    ["discoveryChart", "radiusChart"].forEach(id => {
        const card = document.getElementById(id)?.closest(".chart-card");
        if (card) overviewCharts.appendChild(card);
    });
    if (overviewCharts.children.length) overviewSection?.appendChild(overviewCharts);
    const analytics = originalSections.get("analytics");
    analytics?.querySelectorAll(".chart-grid").forEach(grid => {
        if (!grid.children.length) grid.remove();
        else grid.classList.add("discovery-chart-grid");
    });
    const clusterCard = analytics?.querySelector("#clusterChart")?.closest(".chart-card");
    const clusterGrid = clusterCard?.parentElement;
    if (clusterGrid && !clusterGrid.querySelector(".system-visual-card")) {
        clusterGrid.classList.add("discovery-feature-grid");
        const visualCard = document.createElement("article");
        visualCard.className = "chart-card system-visual-card";
        visualCard.innerHTML = `<div class="system-visual-heading"><div><span class="section-kicker">ILLUSTRATIVE / NOT DATA-DERIVED</span><h2>A planetary system, imagined</h2><p>An orbital scene to set the scale of exploration. It does not represent a system in this catalogue.</p></div><span class="system-marker" aria-hidden="true">✦</span></div><figure class="orbital-scene" role="img" aria-label="Illustrative planetary system with a glowing central star, three orbiting planets, and orbital paths. This is not an observed or discovered system."><div class="nebula-glow"></div><div class="orbital-system"><div class="orbit-track orbit-track-one"><i class="orbiting-world world-one"></i></div><div class="orbit-track orbit-track-two"><i class="orbiting-world world-two"></i></div><div class="orbit-track orbit-track-three"><i class="orbiting-world world-three"></i></div><div class="host-star"><span></span></div></div><figcaption><span><i class="legend-star"></i>Host star</span><span><i class="legend-orbit"></i>Illustrative orbits</span></figcaption></figure>`;
        clusterGrid.appendChild(visualCard);
    }

    function routeFromLocation() {
        const raw = location.hash.replace(/^#\/?/, "");
        const profileName = raw.startsWith("planet/") ? decodeURIComponent(raw.slice(7)) : "";
        const route = profileName ? "planet-profile" : (EXONOVA_ROUTES[raw] ? raw : (EXONOVA_ROUTE_ALIASES[raw] || "overview"));
        views.forEach((view, key) => {
            view.hidden = key !== route;
            view.setAttribute("aria-hidden", String(key !== route));
        });
        document.querySelectorAll(".site-nav a[data-route]").forEach(link => {
            if (link.dataset.route === (route === "planet-profile" ? "explorer" : route)) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
        document.title = `${profileName || EXONOVA_ROUTES[route].title} | ExoNova`;
        window.scrollTo({ top: 0, behavior: "instant" });
        requestAnimationFrame(() => [discoveryChart, radiusChart, clusterChart, evaluationChart, pcaChart, exonovaMissingChart].forEach(chart => chart?.resize()));
        if (route === "dataset-lab") {
            loadExonovaDictionary();
            loadExonovaPreview();
        }
        if (profileName) loadExonovaProfile(profileName);
    }
    window.addEventListener("hashchange", routeFromLocation);
    if (!location.hash || !location.hash.startsWith("#/")) {
        const oldHash = location.hash.slice(1);
        history.replaceState(null, "", `#/` + (EXONOVA_ROUTE_ALIASES[oldHash] || "overview"));
    }
    main.dataset.routesMounted = "true";
    routeFromLocation();
}

const EXONOVA_KDD_DETAILS = [
    ["Catalog fields are selected", "The source snapshot has 6,451 records and 703 attributes. The analytical extract selects 13 fields describing identity, discovery, planetary measurements, orbital properties and host context.", "Input: original CSV and saved source schema.", "Output: selected 13-field extract."],
    ["Data quality is checked", "Names are trimmed; blank names and duplicate planet names are removed. Numeric coercion, infinite values and selected physical constraints are audited. IQR outliers are flagged for review, not silently removed.", "Input: selected raw fields.", "Output: cleaned extract and recorded quality summary."],
    ["Sources are kept explicit", "This project snapshot is treated as a single source table. There is no cross-source join in the supplied pipeline.", "Input: one archive-attributed snapshot.", "Output: a documented single-source analytical dataset."],
    ["Features are prepared for distance calculations", "For clustering, rows missing all three model measurements are excluded. Remaining feature gaps are median-imputed inside the pipeline, then features are standardized.", "Input: radius, mass parameter and equilibrium temperature.", "Output: comparable model features."],
    ["Similar records are grouped", "K-Means assigns records to centroids using distance in the standardized three-feature space. No labels are used, so this is unsupervised, exploratory learning.", "Input: prepared numerical features.", "Output: groups, profile summaries and PCA coordinates."],
    ["Candidate group counts are compared", "The saved pipeline evaluates K values from 2 to 8. Inertia and a reproducible sampled silhouette score support selection; neither is classification accuracy.", "Input: fitted candidate models and a fixed random seed.", "Output: comparison metrics and a selected configuration."],
    ["Patterns are presented with their evidence", "Charts, profiles, pairwise correlations, and record-level profiles connect a reported pattern back to catalog measurements.", "Input: original values and computed analysis.", "Output: inspectable exploratory findings with limitations." ]
];

function setupKddStages() {
    const list = document.querySelector(".kdd-flow");
    const detail = document.getElementById("kddStageDetail");
    if (!list || !detail || list.dataset.interactive) return;
    list.dataset.interactive = "true";
    [...list.children].forEach((item, index) => {
        const number = item.querySelector("span")?.textContent || String(index + 1).padStart(2, "0");
        const title = item.querySelector("strong")?.textContent || "Stage";
        const teaserNode = item.querySelector("p");
        const teaserText = teaserNode?.textContent || "";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "kdd-stage-button";
        button.setAttribute("aria-label", `Stage ${number}: ${title}`);
        button.setAttribute("aria-pressed", "false");
        const numberNode = document.createElement("span"); numberNode.textContent = number;
        const heading = document.createElement("strong"); heading.textContent = title;
        const teaser = document.createElement("p"); teaser.textContent = teaserText;
        if (teaserNode?.id) teaser.id = teaserNode.id;
        button.append(numberNode, heading, teaser);
        button.addEventListener("click", () => {
            list.querySelectorAll("button").forEach(stage => stage.setAttribute("aria-pressed", String(stage === button)));
            const [titleText, bodyText, inputText, outputText] = EXONOVA_KDD_DETAILS[index];
            detail.replaceChildren();
            const kicker = document.createElement("span"); kicker.className = "section-kicker"; kicker.textContent = `STAGE ${number} / ${title.toUpperCase()}`;
            const h3 = document.createElement("h3"); h3.textContent = titleText;
            const p = document.createElement("p"); p.textContent = bodyText;
            const meta = document.createElement("div"); meta.className = "stage-detail-meta";
            [inputText, outputText].forEach(text => { const span = document.createElement("span"); span.textContent = text; meta.appendChild(span); });
            detail.append(kicker, h3, p, meta);
        });
        item.replaceChildren(button);
    });
    list.querySelector("button")?.click();
}

async function loadExonovaDictionary() {
    const body = document.getElementById("dictionaryRows");
    if (!body || exonovaDictionary.length) { renderExonovaDictionary(); return; }
    body.innerHTML = `<tr><td colspan="8">Loading all source-column metadata…</td></tr>`;
    try {
        exonovaDictionaryRequest ||= apiGet("/api/data-dictionary");
        const data = await exonovaDictionaryRequest;
        exonovaDictionary = data.attributes;
        document.getElementById("dictionaryCount").textContent = `${formatNumber(data.attribute_count)} SOURCE FIELDS`;
        renderExonovaSchemaSummary(data);
        renderExonovaDictionary();
    } catch (error) {
        body.innerHTML = `<tr><td colspan="8">Could not load the source dictionary. ${error.message}</td></tr>`;
        exonovaDictionaryRequest = null;
    }
}

function renderExonovaSchemaSummary(data) {
    const typeContainer = document.getElementById("schemaTypeSummary");
    if (typeContainer) {
        const counts = new Map();
        data.attributes.forEach(item => counts.set(item.dtype, (counts.get(item.dtype) || 0) + 1));
        typeContainer.replaceChildren();
        [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([dtype, count]) => {
            const chip = document.createElement("div"); chip.className = "schema-type-chip";
            const label = document.createElement("strong"); label.textContent = dtype;
            const number = document.createElement("span"); number.textContent = `${formatNumber(count)} fields`;
            chip.append(label, number); typeContainer.appendChild(chip);
        });
    }
    const canvas = document.getElementById("missingChart");
    if (!canvas || typeof Chart === "undefined") return;
    const incomplete = data.attributes.filter(item => item.missing_count > 0).sort((a, b) => b.missing_count - a.missing_count).slice(0, 12).reverse();
    if (exonovaMissingChart) exonovaMissingChart.destroy();
    const options = chartDefaults();
    options.indexAxis = "y";
    options.plugins.legend.display = false;
    options.plugins.tooltip.callbacks = {label: context => `${formatNumber(context.raw)} missing of ${formatNumber(data.records)} (${formatNumber(data.attributes.find(item => item.column === context.label)?.missing_percent, 2)}%)`};
    options.scales.x.beginAtZero = true;
    options.scales.x.title = {display: true, text: "Missing records", color: "#93a3bf"};
    options.scales.y.ticks = {color: "#b9c6de", font: {family: "DM Mono", size: 9}};
    exonovaMissingChart = new Chart(canvas, {type: "bar", data: {labels: incomplete.map(item => item.column), datasets: [{data: incomplete.map(item => item.missing_count), backgroundColor: incomplete.map((_, index) => `rgba(77,226,237,${0.42 + index * 0.035})`), borderColor: "#4de2ed", borderWidth: 1, borderRadius: 4}]}, options});
}

function renderExonovaDictionary() {
    const body = document.getElementById("dictionaryRows");
    if (!body || !exonovaDictionary.length) return;
    const query = document.getElementById("dictionarySearch").value.trim().toLocaleLowerCase();
    const filtered = exonovaDictionary.filter(item => [item.column, item.label, item.description, item.unit, item.dtype].join(" ").toLocaleLowerCase().includes(query));
    filtered.sort((a, b) => String(a[exonovaDictionarySort.field] ?? "").localeCompare(String(b[exonovaDictionarySort.field] ?? ""), undefined, {numeric: true, sensitivity: "base"}) * exonovaDictionarySort.direction);
    const pages = Math.max(1, Math.ceil(filtered.length / EXONOVA_DICTIONARY_PAGE_SIZE));
    exonovaDictionaryPage = Math.min(exonovaDictionaryPage, pages - 1);
    const visible = filtered.slice(exonovaDictionaryPage * EXONOVA_DICTIONARY_PAGE_SIZE, (exonovaDictionaryPage + 1) * EXONOVA_DICTIONARY_PAGE_SIZE);
    body.replaceChildren();
    visible.forEach(item => {
        const row = document.createElement("tr");
        const values = [item.column, item.label, item.description, item.dtype, item.unit, item.example ?? "—", `${formatNumber(item.missing_count)} (${formatNumber(item.missing_percent, 2)}%)`, item.in_clustering ? "Clustering feature" : (item.in_analysis ? "Selected analysis field" : "Source-only field")];
        values.forEach((value, index) => { const cell = document.createElement("td"); cell.textContent = String(value); if (!item.metadata_source.startsWith("Matched")) cell.title = item.metadata_source; if (index === 0) cell.className = "source-field"; row.appendChild(cell); });
        body.appendChild(row);
    });
    if (!visible.length) body.innerHTML = `<tr><td colspan="8">No source attributes match that search.</td></tr>`;
    document.getElementById("dictionaryPage").textContent = `${formatNumber(filtered.length)} fields · Page ${exonovaDictionaryPage + 1} of ${pages}`;
    document.getElementById("dictionaryPrev").disabled = exonovaDictionaryPage === 0;
    document.getElementById("dictionaryNext").disabled = exonovaDictionaryPage + 1 >= pages;
}

async function loadExonovaPreview() {
    const body = document.getElementById("previewRows");
    if (!body) return;
    document.getElementById("previewStatus").textContent = "Loading selected-field records…";
    try {
        const params = new URLSearchParams({search: document.getElementById("previewSearch").value.trim(), sort_by: document.getElementById("previewSort").value, sort_order: document.getElementById("previewOrder").value, limit: String(EXONOVA_PREVIEW_PAGE_SIZE), offset: String(exonovaPreviewPage * EXONOVA_PREVIEW_PAGE_SIZE)});
        const data = await apiGet(`/api/dataset-preview?${params}`);
        exonovaPreviewRows = data.records;
        const head = document.getElementById("previewHead"); head.replaceChildren();
        const headerRow = document.createElement("tr");
        data.fields.forEach(field => { const cell = document.createElement("th"); cell.textContent = field; cell.title = field; headerRow.appendChild(cell); });
        head.appendChild(headerRow);
        body.replaceChildren();
        data.records.forEach(record => {
            const row = document.createElement("tr");
            data.fields.forEach(field => { const cell = document.createElement("td"); cell.textContent = record[field] === null || record[field] === undefined ? "—" : String(record[field]); if (record[field] === null || record[field] === undefined) cell.className = "missing-value"; row.appendChild(cell); });
            body.appendChild(row);
        });
        if (!data.records.length) body.innerHTML = `<tr><td colspan="13">No records match this search.</td></tr>`;
        const pages = Math.ceil(data.total / EXONOVA_PREVIEW_PAGE_SIZE);
        document.getElementById("previewStatus").textContent = `${formatNumber(data.total)} matching processed records · Blank catalog values appear as —.`;
        document.getElementById("previewPage").textContent = `Page ${data.total ? exonovaPreviewPage + 1 : 0} of ${pages}`;
        document.getElementById("previewPrev").disabled = exonovaPreviewPage === 0;
        document.getElementById("previewNext").disabled = (exonovaPreviewPage + 1) * EXONOVA_PREVIEW_PAGE_SIZE >= data.total;
    } catch (error) {
        document.getElementById("previewStatus").textContent = `Dataset preview failed: ${error.message}`;
        body.innerHTML = `<tr><td colspan="13">The processed extract could not be loaded.</td></tr>`;
    }
}

async function loadExonovaProfile(name) {
    const heading = document.getElementById("profileName");
    if (!heading) return;
    heading.textContent = name;
    document.getElementById("profileNote").textContent = "Loading all available source attributes…";
    document.getElementById("profileRows").innerHTML = `<tr><td colspan="5">Loading the complete source record…</td></tr>`;
    try {
        const data = await apiGet(`/api/planets/${encodeURIComponent(name)}/profile`);
        exonovaProfile = data;
        heading.textContent = data.name;
        document.getElementById("profileNote").textContent = data.measurement_note;
        document.getElementById("profileSummary").textContent = `${formatNumber(data.reported_count)} of ${formatNumber(data.attribute_count)} original source fields have a reported value.`;
        document.getElementById("profileSearch").value = "";
        document.getElementById("showMissingAttributes").checked = false;
        document.getElementById("profileExport").onclick = () => downloadExonovaCSV(`${data.name.replace(/[^a-z0-9]+/gi, "_")}_source_record.csv`, [Object.fromEntries(data.attributes.map(item => [item.column, item.value]))]);
        renderExonovaProfile();
    } catch (error) {
        document.getElementById("profileNote").textContent = `No matching catalogue record was found in this supplied snapshot. ${error.message}`;
        document.getElementById("profileRows").innerHTML = `<tr><td colspan="5">No catalogue record was found.</td></tr>`;
    }
}

function renderExonovaProfile() {
    if (!exonovaProfile) return;
    const query = document.getElementById("profileSearch").value.trim().toLocaleLowerCase();
    const includeMissing = document.getElementById("showMissingAttributes").checked;
    const rows = exonovaProfile.attributes.filter(item => (includeMissing || item.value !== null) && [item.column, item.label, item.description, item.unit].join(" ").toLocaleLowerCase().includes(query));
    const body = document.getElementById("profileRows"); body.replaceChildren();
    rows.forEach(item => {
        const row = document.createElement("tr");
        [item.column, item.label, item.value === null ? "Not reported" : item.value, item.unit, item.description].forEach((value, index) => { const cell = document.createElement("td"); cell.textContent = String(value); if (index === 0) cell.className = "source-field"; if (index === 2 && item.value === null) cell.className = "missing-value"; row.appendChild(cell); });
        body.appendChild(row);
    });
    if (!rows.length) body.innerHTML = `<tr><td colspan="5">No attributes match this filter.</td></tr>`;
    document.getElementById("profileStatus").textContent = `Showing ${formatNumber(rows.length)} ${includeMissing ? "source attributes" : "reported values"}.`;
}

function downloadExonovaCSV(filename, rows) {
    if (!rows?.length) return;
    const fields = [...new Set(rows.flatMap(row => Object.keys(row)))];
    const escape = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [fields.map(escape).join(","), ...rows.map(row => fields.map(field => escape(row[field])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {type: "text/csv;charset=utf-8"}));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

function setupExonovaPageControls() {
    const dictionarySearch = document.getElementById("dictionarySearch");
    dictionarySearch?.addEventListener("input", () => { exonovaDictionaryPage = 0; renderExonovaDictionary(); });
    document.getElementById("dictionaryPrev")?.addEventListener("click", () => { exonovaDictionaryPage--; renderExonovaDictionary(); });
    document.getElementById("dictionaryNext")?.addEventListener("click", () => { exonovaDictionaryPage++; renderExonovaDictionary(); });
    document.querySelectorAll(".dataset-tools-panel .dictionary-table thead th").forEach((header, index) => {
        header.title = "Click to sort this field";
        header.setAttribute("role", "button");
        header.tabIndex = 0;
        const sort = () => {
        const fields = ["column", "label", "description", "dtype", "unit", "example", "missing_count", "in_analysis"];
        const field = fields[index];
        if (!field || index === 2) return;
        exonovaDictionarySort = {field, direction: exonovaDictionarySort.field === field ? -exonovaDictionarySort.direction : 1};
        exonovaDictionaryPage = 0; renderExonovaDictionary();
        };
        header.addEventListener("click", sort);
        header.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); sort(); } });
    });
    ["previewSearchButton"].forEach(id => document.getElementById(id)?.addEventListener("click", () => { exonovaPreviewPage = 0; loadExonovaPreview(); }));
    document.getElementById("previewSearch")?.addEventListener("keydown", event => { if (event.key === "Enter") { exonovaPreviewPage = 0; loadExonovaPreview(); } });
    ["previewSort", "previewOrder"].forEach(id => document.getElementById(id)?.addEventListener("change", () => { exonovaPreviewPage = 0; loadExonovaPreview(); }));
    document.getElementById("previewPrev")?.addEventListener("click", () => { exonovaPreviewPage--; loadExonovaPreview(); });
    document.getElementById("previewNext")?.addEventListener("click", () => { exonovaPreviewPage++; loadExonovaPreview(); });
    document.getElementById("previewDownload")?.addEventListener("click", () => {
        const query = new URLSearchParams({search: document.getElementById("previewSearch").value.trim(), sort_by: document.getElementById("previewSort").value, sort_order: document.getElementById("previewOrder").value});
        const link = document.createElement("a"); link.href = `${API_BASE}/api/dataset-preview.csv?${query}`; link.click();
    });
    document.getElementById("profileSearch")?.addEventListener("input", renderExonovaProfile);
    document.getElementById("showMissingAttributes")?.addEventListener("change", renderExonovaProfile);
    document.getElementById("runClustering")?.addEventListener("click", runExonovaClustering);
    document.getElementById("downloadCorrelation")?.addEventListener("click", () => { const link = document.createElement("a"); link.href = `${API_BASE}/api/correlations.csv`; link.click(); });
}

async function apiPost(endpoint) {
    const response = await fetch(`${API_BASE}${endpoint}`, {method: "POST"});
    if (!response.ok) throw new Error(`API request failed: ${endpoint} (${response.status})`);
    return response.json();
}

async function runExonovaClustering() {
    const button = document.getElementById("runClustering");
    const status = document.getElementById("clusterRunStatus");
    button.disabled = true;
    status.textContent = "Fitting K-Means to the supplied dataset…";
    try {
        const k = Number(document.getElementById("clusterK").value);
        const result = await apiPost(`/api/clustering/run?n_clusters=${k}`);
        const summary = result.summary;
        const profiles = result.profiles;
        const sizes = profiles.map(profile => Number(profile.planet_count));
        const total = sizes.reduce((sum, value) => sum + value, 0);
        const labels = profiles.map(profile => `Cluster ${profile.cluster}`);
        if (clusterChart) { clusterChart.data.labels = labels; clusterChart.data.datasets[0].data = sizes; clusterChart.update(); }
        renderClusterInsights({labels, counts: sizes, average_radius: profiles.map(item => item.pl_rade_mean), average_mass: profiles.map(item => item.pl_bmasse_mean), average_temperature: profiles.map(item => item.pl_eqt_mean)});
        const rows = profiles.map(profile => ({...profile, planet_percentage: total ? Number(profile.planet_count) / total * 100 : 0}));
        renderExonovaClusterProfiles(rows);
        renderExonovaPCA(result.pca_points);
        document.getElementById("clusterEvaluationMetrics").textContent = `User-selected K=${summary.selected_k}; silhouette ${formatNumber(summary.selected_silhouette_score, 3)} on a reproducible sample of ${formatNumber(summary.silhouette_sample_size)} records; inertia ${formatNumber(summary.selected_inertia, 2)}. A fixed K is a user-selected exploratory run, not a test of future performance.`;
        document.getElementById("kddEvaluation").textContent = `User-selected K=${summary.selected_k}; silhouette ${formatNumber(summary.selected_silhouette_score, 3)} on an internal reproducible sample.`;
        status.textContent = `Completed actual K=${k} clustering on ${formatNumber(summary.rows_clustered)} records. Saved default artifacts were not overwritten.`;
    } catch (error) {
        status.textContent = `The requested clustering run failed: ${error.message}`;
    } finally { button.disabled = false; }
}

function renderExonovaClusterProfiles(profiles) {
    const container = document.getElementById("clusterProfileTable");
    container.replaceChildren();
    const table = document.createElement("table"); table.className = "profile-table";
    const headers = ["Cluster", "Planets", "Share", "Radius mean", "Radius median", "Mass mean", "Mass median", "Temperature mean (K)", "Temperature median (K)"];
    const thead = document.createElement("thead"); const header = document.createElement("tr");
    headers.forEach(label => { const th = document.createElement("th"); th.textContent = label; header.appendChild(th); }); thead.appendChild(header); table.appendChild(thead);
    const tbody = document.createElement("tbody");
    profiles.forEach(profile => { const tr = document.createElement("tr"); const values = [`Cluster ${profile.cluster}`, profile.planet_count, `${formatNumber(profile.planet_percentage, 1)}%`, profile.pl_rade_mean, profile.pl_rade_median, profile.pl_bmasse_mean, profile.pl_bmasse_median, profile.pl_eqt_mean, profile.pl_eqt_median]; values.forEach((value, index) => { const td = document.createElement("td"); td.textContent = index === 0 ? value : formatNumber(value, 2); tr.appendChild(td); }); tbody.appendChild(tr); });
    table.appendChild(tbody); container.appendChild(table);
}

function renderExonovaPCA(points) {
    if (!pcaChart || !points) return;
    const clusters = [...new Set(points.map(point => Number(point.cluster)))].sort((a, b) => a - b);
    pcaChart.data.datasets = clusters.map((cluster, index) => ({label: `Cluster ${cluster}`, data: points.filter(point => Number(point.cluster) === cluster).map(point => ({x: Number(point.component_1), y: Number(point.component_2), planetName: point.pl_name})), backgroundColor: `${CLUSTER_COLORS[index % CLUSTER_COLORS.length]}bb`, pointRadius: 2.5, pointHoverRadius: 5}));
    pcaChart.update();
}

