# Starts ExpenseFlow with one command (Windows): powershell -ExecutionPolicy Bypass -File .\start.ps1
# With made-up people to try it out. For your own company, empty: … -File .\start.ps1 -Company
# Needs only Docker Desktop. The first time it creates .env (.env.company) with random passwords; later it does not change it (a new password would not open the database).
# The file is UTF-8 with BOM: without it Windows PowerShell 5.1 would break dashes and Lithuanian letters.
param([switch]$Company)
Set-Location $PSScriptRoot

# The demo and the company have their own passwords, data and address, so both can run on one computer
if ($Company) {
    $envName = '.env.company'
    $url = 'http://localhost:8090'
    $compose = @('compose', '-p', 'expenseflow-company', '--env-file', $envName, '-f', 'docker-compose.yml', '-f', 'deploy/docker-compose.company.yml')
}
else {
    $envName = '.env'
    $url = 'http://localhost:8080'
    $compose = @('compose')
}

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

$envPath = Join-Path $PSScriptRoot $envName
if (-not (Test-Path $envPath)) {
    # Data of an earlier copy opens only with the password from its own .env: a new one would only make a person wait for nothing
    $project = if ($Company) { 'expenseflow-company' } else { (docker compose config --no-interpolate | Select-String -Pattern '^name: (.+)$').Matches[0].Groups[1].Value }
    if (docker volume ls -q --filter "name=^${project}_sqldata$") {
        Write-Host "Docker still has the data of an earlier copy (${project}_sqldata), but $envName with its password is gone. Nothing was changed."
        Write-Host "Put that $envName back into this folder."
        if (-not $Company) { Write-Host 'Or give this folder another name: the data is named after it, so a new system will start beside the old one.' }
        exit 1
    }
    # SQL Server: capital, small letter, digit, symbol; JWT ≥ 32 bytes; demo: short but random.
    $lines = @(
        "SA_PASSWORD=Sa1-$(New-RandomHex 12)",
        "JWT_KEY=$([Convert]::ToBase64String((New-RandomBytes 48)))"
    )
    # A company has no demo people, no test bank and no test accounts
    if ($Company) { $lines += 'DEMO_PASSWORD=', 'BANK_KEY=', 'IDENTITY_KEY=', 'WEB_PORT=8090', 'DB_PORT=1434' }
    else { $lines += "DEMO_PASSWORD=Ef1-$(New-RandomHex 4)" }
    # No BOM: docker compose would take it for a part of the first variable's name
    [IO.File]::WriteAllLines($envPath, $lines, (New-Object Text.UTF8Encoding $false))
    Write-Host "Created $envName with new random passwords."
}
# Keys of the test bank and the test accounts. .env made by an older version has none: they are added, everything else stays
foreach ($key in 'BANK_KEY', 'IDENTITY_KEY') {
    if (-not (Select-String -Path $envPath -Pattern "^$key=" -Quiet)) {
        [IO.File]::AppendAllText($envPath, "`n$key=$(New-RandomHex 24)`n", (New-Object Text.UTF8Encoding $false))
    }
}
# Opened for the phones of this network (see .env.example): then "localhost" does not answer
$bind = Select-String -Path $envPath -Pattern '^WEB_BIND=(\S+)' | Select-Object -Last 1
if ($bind) { $url = $url -replace 'localhost', $bind.Matches[0].Groups[1].Value }

Write-Host 'Building and starting the containers (the first time takes 5–10 minutes, images are downloaded)...'
docker @compose up -d --build
if ($LASTEXITCODE -ne 0) {
    Write-Host 'The containers did not start – the error is above.'
    exit 1
}

Write-Host 'Waiting for the system to answer...'
for ($i = 0; $i -lt 90; $i++) {
    try {
        $null = Invoke-WebRequest -Uri "$url/api/v1/health" -UseBasicParsing -TimeoutSec 5
        Write-Host ''
        Write-Host "ExpenseFlow is running: $url"
        if ($Company) {
            # The server prints the setup code when somebody asks whether the system is empty: only who sees this window can open it
            $setup = Invoke-RestMethod -Uri "$url/api/v1/setup" -TimeoutSec 30
            if ($setup.isNeeded) {
                $code = (docker @compose logs --no-log-prefix api | Select-String -Pattern 'Setup code: ([A-Z0-9-]{9})' | Select-Object -Last 1).Matches[0].Groups[1].Value
                Write-Host "The setup code: $code. The page for entering your company opens now."
                Start-Process "$url/setup#code=$code"
            }
            Write-Host 'To stop: docker compose -p expenseflow-company stop. How to put it on a server for everybody: deploy/README.md'
            exit 0
        }
        $demo = ((Get-Content $envPath | Where-Object { $_ -like 'DEMO_PASSWORD=*' }) -split '=', 2)[1]
        Write-Host "Sign in as paulius.jankauskas@logitera.lt (employee). The password of all accounts: $demo"
        Write-Host 'Other accounts are in README.md. To stop: docker compose stop'
        exit 0
    }
    catch {
        Start-Sleep -Seconds 5
    }
}

Write-Host "The system did not answer in 7 minutes. Status: docker $($compose -join ' ') ps   Errors: docker $($compose -join ' ') logs api"
exit 1
