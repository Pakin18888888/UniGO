$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'test-social-search-reports.js'

if (-not (Test-Path -LiteralPath $runner)) {
    throw 'Social search/report test runner was not found.'
}

$securePassword = Read-Host 'Password for unigo_media_test on unigo_mariadb_test' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:UNIGO_TEST_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    Push-Location (Resolve-Path (Join-Path $PSScriptRoot '..\..'))
    try {
        node $runner
        if ($LASTEXITCODE -ne 0) {
            throw "Social search/report tests failed with exit code $LASTEXITCODE."
        }
    }
    finally {
        Pop-Location
        Remove-Item Env:UNIGO_TEST_DB_PASSWORD -ErrorAction SilentlyContinue
    }
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}
