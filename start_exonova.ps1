param(
    [switch]$Stop,
    [switch]$NoOpen
)

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot
$StateFile = Join-Path $ProjectRoot ".exonova-processes.json"
$ApiUrl = "http://127.0.0.1:8000"
$FrontendUrl = "http://127.0.0.1:5500"

if ($Stop) {
    if (-not (Test-Path -LiteralPath $StateFile)) {
        Write-Host "No ExoNova servers started by this script were recorded."
        exit 0
    }
    $State = Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json
    foreach ($Entry in $State) {
        $Process = Get-CimInstance Win32_Process -Filter "ProcessId = $($Entry.ProcessId)" -ErrorAction SilentlyContinue
        if ($Process -and $Process.CommandLine -like "*$($Entry.CommandLineMatch)*") {
            Stop-Process -Id $Entry.ProcessId -Force
            Write-Host "Stopped ExoNova process $($Entry.ProcessId)."
        }
    }
    Remove-Item -LiteralPath $StateFile -Force
    exit 0
}

function Test-Endpoint([string]$Url, [string]$ExpectedText) {
    try {
        $Response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return ($Response.StatusCode -eq 200 -and $Response.Content.Contains($ExpectedText))
    } catch {
        return $false
    }
}

$PythonPath = $null
$DefaultPython = Get-Command python -ErrorAction SilentlyContinue
if ($DefaultPython) {
    $Candidate = $DefaultPython.Source
    & $Candidate -c "import fastapi, httpx, joblib, matplotlib, numpy, pandas, sklearn, uvicorn" 2>$null
    if ($LASTEXITCODE -eq 0) { $PythonPath = $Candidate }
}

$EnvironmentDirectory = Join-Path $ProjectRoot ".exonova-env"
$EnvironmentPython = Join-Path $EnvironmentDirectory "Scripts\python.exe"
if (-not $PythonPath) {
    $PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
    if (-not $PythonLauncher) {
        throw "Python with the project dependencies is unavailable. Install Python 3.10 or later, then run this script again."
    }
    if (-not (Test-Path -LiteralPath $EnvironmentPython)) {
        $CreatedEnvironment = $false
        foreach ($Version in @("3.13", "3.12", "3.11", "3.10")) {
            & $PythonLauncher.Source "-$Version" -m venv $EnvironmentDirectory 2>$null
            if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $EnvironmentPython)) {
                $CreatedEnvironment = $true
                break
            }
        }
        if (-not $CreatedEnvironment) {
            throw "Could not create a Python 3.10-3.13 environment. Install one of these versions and run this script again."
        }
    }
    $PythonPath = $EnvironmentPython
    & $PythonPath -m pip install -r (Join-Path $ProjectRoot "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed. Review the pip output above." }
}

$RequiredArtifacts = @(
    "data\processed\exoplanets_cleaned.csv",
    "data\processed\preprocessing_summary.json",
    "data\processed\source_schema.csv",
    "data\processed\exoplanets_clustered.csv",
    "data\processed\clustering_evaluation.json",
    "data\processed\cluster_profiles.csv",
    "data\processed\pca_coordinates.csv",
    "models\kmeans_pipeline.joblib"
)
$NeedsPipeline = $false
foreach ($RelativePath in $RequiredArtifacts) {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectRoot $RelativePath))) {
        $NeedsPipeline = $true
        break
    }
}
if ($NeedsPipeline) {
    & $PythonPath -m backend.preprocess
    if ($LASTEXITCODE -ne 0) { throw "Dataset preprocessing failed." }
    & $PythonPath -m models.exoplanet_clustering
    if ($LASTEXITCODE -ne 0) { throw "The clustering analysis failed." }
}

$StartedProcesses = @()
if (-not (Test-Endpoint "$ApiUrl/" "ExoNova Exoplanet Intelligence API")) {
    $ApiProcess = Start-Process -FilePath $PythonPath -ArgumentList @("-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000") -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
    $StartedProcesses += [pscustomobject]@{ ProcessId = $ApiProcess.Id; CommandLineMatch = "uvicorn backend.main:app" }
}
if (-not (Test-Endpoint $FrontendUrl "ExoNova | Exoplanet Intelligence Platform")) {
    $FrontendProcess = Start-Process -FilePath $PythonPath -ArgumentList @("-m", "http.server", "5500", "--directory", "frontend", "--bind", "127.0.0.1") -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru
    $StartedProcesses += [pscustomobject]@{ ProcessId = $FrontendProcess.Id; CommandLineMatch = "http.server 5500" }
}

$Ready = $false
for ($Attempt = 0; $Attempt -lt 20; $Attempt++) {
    if ((Test-Endpoint "$ApiUrl/" "ExoNova Exoplanet Intelligence API") -and
        (Test-Endpoint $FrontendUrl "ExoNova | Exoplanet Intelligence Platform")) {
        $Ready = $true
        break
    }
    Start-Sleep -Milliseconds 500
}
if (-not $Ready) { throw "ExoNova did not become ready on ports 8000 and 5500. Check for a port conflict, then run .\start_exonova.ps1 -Stop and try again." }

if ($StartedProcesses.Count -gt 0) {
    $Existing = @()
    if (Test-Path -LiteralPath $StateFile) {
        $Existing = @(Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json)
    }
    @($Existing + $StartedProcesses) | ConvertTo-Json | Set-Content -LiteralPath $StateFile -Encoding utf8
}
if (-not $NoOpen) { Start-Process $FrontendUrl }
Write-Host "ExoNova is ready at $FrontendUrl"
Write-Host "API documentation: $ApiUrl/docs"
Write-Host "Run .\start_exonova.ps1 -Stop to stop the servers started by this script."
