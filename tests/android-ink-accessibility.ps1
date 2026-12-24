# Disposable ShieldTest35 emulator only. The tab suite provides the device guard and helpers.
. "$PSScriptRoot/android-shield-tabs.ps1"
$ErrorActionPreference='Stop'
$size=(& $adb -s $phone shell wm size) -join ' '
$font=(& $adb -s $phone shell settings get system font_scale).Trim()
if($size -match 'Override' -or $font -notmatch '^(null|[0-9.]+)$'){throw 'Unexpected emulator overrides'}
try{
 & $adb -s $phone shell settings put system font_scale 1.35
 foreach($dimension in @('900x1690','1920x1080','2240x3000')){
  & $adb -s $phone shell wm size $dimension
  Start-Sleep -Seconds 2
  & $adb -s $phone shell am start -W -S -a android.intent.action.MAIN -n "$package/.MainActivity" | Out-Null
  Start-Sleep -Seconds 2
  $tree=Read-Shield31Ui
  if(!$tree.SelectSingleNode("//node[@text='Your reading room']")){throw "No home on $dimension"}
  $image="android-$dimension"
  & $adb -s $phone shell screencap -p /sdcard/ink-screen-qa.png
  & $adb -s $phone pull /sdcard/ink-screen-qa.png "reports/ink2/$image.png"
  Select-TabControl "//node[@content-desc='Browser menu']"
  if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Privacy & data']")){throw "Menu unavailable at $dimension"}
  Select-TabControl "//node[@text='Privacy & data']"
  if(!(Read-Shield31Ui).SelectSingleNode("//node[@text='Save reading history']")){throw "Privacy unavailable at $dimension"}
  "PASS $dimension 135% Android font scale, home, menu, privacy"
 }
}finally{
 & $adb -s $phone shell wm size reset
 if($font -eq 'null'){& $adb -s $phone shell settings delete system font_scale}else{& $adb -s $phone shell settings put system font_scale $font}
}
