# Agente de rastreio - Gestão360 / Colégio Vita (Windows)
# A Tarefa Agendada roda este script a cada 2 minutos. Ele sempre soma o tempo em que o computador
# ficou ligado (localmente), mas só envia ao Firebase quando o notebook muda de Wi-Fi/ponto de acesso
# ou a cada 15 minutos (presença). Isso mantém o uso dentro do plano gratuito do Firebase.

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$dir   = $PSScriptRoot
$cfg   = Get-Content (Join-Path $dir 'config.json') -Raw | ConvertFrom-Json
$stateFile = Join-Path $dir 'estado.json'
$agora = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$last  = $null
if (Test-Path $stateFile) { try { $last = Get-Content $stateFile -Raw | ConvertFrom-Json } catch { $last = $null } }
if (-not $last) { $last = [pscustomobject]@{} }
# garante todos os campos (estado de versões antigas não tinha os de tempo ligado)
$padrao = [ordered]@{ bssid=''; ssid=''; envio=0; desde=0; geoTs=0; lat=$null; lng=$null; ip=$null; tick=0; totalMs=0; hojeMs=0; dia=''; inicio=0 }
foreach ($k in $padrao.Keys) { if ($null -eq $last.PSObject.Properties[$k]) { $last | Add-Member -NotePropertyName $k -NotePropertyValue $padrao[$k] } }

# ---- tempo ligado: soma o intervalo desde a última execução (só se foi recente, senão o PC estava desligado)
$hoje = (Get-Date).ToString('yyyy-MM-dd')
if (-not [long]$last.inicio) { $last.inicio = $agora }
$delta = $agora - [long]$last.tick
if ([long]$last.tick -gt 0 -and $delta -gt 0 -and $delta -le 360000) {
  $last.totalMs = [long]$last.totalMs + $delta
  if ($last.dia -eq $hoje) { $last.hojeMs = [long]$last.hojeMs + $delta } else { $last.hojeMs = $delta }
} elseif ($last.dia -ne $hoje) { $last.hojeMs = 0 }
$last.dia = $hoje; $last.tick = $agora
$last | ConvertTo-Json | Set-Content $stateFile

function Get-Wifi {
  $ssid = $null; $bssid = $null
  try {
    foreach ($l in (netsh wlan show interfaces 2>$null)) {
      if (-not $ssid  -and $l -match '^\s*SSID\s*:\s*(.+)$')  { $ssid  = $Matches[1].Trim() }
      if (-not $bssid -and $l -match '^\s*BSSID\s*:\s*(.+)$') { $m = [regex]::Match($Matches[1], '(?i)([0-9a-f]{2}[:-]){5}[0-9a-f]{2}'); if ($m.Success) { $bssid = $m.Value.ToLower().Replace('-', ':') } }
    }
  } catch {}
  [pscustomobject]@{ ssid = $ssid; bssid = $bssid }
}
function Get-Bateria {
  try { $b = Get-CimInstance Win32_Battery | Select-Object -First 1; if ($b) { return [int]$b.EstimatedChargeRemaining } } catch {}
  return $null
}
function V($x) {
  if     ($x -is [bool])                          { @{ booleanValue = $x } }
  elseif ($x -is [int] -or $x -is [long])         { @{ integerValue = "$x" } }
  elseif ($x -is [double] -or $x -is [decimal])   { @{ doubleValue = [double]$x } }
  else                                            { @{ stringValue = "$x" } }
}

$wifi = Get-Wifi
$mudou = ($wifi.bssid -ne $last.bssid) -or ($wifi.ssid -ne $last.ssid)
$presencaMs = 60000 * $(if ($cfg.presencaMin) { [int]$cfg.presencaMin } else { 15 })   # padrao: 15 min
$presenca = ($agora - [long]$last.envio) -ge $presencaMs
if (-not ($mudou -or $presenca)) { return }                   # nada novo: não grava

# Localização por IP (serviço gratuito): só quando mudou de rede, sem Wi-Fi ou a cada 30 min.
$lat = $last.lat; $lng = $last.lng; $ip = $last.ip; $geoTs = [long]$last.geoTs
if ((-not $wifi.bssid) -or $mudou -or (($agora - $geoTs) -gt 1800000)) {
  try {
    $g = Invoke-RestMethod -Uri 'https://ipwho.is/' -TimeoutSec 8
    if ($g.success) { $lat = [double]$g.latitude; $lng = [double]$g.longitude; $ip = $g.ip; $geoTs = $agora }
  } catch {}
  if ($geoTs -ne $agora) {   # segundo servico gratuito, caso o primeiro falhe ou esteja bloqueado na rede
    try {
      $g = Invoke-RestMethod -Uri 'https://ipapi.co/json/' -TimeoutSec 8
      if ($g.latitude -and $g.longitude) { $lat = [double]$g.latitude; $lng = [double]$g.longitude; $ip = $g.ip; $geoTs = $agora }
    } catch { Add-Content (Join-Path $dir 'agente.log') ("{0} geo: {1}" -f (Get-Date -Format s), $_.Exception.Message) }
  }
}
$desde = if ($mudou -or -not [long]$last.desde) { $agora } else { [long]$last.desde }

$d = [ordered]@{
  token = $cfg.token; nome = $env:COMPUTERNAME; so = 'Windows'; origem = 'windows'
  patrimonio = $cfg.patrimonio; bateria = Get-Bateria
  ssid = $wifi.ssid; bssid = $wifi.bssid; lat = $lat; lng = $lng; ip = $ip
  ts = [long]$agora; desde = [long]$desde
  totalMin = [long][math]::Floor([long]$last.totalMs / 60000); hojeMin = [long][math]::Floor([long]$last.hojeMs / 60000); inicio = [long]$last.inicio
}
$campos = @{}; $mask = @()
foreach ($k in $d.Keys) { if ($null -ne $d[$k] -and "$($d[$k])" -ne '') { $campos[$k] = V $d[$k]; $mask += "updateMask.fieldPaths=$k" } }
$url = "https://firestore.googleapis.com/v1/projects/$($cfg.projectId)/databases/(default)/documents/rastreio/$($cfg.dono)/aparelhos/$($cfg.deviceId)?" + (($mask + "key=$($cfg.apiKey)") -join '&')
$body = [Text.Encoding]::UTF8.GetBytes((@{ fields = $campos } | ConvertTo-Json -Depth 6))

try {
  Invoke-RestMethod -Method Patch -Uri $url -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 20 | Out-Null
  $last.bssid = $wifi.bssid; $last.ssid = $wifi.ssid; $last.envio = $agora; $last.desde = $desde
  $last.geoTs = $geoTs; $last.lat = $lat; $last.lng = $lng; $last.ip = $ip
  $last | ConvertTo-Json | Set-Content $stateFile
} catch {
  Add-Content (Join-Path $dir 'agente.log') ("{0} {1}" -f (Get-Date -Format s), $_.Exception.Message)   # sem internet: tenta no próximo ciclo
}
