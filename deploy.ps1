$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Run($cmd) {
    Write-Host "> $cmd" -ForegroundColor Cyan
    Invoke-Expression $cmd
    if ($LASTEXITCODE -ne 0) { throw "Failed: $cmd" }
}

Run "php artisan down --retry=60"
try {
    Run "git pull --ff-only"
    Run "composer install --no-dev --optimize-autoloader --no-interaction"
    Run "npm ci"
    Run "npm run build"
    Run "php artisan migrate --force"
    Run "php artisan optimize"
    Run "php artisan queue:restart"
}
finally {
    Run "php artisan up"
}