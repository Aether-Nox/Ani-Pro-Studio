# The .playerqa debug application ID is intentionally separate from release.
$ErrorActionPreference='Stop'
$adb=Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$phone='emulator-5584'
if ((-join (& $adb -s $phone emu avd name)) -notmatch '^ShieldTest35'){throw 'Test AVD only'}
$qa='com.mangapro.mobile.playerqa'
$apk='android-app/app/build/outputs/apk/debug/app-debug.apk'
if((Get-Content (Join-Path (Split-Path $apk) 'output-metadata.json') -Raw|ConvertFrom-Json).applicationId -ne $qa){throw 'Build with -I ../tests/player-qa.gradle'}
& $adb -s $phone install -r $apk
if($LASTEXITCODE){throw 'QA install failed'}
& $adb -s $phone shell am start -W -S -a android.intent.action.VIEW -d https://example.com/ -n "$qa/com.mangapro.mobile.MainActivity"
Start-Sleep 5
$proc=(& $adb -s $phone shell pidof $qa).Trim()
if($proc -notmatch '^\d+$'){throw 'Missing QA WebView process'}
$port=(& $adb -s $phone forward tcp:0 "localabstract:webview_devtools_remote_$proc").Trim()
try{
    node "$PSScriptRoot/android-player-webview.cjs" $port
    if($LASTEXITCODE){throw 'QA WebView failed'}
} finally {
    & $adb -s $phone forward --remove "tcp:$port"
    & $adb -s $phone shell am force-stop $qa
}
