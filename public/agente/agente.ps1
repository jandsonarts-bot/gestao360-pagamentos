# Agente de rastreio - Gestao360 / Colegio Vita (Windows)  -  VERSAO 2
# A Tarefa Agendada roda este script a cada 2 minutos. Ele sempre soma o tempo em que o computador
# ficou ligado (localmente), mas so envia ao Firebase quando o notebook muda de Wi-Fi/ponto de acesso
# ou a cada 15 minutos (presenca). A cada 30 minutos ele tambem procura uma versao nova de si mesmo
# no proprio app (gestao360-pagamentos.web.app/agente), se atualiza sozinho e conserta a Tarefa Agendada.

$AGENTE_VERSAO = 2
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$dir   = $PSScriptRoot
$logF  = Join-Path $dir 'agente.log'
function Log($t) { try { if ((Test-Path $logF) -and (Get-Item $logF).Length -gt 200000) { Remove-Item $logF -Force }; Add-Content $logF ("{0} v{1} {2}" -f (Get-Date -Format s), $AGENTE_VERSAO, $t) } catch {} }
trap { Log ('ERRO: ' + $_.Exception.Message); exit 1 }
$cfg   = Get-Content (Join-Path $dir 'config.json') -Raw | ConvertFrom-Json
$stateFile = Join-Path $dir 'estado.json'
$agora = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$last  = $null
if (Test-Path $stateFile) { try { $last = Get-Content $stateFile -Raw | ConvertFrom-Json } catch { $last = $null } }
if (-not $last) { $last = [pscustomobject]@{} }
# garante todos os campos (estado de versoes antigas nao tinha os novos)
$padrao = [ordered]@{ bssid=''; ssid=''; envio=0; desde=0; geoTs=0; lat=$null; lng=$null; ip=$null; tick=0; totalMs=0; hojeMs=0; dia=''; inicio=0; upd=0 }
foreach ($k in $padrao.Keys) { if ($null -eq $last.PSObject.Properties[$k]) { $last | Add-Member -NotePropertyName $k -NotePropertyValue $padrao[$k] } }

# ---- tempo ligado: soma o intervalo desde a ultima execucao (so se foi recente, senao o PC estava desligado)
$hoje = (Get-Date).ToString('yyyy-MM-dd')
if (-not [long]$last.inicio) { $last.inicio = $agora }
$delta = $agora - [long]$last.tick
if ([long]$last.tick -gt 0 -and $delta -gt 0 -and $delta -le 360000) {
  $last.totalMs = [long]$last.totalMs + $delta
  if ($last.dia -eq $hoje) { $last.hojeMs = [long]$last.hojeMs + $delta } else { $last.hojeMs = $delta }
} elseif ($last.dia -ne $hoje) { $last.hojeMs = 0 }
$last.dia = $hoje; $last.tick = $agora
$last | ConvertTo-Json | Set-Content $stateFile

# ---- a cada 30 min: procura versao nova do agente no app e se atualiza (valida o arquivo antes de trocar)
$verificar = ($agora - [long]$last.upd) -ge 1800000
if ($verificar) {
  $last.upd = $agora; $last | ConvertTo-Json | Set-Content $stateFile   # grava antes: se a rede falhar, so tenta de novo em 30 min
  try {
    $base = "https://$($cfg.projectId).web.app/agente"
    $v = Invoke-RestMethod -Uri "$base/versao.json?t=$agora" -TimeoutSec 15
    if ([int]$v.v -gt $AGENTE_VERSAO) {
      $tmp = Join-Path $dir 'agente.novo'
      Invoke-WebRequest -Uri "$base/agente.ps1?t=$agora" -OutFile $tmp -UseBasicParsing -TimeoutSec 30
      $h = (Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower()
      if ($h -ne ("$($v.sha256)").ToLower()) { Remove-Item $tmp -Force; throw 'atualizacao: arquivo baixado diferente do esperado' }
      [void][scriptblock]::Create((Get-Content $tmp -Raw))   # confere a sintaxe antes de trocar
      Copy-Item (Join-Path $dir 'agente.ps1') (Join-Path $dir 'agente.anterior.ps1') -Force
      Move-Item $tmp (Join-Path $dir 'agente.ps1') -Force
      Log ("atualizado para a versao " + $v.v)
      return   # a versao nova assume no proximo ciclo (2 min) e envia o sinal
    }
  } catch { Log ('atualizacao: ' + $_.Exception.Message) }
}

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
# conserta a Tarefa Agendada se ela foi desativada ou esta com configuracao antiga (para com bateria, nao reinicia)
function Reparar-Tarefa {
  try {
    $t = Get-ScheduledTask -TaskName 'RastreioVita' -ErrorAction Stop
    $s = $t.Settings
    if ($t.State -ne 'Disabled' -and $s.DisallowStartIfOnBatteries -eq $false -and $s.StopIfGoingOnBatteries -eq $false -and $s.RestartCount -ge 1) { return }
  } catch {}
  $acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $dir 'agente.ps1') + '"')
  $gat = New-ScheduledTaskTrigger -AtStartup
  $gat.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 2)).Repetition
  $conf = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName 'RastreioVita' -Action $acao -Trigger $gat -Settings $conf -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
  Log 'tarefa agendada refeita'
}

$wifi = Get-Wifi
$mudou = ($wifi.bssid -ne $last.bssid) -or ($wifi.ssid -ne $last.ssid)
$presencaMs = 60000 * $(if ($cfg.presencaMin) { [int]$cfg.presencaMin } else { 15 })   # padrao: 15 min
$presenca = ($agora - [long]$last.envio) -ge $presencaMs
if (-not ($mudou -or $presenca)) { if ($verificar) { Reparar-Tarefa }; return }   # nada novo: nao grava

# Localizacao por IP (servico gratuito): so quando mudou de rede, sem Wi-Fi ou a cada 30 min.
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
    } catch { Log ('geo: ' + $_.Exception.Message) }
  }
}
$desde = if ($mudou -or -not [long]$last.desde) { $agora } else { [long]$last.desde }

$d = [ordered]@{
  token = $cfg.token; nome = $env:COMPUTERNAME; so = 'Windows'; origem = 'windows'
  patrimonio = $cfg.patrimonio; bateria = Get-Bateria
  ssid = $wifi.ssid; bssid = $wifi.bssid; lat = $lat; lng = $lng; ip = $ip
  ts = [long]$agora; desde = [long]$desde; versao = [long]$AGENTE_VERSAO
  totalMin = [long][math]::Floor([long]$last.totalMs / 60000); hojeMin = [long][math]::Floor([long]$last.hojeMs / 60000); inicio = [long]$last.inicio
}
$campos = @{}; $mask = @()
foreach ($k in $d.Keys) { if ($null -ne $d[$k] -and "$($d[$k])" -ne '') { $campos[$k] = V $d[$k]; $mask += "updateMask.fieldPaths=$k" } }
$url = "https://firestore.googleapis.com/v1/projects/$($cfg.projectId)/databases/(default)/documents/rastreio/$($cfg.dono)/aparelhos/$($cfg.deviceId)?" + (($mask + "key=$($cfg.apiKey)") -join '&')
$body = [Text.Encoding]::UTF8.GetBytes((@{ fields = $campos } | ConvertTo-Json -Depth 6))

$enviou = $false
for ($n = 1; $n -le 3 -and -not $enviou; $n++) {   # ate 3 tentativas (a rede do Wi-Fi demora a voltar depois de acordar)
  try {
    Invoke-RestMethod -Method Patch -Uri $url -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 20 | Out-Null
    $enviou = $true
  } catch {
    Log ('envio ' + $n + ': ' + $_.Exception.Message)
    if ($n -lt 3) { Start-Sleep -Seconds 10 }
  }
}
if ($enviou) {
  $last.bssid = $wifi.bssid; $last.ssid = $wifi.ssid; $last.envio = $agora; $last.desde = $desde
  $last.geoTs = $geoTs; $last.lat = $lat; $last.lng = $lng; $last.ip = $ip
  $last | ConvertTo-Json | Set-Content $stateFile
}   # se falhou, nao marca como enviado: tenta de novo no proximo ciclo (2 min)
if ($verificar) { Reparar-Tarefa }
