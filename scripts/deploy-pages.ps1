param(
    [string]$Passcode = ""
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

if ($Passcode) {
    $master = Join-Path (Resolve-Path "..").Path "data_private\master\questions.json"
    if (-not (Test-Path $master)) {
        throw "Master dataset not found at $master"
    }
    node scripts/encrypt-bundle.mjs --input $master --output "public/data/bundle.enc" --passcode $Passcode
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$remote = git remote get-url origin
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("ganonyang-ghpages-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
    Copy-Item -Path "dist\*" -Destination $tmp -Recurse -Force
    New-Item -ItemType File -Path (Join-Path $tmp ".nojekyll") -Force | Out-Null
    Push-Location $tmp
    git init -b gh-pages | Out-Null
    git config user.name "nupa0w0-hash"
    git config user.email "nupa0w0-hash@users.noreply.github.com"
    git add -A
    git commit -m "Deploy encrypted quiz PWA" | Out-Null
    git remote add origin $remote
    git push --force origin gh-pages
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Pop-Location
    Write-Host "Deployed dist/ to gh-pages successfully!"
} finally {
    if (Test-Path $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
