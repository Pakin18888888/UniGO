param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3111
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $backend

$envNames = @(
    'UNIGO_ISOLATED_TEST', 'APP_DB_HOST', 'APP_DB_PORT', 'APP_DB_USER',
    'APP_DB_PASSWORD', 'APP_DB_NAME', 'APP_DB_CONNECTION_LIMIT',
    'SESSION_SECRET', 'APP_PORT', 'NODE_ENV', 'SMTP_HOST', 'SMTP_PORT',
    'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'FRONTEND_RESET_URL'
)
$saved = @{}
foreach ($name in $envNames) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

$secure = $null
$plain = $null
$bstr = [IntPtr]::Zero
$serverProcess = $null
$rng = $null
$secretBytes = $null
$stdout = Join-Path $env:TEMP ([Guid]::NewGuid().ToString('N') + '.out')
$stderr = Join-Path $env:TEMP ([Guid]::NewGuid().ToString('N') + '.err')

try {
    $dbUser = Read-Host 'Dedicated isolated runtime DB username'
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
    $env:APP_DB_PASSWORD = $plain
    $env:APP_DB_NAME = 'unigo_integration_test'
    $env:APP_DB_CONNECTION_LIMIT = '5'
    $env:APP_PORT = [string]$ApiPort
    $env:NODE_ENV = 'development'
    foreach ($name in @('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'FRONTEND_RESET_URL')) {
        Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue
    }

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

    $identityCheck = @'
const mysql = require('mysql2/promise');
(async () => {
  let connection;
  try {
    connection = await mysql.createConnection({
      host: process.env.APP_DB_HOST,
      port: Number(process.env.APP_DB_PORT),
      user: process.env.APP_DB_USER,
      password: process.env.APP_DB_PASSWORD,
      database: process.env.APP_DB_NAME,
    });
    const [[identity]] = await connection.query(
      'SELECT DATABASE() AS databaseName, CURRENT_USER() AS accountName, VERSION() AS version'
    );
    if (identity.databaseName !== 'unigo_integration_test') throw new Error('Database name mismatch');
    if (!/mariadb/i.test(identity.version)) throw new Error('MariaDB server required');
    const actualUser = String(identity.accountName).split('@')[0];
    if (actualUser.toLowerCase() !== process.env.APP_DB_USER.toLowerCase()) throw new Error('Database account mismatch');
    const [[tableCount]] = await connection.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'"
    );
    const [[migrationCount]] = await connection.query('SELECT COUNT(*) AS total FROM schema_migrations');
    const [required] = await connection.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('users','profiles','sessions','schema_migrations')"
    );
    const requiredNames = new Set(required.map(row => row.table_name));
    if (Number(tableCount.total) !== 25 || Number(migrationCount.total) !== 24) throw new Error('Integrated schema count mismatch');
    for (const name of ['users','profiles','sessions','schema_migrations']) {
      if (!requiredNames.has(name)) throw new Error('Required table missing: ' + name);
    }
    console.log(`Verified isolated target ${identity.databaseName}; MariaDB ${identity.version.split('-')[0]}; runtime account matches.`);
  } catch (error) {
    console.error('Database preflight failed: ' + error.message);
    process.exitCode = 1;
  } finally {
    if (connection) await connection.end();
  }
})();
'@
    $identityCheck | node
    if ($LASTEXITCODE -ne 0) { throw 'Isolated database identity/schema verification failed; server not started.' }

    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $ApiPort)
    try {
        $probe.Start()
    } catch {
        throw "Port $ApiPort is already occupied; no existing process was stopped."
    } finally {
        if ($probe) { $probe.Stop() }
    }

    $nodePath = (Get-Command node -ErrorAction Stop).Source
    $serverProcess = Start-Process -FilePath $nodePath -ArgumentList 'src/server.js' `
        -WorkingDirectory $backend -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    $baseUrl = "http://127.0.0.1:$ApiPort"
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        $serverProcess.Refresh()
        if ($serverProcess.HasExited) { break }
        try {
            $health = Invoke-WebRequest -UseBasicParsing "$baseUrl/api/health" -TimeoutSec 2 -ErrorAction Stop
            if ([int]$health.StatusCode -eq 200) { $ready = $true; break }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $ready) { throw 'Isolated API did not become ready; no unrelated process was stopped.' }

    Write-Host 'Isolated API is ready. Keep this window open while testing in the browser.'
    Write-Host "Login: $baseUrl/frontend/index.html"
    Write-Host "Register: $baseUrl/frontend/register.html"
    Read-Host 'Press Enter to stop this isolated API server'
} finally {
    if ($serverProcess) {
        $serverProcess.Refresh()
        if (-not $serverProcess.HasExited) {
            Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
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
