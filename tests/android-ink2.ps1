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

$folder = 'reports/ink2'
function Save-HomeScreen($name) {
    & $adb -s $phone shell screencap -p /sdcard/ink-home-qa.png
    & $adb -s $phone pull /sdcard/ink-home-qa.png "$folder/$name.png"
}
function Start-Home {
    & $adb -s $phone shell am start -W -S -a android.intent.action.MAIN -n "$package/.MainActivity"
    Start-Sleep -Seconds 3
    if (!(Read-Shield31Ui).SelectSingleNode("//node[@text='Your reading room']")){throw 'Home missing'}
}
function Open-BrowserItem($name) {
    Select-TabControl "//node[@content-desc='Browser menu']"
    Select-TabControl "//node[@text='$name']"
}
function Open-WebTest($name) {
    Select-TabControl "//node[@class='android.widget.EditText']"
    & $adb -s $phone shell input text $name
    & $adb -s $phone shell input keyevent 66
}
$close="//node[@content-desc='New tab (hold to close tab)']"
$dismiss="//node[@content-desc='Dismiss']"
$record="//node[@text='Save reading history']"
Start-Home
Save-HomeScreen 'android-home'
Open-BrowserItem 'Settings'
$settings=Read-Shield31Ui
if(!$settings.SelectSingleNode("//node[@text='Save changes']")){throw 'Settings save action missing'}
Select-TabControl $dismiss
Open-BrowserItem 'Appearance'
Select-TabControl "//node[@text='Midnight']"
Save-HomeScreen 'android-night'
Open-BrowserItem 'Privacy & data'
Save-HomeScreen 'android-privacy'
if((Read-Shield31Ui).SelectSingleNode($record).checked -ne 'true'){Select-TabControl $record}
Select-TabControl $dismiss
Open-WebTest 'www.wikipedia.org'
Assert-TabTitle 'Wikipedia'
Select-TabControl $close
Start-Home
Open-BrowserItem 'History'
if(!(Read-Shield31Ui).SelectSingleNode("//node[contains(@text,'wikipedia.org')]")){throw 'Expected saved visit after restart'}
Write-Output 'Encrypted regular history survived restart'
Select-TabControl $dismiss
Open-BrowserItem 'Private browsing'
if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Private reading']")){throw 'Private profile missing'}
Open-WebTest 'example.com'
Assert-TabTitle 'Example Domain'
Select-TabControl $close
Open-BrowserItem 'History'
$tree=Read-Shield31Ui
if($tree.SelectSingleNode("//node[contains(@text,'example.com')]")){throw 'Private visit recorded'}
if(!$tree.SelectSingleNode("//node[contains(@text,'wikipedia.org')]")){throw 'Regular visit lost'}
Write-Output 'Isolated browsing excluded private page from regular history'
Select-TabControl $dismiss
Open-BrowserItem 'Privacy & data'
Select-TabControl $record
if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Clear browsing data']")){& $adb -s $phone shell input swipe 480 1840 480 670 350}
Select-TabControl "//node[@text='Clear browsing data']"
Save-HomeScreen 'android-clear'
Select-TabControl "//node[@text='Reading history' and @checkable='true']"
if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Clear selected data']")){& $adb -s $phone shell input swipe 480 1880 480 600 350}
Select-TabControl "//node[@text='Clear selected data']"
Select-TabControl "//node[@text='Clear' or @text='CLEAR']"
Open-BrowserItem 'History'
if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='No saved visits']")){throw 'Clear history failed'}
Write-Output 'History cleared'
Select-TabControl $dismiss
Open-BrowserItem 'Appearance'
Select-TabControl "//node[@text='Seasons']"
Save-HomeScreen 'android-season'
Open-BrowserItem 'Appearance'
Select-TabControl "//node[@text='Paper']"
