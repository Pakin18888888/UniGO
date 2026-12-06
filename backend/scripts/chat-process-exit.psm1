function Get-ChatChildExitResult {
    [CmdletBinding()]
    param([AllowNull()][object[]]$Lines)

    $markers = @()
    foreach ($line in @($Lines)) {
        $text = [string]$line
        if ($text -match '^CHAT_CHILD_EXIT\|code=([^|]+)\|signal=([^|]*)$') {
            $markers += $Matches[1]
        }
    }

    if ($markers.Count -ne 1 -or $markers[0] -notmatch '^(0|[1-9][0-9]{0,2})$') {
        return [pscustomobject]@{ Known = $false; ExitCode = $null; Reason = 'missing-or-invalid-marker' }
    }

    $code = [int]$markers[0]
    if ($code -gt 255) {
        return [pscustomobject]@{ Known = $false; ExitCode = $null; Reason = 'out-of-range-marker' }
    }

    return [pscustomobject]@{ Known = $true; ExitCode = $code; Reason = 'child-exit-marker' }
}

function Get-ChatProcessExitResult {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][System.Diagnostics.Process]$Process)

    try {
        if (-not $Process.HasExited) { $Process.WaitForExit() }
        $Process.Refresh()
        $code = $Process.ExitCode
        if ($null -eq $code -or $code -isnot [int]) {
            return [pscustomobject]@{ Known = $false; ExitCode = $null; Reason = 'process-exit-code-unavailable' }
        }
        return [pscustomobject]@{ Known = $true; ExitCode = [int]$code; Reason = 'process-exit-code' }
    } catch {
        return [pscustomobject]@{ Known = $false; ExitCode = $null; Reason = 'process-exit-code-unavailable' }
    }
}

Export-ModuleMember -Function Get-ChatChildExitResult, Get-ChatProcessExitResult
