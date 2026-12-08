param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3111,
    [ValidateSet('unigo_integration_test','unigo_account_test')][string]$DatabaseName = 'unigo_integration_test'
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $backend

$envNames = @(
    'UNIGO_ACCOUNT_TEST_DATABASE', 'POST_ALLOWED_ORIGINS', 'UNIGO_ISOLATED_TEST', 'APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER',
    'APP_DB_PASSWORD', 'APP_DB_NAME', 'APP_DB_CONNECTION_LIMIT',
    'SESSION_SECRET', 'APP_PORT', 'NODE_ENV', 'UNIGO_AUTH_TEST_BASE_URL'
)
$saved = @{}
foreach ($name in $envNames) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

$secure = $null
$plain = $null
$bstr = [IntPtr]::Zero
$rng = $null
$secretBytes = $null
$serverProcess = $null
$exitCode = 1
$stdout = Join-Path $env:TEMP ([Guid]::NewGuid().ToString('N') + '.out')
$stderr = Join-Path $env:TEMP ([Guid]::NewGuid().ToString('N') + '.err')

try {
    $dbUser = Read-Host "Dedicated runtime DB username for $DatabaseName"
    if ([string]::IsNullOrWhiteSpace($dbUser) -or $dbUser -match '^(?i:root|unigo_app)$') {
        throw 'Use a dedicated non-production, non-root database account.'
    }

    $secure = Read-Host 'Isolated DB password' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        $bstr = [IntPtr]::Zero
    }

    $env:UNIGO_ISOLATED_TEST = '1'
    $env:APP_DB_HOST = $HostName
    $env:APP_DB_PORT = [string]$DatabasePort
    $env:APP_DB_USER = $dbUser
    if ($DatabaseName -eq 'unigo_account_test' -and $env:APP_DB_USER -cne 'unigo_media_test') {
        throw 'Use unigo_media_test for unigo_account_test (not the migration account).'
    }
    if ([string]::IsNullOrWhiteSpace($env:APP_DB_USER) -or $env:APP_DB_USER -match '^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$') {
        throw 'Use a dedicated isolated runtime account.'
    }
    $env:APP_DB_PASSWORD = $plain
    $env:APP_DB_NAME = $DatabaseName
    $env:UNIGO_ACCOUNT_TEST_DATABASE = $DatabaseName
    $env:APP_DB_CONNECTION_LIMIT = '5'
    $env:APP_PORT = [string]$ApiPort
    $env:NODE_ENV = 'development'
    $env:UNIGO_AUTH_TEST_BASE_URL = "http://127.0.0.1:$ApiPort"
    $env:POST_ALLOWED_ORIGINS = $env:UNIGO_AUTH_TEST_BASE_URL

    $secretBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($secretBytes)
        $env:SESSION_SECRET = [Convert]::ToBase64String($secretBytes)
    } finally {
        $rng.Dispose()
        $rng = $null
        [Array]::Clear($secretBytes, 0, $secretBytes.Length)
        $secretBytes = $null
    }

    $node = (Get-Command node -ErrorAction Stop).Source
    & $node 'tests/integration/test-auth-logout-csrf.js' '--preflight-only'
    $preflightExit = $LASTEXITCODE
    if ($preflightExit -ne 0) { throw 'Isolated DB identity/schema verification failed; API server not started.' }

    $null = Get-Command Get-NetTCPConnection -ErrorAction Stop
    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $ApiPort)
    try {
        $probe.Start()
    } catch {
        throw "Port $ApiPort is occupied; no existing process was stopped."
    } finally {
        if ($probe) { $probe.Stop() }
    }

    $serverProcess = Start-Process -FilePath $node -ArgumentList 'src/server.js' `
        -WorkingDirectory $backend -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    $baseUrl = "http://127.0.0.1:$ApiPort"
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        $serverProcess.Refresh()
        if ($serverProcess.HasExited) { break }
        $listeners = @(Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue)
        if ($listeners.Count -gt 0 -and @($listeners | Where-Object { $_.OwningProcess -ne $serverProcess.Id }).Count -gt 0) {
            throw 'Test port is owned by a different process; refusing HTTP tests.'
        }
        if ($listeners.Count -eq 0) { Start-Sleep -Milliseconds 500; continue }
        try {
            $health = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/api/health" -TimeoutSec 2 -ErrorAction Stop
            if ([int]$health.StatusCode -eq 200) { $ready = $true; break }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $ready) { throw 'Isolated API did not become ready; no unrelated process was stopped.' }

    Write-Host "Running isolated Logout CSRF tests against $baseUrl (database identity already verified)."
    & $node 'tests/integration/test-auth-logout-csrf.js'
    $exitCode = $LASTEXITCODE
    if ($null -eq $exitCode -or $exitCode -notin @(0, 1)) {
        throw 'Node test process returned an unknown exit code.'
    }
    if ($exitCode -ne 0) { Write-Error 'Authentication Logout runtime tests failed.' }
} catch {
    Write-Error $_.Exception.Message
} finally {
    if ($serverProcess) {
        $serverProcess.Refresh()
        if (-not $serverProcess.HasExited) {
            Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
            $serverProcess.WaitForExit()
        }
    }
    foreach ($name in $envNames) {
        [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process')
    }
    if ($secure) { $secure.Dispose() }
    if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    if ($rng) { $rng.Dispose() }
    if ($secretBytes) { [Array]::Clear($secretBytes, 0, $secretBytes.Length) }
    $plain = $null
    Remove-Item -LiteralPath $stdout, $stderr -Force -ErrorAction SilentlyContinue
    Pop-Location
}

if ($exitCode -ne 0) { exit 1 }
