# Windows release signing. Keep .android-signing private and back it up securely.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$keys = Join-Path $root '.android-signing'
$env:MP_RELEASE_STORE = Join-Path $keys 'release.p12'
$sealed = Join-Path $keys 'password.dpapi'
$versionFile = Join-Path $keys 'version.txt'
$dest = Join-Path $root 'release/android'
New-Item -ItemType Directory -Path $keys,$dest -Force | Out-Null
if (!(Test-Path -LiteralPath $sealed)) {
    if (Test-Path -LiteralPath $env:MP_RELEASE_STORE) { throw 'Restore the signing password before rebuilding.' }
    $random = [byte[]]::new(36)
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($random)
    [Convert]::ToBase64String($random) | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $sealed
}
$secure = Get-Content -LiteralPath $sealed | ConvertTo-SecureString
$env:MP_RELEASE_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
Push-Location $root
try {
    if (!(Test-Path -LiteralPath $env:MP_RELEASE_STORE)) {
        if (Test-Path -LiteralPath $versionFile) { throw 'Restore the existing signing key first.' }
        keytool.exe -genkeypair -alias mangapro -keyalg RSA -keysize 3072 -validity 12000 -storetype PKCS12 -keystore $env:MP_RELEASE_STORE -storepass:env MP_RELEASE_PASSWORD -dname 'CN=Manga Pro Mobile'
        if ($LASTEXITCODE) { throw 'Could not create the signing key.' }
    }
    $env:MP_VERSION_CODE = if (Test-Path $versionFile) { 1 + [int](Get-Content $versionFile) } else { 2 }
    $nativePins = Get-Content -Raw 'scripts/shield-native.json' | ConvertFrom-Json
    foreach ($pin in $nativePins.PSObject.Properties) {
        if ((Get-FileHash -LiteralPath $pin.Name -Algorithm SHA256).Hash -ne $pin.Value) { throw 'Unexpected native index binary' }
    }
    node scripts/android-ink.mjs --check
    if ($LASTEXITCODE) { throw 'Rebuild Android Ink first.' }
    node scripts/build-android-kotlin.mjs --check
    if ($LASTEXITCODE) { throw 'Rebuild Android assets first.' }
    gradle.bat -p android-app testDebugUnitTest assembleRelease --console=plain --max-workers=3 --no-daemon
    if ($LASTEXITCODE) { throw 'Gradle failed.' }
    $apk = Join-Path $root 'android-app/app/build/outputs/apk/release/app-release.apk'
    & "$env:ANDROID_HOME/build-tools/35.0.0/apksigner.bat" verify --print-certs $apk
    if ($LASTEXITCODE) { throw 'Signature verification failed.' }
    $name = 'Manga-Pro-Shield-3.1.apk'
    Copy-Item -LiteralPath $apk -Destination (Join-Path $dest $name)
    $env:MP_VERSION_CODE | Set-Content -LiteralPath $versionFile
    ((Get-FileHash -LiteralPath $apk).Hash + '  ' + $name) | Set-Content -Encoding ascii -LiteralPath (Join-Path $dest "$name.sha256")
} finally {
    $env:MP_RELEASE_PASSWORD = $null
    Pop-Location
}
