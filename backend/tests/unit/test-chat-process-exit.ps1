$ErrorActionPreference = 'Stop'
$modulePath = Join-Path $PSScriptRoot '..\helpers\chat-process-exit.psm1'
$runnerPath = Join-Path $PSScriptRoot '..\helpers\chat-child-runner.js'
$moduleImportedHere = $false
if (-not (Get-Command Get-ChatChildExitResult -ErrorAction SilentlyContinue)) {
    Import-Module $modulePath -Force
    $moduleImportedHere = $true
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$tempId = [guid]::NewGuid().ToString('N')
$childPath = Join-Path $env:TEMP ("unigo-chat-exit-$tempId.js")
$stdoutPath = Join-Path $env:TEMP ("unigo-chat-exit-$tempId.out")
$stderrPath = Join-Path $env:TEMP ("unigo-chat-exit-$tempId.err")
$passed = 0
$failed = 0

function Record-ExitTest([string]$Name, [bool]$Success) {
    if ($Success) { $script:passed++; Write-Host "PASS $Name" }
    else { $script:failed++; Write-Host "FAIL $Name" }
}

try {
    $utf8 = New-Object System.Text.UTF8Encoding -ArgumentList $false
    [System.IO.File]::WriteAllText($childPath, 'process.exit(Number(process.argv[2]));', $utf8)

    foreach ($expectedCode in @(0, 1)) {
        $arguments = '"' + $runnerPath + '" "' + $childPath + '" ' + $expectedCode
        $childProcess = Start-Process -FilePath $node -ArgumentList $arguments -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath
        try {
            $processResult = Get-ChatProcessExitResult -Process $childProcess
            $lines = @(Get-Content -LiteralPath $stdoutPath -Encoding UTF8 -ErrorAction SilentlyContinue)
            $childResult = Get-ChatChildExitResult -Lines $lines
            Record-ExitTest "Node child exit $expectedCode is captured exactly" `
                ($childResult.Known -and $childResult.ExitCode -eq $expectedCode -and
                 (-not $processResult.Known -or $processResult.ExitCode -eq $expectedCode))
        } finally {
            $childProcess.Dispose()
            Remove-Item -LiteralPath $stdoutPath, $stderrPath -Force -ErrorAction SilentlyContinue
        }
    }

    $missingMarker = Get-ChatChildExitResult -Lines @('CHAT_TOTAL|0|0')
    Record-ExitTest 'Missing child exit marker stays unknown and fails closed' `
        (-not $missingMarker.Known -and $null -eq $missingMarker.ExitCode)

    $unknownMarker = Get-ChatChildExitResult -Lines @('CHAT_CHILD_EXIT|code=unknown|signal=SIGTERM')
    Record-ExitTest 'Unknown child exit marker stays unknown and fails closed' `
        (-not $unknownMarker.Known -and $null -eq $unknownMarker.ExitCode)

    $unstartedProcess = New-Object System.Diagnostics.Process
    try {
        $unavailable = Get-ChatProcessExitResult -Process $unstartedProcess
        Record-ExitTest 'Unavailable Process.ExitCode stays unknown and fails closed' `
            (-not $unavailable.Known -and $null -eq $unavailable.ExitCode)
    } finally { $unstartedProcess.Dispose() }
} finally {
    Remove-Item -LiteralPath $childPath, $stdoutPath, $stderrPath -Force -ErrorAction SilentlyContinue
    if ($moduleImportedHere) { Remove-Module chat-process-exit -ErrorAction SilentlyContinue }
}

Write-Host "Chat process exit regression: $passed PASS, $failed FAIL, $($passed + $failed) total"
if ($failed -gt 0) { throw 'Chat process exit regression checks failed.' }
