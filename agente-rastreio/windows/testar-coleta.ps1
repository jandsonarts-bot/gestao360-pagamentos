# Teste SEGURO do agente: mostra o que seria enviado, sem instalar nada e sem enviar nada ao Firebase.
$ErrorActionPreference = 'Continue'
Write-Host '=== Teste de coleta do rastreio (nada e instalado nem enviado) ===' -ForegroundColor Cyan
Write-Host ("Computador : " + $env:COMPUTERNAME)
$serie = (Get-CimInstance Win32_BIOS).SerialNumber -replace '[^A-Za-z0-9]', ''
Write-Host ("ID do aparelho: " + (($env:COMPUTERNAME + '-' + $serie) -replace '[^A-Za-z0-9\-]', '').ToLower())

$ssid = $null; $bssid = $null; $linhas = netsh wlan show interfaces 2>&1
foreach ($l in $linhas) {
  if (-not $ssid  -and $l -match '^\s*SSID\s*:\s*(.+)$')  { $ssid  = $Matches[1].Trim() }
  if (-not $bssid -and $l -match '^\s*BSSID\s*:\s*(.+)$') { $m = [regex]::Match($Matches[1], '(?i)([0-9a-f]{2}[:-]){5}[0-9a-f]{2}'); if ($m.Success) { $bssid = $m.Value.ToLower().Replace('-', ':') } }
}
Write-Host ("Wi-Fi (SSID)  : " + $(if ($ssid) { $ssid } else { '(nao leu)' }))
Write-Host ("Ponto (BSSID) : " + $(if ($bssid) { $bssid } else { '(nao leu)' }))
if (-not $bssid) { Write-Host '  -> Sem BSSID: confira se o Wi-Fi esta ligado e se a Localizacao do Windows esta ativada.' -ForegroundColor Yellow }

$b = Get-CimInstance Win32_Battery | Select-Object -First 1
Write-Host ("Bateria       : " + $(if ($b) { "$($b.EstimatedChargeRemaining)%" } else { '(sem bateria / desktop)' }))

try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $g = Invoke-RestMethod -Uri 'https://ipwho.is/' -TimeoutSec 8
  if ($g.success) { Write-Host ("Local por IP  : {0}, {1} ({2}, {3})" -f $g.latitude, $g.longitude, $g.city, $g.region) } else { Write-Host 'Local por IP  : (servico nao respondeu)' }
} catch { Write-Host 'Local por IP  : (sem internet ou bloqueado)' }
Write-Host ('Horario       : ' + (Get-Date -Format s))
Write-Host '=== Fim do teste ===' -ForegroundColor Cyan
