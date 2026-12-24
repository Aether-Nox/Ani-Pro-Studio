# Disposable emulator only. No private device state is accessed.
$ErrorActionPreference='Stop'
$adb=Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$phone='emulator-5584'
if ((-join (& $adb -s $phone emu avd name)) -notmatch '^ShieldTest35'){throw 'Test AVD only'}
& $adb -s $phone install -r release/android/Manga-Pro-Shield-3.2.apk
if($LASTEXITCODE){throw 'Install failed'}
& $adb -s $phone shell input keyevent KEYCODE_WAKEUP
& $adb -s $phone shell wm dismiss-keyguard
$started=(& $adb -s $phone shell date '+%s').Trim()
. "$PSScriptRoot/android-shield-tabs.ps1"
function Start-HomeTest {
  & $adb -s $phone shell am start -W -S -a android.intent.action.MAIN -n "$package/.MainActivity"
  Start-Sleep 2
  if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Your reading room']")){throw 'Home missing'}
}
Start-HomeTest
Select-TabControl "//node[@content-desc='Browser menu']"
Select-TabControl "//node[@text='Settings']"
$inputPath="//node[@class='android.widget.EditText' and @password='false']"
Select-TabControl "($inputPath)[1]"
& $adb -s $phone shell input text TestDraft
& $adb -s $phone shell input keyevent KEYCODE_BACK
Start-Sleep 1
foreach($mode in @('Subtle','Crisp','Off')){
  if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Touch feedback']")){& $adb -s $phone shell input swipe 530 1710 530 750 280}
  Select-TabControl "//node[@text='Touch feedback']"
  Select-TabControl "//node[@text='$mode']"
  $state=Read-Shield31Ui
  if(!$state.SelectSingleNode("//node[@text='$mode']")){throw "Haptic mode missing $mode"}
  if(!$state.SelectSingleNode("//node[contains(@text,'TestDraft')]")){throw "Draft lost when selecting $mode"}
  "PASS setting $mode preserves draft"
}
Select-TabControl "//node[@content-desc='Dismiss']"
& $adb -s $phone shell am start -W -a android.intent.action.VIEW -d https://www.wikipedia.org/ -n "$package/.MainActivity"
Assert-TabTitle 'Wikipedia'
& $adb -s $phone shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://example.com/ -n "$package/.MainActivity"
Assert-TabTitle 'Example Domain'
& $adb -s $phone shell screencap -p /sdcard/player-tabs.png
& $adb -s $phone pull /sdcard/player-tabs.png reports/player-tabs.png
$tree=Read-Shield31Ui
$badge=$tree.SelectSingleNode("//node[@content-desc='All tab groups' and @text='2']")
if(!$badge -or $badge.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "No tab badge"}
$x=[int](([int]$Matches[1]+[int]$Matches[3])/2)
$y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
& $adb -s $phone shell input swipe $x $y ($x-350) $y 260
Assert-TabTitle 'Wikipedia'
'PASS swipe on counter'
& $adb -s $phone shell am start -W -a android.intent.action.VIEW -d file:///invalid.html -n "$package/.MainActivity"
Assert-TabTitle 'Wikipedia'
'PASS rejects non-web external link'
& $adb -s $phone shell dumpsys meminfo $package | Select-String 'TOTAL PSS'
& $adb -s $phone shell dumpsys gfxinfo $package|Select-String 'Total frames rendered|Janky frames|percentile|high input latency'
& $adb -s $phone shell input keyevent KEYCODE_BACK
Start-Sleep 2
& $adb -s $phone shell dumpsys package $package|Select-String 'versionCode=|DropDataProvider'
$issues=& $adb -s $phone logcat -d -T "$started.000" |Select-String 'WebView.destroy\(\) called while|Failed to find provider info for com.mangapro.mobile.DropDataProvider|OnBackInvokedCallback is not enabled|FATAL EXCEPTION|ANR in com.mangapro.mobile'
if($LASTEXITCODE){throw 'Could not read logs'}
if($issues){$issues;throw 'Review device logs'}
'PASS no targeted WebView, provider, back-dispatch or crash logs'
