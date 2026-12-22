$ErrorActionPreference = 'Stop'
# The private key is never a release input. Keep updates tied to this Windows user.
$path = Join-Path $PSScriptRoot '../.mobile-signing.dpapi'
if (-not (Test-Path -LiteralPath $path)) {
  $rsa = [Security.Cryptography.RSA]::Create(3072)
  try {
    $pem = [Text.Encoding]::ASCII.GetBytes($rsa.ExportPkcs8PrivateKeyPem())
    $sealed = [Security.Cryptography.ProtectedData]::Protect($pem,$null,'CurrentUser')
    $stream = [IO.File]::Open($path,[IO.FileMode]::CreateNew)
    try { $stream.Write($sealed) } finally { $stream.Dispose() }
  } finally { $rsa.Dispose() }
}
$bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path),$null,'CurrentUser')
[Convert]::ToBase64String($bytes)
