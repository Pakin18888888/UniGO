$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'test-admin.js'
if (-not (Test-Path -LiteralPath $runner)) { throw 'Admin integration test runner was not found.' }

$securePassword = Read-Host 'Password for unigo_media_test on unigo_mariadb_test' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$locationPushed = $false
try {
    $env:UNIGO_TEST_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    Push-Location (Resolve-Path (Join-Path $PSScriptRoot '..\..'))
    $locationPushed = $true
    node $runner
    if ($LASTEXITCODE -ne 0) { throw "Admin integration tests failed with exit code $LASTEXITCODE." }
}
finally {
    if ($locationPushed) { Pop-Location }
    Remove-Item Env:UNIGO_TEST_DB_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $securePassword.Dispose()
}
