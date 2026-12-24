# Run explicitly on a disposable Android 35 emulator named ShieldTest35, port 5584.
# Does not select a connected phone, enter API keys, or tap translation controls.
$ErrorActionPreference = 'Stop'
$adb = Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$serial = 'emulator-5584'
$package = 'com.mangapro.mobile'
if ((-join (& $adb -s $serial emu avd name)) -notmatch '^ShieldTest35') {
    throw 'Start a disposable ShieldTest35 AVD on port 5584.'
}
function Invoke-ShieldAdb {
    $result = & $adb -s $serial @args
    if ($LASTEXITCODE) { throw 'Android test command failed.' }
    $result
}
function Get-ShieldTree {
    for ($try=0;$try -lt 4;$try++) {
        $dump = & $adb -s $serial shell uiautomator dump /sdcard/mp-shield-test.xml 2>&1
        if ($LASTEXITCODE) { $dump = "" }
        if ($dump -match "dumped") { break }
        Start-Sleep -Seconds 1
    }
    if ($dump -notmatch "dumped") { throw 'Could not inspect a fresh UI tree' }
    $tree = [xml]((Invoke-ShieldAdb shell cat /sdcard/mp-shield-test.xml) -join '')
    if (!$tree.SelectSingleNode("//node[@package='$package']")) { throw 'Unexpected foreground activity' }
    return $tree
}
function Select-ShieldNode($node) {
    if (!$node -or $node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Missing expected element' }
    $x = [int](([int]$Matches[1]+[int]$Matches[3])/2)
    $y = [int](([int]$Matches[2]+[int]$Matches[4])/2)
    Invoke-ShieldAdb shell input tap $x $y
}
function Get-ShieldMemory {
    $processes = Invoke-ShieldAdb shell ps -A
    $renderer = ($processes | Where-Object { $_ -match 'webview:sandboxed_process' } | Select-Object -First 1) -split '\s+'
    Invoke-ShieldAdb shell dumpsys meminfo $package | Select-String 'TOTAL PSS'
    if ($renderer.Count -gt 1) { Write-Output "WebView renderer $($renderer[1])"; Invoke-ShieldAdb shell dumpsys meminfo $renderer[1] | Select-String 'TOTAL PSS' }
}
$logStart = (Invoke-ShieldAdb shell date '+%s.000').Trim()
$apk = Join-Path (Split-Path -Parent $PSScriptRoot) 'release/android/Manga-Pro-Shield-3.2.apk'
Invoke-ShieldAdb install -r $apk
Invoke-ShieldAdb shell am start -W -S -n "$package/.MainActivity"
Start-Sleep -Seconds 5
$inkReady = $false
# Android may initially expose a single empty WebView node while accessibility starts.
for ($pass=0; $pass -lt 4; $pass++) {
    if ($pass -eq 1) { Invoke-ShieldAdb shell input swipe 481 1950 481 1200 300 }
    $inkTree = Get-ShieldTree
    $inkReady = $inkTree.SelectSingleNode("//node[contains(@text,'Your reading room') or contains(@text,'v18 ready')]")
    if ($inkReady) { break }
    Start-Sleep -Seconds 1
}
if (!$inkReady) { throw 'Could not verify Ink initialization' }
Write-Output 'Ink home'
Get-ShieldMemory
Invoke-ShieldAdb shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://www.wikipedia.org/ -n "$package/.MainActivity"
Start-Sleep -Seconds 4
$tree=Get-ShieldTree
Select-ShieldNode ($tree.SelectSingleNode("//node[@class='android.widget.Button' and (@text='Pro' or @text='Std' or @text='Off' or @text='Fort')]"))
$tree=Get-ShieldTree
Select-ShieldNode ($tree.SelectSingleNode("//node[starts-with(@text,'Fortress')]"))
Select-ShieldNode ($tree.SelectSingleNode("//node[@text='APPLY' or @text='Apply']"))
Start-Sleep -Seconds 3
if (!(Get-ShieldTree).SelectSingleNode("//node[@text='Fort']")) { throw 'Fortress inactive' }
Write-Output 'Fortress active'
$sites = @(
    @('www.wikipedia.org','Wikipedia'),
    @('mangaplus.shueisha.co.jp/viewer/1000486','One Piece'),
    @('www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-0/viewer?title_no=95\&episode_no=1','Tower of God')
)
foreach ($site in $sites) {
    $tree = Get-ShieldTree
    Select-ShieldNode ($tree.SelectSingleNode("//node[@class='android.widget.EditText']"))
    Invoke-ShieldAdb shell input keycombination 113 29
    Invoke-ShieldAdb shell input text $site[0]
    Invoke-ShieldAdb shell input keyevent 66
    Start-Sleep -Seconds 10
    $tree = Get-ShieldTree
    $title = $tree.SelectSingleNode("//node[@class='android.webkit.WebView' and @text!='']").text
    if ($title -notlike ('*'+$site[1]+'*')) { throw "Expected public chapter or site missing. Got $title" }
    Write-Output $title
    Get-ShieldMemory
    1..6 | ForEach-Object { Invoke-ShieldAdb shell input swipe 500 1720 500 600 380 }
    Start-Sleep -Seconds 2
    Get-ShieldMemory
}
Select-ShieldNode ((Get-ShieldTree).SelectSingleNode("//node[starts-with(@content-desc,'Translate full chapter')]"))
$actions=Get-ShieldTree
foreach ($label in 'Translate full chapter','Translate visible panels','Import loaded pages into Ink'){
    if(!$actions.SelectSingleNode("//node[@text='$label']")) {throw "Missing translation action $label"}
}
Invoke-ShieldAdb shell input keyevent 4
Start-Sleep -Milliseconds 500
Select-ShieldNode ((Get-ShieldTree).SelectSingleNode("//node[@content-desc='Reader menu']"))
$close="//node[@text='Close site and free memory']"
if(!(Get-ShieldTree).SelectSingleNode($close)){Invoke-ShieldAdb shell input swipe 480 1880 480 670 350}
Select-ShieldNode ((Get-ShieldTree).SelectSingleNode($close))
Start-Sleep -Seconds 5
$homeTree = Get-ShieldTree
if ($homeTree.SelectSingleNode("//node[@content-desc='Reader menu']")) { throw 'Reader still active' }
if (!$homeTree.SelectSingleNode("//node[contains(@text,'Your reading room')]")) { throw 'Ink did not reopen' }
Write-Output 'Site closed, home (+5s plus UI inspection)'
Get-ShieldMemory
foreach ($elapsed in 15,30,60) {
    Start-Sleep -Seconds $(if($elapsed -eq 15){10}elseif($elapsed -eq 30){15}else{30})
    Write-Output "Retained at approximately $elapsed seconds"
    Get-ShieldMemory
}
if (Invoke-ShieldAdb logcat -b crash -d -T $logStart | Select-String -SimpleMatch $package) { throw 'App crash found in emulator logs' }
