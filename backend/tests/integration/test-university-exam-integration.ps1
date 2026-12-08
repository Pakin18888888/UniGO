param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3107,
    [Parameter(Mandatory=$true)][ValidateSet('unigo_integration_test','unigo_account_test')][string]$DatabaseName
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $backend
$envNames = @('UNIGO_ISOLATED_TEST','APP_DB_HOST','APP_DB_PORT','APP_DB_USER','APP_DB_PASSWORD','APP_DB_NAME','APP_DB_CONNECTION_LIMIT','SESSION_SECRET','APP_PORT','NODE_ENV','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_FROM','FRONTEND_RESET_URL')
$saved = @{}; foreach($name in $envNames){$saved[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
$secure=$null;$plain=$null;$serverProcess=$null;$logId=[Guid]::NewGuid().ToString('N');$stdout=Join-Path $env:TEMP "unigo-university-$logId.out";$stderr=Join-Path $env:TEMP "unigo-university-$logId.err"
$passed=0;$failed=0
try {
    if ($DatabaseName -eq 'unigo_account_test' -and $HostName -ne '127.0.0.1') { throw 'Account test requires loopback DB.' }
    foreach ($name in @('SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASS','SMTP_FROM','FRONTEND_RESET_URL')) {
        [Environment]::SetEnvironmentVariable($name,'','Process')
    }
    $env:UNIGO_ISOLATED_TEST='1';$env:APP_DB_HOST=$HostName;$env:APP_DB_PORT=[string]$DatabasePort
    $env:APP_DB_NAME=$DatabaseName;$env:APP_DB_CONNECTION_LIMIT='5';$env:NODE_ENV='test';$env:APP_PORT=[string]$ApiPort
    $env:APP_DB_USER=Read-Host "Dedicated isolated runtime DB username for $DatabaseName"
    if ([string]::IsNullOrWhiteSpace($env:APP_DB_USER) -or $env:APP_DB_USER -match '^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$') { throw 'Use dedicated runtime account.' }
    if ($DatabaseName -eq 'unigo_account_test' -and $env:APP_DB_USER -cne 'unigo_media_test') { throw 'Use unigo_media_test for account test.' }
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
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
(async () => {
  let c;
  try {
    const e = process.env;
    assert.equal(e.UNIGO_ISOLATED_TEST, '1');
    assert.ok(['unigo_integration_test','unigo_account_test'].includes(e.APP_DB_NAME));
    assert.ok(e.APP_DB_USER && !/^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$/i.test(e.APP_DB_USER));
    if (e.APP_DB_NAME === 'unigo_account_test') {
      assert.equal(e.APP_DB_USER, 'unigo_media_test');
      assert.equal(e.APP_DB_HOST, '127.0.0.1');
    }
    c = await mysql.createConnection({host:e.APP_DB_HOST,port:+e.APP_DB_PORT,user:e.APP_DB_USER,password:e.APP_DB_PASSWORD,database:e.APP_DB_NAME,multipleStatements:false});
    const [[x]] = await c.query('SELECT DATABASE() db,CURRENT_USER() account,VERSION() version');
    assert.equal(x.db,e.APP_DB_NAME);
    assert.equal(x.account,`${e.APP_DB_USER}@${e.APP_DB_HOST}`);
    assert.match(x.version,/^10\.11\.16.*mariadb/i);
    const [[m]] = await c.query('SELECT COUNT(*) n FROM schema_migrations');
    assert.equal(Number(m.n),25);
    const [[migration]] = await c.execute('SELECT COUNT(*) n FROM schema_migrations WHERE file_name=?',['025_create_email_change_tokens.sql']);
    assert.equal(Number(migration.n),1);
    const expected = {universities:15,faculties:22,programs:34,admission_details:25,exam_categories:5,exams:15};
    for (const name of Object.keys(expected)) {
      const [[r]] = await c.query(`SELECT COUNT(*) n FROM \`${name}\``);
      console.log(`${name}: ${r.n}`);
      assert.ok(Number(r.n)>0,`Catalog table empty: ${name}. Review and load seeds separately first.`);
      if (e.APP_DB_NAME === 'unigo_account_test') assert.equal(Number(r.n),expected[name],`Unexpected catalog count: ${name}`);
    }
    for (const [table,id] of [['universities',1],['universities',6],['exams',1]]) {
      const [[r]] = await c.execute(`SELECT COUNT(*) n FROM \`${table}\` WHERE id=?`,[id]);
      assert.equal(Number(r.n),1,`Required seeded ID missing: ${table}/${id}`);
    }
    console.log('Isolated DB identity and catalog preflight PASS (read-only; no seed writes).');
  } catch(e) {
    console.error('Catalog preflight blocked: '+String(e.message).split(process.env.APP_DB_PASSWORD || '\u0000').join('[REDACTED]'));
    process.exitCode=1;
  } finally { if(c) await c.end(); }
})();
'@
    $seedCheck | node
    if($LASTEXITCODE -ne 0){throw 'DB/catalog preflight failed; no API tests started.'}

    $null = Get-Command Get-NetTCPConnection -ErrorAction Stop
    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $ApiPort)
    try { $probe.Start() } finally { $probe.Stop() }
    $serverProcess=Start-Process -FilePath 'node' -ArgumentList 'src/server.js' -WorkingDirectory $backend -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    $base="http://127.0.0.1:$ApiPort"
    $ready=$false
    for($i=0;$i -lt 30;$i++){
        $serverProcess.Refresh()
        if($serverProcess.HasExited){break}
        $listeners = @(Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue)
        if (@($listeners | Where-Object { $_.OwningProcess -ne $serverProcess.Id }).Count -gt 0) {
            throw 'Test port belongs to another process.'
        }
        if ($listeners.Count -eq 0) { Start-Sleep -Milliseconds 500; continue }
        try {
            $health=Invoke-WebRequest -UseBasicParsing "$base/api/health" -TimeoutSec 1 -ErrorAction Stop
            if ([int]$health.StatusCode -eq 200) { $ready=$true; break }
        } catch { Start-Sleep -Milliseconds 500 }
    }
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
    Remove-Item -LiteralPath $stdout,$stderr -ErrorAction SilentlyContinue
    Pop-Location
}
