# Run only on the disposable ShieldTest35 emulator. The tab suite also supplies
# the UI helpers and leaves us at Ink home with a single Wikipedia tab.
. "$PSScriptRoot/android-shield-tabs.ps1"
$folder = Join-Path (Split-Path $PSScriptRoot -Parent) 'reports/shield-reader'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
function Save-ReaderPreview($name) {
    $null = Read-Shield31Ui
    & $adb -s $phone shell screencap -p /sdcard/reader-preview.png
    if ($LASTEXITCODE) { throw 'Screenshot failed' }
    & $adb -s $phone pull /sdcard/reader-preview.png $(if ($name -eq "reader-preview") {Join-Path $env:TEMP "shield31-reader-preview.png"} else {Join-Path $folder "$name.png"})
    if ($LASTEXITCODE) { throw 'Screenshot transfer failed' }
}
function Show-ReaderHome {
    Select-TabControl "//node[@content-desc='Ink home']"
    if (!(Read-Shield31Ui).SelectSingleNode("//node[contains(@text,'Your reading room')]")) { throw 'Missing Ink home' }
}
function Resume-Reader {
    Select-TabControl "//node[contains(@text,'Return to www.wikipedia.org')]"
    Assert-TabTitle 'Wikipedia'
}
# WebView exposes only the accessible label. Check the actual native
# toolbar fill and cycle through all three modes to restore the original.
Add-Type -AssemblyName System.Drawing
function Read-ReaderPalette {
    $bmp=[Drawing.Bitmap]::FromFile((Join-Path $env:TEMP 'shield31-reader-preview.png'))
    try {
        $bright=$dark=0
        for($y=0;$y -lt $bmp.Height/6;$y+=5) {
            for($x=0;$x -lt $bmp.Width;$x+=5) {
                $rgb=$bmp.GetPixel($x,$y).ToArgb() -band 0xffffff
                if ($rgb -eq 0xfcfaf6) { $bright++ }
                if ($rgb -eq 0x141820) { $dark++ }
            }
        }
        if ($bright -gt 100 -and $bright -gt $dark) {return 'light'}
        if ($dark -gt 100) {return 'dark'}
        throw "Unexpected reader toolbar colors $bright / $dark"
    } finally { $bmp.Dispose() }
}
function Step-ReaderTheme {
    Select-TabControl "//node[@text='Switch appearance' or @content-desc='Switch appearance']"
    $script:steps++
}
function Dismiss-ReaderMenu {
    & $adb -s $phone shell input keyevent 4
    Start-Sleep -Seconds 1
}
$script:steps=0
if ((& $adb -s $phone shell cmd window user-rotation).Trim() -ne 'free') { throw 'Expected automatic emulator rotation' }
$appPid=(& $adb -s $phone shell pidof $package).Trim()
$seen=@{}
try {
    for($i=0;$i -lt 3;$i++){
        Step-ReaderTheme
        Resume-Reader
        Save-ReaderPreview 'reader-preview'
        $mode=Read-ReaderPalette
        Write-Output "Reader palette verified $mode"
        if (!$seen[$mode]) {
            Copy-Item (Join-Path $env:TEMP 'shield31-reader-preview.png') (Join-Path $folder "reader-$mode.png") -Force
            $seen[$mode]=$true
            if($mode -eq 'light'){
                Select-TabControl "//node[@content-desc='Reader menu']"
                Save-ReaderPreview 'reader-menu'
            } else {
                Select-TabControl "//node[starts-with(@content-desc,'Translate full chapter')]"
                Save-ReaderPreview 'reader-translate'
            }
            Dismiss-ReaderMenu
        }
        if ($seen.Count -eq 2) { break }
        Show-ReaderHome
    }
    if ($seen.Count -ne 2) { throw 'No change in native reader colors' }
    & $adb -s $phone shell cmd window user-rotation lock 1
    Start-Sleep -Seconds 3
    Select-TabControl "//node[@content-desc='Reader menu']"
    Save-ReaderPreview 'reader-landscape'
    if (!(Read-Shield31Ui).SelectSingleNode("//node[@scrollable='true']")) { throw 'Menu not scrollable' }
    Dismiss-ReaderMenu
} finally {
    & $adb -s $phone shell cmd window user-rotation free
    Start-Sleep -Seconds 2
    if ((Read-Shield31Ui).SelectSingleNode("//node[@content-desc='Ink home']")) { Show-ReaderHome }
    while ($script:steps % 3) { Step-ReaderTheme }
}
# Exercise the warm-home close path with an unsent query.
& $adb -s $phone shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT ReaderDraft721 -n "$package/.MainActivity"
Start-Sleep -Seconds 2
Resume-Reader
Select-TabControl "//node[@content-desc='New tab (hold to close tab)']"
Start-Sleep -Seconds 3
$tree = Read-Shield31Ui
if (!$tree.SelectSingleNode("//node[@text='ReaderDraft721']")) { throw 'Unsent reader address was lost' }
if ($appPid -ne (& $adb -s $phone shell pidof $package).Trim()) { throw 'App restarted' }
Write-Output 'Portrait, landscape, theme switching, menu and address restoration passed.'
