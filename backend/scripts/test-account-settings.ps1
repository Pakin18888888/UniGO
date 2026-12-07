param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3112
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $backend
$envNames = @(
    'UNIGO_ISOLATED_TEST','APP_DB_HOST','APP_DB_PORT','APP_DB_USER','APP_DB_PASSWORD',
    'APP_DB_NAME','APP_DB_CONNECTION_LIMIT','SESSION_SECRET','APP_PORT','NODE_ENV',
    'POST_ALLOWED_ORIGINS','UNIGO_ACCOUNT_TEST_BASE_URL','UNIGO_TEST_AVATAR_DIR','SMTP_HOST','SMTP_PORT',
    'SMTP_USER','SMTP_PASS','SMTP_FROM','FRONTEND_RESET_URL'
)
$saved = @{}
foreach ($name in $envNames) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$secure = $null
$plain = $null
$bstr = [IntPtr]::Zero
$serverProcess = $null
$stdout = Join-Path $env:TEMP ('unigo-account-settings-' + [Guid]::NewGuid().ToString('N') + '.out')
$stderr = Join-Path $env:TEMP ('unigo-account-settings-' + [Guid]::NewGuid().ToString('N') + '.err')
$avatarTestDir = Join-Path $env:TEMP ('unigo-account-settings-avatar-' + [Guid]::NewGuid().ToString('N'))
$exitCode = 1

try {
    $env:UNIGO_ISOLATED_TEST = '1'
    $env:APP_DB_HOST = $HostName
    $env:APP_DB_PORT = [string]$DatabasePort
    $env:APP_DB_NAME = 'unigo_integration_test'
    $env:APP_DB_CONNECTION_LIMIT = '5'
    $env:NODE_ENV = 'test'
    $env:APP_PORT = [string]$ApiPort
    $env:UNIGO_ACCOUNT_TEST_BASE_URL = "http://127.0.0.1:$ApiPort"
    $env:POST_ALLOWED_ORIGINS = $env:UNIGO_ACCOUNT_TEST_BASE_URL
    $env:UNIGO_TEST_AVATAR_DIR = $avatarTestDir

    $env:APP_DB_USER = Read-Host 'Dedicated unigo_integration_test runtime account'
    $secure = Read-Host 'Isolated database password' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    $bstr = [IntPtr]::Zero
    $env:APP_DB_PASSWORD = $plain

    $secretBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($secretBytes)
        $env:SESSION_SECRET = [Convert]::ToBase64String($secretBytes)
    } finally {
        $rng.Dispose()
        [Array]::Clear($secretBytes, 0, $secretBytes.Length)
    }

    # Reset email is deliberately unavailable in this isolated run. The test
    # covers generic responses and database tokens without sending SMTP mail.
    foreach ($name in @('SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_FROM','FRONTEND_RESET_URL')) {
        [Environment]::SetEnvironmentVariable($name, '', 'Process')
    }

    & node scripts/test-account-settings.js --preflight-only
    $preflightExit = $LASTEXITCODE
    if ($null -eq $preflightExit -or $preflightExit -ne 0) {
        throw 'Isolated database identity/schema preflight failed; API was not started.'
    }

    $serverProcess = Start-Process -FilePath 'node' -ArgumentList 'src/server.js' `
        -WorkingDirectory $backend -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        $serverProcess.Refresh()
        if ($serverProcess.HasExited) { break }
        try {
            $null = Invoke-WebRequest -UseBasicParsing "$($env:UNIGO_ACCOUNT_TEST_BASE_URL)/api/health" -TimeoutSec 1 -ErrorAction Stop
            $serverProcess.Refresh()
            if (!$serverProcess.HasExited) { $ready = $true; break }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (!$ready) { throw 'Isolated API server failed to start on the dedicated test port.' }

    & node scripts/test-account-settings.js
    $exitCode = $LASTEXITCODE
    if ($null -eq $exitCode) { throw 'Account settings test process exit code is unknown.' }
    if ($exitCode -ne 0) { throw "Account settings integration runner failed with exit code $exitCode." }
}
finally {
    if ($serverProcess) {
        $serverProcess.Refresh()
        if (!$serverProcess.HasExited) {
            Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
        }
    }
    foreach ($name in $envNames) {
        [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process')
    }
    if ($bstr -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
    if ($secure) { $secure.Dispose() }
    $plain = $null
    Remove-Item -LiteralPath $stdout,$stderr -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $avatarTestDir) {
        $tempRoot = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
        $resolvedAvatarDir = [System.IO.Path]::GetFullPath($avatarTestDir)
        if ($resolvedAvatarDir.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
            $resolvedAvatarDir -ne [System.IO.Path]::GetFullPath($env:TEMP)) {
            Remove-Item -LiteralPath $resolvedAvatarDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    Pop-Location
}

if ($exitCode -ne 0) { exit $exitCode }
