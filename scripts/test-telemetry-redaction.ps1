param([string]$Path = "$env:USERPROFILE\Downloads\monitor-phone-audit-v6.1\monitor-phone-audit.ps1")
$ErrorActionPreference='Stop'
# Parse only the scrubber. Do not start a telemetry capture or invoke ADB.
$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($Path,[ref]$null,[ref]$errors)
if($errors.Count){throw "Invalid monitor script"}
$fn=$ast.Find({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Redact-Sensitive'},$true)
if(!$fn){throw 'No redaction function'}
$filter=[scriptblock]::Create('param([string]$text)' + $fn.Body.Extent.Text.Trim().Substring(1,$fn.Body.Extent.Text.Trim().Length-2))
foreach($line in @('mWifiInfo: SSID: "private,name", BSSID: 11:aa:bb:cc:dd:ee', 'TransportInfo: "private key"wpa3-sae', 'TransportInfo: "private\"place"WPA2-psk', 'mWifiInfo SSID = privateNetwork, RSSI=-62', 'wifiNetworkKey="private identifier"')){
  $output=& $filter $line
  if($output -match 'private|11:aa|identifier|place' -or $output -notmatch 'REDACTED'){throw 'Redaction failed'}
}
if((& $filter 'RSSI=-62 "media" online') -ne 'RSSI=-62 "media" online'){throw 'Unexpected redaction'}
'PASS · SSID, BSSID, labeled and unlabeled WPA keys, escaped quotes, unrelated fields'
