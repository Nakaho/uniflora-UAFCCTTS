# run-server.ps1 - keeps UniFlora running.
# Starts node server.js, writes everything it prints to server.log, and starts it again
# a few seconds after it stops or crashes. Stop the loop with Ctrl+C (or close the window).
#
# Run from the project folder:
#   powershell -ExecutionPolicy Bypass -File .\run-server.ps1
# Use a different entry file or restart delay:
#   .\run-server.ps1 -Entry server_2.js -DelaySeconds 10

param(
    [string]$Entry = 'server.js',
    [int]$DelaySeconds = 5,
    [int]$MaxLogMB = 5
)

Set-Location -Path $PSScriptRoot

$log = Join-Path $PSScriptRoot 'server.log'

function Write-Log([string]$Message) {
    $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Add-Content -Path $log -Value $line
    Write-Host $line
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
    Write-Host 'Node.js was not found. Install it from https://nodejs.org and reopen PowerShell.'
    exit 1
}
if (-not (Test-Path (Join-Path $PSScriptRoot $Entry))) {
    Write-Host "Entry file '$Entry' was not found in $PSScriptRoot."
    exit 1
}
if (-not $env:UNIFLORA_ADMIN_PASSWORD -and -not (Test-Path (Join-Path $PSScriptRoot '.env'))) {
    Write-Host 'Warning: no .env file and UNIFLORA_ADMIN_PASSWORD is not set; the server will refuse to start.'
}

Write-Log "run-server started (node: $node, entry: $Entry)"
$wait = $DelaySeconds

try {
    while ($true) {
        # keep the log from growing forever: archive it once it passes $MaxLogMB
        if ((Test-Path $log) -and ((Get-Item $log).Length -gt ($MaxLogMB * 1MB))) {
            Move-Item -Path $log -Destination (Join-Path $PSScriptRoot 'server.old.log') -Force
        }

        Write-Log "Starting $Entry"
        $started = Get-Date

        # cmd handles the redirection so node's output goes straight into server.log as it happens
        # (the extra outer quotes are required by cmd /c when the command itself contains quotes)
        $cmd = '/c ""{0}" "{1}" >> "{2}" 2>&1"' -f $node, $Entry, $log
        $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList $cmd -NoNewWindow -Wait -PassThru
        $code = $proc.ExitCode

        $ran = [int]((Get-Date) - $started).TotalSeconds
        # if it dies right away (bad config, port in use) wait longer each time, up to 60 seconds
        if ($ran -lt 10) { $wait = [Math]::Min(60, [Math]::Max($DelaySeconds, $wait * 2)) } else { $wait = $DelaySeconds }

        Write-Log "$Entry exited with code $code after $ran s. Restarting in $wait s..."
        Start-Sleep -Seconds $wait
    }
}
finally {
    Write-Log 'run-server stopped'
}
