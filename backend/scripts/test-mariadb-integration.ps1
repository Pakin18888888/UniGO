param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$Port = 3306
)

$ErrorActionPreference = 'Stop'
$envNames = @('DB_DIALECT','DB_NAME','DB_MIGRATION_TARGET','DB_HOST','DB_PORT','DB_USER','DB_PASSWORD')
$saved = @{}
foreach ($name in $envNames) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$securePassword = $null
$plainPassword = $null
$backendDirectory = Join-Path $PSScriptRoot '..'
Push-Location $backendDirectory

try {
    $env:DB_DIALECT = 'mariadb'
    $env:DB_NAME = 'unigo_integration_test'
    $env:DB_MIGRATION_TARGET = 'unigo_integration_test'
    $env:DB_HOST = $HostName
    $env:DB_PORT = [string]$Port
    $env:DB_USER = Read-Host 'Migration DB username (must have CREATE/ALTER/INDEX/REFERENCES and metadata read permissions)'
    $securePassword = Read-Host 'Migration DB password' -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    try { $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    $env:DB_PASSWORD = $plainPassword

    $preflight = @'
const mysql=require('mysql2/promise');
(async()=>{let c;try{c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});const [[r]]=await c.query('SELECT DATABASE() db, CURRENT_USER() account, VERSION() version');if(r.db!=='unigo_integration_test')throw Error('Connected database mismatch');if(!/mariadb/i.test(r.version))throw Error('Server is not MariaDB');console.log(`Verified target ${r.db}; account ${r.account}; MariaDB version accepted.`)}catch(e){console.error('Preflight failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
    $preflight | node
    if ($LASTEXITCODE -ne 0) { throw 'Database identity check failed; migrations were not run.' }

    npm run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Migration command failed.' }

    $verify = @'
const mysql=require('mysql2/promise');
(async()=>{let c;try{c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});const [[db]]=await c.query('SELECT DATABASE() name');if(db.name!=='unigo_integration_test')throw Error('Database mismatch after migration');const [[t]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE'",[db.name]);const [[m]]=await c.query('SELECT COUNT(*) n FROM schema_migrations');const [[p]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CONSTRAINT_TYPE='PRIMARY KEY'",[db.name]);const [[f]]=await c.query("SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CONSTRAINT_TYPE='FOREIGN KEY'",[db.name]);console.log(`Verified tables=${t.n} migrations=${m.n} primaryKeys=${p.n} foreignKeys=${f.n}`);if(Number(t.n)!==25||Number(m.n)!==24)throw Error('Unexpected table or migration count')}catch(e){console.error('Post-check failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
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
