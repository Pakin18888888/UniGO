param(
    [string]$HostName = '127.0.0.1',
    [ValidateRange(1,65535)][int]$DatabasePort = 3306,
    [ValidateRange(1,65535)][int]$ApiPort = 3108,
    [switch]$FocusedSocket,
    [ValidateSet('unigo_integration_test','unigo_account_test')][string]$DatabaseName = 'unigo_integration_test'
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$processExitModule = (Resolve-Path (Join-Path $PSScriptRoot '..\helpers\chat-process-exit.psm1')).Path
$processExitRegressionScript = (Resolve-Path (Join-Path $PSScriptRoot '..\unit\test-chat-process-exit.ps1')).Path
Import-Module $processExitModule -Force
$envNames = @('POST_ALLOWED_ORIGINS','UNIGO_ISOLATED_TEST','APP_DB_HOST','APP_DB_PORT','APP_DB_USER','APP_DB_PASSWORD','APP_DB_NAME','APP_DB_CONNECTION_LIMIT','SESSION_SECRET','APP_PORT','NODE_ENV','CHAT_TEST_ORIGIN','CHAT_TEST_ROOM_ID','CHAT_TEST_USER_ID','CHAT_TEST_COOKIE','CHAT_TEST_COOKIE_A','CHAT_TEST_COOKIE_B','CHAT_TEST_COOKIE_C','CHAT_TEST_FIXTURES','CHAT_TEST_ROOM_FIXTURE','CHAT_TEST_RUN_ID','CHAT_TEST_LOGIN_COOKIE','CHAT_TEST_EXPECTED_USER_ID','CHAT_TEST_PASSWORD')
$saved = @{}
foreach ($name in $envNames) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

$secure = $null
$plain = $null
$bstr = [IntPtr]::Zero
$serverProcess = $null
$locationPushed = $false
$databaseVerified = $false
$fixtures = @()
$fatalMessage = $null
$cleanupFailed = $false
$passed = 0
$failed = 0
$base = "http://127.0.0.1:$ApiPort"
$runId = [guid]::NewGuid().ToString('N').Substring(0, 12)
$stdout = Join-Path $env:TEMP ("unigo-chat-integration-$runId.out")
$stderr = Join-Path $env:TEMP ("unigo-chat-integration-$runId.err")
$socketStdout = Join-Path $env:TEMP ("unigo-chat-socket-$runId.out")
$socketStderr = Join-Path $env:TEMP ("unigo-chat-socket-$runId.err")
$nodeExe = (Get-Command node.exe -ErrorAction Stop).Source
$serverScript = (Resolve-Path (Join-Path $backend 'src/server.js')).Path
$socketChildRunnerScript = (Resolve-Path (Join-Path $backend 'tests/helpers/chat-child-runner.js')).Path
$socketSmokeScript = (Resolve-Path (Join-Path $backend 'tests/helpers/chat-socket-smoke.js')).Path
$chatSocketSource = (Resolve-Path (Join-Path $backend 'src/sockets/chat.socket.js')).Path

function Add-TestResult([string]$Name, [bool]$Success) {
    if ($Success) { $script:passed++; Write-Host "PASS $Name" }
    else { $script:failed++; Write-Host "FAIL $Name" }
}

function Get-ApiListenerPids {
    $connections = @(Get-NetTCPConnection -ErrorAction Stop |
    Where-Object {
        $_.LocalPort -eq $ApiPort -and
        $_.State -eq 'Listen'
    })
    return @($connections | ForEach-Object { [int]$_.OwningProcess } | Select-Object -Unique)
}

function Get-ProcessCommandLine([int]$ProcessId) {
    $processInfo = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction Stop
    if (-not $processInfo) { return $null }
    return [string]$processInfo.CommandLine
}

function Get-SessionCookieHeader([Microsoft.PowerShell.Commands.WebRequestSession]$Session) {
    if (-not $Session) { return '' }
    $parts = @()
    foreach ($cookie in $Session.Cookies.GetCookies([uri]$script:base)) {
        $parts += ($cookie.Name + '=' + $cookie.Value)
    }
    return ($parts -join '; ')
}

function Invoke-Api {
    param(
        [Parameter(Mandatory=$true)][string]$Path,
        [Parameter(Mandatory=$true)][string]$Method,
        [Microsoft.PowerShell.Commands.WebRequestSession]$Session,
        [string]$JsonBody,
        [hashtable]$Headers
    )

    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = (Get-Command node.exe -ErrorAction Stop).Source
    $startInfo.Arguments = 'tests/helpers/chat-http-request.js'
    $startInfo.WorkingDirectory = $script:backend
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardInput = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.EnvironmentVariables.Clear()
    foreach ($name in @('SystemRoot','SystemDrive','WINDIR','TEMP','TMP','PATH')) {
        $value = [Environment]::GetEnvironmentVariable($name, 'Process')
        if ($value) { $startInfo.EnvironmentVariables[$name] = $value }
    }
    $requestHeaders = @{}
    if ($Headers -and $Headers.ContainsKey('Origin')) { $requestHeaders.Origin = [string]$Headers['Origin'] }
    if ($Headers -and $Headers.ContainsKey('X-UniGO-CSRF')) { $requestHeaders['X-UniGO-CSRF'] = [string]$Headers['X-UniGO-CSRF'] }
    $hasRequestBody = $PSBoundParameters.ContainsKey('JsonBody') -and $null -ne $JsonBody
    $requestPayload = [ordered]@{
        url = "$script:base$Path"
        method = $Method
        cookie = Get-SessionCookieHeader $Session
        headers = $requestHeaders
        bodyPresent = $hasRequestBody
        body = $JsonBody
    } | ConvertTo-Json -Compress -Depth 5

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $startInfo
    try {
        if (-not $process.Start()) { throw 'Could not start the Node HTTP request helper.' }
        $stdoutTask = $process.StandardOutput.ReadToEndAsync()
        $stderrTask = $process.StandardError.ReadToEndAsync()
        $process.StandardInput.Write($requestPayload)
        $process.StandardInput.Close()
        if (-not $process.WaitForExit(20000)) {
            $process.Kill()
            throw 'Node HTTP request helper timed out.'
        }
        $raw = $stdoutTask.GetAwaiter().GetResult()
        $null = $stderrTask.GetAwaiter().GetResult()
        $result = $raw | ConvertFrom-Json -ErrorAction Stop

        $setCookie = [string]$result.setCookie
        if ($Session -and $setCookie) {
            $cookieMatch = [regex]::Match($setCookie, '(?:^|[,;]\s*)unigo\.sid=([^;,\s]+)', 'IgnoreCase')
            if ($cookieMatch.Success) {
                $uri = [uri]$script:base
                $newCookie = New-Object System.Net.Cookie
                $newCookie.Name = 'unigo.sid'
                $newCookie.Value = $cookieMatch.Groups[1].Value
                $newCookie.Path = '/'
                $newCookie.Domain = $uri.Host
                $newCookie.HttpOnly = $true
                $newCookie.Secure = $setCookie -match '(?i)(?:^|;)\s*Secure(?:;|$)'
                $Session.Cookies.Add($uri, $newCookie)
            }
        }

        $cookie = Get-SessionCookieHeader $Session
        return [pscustomobject]@{
            Status=[int]$result.status
            Body=$result.body
            SetCookiePresent=[bool]$setCookie
            SessionCookiePresent=[bool]$cookie
            SessionCookieSecure=if ($Session) { [bool](@($Session.Cookies.GetCookies([uri]$script:base) | Where-Object { $_.Name -eq 'unigo.sid' } | Select-Object -First 1)[0].Secure) } else { $null }
            FailureStage=$result.failureStage
            ExceptionType=$result.exceptionType
            ExceptionMessage=$result.exceptionMessage
            InnerException=$result.innerException
        }
    } finally {
        $process.Dispose()
    }
}

function Protect-DiagnosticText([string]$Text) {
    if (-not $Text) { return '' }
    $safe = $Text -replace '(?i)(cookie|password|token|secret|authorization)\s*[:=]\s*[^\s,;]+', '$1=[REDACTED]'
    $safe = $safe -replace '(?i)unigo\.sid=[^;,\s]+', 'unigo.sid=[REDACTED]'
    foreach ($knownSecret in @($script:plain, $script:accountPassword) + @($script:fixtures | ForEach-Object { $_.cookie })) {
        if ($knownSecret -and $knownSecret.Length -gt 4) { $safe = $safe.Replace([string]$knownSecret, '[REDACTED]') }
    }
    return $safe.Substring(0, [Math]::Min(300, $safe.Length))
}

function Invoke-PowerShellMeProbe([Microsoft.PowerShell.Commands.WebRequestSession]$Session) {
    $stage = 'request construction'
    $status = 0
    $exceptionType = 'none'
    $exceptionMessage = ''
    $innerMessage = ''
    $fullyQualifiedErrorId = ''
    $bodyText = ''
    try {
        $uri = "$script:base/api/v1/auth/me"
        $parameters = @{ Uri=$uri; Method='GET'; WebSession=$Session; UseBasicParsing=$true; TimeoutSec=12; ErrorAction='Stop' }
        $stage = 'transport'
        $response = Invoke-WebRequest @parameters
        $stage = 'HTTP response'
        $status = [int]$response.StatusCode
        $bodyText = [string]$response.Content
        $stage = 'JSON parsing'
        if ($bodyText) { $null = $bodyText | ConvertFrom-Json -ErrorAction Stop }
    } catch {
        $record = $_
        $exceptionType = $record.Exception.GetType().FullName
        $exceptionMessage = Protect-DiagnosticText $record.Exception.Message
        $fullyQualifiedErrorId = Protect-DiagnosticText $record.FullyQualifiedErrorId
        if ($record.Exception.InnerException) { $innerMessage = Protect-DiagnosticText $record.Exception.InnerException.Message }
        $httpResponse = $record.Exception.Response
        if ($httpResponse) {
            try { $status = [int]$httpResponse.StatusCode } catch {}
            try {
                $stream = $httpResponse.GetResponseStream()
                if ($stream) {
                    $reader = New-Object System.IO.StreamReader($stream)
                    try { $bodyText = $reader.ReadToEnd() } finally { $reader.Dispose() }
                }
            } catch {}
            if ($status -gt 0) { $stage = 'HTTP response' }
        }
    }
    $cookiePresent = [bool](Get-SessionCookieHeader $Session)
    $serverRunning = $script:serverProcess -and -not $script:serverProcess.HasExited
    return [pscustomobject]@{
        Method='GET'; Url="$script:base/api/v1/auth/me"; Stage=$stage; Status=$status
        ExceptionType=$exceptionType; ExceptionMessage=$exceptionMessage; InnerException=$innerMessage
        FullyQualifiedErrorId=$fullyQualifiedErrorId; CookiePresent=$cookiePresent; ServerRunning=[bool]$serverRunning
    }
}

function Get-SanitizedServerDiagnostics {
    $lines = @()
    foreach ($path in @($script:stdout, $script:stderr)) {
        if (Test-Path -LiteralPath $path) {
            $lines += @(Get-Content -LiteralPath $path -Encoding UTF8 -ErrorAction SilentlyContinue |
                Where-Object { $_ -match '^CHAT_SERVER_TRACE\|' -or $_ -match '\[chat:(send|join)\]|(?i)error|fail' })
        }
    }
    return (@($lines | ForEach-Object { Protect-DiagnosticText ([string]$_) }) -join [Environment]::NewLine)
}

function Invoke-ChatSocketDriver([string]$Mode = 'full') {
    $arguments = '"' + $script:socketChildRunnerScript + '" "' + $script:socketSmokeScript + '"'
    if ($Mode -ne 'full') { $arguments += ' ' + $Mode }
    $driverProcess = Start-Process -FilePath $script:nodeExe -ArgumentList $arguments `
        -WorkingDirectory $script:backend -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $script:socketStdout -RedirectStandardError $script:socketStderr
    $driverCommandMatches = $false
    try {
        $driverCommandLine = Get-ProcessCommandLine $driverProcess.Id
        $driverCommandMatches = $driverCommandLine -match [regex]::Escape($script:socketChildRunnerScript) -and
            $driverCommandLine -match [regex]::Escape($script:socketSmokeScript)
    } catch {
        Write-Host ("CHAT_DRIVER_VERIFY|status=unavailable|exceptionType=$($_.Exception.GetType().Name)")
    }
    Write-Host ("CHAT_DRIVER|wrapper=$script:socketChildRunnerScript|script=$script:socketSmokeScript|mode=$Mode|pid=$($driverProcess.Id)|commandLineVerified=$driverCommandMatches")
    Add-TestResult 'Expected chat-socket-smoke.js driver process launched' $driverCommandMatches
    $wrapperExitResult = Get-ChatProcessExitResult -Process $driverProcess

    $lines = @()
    foreach ($path in @($script:socketStdout, $script:socketStderr)) {
        if (Test-Path -LiteralPath $path) { $lines += @(Get-Content -LiteralPath $path -Encoding UTF8 -ErrorAction SilentlyContinue) }
    }
    $caseCount = 0
    $totalLine = $null
    foreach ($line in $lines) {
        $text = [string]$line
        if ($text -match '^CHAT_CASE\|(PASS|FAIL)\|(.+)$') {
            $caseCount++
            Add-TestResult ('Socket.IO: ' + $Matches[2]) ($Matches[1] -eq 'PASS')
        } elseif ($text -match '^CHAT_CHILD_PROCESS\|') {
            Write-Host (Protect-DiagnosticText $text)
        } elseif ($text -match '^CHAT_TOTAL\|') {
            $totalLine = $text
            Write-Host (Protect-DiagnosticText $text)
        } elseif ($text -match '^CHAT_TRACE\|' -or $text -match '^CHAT_DIAG\|' -or
                  $text -match '^Chat test detail:' -or $text -match '^Chat socket test setup failed:') {
            Write-Host (Protect-DiagnosticText $text)
        } elseif ($text -match '(?i)error|exception|failed|rejection|timeout') {
            Write-Host (Protect-DiagnosticText $text)
        } elseif ($text -match '^\s*at\s+|^(TypeError|Error|AssertionError):') {
            Write-Host (Protect-DiagnosticText $text)
        }
    }
    if ($totalLine) {
        $parts = $totalLine.Split('|')
        Add-TestResult 'Socket test counter matches emitted case results' (([int]$parts[1] + [int]$parts[2]) -eq $caseCount)
    } else {
        Add-TestResult 'Socket test driver emitted its final count' $false
    }
    $childExitResult = Get-ChatChildExitResult -Lines $lines
    $expectedDriverTrace = '^CHAT_TRACE\|.*\|event=driver-started\|detail=source=' + [regex]::Escape($script:socketSmokeScript) + '$'
    $driverSourceVerified = @($lines | Where-Object { [string]$_ -match $expectedDriverTrace }).Count -gt 0
    Add-TestResult 'Expected chat-socket-smoke.js source executed' $driverSourceVerified
    $childExitDisplay = if ($childExitResult.Known) { [string]$childExitResult.ExitCode } else { 'unknown' }
    $wrapperExitDisplay = if ($wrapperExitResult.Known) { [string]$wrapperExitResult.ExitCode } else { 'unknown' }
    Write-Host ("CHAT_DRIVER_EXIT|pid=$($driverProcess.Id)|exitCode=$childExitDisplay|exitCodeSource=CHAT_CHILD_EXIT|wrapperExitCode=$wrapperExitDisplay")
    Add-TestResult 'Socket child exit code explicitly reported' $childExitResult.Known
    $wrapperConsistent = -not $wrapperExitResult.Known -or
        ($childExitResult.Known -and $wrapperExitResult.ExitCode -eq $childExitResult.ExitCode)
    Add-TestResult 'Socket child and wrapper exit codes are consistent when both are available' $wrapperConsistent
    $driverSucceeded = $childExitResult.Known -and $childExitResult.ExitCode -eq 0 -and $wrapperConsistent
    Add-TestResult 'Socket.IO test driver completed without runtime failure' $driverSucceeded
    if (-not $driverSucceeded) {
        $serverDiagnostics = Get-SanitizedServerDiagnostics
        if ($serverDiagnostics) {
            Write-Host 'Sanitized Socket.IO server diagnostics:'
            foreach ($diagnosticLine in ($serverDiagnostics -split "`r?`n")) { Write-Host $diagnosticLine }
        }
    }
    $driverProcess.Dispose()
    if (-not $childExitResult.Known) { return $null }
    return [int]$childExitResult.ExitCode
}

function New-RandomBase64([int]$ByteCount) {
    $bytes = New-Object byte[] $ByteCount
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes); return [Convert]::ToBase64String($bytes) }
    finally { $generator.Dispose(); [Array]::Clear($bytes, 0, $bytes.Length) }
}

function Update-FixtureEnvironment {
    $safeFixtures = @($script:fixtures | ForEach-Object {
        [pscustomobject]@{ label=$_.label; id=$_.id; username=$_.username; email=$_.email; cookie=$_.cookie }
    })
    $env:CHAT_TEST_FIXTURES = ConvertTo-Json -InputObject $safeFixtures -Compress -Depth 5
}

try {
    Push-Location $backend
    $locationPushed = $true

    $helperRegression = @(& node tests/unit/test-chat-http-request.js 2>&1)
    $helperRegressionExit = $LASTEXITCODE
    foreach ($line in $helperRegression) { Write-Host ([string]$line) }
    if ($helperRegressionExit -ne 0) { throw 'Chat HTTP request-construction regression checks failed.' }
    & $processExitRegressionScript

    $existingOwners = @(Get-ApiListenerPids)
    if ($existingOwners.Count -gt 0) {
        throw "API port $ApiPort is already listening under PID(s) $($existingOwners -join ','); no existing process was stopped."
    }
    $serverHash = (Get-FileHash -LiteralPath $serverScript -Algorithm SHA256).Hash
    $socketChildRunnerHash = (Get-FileHash -LiteralPath $socketChildRunnerScript -Algorithm SHA256).Hash
    $driverHash = (Get-FileHash -LiteralPath $socketSmokeScript -Algorithm SHA256).Hash
    $socketHash = (Get-FileHash -LiteralPath $chatSocketSource -Algorithm SHA256).Hash
    Write-Host ("CHAT_SOURCE|server=$serverScript|serverSha256=$serverHash|processRunner=$socketChildRunnerScript|processRunnerSha256=$socketChildRunnerHash|socketDriver=$socketSmokeScript|driverSha256=$driverHash|socketModule=$chatSocketSource|socketSha256=$socketHash|apiPort=$ApiPort|focused=$([bool]$FocusedSocket)")

    $env:UNIGO_ISOLATED_TEST='1'
    $env:APP_DB_HOST=$HostName
    $env:APP_DB_PORT=[string]$DatabasePort
    $env:APP_DB_NAME=$DatabaseName
    $env:APP_DB_CONNECTION_LIMIT='5'
    $env:APP_PORT=[string]$ApiPort
    $env:POST_ALLOWED_ORIGINS=$base
    $env:NODE_ENV='development'
    $env:APP_DB_USER=Read-Host "Dedicated runtime DB username for $DatabaseName"
    if ($DatabaseName -eq 'unigo_account_test' -and $env:APP_DB_USER -cne 'unigo_media_test') {
        throw 'Use unigo_media_test for unigo_account_test (not the migration account).'
    }
    if ([string]::IsNullOrWhiteSpace($env:APP_DB_USER) -or $env:APP_DB_USER -match '^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$') {
        throw 'Use a dedicated isolated runtime account.'
    }
    $secure=Read-Host 'Isolated test database password' -AsSecureString
    $bstr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); $bstr=[IntPtr]::Zero }
    $env:APP_DB_PASSWORD=$plain
    $env:CHAT_TEST_RUN_ID=$runId
    $env:CHAT_TEST_FIXTURES='[]'
    $env:CHAT_TEST_ROOM_FIXTURE='null'
    $env:CHAT_TEST_ROOM_ID=''
    $env:CHAT_TEST_USER_ID=''
    $env:CHAT_TEST_COOKIE=''
    $env:CHAT_TEST_COOKIE_A=''
    $env:CHAT_TEST_COOKIE_B=''
    $env:CHAT_TEST_COOKIE_C=''
    $env:CHAT_TEST_LOGIN_COOKIE=''
    $env:CHAT_TEST_EXPECTED_USER_ID=''
    $env:CHAT_TEST_PASSWORD=''
    $env:SESSION_SECRET=New-RandomBase64 48
    $accountPassword=New-RandomBase64 24

    $preflight=@'
const mysql=require('mysql2/promise');
(async()=>{let c;try{
 c=await mysql.createConnection({host:process.env.APP_DB_HOST,port:Number(process.env.APP_DB_PORT),user:process.env.APP_DB_USER,password:process.env.APP_DB_PASSWORD,database:process.env.APP_DB_NAME});
 const [[r]]=await c.query("SELECT DATABASE() AS db,CURRENT_USER() AS account,SUBSTRING_INDEX(CURRENT_USER(),'@',1) AS account_user,VERSION() AS version");
 if((!['unigo_integration_test','unigo_account_test'].includes(r.db)||r.db!==process.env.APP_DB_NAME)||r.account_user!==process.env.APP_DB_USER||!/mariadb/i.test(r.version))throw Error('Isolated database/account/version identity mismatch');
 const [[tc]]=await c.query("SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'");
 const [[mc]]=await c.query('SELECT COUNT(*) AS total FROM schema_migrations');
 if(Number(tc.total)!==26||Number(mc.total)!==25)throw Error('Integrated schema count mismatch');
 const [tables]=await c.execute("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','profiles','sessions','chat_rooms','chat_participants','chat_messages')");
 const names=new Set(tables.map(row=>row.TABLE_NAME));
 for(const name of ['users','profiles','sessions','chat_rooms','chat_participants','chat_messages'])if(!names.has(name))throw Error('Required integrated table is missing');
 console.log('Verified isolated database '+r.db+', account '+r.account+', MariaDB '+r.version.split('-')[0]);
}catch(e){console.error('Isolated database preflight failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
    $preflight | node
    if ($LASTEXITCODE -ne 0) { throw 'Database identity preflight failed; no fixtures were created.' }
    $databaseVerified=$true
    Add-TestResult 'Database name, runtime account, MariaDB version and required tables verified before writes' $true

    $serverArgument = '"' + $serverScript + '"'
    $serverProcess=Start-Process -FilePath $nodeExe -ArgumentList $serverArgument -WorkingDirectory $backend -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    $actualServerCommandLine = Get-ProcessCommandLine $serverProcess.Id
    $serverCommandMatches = $actualServerCommandLine -match [regex]::Escape($serverScript)
    Write-Host ("CHAT_SERVER|expectedPath=$serverScript|pid=$($serverProcess.Id)|commandLineVerified=$serverCommandMatches")
    Add-TestResult 'Expected backend/src/server.js process launched' $serverCommandMatches
    if (-not $serverCommandMatches) { throw 'Started process command line does not identify the expected server.js.' }
    $ready=$false
    for ($attempt=0; $attempt -lt 35; $attempt++) {
        if ($serverProcess.HasExited) { break }
        $activeOwners = @(Get-ApiListenerPids)
        if ($activeOwners -contains $serverProcess.Id) {
            try { $null=Invoke-WebRequest -UseBasicParsing "$base/api/health" -TimeoutSec 1 -ErrorAction Stop; $ready=$true; break }
            catch { Start-Sleep -Milliseconds 400 }
        } elseif ($activeOwners.Count -gt 0) {
            throw "API port $ApiPort was claimed by PID(s) $($activeOwners -join ',') instead of the test server PID $($serverProcess.Id)."
        } else {
            Start-Sleep -Milliseconds 400
        }
    }
    Add-TestResult 'Isolated API server starts from backend directory' $ready
    if (-not $ready) { throw 'Isolated API server did not become ready.' }
    $activeOwners = @(Get-ApiListenerPids)
    Add-TestResult 'Configured API port belongs to the isolated server process' ($activeOwners -contains $serverProcess.Id)
    if ($activeOwners -notcontains $serverProcess.Id) { throw 'Configured API port is not owned by the isolated server process.' }
    $env:CHAT_TEST_ORIGIN=$base

    if (-not $FocusedSocket) {
        $guestSocketOutput=@(& node tests/helpers/chat-socket-smoke.js guest 2>&1)
        $guestSocketExit=$LASTEXITCODE
        $guestSocketCases=0
        foreach ($line in $guestSocketOutput) {
            $text=[string]$line
            if ($text -match '^CHAT_CASE\|(PASS|FAIL)\|(.+)$') {
                $guestSocketCases++
                Add-TestResult ('Socket.IO: '+$Matches[2]) ($Matches[1] -eq 'PASS')
            }
        }
        if ($guestSocketExit -ne 0 -or $guestSocketCases -ne 1) { Add-TestResult 'Guest Socket.IO smoke driver completed' $false }
    }

    $suffix=$runId
    foreach ($label in @('A','B','C')) {
        $account=@{ label=$label; id=$null; username=('chatit'+$suffix+$label); email=('chat-'+$suffix+'-'+$label+'@example.test'); cookie=''; session=$null }
        $fixtures += $account
        Update-FixtureEnvironment
        $registration=@{ firstName='Chat'; lastName=('Fixture '+$label); username=$account.username; email=$account.email; password=$accountPassword; confirmPassword=$accountPassword; acceptTerms=$true } | ConvertTo-Json -Compress
        $registered=Invoke-Api -Path '/api/v1/auth/register' -Method 'POST' -JsonBody $registration
        $registeredId=$null
        if ($registered.Body -and $registered.Body.data -and $registered.Body.data.user) { $registeredId=[string]$registered.Body.data.user.id }
        $account.id=$registeredId
        Update-FixtureEnvironment
        Add-TestResult "Register temporary account $label through real API (201)" ($registered.Status -eq 201 -and $registeredId -match '^[1-9][0-9]{0,19}$')
        if ($registered.Status -ne 201 -or $registeredId -notmatch '^[1-9][0-9]{0,19}$') { throw "Temporary account $label registration failed." }

        $webSession=New-Object Microsoft.PowerShell.Commands.WebRequestSession
        $account.session=$webSession
        $loginBody=@{ identifier=$account.username; password=$accountPassword } | ConvertTo-Json -Compress
        $login=Invoke-Api -Path '/api/v1/auth/login' -Method 'POST' -Session $webSession -JsonBody $loginBody
        $loginId=$null
        if ($login.Body -and $login.Body.data -and $login.Body.data.user) { $loginId=[string]$login.Body.data.user.id }
        $cookieParts=@()
        foreach ($cookie in $webSession.Cookies.GetCookies([uri]$base)) { $cookieParts+=($cookie.Name+'='+$cookie.Value) }
        $account.cookie=$cookieParts -join '; '
        Update-FixtureEnvironment
        Add-TestResult "Login temporary account $label through real API and create separate session" ($login.Status -eq 200 -and $loginId -eq $registeredId -and $account.cookie.Contains('unigo.sid='))
        if ($login.Status -ne 200 -or $loginId -ne $registeredId -or -not $account.cookie) { throw "Temporary account $label login/session setup failed." }

        if (-not $FocusedSocket) {
        $env:CHAT_TEST_LOGIN_COOKIE=$account.cookie
        $env:CHAT_TEST_EXPECTED_USER_ID=$registeredId
        $sessionStoreCheck=@'
const mysql=require('mysql2/promise');
(async()=>{let c;try{
 const header=process.env.CHAT_TEST_LOGIN_COOKIE||'';
 const match=header.split(';').map(x=>x.trim()).find(x=>x.startsWith('unigo.sid='));
 if(!match)throw Error('Session cookie absent from isolated WebRequestSession cookie jar');
 const value=decodeURIComponent(match.slice('unigo.sid='.length));
 const signed=value.startsWith('s:')?value.slice(2):value;
 const separator=signed.lastIndexOf('.');
 if(separator<1)throw Error('Session cookie format is invalid');
 const sessionId=signed.slice(0,separator);
 c=await mysql.createConnection({host:process.env.APP_DB_HOST,port:Number(process.env.APP_DB_PORT),user:process.env.APP_DB_USER,password:process.env.APP_DB_PASSWORD,database:process.env.APP_DB_NAME});
 const [[identity]]=await c.query('SELECT DATABASE() AS db,CURRENT_USER() AS account_user,VERSION() AS version');
 if((!['unigo_integration_test','unigo_account_test'].includes(identity.db)||identity.db!==process.env.APP_DB_NAME)||identity.account_user.split('@')[0]!==process.env.APP_DB_USER||!/mariadb/i.test(identity.version))throw Error('Session diagnostic database identity mismatch');
 const [sessions]=await c.execute('SELECT data FROM sessions WHERE session_id=? LIMIT 1',[sessionId]);
 if(!sessions.length)throw Error('Login session ID has no server-side store row');
 const session=typeof sessions[0].data==='string'?JSON.parse(sessions[0].data):sessions[0].data;
 const expectedId=String(process.env.CHAT_TEST_EXPECTED_USER_ID);
 const sessionUserMatches=String(session.userId)===expectedId;
 const sessionVersion=String(session.sessionVersion);
 const [users]=await c.execute('SELECT is_active,CAST(session_version AS CHAR) AS session_version FROM users WHERE id=?',[expectedId]);
 const accountActive=users.length===1&&Number(users[0].is_active)===1;
 const versionMatches=users.length===1&&String(users[0].session_version)===sessionVersion;
 const ok=sessionUserMatches&&accountActive&&versionMatches;
 console.log('CHAT_SESSION_STORE|'+(ok?'PASS':'FAIL')+'|cookiePresent=true|rowPresent=true|userMatches='+sessionUserMatches+'|active='+accountActive+'|versionMatches='+versionMatches);
 if(!ok)process.exitCode=2;
}catch(e){console.error('Session store diagnostic failed: '+e.message);process.exitCode=2}finally{if(c)await c.end()}})();
'@
        $storeOutput=@($sessionStoreCheck | node 2>&1)
        $storeExit=$LASTEXITCODE
        $storeLine=$storeOutput | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^CHAT_SESSION_STORE\|' } | Select-Object -Last 1
        Add-TestResult "Server-side login session persisted for account $label" ($storeExit -eq 0 -and $storeLine -match '^CHAT_SESSION_STORE\|PASS\|')

        $psProbe=$null
        if ($label -eq 'A') { $psProbe=Invoke-PowerShellMeProbe $webSession }
        $me=Invoke-Api -Path '/api/v1/auth/me' -Method 'GET' -Session $webSession
        $meId=$null
        if ($me.Body -and $me.Body.data -and $me.Body.data.user) { $meId=[string]$me.Body.data.user.id }
        $sameWebSession=[object]::ReferenceEquals($webSession,$account.session)
        $topKeys='none';$dataKeys='none';$userKeys='none';$successValue='missing';$errorCode='none'
        if ($me.Body) {
            $topKeys=@($me.Body.PSObject.Properties | ForEach-Object { $_.Name }) -join ','
            if ($me.Body.PSObject.Properties['success']) { $successValue=[string]$me.Body.success }
            if ($me.Body.PSObject.Properties['error'] -and $me.Body.error -and $me.Body.error.code) { $errorCode=[string]$me.Body.error.code }
            if ($me.Body.data) {
                $dataKeys=@($me.Body.data.PSObject.Properties | ForEach-Object { $_.Name }) -join ','
                if ($me.Body.data.user) { $userKeys=@($me.Body.data.user.PSObject.Properties | ForEach-Object { $_.Name }) -join ',' }
            }
        }
        Add-TestResult "Session /auth/me identity for account $label" ($me.Status -eq 200 -and $meId -eq $registeredId)
        if ($label -eq 'A') {
            $psError=if ($psProbe.ExceptionType -ne 'none') { "$($psProbe.ExceptionType): $($psProbe.ExceptionMessage)" } else { 'none' }
            $nodeUserId=if ($me.Body -and $me.Body.data -and $me.Body.data.user) { [string]$me.Body.data.user.id } else { 'missing' }
            Write-Host ("HTTP comparison: PowerShell $($psProbe.Method) $($psProbe.Url) stage=$($psProbe.Stage) status=$($psProbe.Status) exception=$psError inner=$($psProbe.InnerException) FQID=$($psProbe.FullyQualifiedErrorId) cookiePresent=$($psProbe.CookiePresent) sameSession=$sameWebSession serverRunning=$($psProbe.ServerRunning); Node fetch status=$($me.Status) nodeUserId=$nodeUserId expectedUserId=$registeredId nodeStage=$($me.FailureStage) nodeException=$($me.ExceptionType):$($me.ExceptionMessage) nodeInner=$($me.InnerException)")
            $serverDiagnostic=Get-SanitizedServerDiagnostics
            if ($serverDiagnostic) { Write-Host ("Sanitized server stderr: $serverDiagnostic") }
        }
        if ($me.Status -ne 200 -or $meId -ne $registeredId) {
            Write-Host ("/auth/me diagnostic: status=$($me.Status); success=$successValue; errorCode=$errorCode; topKeys=$topKeys; dataKeys=$dataKeys; userKeys=$userKeys; expectedUserId=$registeredId; actualUserId=$(if($meId){$meId}else{'missing'}); loginSetCookie=$($login.SetCookiePresent); cookiePresentAfterMe=$($me.SessionCookiePresent); cookieSecure=$($me.SessionCookieSecure); sameWebRequestSessionReused=$sameWebSession; nodeFailureStage=$($me.FailureStage); nodeExceptionType=$($me.ExceptionType); nodeExceptionMessage=$($me.ExceptionMessage); nodeInnerException=$($me.InnerException)")
            throw "Session verification failed for account $label."
        }
        }
    }

    $accountA=$fixtures | Where-Object { $_.label -eq 'A' } | Select-Object -First 1
    $accountB=$fixtures | Where-Object { $_.label -eq 'B' } | Select-Object -First 1
    $accountC=$fixtures | Where-Object { $_.label -eq 'C' } | Select-Object -First 1
    $roomName='it-chat-'+$runId
    $createJson=@{ roomType='group'; name=$roomName; participantIds=@([string]$accountB.id) } | ConvertTo-Json -Compress

    if (-not $FocusedSocket) {
    $guestRooms=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'GET'
    Add-TestResult 'Guest room listing denied (401)' ($guestRooms.Status -eq 401)
    $guestCreate=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'POST' -JsonBody '{}'
    Add-TestResult 'Unauthenticated room mutation denied (401)' ($guestCreate.Status -eq 401)

    $missingCsrf=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'POST' -Session $accountA.session -JsonBody $createJson
    Add-TestResult 'Missing CSRF header denied (403)' ($missingCsrf.Status -eq 403)
    $invalidOrigin=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'POST' -Session $accountA.session -JsonBody $createJson -Headers @{'X-UniGO-CSRF'='1'; Origin='https://invalid.example'}
    Add-TestResult 'Invalid Origin denied (403)' ($invalidOrigin.Status -eq 403)
    }
    $spoofJson=@{ roomType='group'; name=$roomName; participantIds=@([string]$accountB.id); userId=[string]$accountC.id; senderId=[string]$accountC.id; role='admin'; created_by=[string]$accountC.id } | ConvertTo-Json -Compress
    $roomFixture=[pscustomobject]@{ id=$null; name=$roomName; createdBy=[string]$accountA.id }
    $env:CHAT_TEST_ROOM_FIXTURE=ConvertTo-Json -InputObject $roomFixture -Compress
    $created=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'POST' -Session $accountA.session -JsonBody $spoofJson -Headers @{'X-UniGO-CSRF'='1'; Origin=$base}
    $createdRoom=$null
    if ($created.Body -and $created.Body.data) { $createdRoom=$created.Body.data.room }
    $roomId=$null
    if ($createdRoom) { $roomId=[string]$createdRoom.id }
    $validRoomId=$roomId -match '^[1-9][0-9]{0,9}$'
    Add-TestResult 'A creates fixture room and client identity/role fields are ignored (201)' ($created.Status -eq 201 -and $validRoomId -and [string]$createdRoom.created_by -eq [string]$accountA.id)
    if ($created.Status -ne 201 -or -not $validRoomId) { throw 'Fixture group room creation failed.' }
    $roomFixture=[pscustomobject]@{ id=$roomId; name=$roomName; createdBy=[string]$accountA.id }
    $env:CHAT_TEST_ROOM_ID=$roomId
    $env:CHAT_TEST_ROOM_FIXTURE=ConvertTo-Json -InputObject $roomFixture -Compress
    Update-FixtureEnvironment

    $participants=@()
    if ($createdRoom.participants) { $participants=@($createdRoom.participants | ForEach-Object { [string]$_.user_id }) }
    Add-TestResult 'Room members are A and B; C is excluded' ($participants -contains [string]$accountA.id -and $participants -contains [string]$accountB.id -and $participants -notcontains [string]$accountC.id)

    if (-not $FocusedSocket) {
        $roomsA=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'GET' -Session $accountA.session
        $roomsB=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'GET' -Session $accountB.session
        $roomsC=Invoke-Api -Path '/api/v1/chat/rooms' -Method 'GET' -Session $accountC.session
        $idsA=@();$idsB=@();$idsC=@()
        if ($roomsA.Body -and $roomsA.Body.data) { $idsA=@($roomsA.Body.data.rooms | ForEach-Object { [string]$_.id }) }
        if ($roomsB.Body -and $roomsB.Body.data) { $idsB=@($roomsB.Body.data.rooms | ForEach-Object { [string]$_.id }) }
        if ($roomsC.Body -and $roomsC.Body.data) { $idsC=@($roomsC.Body.data.rooms | ForEach-Object { [string]$_.id }) }
        Add-TestResult 'A listing contains the fixture room' ($roomsA.Status -eq 200 -and $idsA -contains $roomId)
        Add-TestResult 'B listing contains the fixture room' ($roomsB.Status -eq 200 -and $idsB -contains $roomId)
        Add-TestResult 'C listing does not reveal a nonmember room' ($roomsC.Status -eq 200 -and $idsC -notcontains $roomId)

        $historyA=Invoke-Api -Path "/api/v1/chat/rooms/$roomId/messages" -Method 'GET' -Session $accountA.session
        Add-TestResult 'Member A reads room history' ($historyA.Status -eq 200 -and [string]$historyA.Body.data.roomId -eq $roomId)
        $historyB=Invoke-Api -Path "/api/v1/chat/rooms/$roomId/messages" -Method 'GET' -Session $accountB.session
        Add-TestResult 'Member B reads room history' ($historyB.Status -eq 200 -and [string]$historyB.Body.data.roomId -eq $roomId)
        $historyC=Invoke-Api -Path "/api/v1/chat/rooms/$roomId/messages" -Method 'GET' -Session $accountC.session
        Add-TestResult 'Nonmember C cannot read room history (403)' ($historyC.Status -eq 403)
        $guestHistory=Invoke-Api -Path "/api/v1/chat/rooms/$roomId/messages" -Method 'GET'
        Add-TestResult 'Guest cannot read room history (401)' ($guestHistory.Status -eq 401)
        $invalidHistory=Invoke-Api -Path '/api/v1/chat/rooms/not-an-id/messages' -Method 'GET' -Session $accountA.session
        Add-TestResult 'Invalid room ID rejected (400)' ($invalidHistory.Status -eq 400)
        $missingHistory=Invoke-Api -Path '/api/v1/chat/rooms/4294967295/messages' -Method 'GET' -Session $accountA.session
        Add-TestResult 'Nonexistent room rejected (404)' ($missingHistory.Status -eq 404)
    }

    $socketMode = if ($FocusedSocket) { 'focused' } else { 'full' }
    if ($FocusedSocket) { $env:CHAT_TEST_PASSWORD='' }
    else { $env:CHAT_TEST_PASSWORD=$accountPassword }
    try { $socketDriverExit = Invoke-ChatSocketDriver -Mode $socketMode }
    finally { $env:CHAT_TEST_PASSWORD='' }
    if ($socketDriverExit -ne 0) {
        Write-Host "Socket.IO driver failed in '$socketMode' mode; diagnostics were printed before fixture cleanup."
    }

} catch {
    $fatalMessage=$_.Exception.Message
    Add-TestResult 'Chat integration flow completed' $false
    Write-Host ('Chat runner stopped: '+$fatalMessage)
} finally {
    if ($databaseVerified -and $locationPushed) {
        foreach ($fixture in $fixtures) {
            if ($fixture.session) { try { $null=Invoke-Api -Path '/api/v1/auth/logout' -Method 'POST' -Session $fixture.session -Headers @{ 'X-UniGO-CSRF'='1' } } catch {} }
        }
        $cleanup=@'
const mysql=require('mysql2/promise');
(async()=>{let c;try{
 c=await mysql.createConnection({host:process.env.APP_DB_HOST,port:Number(process.env.APP_DB_PORT),user:process.env.APP_DB_USER,password:process.env.APP_DB_PASSWORD,database:process.env.APP_DB_NAME});
    const [[identity]]=await c.query("SELECT DATABASE() AS db,CURRENT_USER() AS account_user,VERSION() AS version");
    if((!['unigo_integration_test','unigo_account_test'].includes(identity.db)||identity.db!==process.env.APP_DB_NAME)||identity.account_user.split('@')[0]!==process.env.APP_DB_USER||!/mariadb/i.test(identity.version))throw Error('Cleanup identity mismatch');
 const fixtures=JSON.parse(process.env.CHAT_TEST_FIXTURES||'[]');
 const room=JSON.parse(process.env.CHAT_TEST_ROOM_FIXTURE||'null');
 const cleanedRoomIds=[];
 await c.beginTransaction();
 if(room&&room.name&&room.createdBy){
   let sql='SELECT id FROM chat_rooms WHERE name=? AND created_by=?';const params=[room.name,room.createdBy];
   if(room.id){sql+=' AND id=?';params.push(String(room.id))}
   sql+=' FOR UPDATE';
   const [rooms]=await c.execute(sql,params);
   for(const row of rooms){cleanedRoomIds.push(String(row.id));await c.execute('DELETE FROM chat_rooms WHERE id=? AND name=? AND created_by=?',[String(row.id),room.name,room.createdBy])}
 }
 for(const fixture of fixtures){
   const [rows]=await c.execute('SELECT CAST(id AS CHAR) AS id FROM users WHERE username=? AND email=? FOR UPDATE',[fixture.username,fixture.email]);
   if(!rows.length)continue;
   const id=String(rows[0].id);
   if(fixture.id&&String(fixture.id)!==id)throw Error('Tracked ID does not match the unique fixture account');
   await c.execute("DELETE FROM sessions WHERE JSON_VALID(data)=1 AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.userId'))=?",[id]);
   await c.execute('DELETE FROM profiles WHERE user_id=?',[id]);
   await c.execute('DELETE FROM users WHERE id=? AND username=? AND email=?',[id,fixture.username,fixture.email]);
   const [[remaining]]=await c.execute('SELECT COUNT(*) AS n FROM users WHERE id=? AND username=? AND email=?',[id,fixture.username,fixture.email]);
   if(Number(remaining.n)!==0)throw Error('A tracked temporary account remains after cleanup');
   const [[remainingSessions]]=await c.execute("SELECT COUNT(*) AS n FROM sessions WHERE JSON_VALID(data)=1 AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.userId'))=?",[id]);
   if(Number(remainingSessions.n)!==0)throw Error('A tracked temporary session remains after cleanup');
 }
 if(room&&room.name&&room.createdBy){
   let sql='SELECT COUNT(*) AS n FROM chat_rooms WHERE name=? AND created_by=?';const params=[room.name,room.createdBy];
   if(room.id){sql+=' AND id=?';params.push(String(room.id))}
   const [[remainingRoom]]=await c.execute(sql,params);
   if(Number(remainingRoom.n)!==0)throw Error('The tracked Chat room remains after cleanup');
 }
 for(const id of cleanedRoomIds){
   const [[participants]]=await c.execute('SELECT COUNT(*) AS n FROM chat_participants WHERE room_id=?',[id]);
   const [[messages]]=await c.execute('SELECT COUNT(*) AS n FROM chat_messages WHERE room_id=?',[id]);
   if(Number(participants.n)!==0||Number(messages.n)!==0)throw Error('Chat room child fixtures remain after cleanup');
 }
 await c.commit();
 console.log('Scoped Chat fixtures and sessions cleaned.');
}catch(e){if(c)try{await c.rollback()}catch{};console.error('Scoped Chat cleanup failed: '+e.message);process.exitCode=1}finally{if(c)await c.end()}})();
'@
        $cleanupOutput=@($cleanup | node 2>&1)
        if ($LASTEXITCODE -eq 0) { Add-TestResult 'Tracked accounts, room and sessions cleaned only' $true }
        else { $cleanupFailed=$true; Add-TestResult 'Tracked accounts, room and sessions cleaned only' $false }
    } else {
        Add-TestResult 'Fixture cleanup (no writes before verified database identity)' $true
    }

    if ($serverProcess -and -not $serverProcess.HasExited) { Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue }
    foreach ($temporaryPath in @($stdout, $stderr, $socketStdout, $socketStderr)) {
        if (Test-Path -LiteralPath $temporaryPath) {
            Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue
        }
    }
    foreach ($name in $envNames) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') }
    if ($secure) { $secure.Dispose() }
    if ($bstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); $bstr=[IntPtr]::Zero }
    $plain=$null
    $accountPassword=$null
    if ($locationPushed) { Pop-Location }
    Write-Host "Chat integration: $passed PASS, $failed FAIL, $($passed+$failed) total"
}

if ($fatalMessage -or $cleanupFailed -or $failed -gt 0) { throw 'Chat integration suite failed or cleanup requires attention.' }
