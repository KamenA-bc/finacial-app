# Keeps Windows awake while running long unattended harness loops without altering power settings.
# Restores normal sleep policy automatically on exit or Ctrl+C.

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PowerKeepAwake {
    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    public static extern uint SetThreadExecutionState(uint esFlags);
}
"@

$ES_CONTINUOUS = [uint32]"0x80000000"
$ES_SYSTEM_REQUIRED = [uint32]"0x00000001"

Write-Host "Harness keep-awake active (system sleep inhibited). Press Ctrl+C to stop."
try {
    while ($true) {
        [void][PowerKeepAwake]::SetThreadExecutionState($ES_CONTINUOUS -bor $ES_SYSTEM_REQUIRED)
        Start-Sleep -Seconds 30
    }
} finally {
    [void][PowerKeepAwake]::SetThreadExecutionState($ES_CONTINUOUS)
    Write-Host "Harness keep-awake released; normal sleep policy restored."
}
