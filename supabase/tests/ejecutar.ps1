# Ejecuta las pruebas SQL contra la base de Supabase local (o la que indique $env:DB_URL).
#   supabase start; supabase db reset      # aplica migraciones + seed
#   ./supabase/tests/ejecutar.ps1
# Requiere psql en el PATH. Cada prueba corre en una transacción que se revierte.
$ErrorActionPreference = 'Stop'

$dbUrl = if ($env:DB_URL) { $env:DB_URL } else { 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' }
Set-Location $PSScriptRoot

$fallos = 0
foreach ($f in Get-ChildItem -Filter '0*.test.sql' | Sort-Object Name) {
    Write-Host "=== $($f.Name)"
    & psql $dbUrl -v ON_ERROR_STOP=1 -q -f $f.Name
    if ($LASTEXITCODE -ne 0) { $fallos++; Write-Host "FALLO: $($f.Name)" -ForegroundColor Red }
}

if ($fallos -gt 0) { Write-Host "Pruebas con fallos: $fallos" -ForegroundColor Red; exit 1 }
Write-Host 'Todas las pruebas pasaron.' -ForegroundColor Green
