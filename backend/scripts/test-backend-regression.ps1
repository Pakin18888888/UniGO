[CmdletBinding()]
param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1, 65535)][int]$Port = 3306
)

$ErrorActionPreference = 'Stop'
$backendDirectory = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$environmentNames = @(
    'UNIGO_TEST_DB_NAME', 'UNIGO_TEST_DB_USER', 'UNIGO_TEST_DB_HOST',
    'UNIGO_TEST_DB_PORT', 'UNIGO_TEST_DB_PASSWORD', 'UNIGO_TEST_IMAGE'
)
$savedEnvironment = @{}
foreach ($name in $environmentNames) {
    $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

$securePassword = $null
$plainPassword = $null
$passwordPointer = [IntPtr]::Zero
$locationPushed = $false
$runnerExitCode = 1

try {
    Push-Location $backendDirectory
    $locationPushed = $true

    $env:UNIGO_TEST_DB_NAME = 'unigo_integration_test'
    $env:UNIGO_TEST_DB_HOST = $HostName
    $env:UNIGO_TEST_DB_PORT = [string]$Port
    $env:UNIGO_TEST_DB_USER = Read-Host "Dedicated DB account for unigo_integration_test (host $HostName)"

    $securePassword = Read-Host 'Isolated integration database password' -AsSecureString
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $env:UNIGO_TEST_DB_PASSWORD = $plainPassword

    node scripts/test-backend-regression.js
    $runnerExitCode = $LASTEXITCODE
}
finally {
    if ($locationPushed) { Pop-Location }
    foreach ($name in $environmentNames) {
        [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
    }
    if ($passwordPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
    if ($securePassword) { $securePassword.Dispose() }
    $plainPassword = $null
    $passwordPointer = [IntPtr]::Zero
}

if ($runnerExitCode -ne 0) {
    Write-Warning "Backend regression runner exited with code $runnerExitCode."
    exit $runnerExitCode
}
