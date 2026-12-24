# Isolated emulator only. Start a shared link without opening Ink first.
$ErrorActionPreference = 'Stop'
$adb = Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$phone = 'emulator-5584'
if ((-join (& $adb -s $phone emu avd name)) -notmatch '^ShieldTest35') {throw 'Dedicated ShieldTest35 AVD required'}
$package='com.mangapro.mobile'
function Read-Shield31Ui {
 for($attempt=0;$attempt -lt 4;$attempt++){
   $dump = & $adb -s $phone shell uiautomator dump /sdcard/shield31-ui.xml 2>&1
   if($LASTEXITCODE -eq 0 -and $dump -match 'dumped'){break}
   Start-Sleep -Seconds 1
 }
 if($LASTEXITCODE -ne 0 -or $dump -notmatch 'dumped'){ throw 'No fresh UI tree' }
 $tree=[xml]((& $adb -s $phone shell cat /sdcard/shield31-ui.xml) -join '')
 if(!$tree.SelectSingleNode("//node[@package='com.mangapro.mobile']")){throw 'Unexpected foreground'}
 return $tree
}

function Select-TabControl($selector) {
    $item=(Read-Shield31Ui).SelectSingleNode($selector)
    if(!$item -or $item.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Missing $selector"}
    if($selector -like '*hold to close tab*'){
        $x=[int](([int]$Matches[1]+[int]$Matches[3])/2)
        $y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
        & $adb -s $phone shell input swipe $x $y $x $y 850
        Start-Sleep -Seconds 2
        return
    }
    & $adb -s $phone shell input tap ([int](([int]$Matches[1]+[int]$Matches[3])/2)) ([int](([int]$Matches[2]+[int]$Matches[4])/2))
    Start-Sleep -Seconds 2
}
function Assert-TabTitle($expected) {
    for($i=0;$i -lt 5;$i++){
        Start-Sleep -Seconds 2
        $tree=Read-Shield31Ui
        if ($tree.SelectSingleNode("//node[@class='android.webkit.WebView' and contains(@text,'$expected')]")) {
            Write-Output "Visible reader $expected"
            return
        }
    }
    throw "Reader missing $expected"
}
& $adb -s $phone shell am start -W -S -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://www.wikipedia.org/ -n "$package/.MainActivity"
Assert-TabTitle 'Wikipedia'
& $adb -s $phone shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT https://mangaplus.shueisha.co.jp/viewer/1000486 -n "$package/.MainActivity"
Assert-TabTitle 'One Piece'
Select-TabControl "//node[@content-desc='Reader menu']"
$menu=Read-Shield31Ui
foreach($action in 'Save','Share','Reload'){
    if(!$menu.SelectSingleNode("//node[@text='$action']")){throw "Quick action missing $action"}
}
New-Item -ItemType Directory -Path reports/ink2 -Force | Out-Null
& $adb -s $phone shell screencap -p /sdcard/ink-menu-qa.png
& $adb -s $phone pull /sdcard/ink-menu-qa.png reports/ink2/android-menu.png
Select-TabControl "//node[@content-desc='Dismiss']"
$overview="//node[@content-desc='All tab groups' and @text='2']"
Select-TabControl $overview
Select-TabControl "//node[starts-with(@text,'Hibernate background tabs')]"
Select-TabControl $overview
Select-TabControl "//node[contains(@text,'Wikipedia') and contains(@text,'○')]"
Assert-TabTitle 'Wikipedia'
Select-TabControl $overview
Select-TabControl "//node[contains(@text,'One Piece')]"
Assert-TabTitle 'One Piece'
Select-TabControl "//node[@content-desc='New tab (hold to close tab)']"
Assert-TabTitle 'Wikipedia'
Select-TabControl "//node[@content-desc='Ink home']"
Start-Sleep -Seconds 5
$tree=Read-Shield31Ui
if (!$tree.SelectSingleNode("//node[@class='android.webkit.WebView']") -or $tree.SelectSingleNode("//node[@content-desc='Reader menu']")){throw 'Failed lazy Ink initialization'}
Write-Output 'Cold launch, sharing, hibernate, restore, close and Ink home passed'
