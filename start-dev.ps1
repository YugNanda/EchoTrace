# Starts both the EchoTrace FastAPI backend (:8000) and Vite React frontend (:5173).
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PyExe = Join-Path $Root "backend\.venv\Scripts\python.exe"

if (-not (Test-Path $PyExe)) {
    Write-Host "Creating Python virtual environment and installing dependencies..." -ForegroundColor Cyan
    python -m venv (Join-Path $Root "backend\.venv")
    & $PyExe -m pip install -r (Join-Path $Root "backend\requirements.txt")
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
