param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$Port = 3306,
    [ValidateSet('unigo_integration_test','unigo_account_test')][string]$DatabaseName = 'unigo_integration_test',
    [switch]$Repeat
)

$ErrorActionPreference = 'Stop'
if ($Repeat -and $DatabaseName -ne 'unigo_account_test') { throw '-Repeat is supported only for unigo_account_test.' }
if ($DatabaseName -eq 'unigo_account_test' -and $HostName -ne '127.0.0.1') { throw 'Account-test mode requires host 127.0.0.1.' }
$envNames = @('UNIGO_MIGRATION_TEST_MODE','DB_DIALECT','DB_NAME','DB_MIGRATION_TARGET','DB_HOST','DB_PORT','DB_USER','DB_PASSWORD','NODE_ENV','DB_MIGRATION_DIRECTORY')
$saved = @{}
foreach ($name in $envNames) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$securePassword = $null
$plainPassword = $null
$backendDirectory = Join-Path $PSScriptRoot '..\..'
Push-Location $backendDirectory

try {
    node --check scripts/migrate.js
    if ($LASTEXITCODE -ne 0) { throw 'Migration runner syntax validation failed.' }
    $env:NODE_ENV = 'test'
    [Environment]::SetEnvironmentVariable('DB_MIGRATION_DIRECTORY', $null, 'Process')
    [Environment]::SetEnvironmentVariable('UNIGO_MIGRATION_TEST_MODE', $null, 'Process')
    if ($DatabaseName -eq 'unigo_account_test') {
        $env:UNIGO_MIGRATION_TEST_MODE = if ($Repeat) { 'repeat-account' } else { 'fresh-account' }
    }
    $env:DB_DIALECT = 'mariadb'
    $env:DB_NAME = $DatabaseName
    $env:DB_MIGRATION_TARGET = $DatabaseName
    $env:DB_HOST = $HostName
    $env:DB_PORT = [string]$Port
    $env:DB_USER = Read-Host 'Migration DB username (must have CREATE/ALTER/INDEX/REFERENCES and metadata read permissions)'
    if ([string]::IsNullOrWhiteSpace($env:DB_USER) -or $env:DB_USER -match '^(root|unigo_app)$') { throw 'Use a dedicated migration account.' }
    if ($DatabaseName -eq 'unigo_account_test' -and $env:DB_USER -cne 'unigo_migrator') { throw 'Account-test mode requires unigo_migrator.' }
    $securePassword = Read-Host 'Migration DB password' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try { $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    if ([string]::IsNullOrEmpty($plainPassword)) { throw 'A migration password is required.' }
    $env:DB_PASSWORD = $plainPassword

    $preflight = @'
const mysql=require('mysql2/promise');
(async()=>{let c;try{c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});const [[r]]=await c.query('SELECT DATABASE() db, CURRENT_USER() account, VERSION() version');if(r.db!==process.env.DB_NAME || !['unigo_integration_test','unigo_account_test'].includes(r.db))throw Error('Connected database mismatch');if(r.account.split('@')[0]!==process.env.DB_USER)throw Error('Migration account mismatch');if(!/mariadb/i.test(r.version))throw Error('Server is not MariaDB');if(r.db==='unigo_account_test'&&!/^10\.11\.16(?:[-.]|$).*mariadb/i.test(r.version))throw Error('Expected MariaDB 10.11.16');if(process.env.UNIGO_MIGRATION_TEST_MODE==='fresh-account'){const [[n]]=await c.execute('SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=?',[r.db]);if(Number(n.n)!==0)throw Error('Fresh account-test schema is not empty; no migrations run');}console.log(`Verified target ${r.db}; account ${r.account}; MariaDB version accepted.`)}catch(e){console.error('Preflight failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
    $preflight | node
    if ($LASTEXITCODE -ne 0) { throw 'Database identity check failed; migrations were not run.' }

    if (-not $Repeat) {
        node scripts/migrate.js
        if ($LASTEXITCODE -ne 0) { throw 'Migration command failed. Stop and inspect before retrying.' }
    }

    if ($DatabaseName -eq 'unigo_account_test') { $env:UNIGO_MIGRATION_TEST_MODE = 'repeat-account' }
    $repeatOutput = & node scripts/migrate.js
    $repeatExit = $LASTEXITCODE
    $repeatOutput | Write-Output
    if ($repeatExit -ne 0 -or !(($repeatOutput -join ' ') -match 'Done\. New migrations: 0\b')) { throw 'Repeat migration verification failed.' }
    $verify = @'
const mysql=require('mysql2/promise');
(async()=>{let c;try{c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});const [[db]]=await c.query('SELECT DATABASE() name');if(db.name!==process.env.DB_NAME || !['unigo_integration_test','unigo_account_test'].includes(db.name))throw Error('Database mismatch after migration');const [[t]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE'",[db.name]);const [[m]]=await c.query('SELECT COUNT(*) n FROM schema_migrations');const [[p]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CONSTRAINT_TYPE='PRIMARY KEY'",[db.name]);const [[f]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CONSTRAINT_TYPE='FOREIGN KEY'",[db.name]);console.log(`Verified tables=${t.n} migrations=${m.n} primaryKeys=${p.n} foreignKeys=${f.n}`);if(Number(t.n)!==26||Number(m.n)!==25||Number(p.n)!==26||Number(f.n)!==28)throw Error('Unexpected table or migration count')}catch(e){console.error('Post-check failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
    $verify | node
    if ($LASTEXITCODE -ne 0) { throw 'Post-migration verification failed.' }
}
finally {
    foreach ($name in $envNames) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    if ($securePassword) { $securePassword.Dispose() }
    $plainPassword = $null
    $bstr = $null
    Pop-Location
}