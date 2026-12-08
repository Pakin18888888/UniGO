[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('unigo_integration_test','unigo_account_test')]
    [string]$DatabaseName
)

$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'test-portfolios.js'
if (-not (Test-Path -LiteralPath $runner)) { throw 'Portfolio integration test runner was not found.' }

$names = @('UNIGO_TEST_DB_NAME', 'UNIGO_TEST_DB_USER', 'UNIGO_TEST_DB_HOST', 'UNIGO_TEST_DB_PORT', 'UNIGO_TEST_DB_PASSWORD', 'UNIGO_ISOLATED_TEST', 'APP_DB_NAME')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$securePassword = Read-Host "Password for unigo_media_test on $DatabaseName" -AsSecureString
$passwordPointer = [IntPtr]::Zero
$locationPushed = $false
try {
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $env:UNIGO_TEST_DB_NAME = $DatabaseName
    $env:UNIGO_TEST_DB_USER = 'unigo_media_test'
    $env:UNIGO_TEST_DB_HOST = '127.0.0.1'
    $env:UNIGO_TEST_DB_PORT = '3306'
    $env:UNIGO_TEST_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $env:UNIGO_ISOLATED_TEST = '1'
    $env:APP_DB_NAME = $DatabaseName

    $backend = Resolve-Path (Join-Path $PSScriptRoot '..\..')
    Push-Location $backend
    $locationPushed = $true
    node $runner
    $exitCode = $LASTEXITCODE
    if ($null -eq $exitCode) { throw 'Portfolio integration runner returned no process exit code.' }
    if ($exitCode -ne 0) { throw "Portfolio integration tests failed with exit code $exitCode." }
}
finally {
    if ($locationPushed) { Pop-Location }
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    if ($passwordPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer) }
    if ($securePassword) { $securePassword.Dispose() }
}
