[CmdletBinding()]
param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1, 65535)][int]$Port = 3306
)

$ErrorActionPreference = 'Stop'
$backendDirectory = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$environmentNames = @(
    'DB_DIALECT', 'DB_NAME', 'DB_MIGRATION_TARGET', 'DB_MIGRATION_DIRECTORY',
    'UNIGO_MIGRATION_TEST_MODE', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'NODE_ENV'
)
$savedEnvironment = @{}
foreach ($name in $environmentNames) {
    $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

$securePassword = $null
$plainPassword = $null
$passwordPointer = [IntPtr]::Zero
$locationPushed = $false

try {
    Push-Location $backendDirectory
    $locationPushed = $true

    node tests/integration/test-mariadb-upgrade.js --offline
    if ($LASTEXITCODE -ne 0) { throw 'Offline migration validation failed.' }

    $env:DB_DIALECT = 'mariadb'
    $env:DB_NAME = 'unigo_upgrade_test'
    $env:DB_MIGRATION_TARGET = 'unigo_upgrade_test'
    $env:DB_MIGRATION_DIRECTORY = ''
    $env:UNIGO_MIGRATION_TEST_MODE = 'upgrade'
    $env:NODE_ENV = 'test'
    $env:DB_HOST = $HostName
    $env:DB_PORT = [string]$Port
    $env:DB_USER = Read-Host 'Dedicated migration account for the empty unigo_upgrade_test database'

    if ([string]::IsNullOrWhiteSpace($env:DB_USER) -or $env:DB_USER -match '^(root|unigo_app)$') { throw 'Use a dedicated isolated migration account.' }
    $securePassword = Read-Host 'Database password' -AsSecureString
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    $env:DB_PASSWORD = $plainPassword

    node tests/integration/test-mariadb-upgrade.js
    if ($LASTEXITCODE -ne 0) { throw "MariaDB upgrade test failed with exit code $LASTEXITCODE." }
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
