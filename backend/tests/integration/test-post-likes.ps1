$ErrorActionPreference = 'Stop'
$scriptPath = Join-Path $PSScriptRoot 'test-post-likes.js'

if (-not (Test-Path -LiteralPath $scriptPath)) {
    throw 'Like test runner was not found.'
}

$securePassword = Read-Host 'Password for unigo_media_test on unigo_mariadb_test' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
$imagePath = Join-Path ([IO.Path]::GetTempPath()) ("unigo-like-regression-{0}.png" -f [Guid]::NewGuid().ToString('N'))
try {
    $env:UNIGO_TEST_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    [IO.File]::WriteAllBytes($imagePath, [Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGO0qTjBQApgIkn1qIZRDUNKAwC8iAGcONM6FwAAAABJRU5ErkJggg=='))
    $env:UNIGO_TEST_IMAGE = $imagePath
    Push-Location (Resolve-Path (Join-Path $PSScriptRoot '..\..'))
    try {
        node $scriptPath
        if ($LASTEXITCODE -ne 0) {
            throw "Like integration tests failed with exit code $LASTEXITCODE."
        }
        node (Join-Path $PSScriptRoot 'test-post-rollback.js')
        if ($LASTEXITCODE -ne 0) {
            throw "Posts and Post Media regression failed with exit code $LASTEXITCODE."
        }
    }
    finally {
        Pop-Location
        Remove-Item Env:UNIGO_TEST_DB_PASSWORD -ErrorAction SilentlyContinue
        Remove-Item Env:UNIGO_TEST_IMAGE -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $imagePath -Force -ErrorAction SilentlyContinue
    }
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}
