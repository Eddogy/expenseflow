# ExpenseFlow paleidimas viena komanda (Windows): powershell -ExecutionPolicy Bypass -File .\paleisk.ps1
# Reikia tik Docker Desktop. Pirmą kartą sukuria .env su atsitiktiniais slaptažodžiais; vėliau jo nekeičia (naujas slaptažodis nebeatrakintų DB).
# Failas – UTF-8 su BOM: be jo Windows PowerShell 5.1 sugadintų lietuviškas raides.
Set-Location $PSScriptRoot

# Kriptografinis generatorius: System.Random reikšmes galima atspėti
function New-RandomBytes([int]$Count) {
    $bytes = New-Object byte[] $Count
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return , $bytes
}
function New-RandomHex([int]$Count) {
    return -join ((New-RandomBytes $Count) | ForEach-Object { $_.ToString('x2') })
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host 'Nerastas Docker. Įdiekite Docker Desktop: https://www.docker.com/products/docker-desktop/'
    exit 1
}
# Klaidų tekstą slepiame per cmd: PowerShell 5.1 nukreiptą klaidų srautą paverstų klaidos įrašais
cmd /c 'docker info >nul 2>&1'
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker neįjungtas. Atidarykite Docker Desktop, palaukite, kol jis pasileis, ir paleiskite skriptą dar kartą.'
    exit 1
}

$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $envPath)) {
    # SQL Server: didžioji, mažoji, skaičius, simbolis; JWT ≥ 32 baitai; demo – trumpas, bet atsitiktinis.
    $lines = @(
        "SA_PASSWORD=Sa1-$(New-RandomHex 12)",
        "JWT_KEY=$([Convert]::ToBase64String((New-RandomBytes 48)))",
        "DEMO_PASSWORD=Ef1-$(New-RandomHex 4)"
    )
    # Be BOM: docker compose BOM'ą laikytų pirmo kintamojo vardo dalimi
    [IO.File]::WriteAllLines($envPath, $lines, (New-Object Text.UTF8Encoding $false))
    Write-Host 'Sukurtas .env su naujais atsitiktiniais slaptažodžiais.'
}

Write-Host 'Kuriami ir paleidžiami konteineriai (pirmą kartą – 5–10 min., nes atsisiunčiami atvaizdai)...'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Nepavyko paleisti konteinerių – klaida parašyta aukščiau.'
    exit 1
}

Write-Host 'Laukiama, kol sistema atsakys...'
for ($i = 0; $i -lt 90; $i++) {
    try {
        $null = Invoke-WebRequest -Uri 'http://localhost:8080/api/v1/health' -UseBasicParsing -TimeoutSec 5
        $demo = ((Get-Content $envPath | Where-Object { $_ -like 'DEMO_PASSWORD=*' }) -split '=', 2)[1]
        Write-Host ''
        Write-Host 'ExpenseFlow veikia: http://localhost:8080'
        Write-Host "Prisijungimas, pvz.: paulius.jankauskas@expenseflow.lt (darbuotojas), slaptažodis visoms paskyroms: $demo"
        Write-Host 'Kitos paskyros – README.md. Sustabdyti: docker compose stop'
        exit 0
    }
    catch {
        Start-Sleep -Seconds 5
    }
}

Write-Host 'Sistema per 7 min. neatsakė. Būseną rodo: docker compose ps   Klaidas: docker compose logs api'
exit 1
