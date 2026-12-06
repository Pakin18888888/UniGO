param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3107
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $backend
$envNames = @('UNIGO_ISOLATED_TEST','APP_DB_HOST','APP_DB_PORT','APP_DB_USER','APP_DB_PASSWORD','APP_DB_NAME','APP_DB_CONNECTION_LIMIT','SESSION_SECRET','APP_PORT','NODE_ENV')
$saved = @{}; foreach($name in $envNames){$saved[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
$secure=$null;$plain=$null;$serverProcess=$null;$stdout=Join-Path $env:TEMP 'unigo-university-test.out';$stderr=Join-Path $env:TEMP 'unigo-university-test.err'
$passed=0;$failed=0
try {
    $env:UNIGO_ISOLATED_TEST='1';$env:APP_DB_HOST=$HostName;$env:APP_DB_PORT=[string]$DatabasePort
    $env:APP_DB_NAME='unigo_integration_test';$env:APP_DB_CONNECTION_LIMIT='5';$env:NODE_ENV='test';$env:APP_PORT=[string]$ApiPort
    $env:APP_DB_USER=Read-Host 'Dedicated isolated runtime DB username'
    $secure=Read-Host 'Isolated DB password' -AsSecureString;$b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try{$plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)}
    $env:APP_DB_PASSWORD=$plain
    $secretBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()

try {
    $rng.GetBytes($secretBytes)
    $env:SESSION_SECRET = [Convert]::ToBase64String($secretBytes)
} finally {
    $rng.Dispose()
    [Array]::Clear($secretBytes, 0, $secretBytes.Length)
}

    $seedCheck=@'
const mysql=require('mysql2/promise'),fs=require('node:fs');
(async()=>{let c;try{c=await mysql.createConnection({host:process.env.APP_DB_HOST,port:+process.env.APP_DB_PORT,user:process.env.APP_DB_USER,password:process.env.APP_DB_PASSWORD,database:process.env.APP_DB_NAME,multipleStatements:true});const [[x]]=await c.query('SELECT DATABASE() db,CURRENT_USER() account,VERSION() version');if(x.db!=='unigo_integration_test'||!/mariadb/i.test(x.version))throw Error('Isolated DB identity/version mismatch');console.log(`Verified ${x.db}, ${x.account}, MariaDB`);const names=['universities','faculties','programs','admission_details','exam_categories','exams'];async function counts(){const out={};for(const n of names){const [[r]]=await c.query(`SELECT COUNT(*) n FROM \`${n}\``);out[n]=Number(r.n)}return out}const before=await counts();for(const f of ['../database/seeds/universities.sql','../../database/seeds/exams.sql'])await c.query(fs.readFileSync(f,'utf8'));const once=await counts();for(const f of ['../../database/seeds/universities.sql','../database/seeds/exams.sql'])await c.query(fs.readFileSync(f,'utf8'));const twice=await counts();if(JSON.stringify(once)!==JSON.stringify(twice))throw Error('Seed rerun changed row counts');console.log('Seed data loaded; rerun row counts stable.');}catch(e){console.error('Seed/preflight failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
    $seedCheck | node
    if($LASTEXITCODE -ne 0){throw 'DB verification/seed failed.'}

    $serverProcess=Start-Process -FilePath 'node' -ArgumentList 'src/server.js' -WorkingDirectory $backend -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    $base="http://127.0.0.1:$ApiPort"
    $ready=$false;for($i=0;$i -lt 30;$i++){if($serverProcess.HasExited){break};try{$null=Invoke-WebRequest -UseBasicParsing "$base/api/health" -TimeoutSec 1;$ready=$true;break}catch{Start-Sleep -Milliseconds 500}}
    if(!$ready){throw 'Isolated test API failed to start.'}
    $cases=@(
      @{name='university list with seed data';path='/api/v1/universities?page=1&limit=5';status=200;valid=$true},
      @{name='university filter';path='/api/v1/universities?type=public&province=กรุงเทพ';status=200;valid=$true},
      @{name='university detail';path='/api/v1/universities/1';status=200;valid=$true},
      @{name='university programs';path='/api/v1/universities/6/programs?q=วิศวกรรม';status=200;valid=$true},
      @{name='exam list';path='/api/v1/exams?page=1&limit=5';status=200;valid=$true},
      @{name='exam filter';path='/api/v1/exams?category=tgat&q=อังกฤษ';status=200;valid=$true},
      @{name='exam detail';path='/api/v1/exams/1';status=200;valid=$true},
      @{name='invalid university ID';path='/api/v1/universities/nope';status=400},
      @{name='missing university';path='/api/v1/universities/4294967295';status=404},
      @{name='invalid exam ID';path='/api/v1/exams/0';status=400},
      @{name='missing exam';path='/api/v1/exams/4294967295';status=404},
      @{name='invalid page';path='/api/v1/exams?page=-1';status=400},
      @{name='SQL injection stays data';path='/api/v1/universities?q=%27%20OR%201%3D1--';status=200;valid=$true}
    )
    foreach($case in $cases){try{$resp=Invoke-WebRequest -UseBasicParsing "$base$($case.path)" -TimeoutSec 10 -ErrorAction Stop;$code=[int]$resp.StatusCode;$body=$resp.Content|ConvertFrom-Json}catch{if($_.Exception.Response){$code=[int]$_.Exception.Response.StatusCode;$body=$null}else{$code=0;$body=$null}};if($code -eq $case.status -and (!$case.valid -or $body.success -eq $true)){$passed++;Write-Host "PASS $($case.name) [$code]"}else{$failed++;Write-Host "FAIL $($case.name) expected $($case.status), got $code"}}
    Write-Host "University/Exam API results: $passed PASS, $failed FAIL, $($cases.Count) total"
    if($failed -or $passed -ne $cases.Count){throw 'University/Exam API integration tests failed.'}
}
finally {
    if($serverProcess -and !$serverProcess.HasExited){Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue}
    foreach($name in $envNames){[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')}
    if($secure){$secure.Dispose()};$plain=$null;$b=$null
    Pop-Location
}
