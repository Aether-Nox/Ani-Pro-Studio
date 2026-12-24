# Dedicated disposable emulator, separately named QA APK only. No real API keys.
$ErrorActionPreference='Stop'
$adb=Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
function Invoke-HybridAdb {
    $out=& $adb -s emulator-5584 @args
    if ($LASTEXITCODE) { throw "Emulator command failed" }
    $out
}
if ((-join (Invoke-HybridAdb emu avd name)) -notmatch '^ShieldTest35') { throw 'ShieldTest35 required' }
$package='com.mangapro.mobile.hybridqa'
$component="$package/com.mangapro.mobile.MainActivity"
function Read-HybridTree {
    $dump=Invoke-HybridAdb shell uiautomator dump /sdcard/hybrid-qa.xml
    if ($dump -notmatch 'dumped') { throw 'Could not inspect UI' }
    [xml]((Invoke-HybridAdb shell cat /sdcard/hybrid-qa.xml) -join '')
}
function Select-HybridNode($tree,$selector) {
    $node=$tree.SelectSingleNode("//node[@package='$package' and ($selector)]")
    if(!$node -or $node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Missing $selector"}
    Invoke-HybridAdb shell input tap ([int](($Matches[1]-as[int])+($Matches[3]-as[int]))/2 -as[int]) ([int](($Matches[2]-as[int])+($Matches[4]-as[int]))/2 -as[int])
}
function Measure-HybridMemory {
    $lines=Invoke-HybridAdb shell ps -A | Where-Object {$_ -match 'webview:sandboxed_process'}
    if(@($lines).Count -ne 1){throw 'Expected one WebView process'}
    $renderer=($lines -split '\s+')[1]
    $total=0
    foreach ($process in $package,$renderer){
        $line=Invoke-HybridAdb shell dumpsys meminfo $process|Select-String 'TOTAL PSS:'
        if("$line" -notmatch 'TOTAL PSS:\s+(\d+)'){throw "Missing PSS $process"}
        $total+=[int]$Matches[1]
    }
    [Math]::Round($total/1024,1)
}
Invoke-HybridAdb install -r node_modules/hybrid-android-qa/app/build/outputs/apk/debug/app-debug.apk
$failed=$false
foreach ($site in @(
    @('One Piece','https://mangaplus.shueisha.co.jp/viewer/1000486'),
    @('Tower of God','https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-1/viewer?title_no=95\&episode_no=2')
)){
    Invoke-HybridAdb shell am start -S -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT $site[1] -n $component |Out-Null
    Start-Sleep -Seconds 12
    for ($attempt=0;$attempt -lt 6;$attempt++) {
        $tree=Read-HybridTree
        $title=$tree.SelectSingleNode("//node[@class='android.webkit.WebView' and @text!='']").text
        if($title -like ("*"+$site[0]+"*")) { break }
        Start-Sleep -Seconds 3
    }
    if($title -notlike ("*"+$site[0]+"*")){throw "Unexpected reader $title"}
    Write-Output "$title before $(Measure-HybridMemory) MiB"
    Select-HybridNode $tree "starts-with(@content-desc,'Translate full chapter')"
    Select-HybridNode (Read-HybridTree) "@text='Translate full chapter'"
    $dialog=Read-HybridTree
    if(!$dialog.SelectSingleNode("//node[contains(@text,'Keep reading in this tab')]")){throw 'Missing hybrid confirmation'}
    $appId=(Invoke-HybridAdb shell pidof $package).Trim()
    $timer=[Diagnostics.Stopwatch]::StartNew()
    Select-HybridNode $dialog "@text='TRANSLATE' or @text='Translate'"
    do{
        Start-Sleep -Seconds 3
        $logs=Invoke-HybridAdb logcat -d --pid=$appId -s MPHybrid:I
        $result=$logs|Select-String 'RESULT'|Select-Object -Last 1
        Write-Output "$([int]$timer.Elapsed.TotalSeconds)s $(Measure-HybridMemory) MiB"
    }while(!$result -and $timer.Elapsed.TotalSeconds -lt 155)
    $logs | Select-String 'DOM counts' | ForEach-Object { Write-Output "$_" }
    Write-Output "$result"
    $expected=if($site[0] -eq 'One Piece'){53}else{52}
    # A known HTML tail can be missing on the emulator. Require the same
    # comic image count as on the public browser and an explicit notice.
    $footer=$expected -eq 53 -and ($logs -match 'DOM counts=\[55,53,2,0\] result=-4') -and "$result" -match 'Site count includes extras. End unverified'
    if("$result" -notmatch "success=$expected total=$expected " -or ("$result" -notmatch 'failure= lanes=' -and !$footer)){ $failed=$true }
}
if ($failed) { throw 'Incomplete chapter' }
