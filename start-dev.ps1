# Starts both the EchoTrace FastAPI backend (:8000) and Vite React frontend (:5173).
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "Python 3.10+ is required. Install Python and ensure it is on PATH."
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw "Node.js 18+ is required. Install Node.js and ensure npm is on PATH."
}

$NodeModules = Join-Path $Root "node_modules"
if (-not (Test-Path $NodeModules)) {
    Write-Host "Installing frontend dependencies (npm install)..." -ForegroundColor Cyan
    Set-Location $Root
    & npm.cmd install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
}

$PyExe = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $PyExe)) {
    Write-Host "Creating Python virtual environment and installing dependencies..." -ForegroundColor Cyan
    python -m venv (Join-Path $Root "backend\.venv")
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Python virtual environment." }
    & $PyExe -m pip install -r (Join-Path $Root "backend\requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "Failed to install Python requirements." }
}

Write-Host "Starting FastAPI Risk Intelligence API on http://127.0.0.1:8000 ..." -ForegroundColor Green
$BackendProc = Start-Process -FilePath $PyExe `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory (Join-Path $Root "backend") `
    -PassThru

try {
    Write-Host "Starting Vite React Dashboard on http://localhost:5173 ..." -ForegroundColor Green
    Write-Host "Swagger Docs: http://127.0.0.1:8000/docs" -ForegroundColor Yellow
    Set-Location $Root
    & npm.cmd run dev
} finally {
    if ($BackendProc -and -not $BackendProc.HasExited) {
        Write-Host "Stopping FastAPI backend..." -ForegroundColor Cyan
        Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
