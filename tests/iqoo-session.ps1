param([Parameter(Mandatory)][string]$Serial,[Parameter(Mandatory)][int]$Build)
$ErrorActionPreference="Stop"
$adb=Join-Path $env:ANDROID_HOME "platform-tools/adb.exe"
$pkg='com.mangapro.mobile'
function Invoke-PhoneCheck {
    $output=& $adb -s $Serial @args
    if($LASTEXITCODE){throw 'ADB failed'}
    $output
}
if((Invoke-PhoneCheck shell getprop ro.product.model) -ne 'I2217'){throw 'Wrong phone'}
if(!(Invoke-PhoneCheck shell dumpsys package $pkg|Select-String "versionCode=$Build ")){throw 'Wrong build'}
function Confirm-ReaderFocus {
    if(!(Invoke-PhoneCheck shell dumpsys window windows | Select-String 'mCurrentFocus=.*com\.mangapro\.mobile/')){
        if(!(Invoke-PhoneCheck shell dumpsys window | Select-String 'mCurrentFocus=.*com\.mangapro\.mobile/')){throw 'Reader not in foreground'}
    }
}
function Get-ReaderStats($label) {
    $label
    Invoke-PhoneCheck shell dumpsys meminfo $pkg|Select-String 'TOTAL PSS|Java Heap:|Graphics:'|ForEach-Object {$_.Line.Trim()}
    Invoke-PhoneCheck shell dumpsys gfxinfo $pkg|Select-String 'Total frames rendered|Janky frames:|th percentile:|High input latency'|ForEach-Object {$_.Line.Trim()}
}
$startTime=(Invoke-PhoneCheck shell date '+%s').Trim()
"Build $Build"
Invoke-PhoneCheck shell am start -W -S -a android.intent.action.VIEW -d https://www.wikipedia.org/ -n "$pkg/.MainActivity"|Select-String 'TotalTime|LaunchState'|ForEach-Object {$_.Line}
Start-Sleep 5
Confirm-ReaderFocus
Get-ReaderStats 'Wikipedia'
Invoke-PhoneCheck shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://mangaplus.shueisha.co.jp/viewer/1000486 -n "$pkg/.MainActivity"|Out-Null
Start-Sleep 8
Confirm-ReaderFocus
Get-ReaderStats 'MANGA Plus'
foreach($i in 1..4){
    Confirm-ReaderFocus
    Invoke-PhoneCheck shell input swipe 525 1680 525 720 450
    Start-Sleep -Milliseconds 350
}
Get-ReaderStats 'After scroll'
$issues=Invoke-PhoneCheck logcat -d -T "$startTime.000" | Select-String 'WebView.destroy\(\) called while|Failed to find provider info for com.mangapro.mobile.DropDataProvider|OnBackInvokedCallback is not enabled|ANR in com.mangapro.mobile|Process: com.mangapro.mobile, PID:'
"Targeted log lines $($issues.Count)"
