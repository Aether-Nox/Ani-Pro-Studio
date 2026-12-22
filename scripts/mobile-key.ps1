param([switch]$Create)
$ErrorActionPreference = 'Stop'
try { Add-Type -AssemblyName System.Security } catch {}
$path = Join-Path $PSScriptRoot '../.mobile-signing.dpapi'
if ($Create) {
  $b64 = [Console]::In.ReadToEnd().Trim()
  $pem = [Convert]::FromBase64String($b64)
  $sealed = [Security.Cryptography.ProtectedData]::Protect($pem, $null, 'CurrentUser')
  [IO.File]::WriteAllBytes($path, $sealed)
  Write-Output $b64
  exit 0
}
if (-not (Test-Path -LiteralPath $path)) { exit 0 }
$bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path), $null, 'CurrentUser')
[Convert]::ToBase64String($bytes)