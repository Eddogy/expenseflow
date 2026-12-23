# Starts ExpenseFlow with one command (Windows): powershell -ExecutionPolicy Bypass -File .\start.ps1
# Needs only Docker Desktop. The first time it creates .env with random passwords; later it does not change it (a new password would not open the database).
# The file is UTF-8 with BOM: without it Windows PowerShell 5.1 would break dashes and Lithuanian letters.
Set-Location $PSScriptRoot

# A cryptographic generator: values of System.Random can be guessed
function New-RandomBytes([int]$Count) {
    $bytes = New-Object byte[] $Count
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return , $bytes
}
function New-RandomHex([int]$Count) {
    return -join ((New-RandomBytes $Count) | ForEach-Object { $_.ToString('x2') })
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host 'Docker was not found. Install Docker Desktop: https://www.docker.com/products/docker-desktop/'
    exit 1
}
# The error text is hidden through cmd: PowerShell 5.1 would turn a redirected error stream into error records
cmd /c 'docker info >nul 2>&1'
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker is not running. Open Docker Desktop, wait until it starts and run this script again.'
    exit 1
}

$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $envPath)) {
    # SQL Server: capital, small letter, digit, symbol; JWT ≥ 32 bytes; demo: short but random.
    $lines = @(
        "SA_PASSWORD=Sa1-$(New-RandomHex 12)",
        "JWT_KEY=$([Convert]::ToBase64String((New-RandomBytes 48)))",
        "DEMO_PASSWORD=Ef1-$(New-RandomHex 4)"
    )
    # No BOM: docker compose would take it for a part of the first variable's name
    [IO.File]::WriteAllLines($envPath, $lines, (New-Object Text.UTF8Encoding $false))
    Write-Host 'Created .env with new random passwords.'
}
# .env made by an older version has no key of the test bank: it is added, everything else stays
if (-not (Select-String -Path $envPath -Pattern '^BANK_KEY=' -Quiet)) {
    [IO.File]::AppendAllText($envPath, "`nBANK_KEY=$(New-RandomHex 24)`n", (New-Object Text.UTF8Encoding $false))
}

Write-Host 'Building and starting the containers (the first time takes 5–10 minutes, images are downloaded)...'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) {
    Write-Host 'The containers did not start – the error is above.'
    exit 1
}

Write-Host 'Waiting for the system to answer...'
for ($i = 0; $i -lt 90; $i++) {
    try {
        $null = Invoke-WebRequest -Uri 'http://localhost:8080/api/v1/health' -UseBasicParsing -TimeoutSec 5
        $demo = ((Get-Content $envPath | Where-Object { $_ -like 'DEMO_PASSWORD=*' }) -split '=', 2)[1]
        Write-Host ''
        Write-Host 'ExpenseFlow is running: http://localhost:8080'
        Write-Host "Sign in as paulius.jankauskas@logitera.lt (employee). The password of all accounts: $demo"
        Write-Host 'Other accounts are in README.md. To stop: docker compose stop'
        exit 0
    }
    catch {
        Start-Sleep -Seconds 5
    }
}

Write-Host 'The system did not answer in 7 minutes. Status: docker compose ps   Errors: docker compose logs api'
exit 1
